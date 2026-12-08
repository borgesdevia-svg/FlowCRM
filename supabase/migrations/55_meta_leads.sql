-- =====================================================================
-- FlowCRM · 55 · Leads dos anúncios do Facebook e do Instagram (Meta Lead Ads)
-- O admin liga uma ou mais páginas do Facebook (Configurações). A Meta avisa o CRM em
-- /api/meta/webhook sempre que alguém preenche um formulário de anúncio; o CRM vai buscar
-- as respostas à Graph API com o token da página e cria o lead NA ENTRADA (sem responsável),
-- com origem "anuncio" e canal "facebook" ou "instagram".
-- Só aditiva:
--   1. clientes.origem passa a aceitar também 'anuncio' (a regra antiga continua a valer);
--   2. meta_paginas: as páginas ligadas por empresa (o token fica cifrado e o browser não o lê);
--   3. meta_ligacoes: o token da pessoa enquanto escolhe as páginas (15 minutos, só o servidor);
--   4. meta_leadgens: cada lead recebido da Meta (leadgen_id único = nunca dois leads iguais),
--      que serve também de registo das falhas para tentar de novo (job "meta-leads-tentar");
--   5. meta_criar_lead: cria o lead e marca o leadgen como tratado na MESMA transação.
-- =====================================================================

-- ---------- 1. origem "anuncio" ----------
alter table public.clientes drop constraint if exists clientes_origem_check;
alter table public.clientes add constraint clientes_origem_check
  check (origem = any (array['manual'::text, 'formulario'::text, 'anuncio'::text]));

-- ---------- 2. páginas ligadas ----------
create table public.meta_paginas (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references public.empresas (id) on delete cascade,
  page_id         text not null unique check (page_id ~ '^[0-9]{1,30}$'),
  nome            text not null check (char_length(nome) between 1 and 200),
  token_cifrado   text not null check (token_cifrado like 'v1:%'),
  ligada_por      uuid references public.perfis (id) on delete set null,
  ligada_em       timestamptz not null default now(),
  ultimo_lead_em  timestamptz,
  erro            text check (erro is null or char_length(erro) <= 300),
  erro_em         timestamptz
);

create index meta_paginas_empresa on public.meta_paginas (empresa_id);

alter table public.meta_paginas enable row level security;
revoke all on public.meta_paginas from anon, authenticated;
-- o browser só lê estas colunas (nunca o token), e só os admins da própria empresa
grant select (id, empresa_id, page_id, nome, ligada_em, ultimo_lead_em, erro, erro_em)
  on public.meta_paginas to authenticated;

create policy "admin vê as páginas da Meta da empresa"
  on public.meta_paginas for select to authenticated
  using (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()));
-- ligar e desligar: só pelo servidor (Server Actions com a chave secreta, depois de confirmar o admin)

-- ---------- 3. ligação a meio (escolha das páginas) ----------
create table public.meta_ligacoes (
  perfil_id      uuid primary key references public.perfis (id) on delete cascade,
  empresa_id     uuid not null references public.empresas (id) on delete cascade,
  token_cifrado  text not null check (token_cifrado like 'v1:%'),
  expira_em      timestamptz not null
);

alter table public.meta_ligacoes enable row level security;
revoke all on public.meta_ligacoes from anon, authenticated;
-- sem políticas: ninguém lê nem escreve pela API, só o servidor

-- ---------- 4. leads recebidos (e falhas para tentar de novo) ----------
create table public.meta_leadgens (
  id                 bigint generated always as identity primary key,
  leadgen_id         text not null unique check (leadgen_id ~ '^[0-9]{1,30}$'),
  page_id            text not null check (page_id ~ '^[0-9]{1,30}$'),
  empresa_id         uuid references public.empresas (id) on delete cascade,
  cliente_id         uuid references public.clientes (id) on delete set null,
  -- pendente: à espera / a ser tratado; feito: lead criado; falhou: tenta de novo mais tarde;
  -- desistiu: falhou demasiadas vezes (ou a página já não está ligada)
  estado             text not null default 'pendente'
                     check (estado in ('pendente', 'feito', 'falhou', 'desistiu')),
  tentativas         int not null default 0,
  ultimo_erro        text check (ultimo_erro is null or char_length(ultimo_erro) <= 300),
  proxima_tentativa  timestamptz not null default now(),
  recebido_em        timestamptz not null default now(),
  tratado_em         timestamptz
);

create index meta_leadgens_por_tentar on public.meta_leadgens (proxima_tentativa)
  where estado in ('pendente', 'falhou');
create index meta_leadgens_empresa on public.meta_leadgens (empresa_id, recebido_em desc);

alter table public.meta_leadgens enable row level security;
revoke all on public.meta_leadgens from anon, authenticated;
grant select (id, leadgen_id, page_id, empresa_id, cliente_id, estado, tentativas, ultimo_erro, recebido_em, tratado_em)
  on public.meta_leadgens to authenticated;

create policy "admin vê os leads recebidos da Meta"
  on public.meta_leadgens for select to authenticated
  using (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()));

-- ---------- 5. criar o lead (uma vez por leadgen_id) ----------
-- Chamada só pelo servidor (chave secreta). Bloqueia a linha do leadgen: se dois pedidos
-- tratarem o mesmo leadgen ao mesmo tempo, o segundo espera e vê que já está feito.
-- Devolve o id do lead (o novo, ou o que já tinha sido criado).
create or replace function public.meta_criar_lead(
  p_leadgen_id text,
  p_nome       text,
  p_email      text default null,
  p_telefone   text default null,
  p_canal      text default 'facebook',
  p_respostas  jsonb default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_linha   public.meta_leadgens%rowtype;
  v_empresa uuid;
  v_cliente uuid;
begin
  select * into v_linha from public.meta_leadgens where leadgen_id = p_leadgen_id for update;
  if not found then
    raise exception 'Leadgen desconhecido.';
  end if;
  if v_linha.cliente_id is not null then
    return v_linha.cliente_id; -- já criado antes: não repete
  end if;

  select empresa_id into v_empresa from public.meta_paginas where page_id = v_linha.page_id;
  if v_empresa is null then
    raise exception 'Página não ligada.';
  end if;

  p_nome     := trim(p_nome);
  p_email    := nullif(lower(trim(p_email)), '');
  p_telefone := nullif(trim(p_telefone), '');
  if p_nome is null or char_length(p_nome) < 1 or char_length(p_nome) > 150 then
    raise exception 'Nome inválido.';
  end if;
  if p_email is not null and (char_length(p_email) > 254 or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Email inválido.';
  end if;
  if p_telefone is not null and p_telefone !~ '^[0-9 +().-]{6,20}$' then
    raise exception 'Telefone inválido.';
  end if;
  if p_canal is null or p_canal not in ('facebook', 'instagram') then
    p_canal := 'facebook';
  end if;
  if p_respostas is not null and (jsonb_typeof(p_respostas) <> 'array' or pg_column_size(p_respostas) > 20000) then
    raise exception 'Respostas inválidas.';
  end if;

  -- sem responsável: fica na Entrada até um admin o aceitar (migrações 44 e 45)
  insert into public.clientes (empresa_id, nome, email, telefone, estado, origem, canal, respostas)
  values (v_empresa, p_nome, p_email, p_telefone, 'novo', 'anuncio', p_canal,
          nullif(p_respostas, '[]'::jsonb))
  returning id into v_cliente;

  -- como no formulário: a automação de boas-vindas trata do lead novo
  insert into public.automacoes_log (empresa_id, cliente_id, tipo, estado)
  values (v_empresa, v_cliente, 'boas_vindas', 'pendente');

  update public.meta_leadgens
     set cliente_id = v_cliente, empresa_id = v_empresa, estado = 'feito',
         ultimo_erro = null, tratado_em = now(), tentativas = tentativas + 1
   where id = v_linha.id;

  update public.meta_paginas set ultimo_lead_em = now(), erro = null, erro_em = null
   where page_id = v_linha.page_id;

  return v_cliente;
end;
$$;

revoke execute on function public.meta_criar_lead(text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.meta_criar_lead(text, text, text, text, text, jsonb) to service_role;

-- ---------- 6. job pg_cron: tenta de novo os que falharam (de hora a hora, aos 17 minutos) ----------
-- Mesmo segredo do Vault dos outros jobs (migrações 42, 46 e 50). Sem as variáveis META_*
-- na Vercel, a rota responde 404 e não faz nada.
select cron.unschedule(jobid) from cron.job where jobname = 'meta-leads-tentar';
select cron.schedule(
  'meta-leads-tentar',
  '17 * * * *',
  $$
  select net.http_post(
    url := 'https://flow-crm-blush-psi.vercel.app/api/meta/tentar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_emails_segredo')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);
