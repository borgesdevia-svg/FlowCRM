-- =====================================================================
-- FlowCRM · 48 · Etiquetas dos leads, vistas guardadas e filtros da lista
-- Missão m10 («trabalhar mais depressa com muitos leads»):
--  - etiquetas: cada empresa tem as suas (nome + cor de uma paleta curta).
--    Só o admin as cria, muda e apaga; todos as podem pôr nos leads que veem.
--  - clientes_etiquetas: que etiquetas tem cada lead.
--  - vistas_leads: combinações de filtros da lista guardadas com um nome, por pessoa (até 20).
--  - leads_filtrados / resumo_leads: a lista de leads com todos os filtros
--    (fase, responsável, etiquetas, origem, datas e pesquisa), usada pela lista,
--    pelos totais e pela exportação. São "security invoker": o RLS de sempre aplica-se
--    (o comercial só vê os seus leads).
-- Só acrescenta (tabelas, índices, policies e funções novas): nada é apagado nem alterado.
-- =====================================================================

-- ---------- etiquetas da empresa ----------
create table public.etiquetas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas (id) on delete cascade,
  nome        text not null check (char_length(btrim(nome)) between 1 and 30),
  -- chave da paleta (as cores a sério estão em lib/etiquetas.js)
  cor         text not null default 'cinza'
              check (cor in ('cinza', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'roxo', 'rosa')),
  criado_em   timestamptz not null default now()
);
-- não há duas etiquetas com o mesmo nome na empresa (sem ligar a maiúsculas)
create unique index etiquetas_nome_unico on public.etiquetas (empresa_id, lower(btrim(nome)));
alter table public.etiquetas enable row level security;

create policy "ver as etiquetas da empresa"
  on public.etiquetas for select to authenticated
  using (empresa_id = (select privado.minha_empresa()));

create policy "admin cria etiquetas"
  on public.etiquetas for insert to authenticated
  with check (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()));

create policy "admin muda etiquetas"
  on public.etiquetas for update to authenticated
  using (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()))
  with check (empresa_id = (select privado.minha_empresa()));

create policy "admin apaga etiquetas"
  on public.etiquetas for delete to authenticated
  using (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()));

-- só o nome e a cor mudam depois de criada
revoke update on public.etiquetas from authenticated;
grant update (nome, cor) on public.etiquetas to authenticated;

-- ---------- etiquetas de cada lead ----------
create table public.clientes_etiquetas (
  cliente_id   uuid not null references public.clientes (id) on delete cascade,
  etiqueta_id  uuid not null references public.etiquetas (id) on delete cascade,
  empresa_id   uuid not null references public.empresas (id) on delete cascade,
  criado_em    timestamptz not null default now(),
  primary key (cliente_id, etiqueta_id)
);
create index on public.clientes_etiquetas (etiqueta_id);
create index on public.clientes_etiquetas (empresa_id);
alter table public.clientes_etiquetas enable row level security;

-- Ver, pôr e tirar: só em leads que a pessoa vê. O "exists" em clientes passa pelo RLS
-- de clientes (o admin vê os da empresa, o comercial só os seus).
create policy "ver etiquetas dos leads que vejo"
  on public.clientes_etiquetas for select to authenticated
  using (
    empresa_id = (select privado.minha_empresa())
    and exists (select 1 from public.clientes c where c.id = cliente_id)
  );

create policy "pôr etiquetas nos leads que vejo"
  on public.clientes_etiquetas for insert to authenticated
  with check (
    empresa_id = (select privado.minha_empresa())
    and exists (select 1 from public.clientes c where c.id = cliente_id and c.empresa_id = clientes_etiquetas.empresa_id)
    and exists (select 1 from public.etiquetas e where e.id = etiqueta_id and e.empresa_id = clientes_etiquetas.empresa_id)
  );

create policy "tirar etiquetas dos leads que vejo"
  on public.clientes_etiquetas for delete to authenticated
  using (
    empresa_id = (select privado.minha_empresa())
    and exists (select 1 from public.clientes c where c.id = cliente_id)
  );
-- (não há update: muda-se tirando e pondo)
revoke update on public.clientes_etiquetas from authenticated;

-- ---------- vistas guardadas (filtros da lista com um nome), por pessoa ----------
create table public.vistas_leads (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas (id) on delete cascade,
  perfil_id   uuid not null,
  nome        text not null check (char_length(btrim(nome)) between 1 and 40),
  -- os parâmetros do URL da lista, ex.: {"estado":"novo","et":"<uuid>,<uuid>"}
  filtros     jsonb not null default '{}'::jsonb
              check (jsonb_typeof(filtros) = 'object' and pg_column_size(filtros) <= 4000),
  criado_em   timestamptz not null default now(),
  foreign key (perfil_id, empresa_id)
    references public.perfis (id, empresa_id) on delete cascade
);
create unique index vistas_leads_nome_unico on public.vistas_leads (perfil_id, lower(btrim(nome)));
create index on public.vistas_leads (empresa_id);
alter table public.vistas_leads enable row level security;

create policy "ver as minhas vistas"
  on public.vistas_leads for select to authenticated
  using (perfil_id = (select auth.uid()) and empresa_id = (select privado.minha_empresa()));

create policy "criar as minhas vistas"
  on public.vistas_leads for insert to authenticated
  with check (perfil_id = (select auth.uid()) and empresa_id = (select privado.minha_empresa()));

create policy "editar as minhas vistas"
  on public.vistas_leads for update to authenticated
  using (perfil_id = (select auth.uid()) and empresa_id = (select privado.minha_empresa()))
  with check (perfil_id = (select auth.uid()) and empresa_id = (select privado.minha_empresa()));

create policy "apagar as minhas vistas"
  on public.vistas_leads for delete to authenticated
  using (perfil_id = (select auth.uid()) and empresa_id = (select privado.minha_empresa()));

-- no máximo 20 vistas por pessoa (o servidor também confirma, com uma mensagem simpática)
create function privado.limite_vistas_leads()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.vistas_leads where perfil_id = new.perfil_id) >= 20 then
    raise exception 'Já tens 20 vistas guardadas.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger limite_vistas_leads
  before insert on public.vistas_leads
  for each row execute function privado.limite_vistas_leads();

-- ---------- a lista de leads com todos os filtros ----------
-- Devolve linhas de clientes: o site junta-lhe .select(), .order() e .range() como numa tabela.
-- Os leads sem responsável estão na Entrada e não entram (como na lista de sempre).
-- Etiquetas: o lead tem de ter PELO MENOS UMA das escolhidas.
-- Datas: dia de criação, na hora de Portugal, com os dois extremos incluídos.
create function public.leads_filtrados(
  termo         text   default '',
  p_estado      text   default null,
  p_responsavel uuid   default null,
  p_etiquetas   uuid[] default null,
  p_origem      text   default null,
  p_desde       date   default null,
  p_ate         date   default null
)
returns setof public.clientes
language sql
stable
security invoker
set search_path = ''
as $$
  select c.*
  from public.clientes c
  where c.responsavel_id is not null
    and (coalesce(termo, '') = '' or c.pesquisa like '%' || public.f_unaccent(lower(termo)) || '%')
    and (p_estado is null or c.estado = p_estado)
    and (p_responsavel is null or c.responsavel_id = p_responsavel)
    and (p_origem is null or c.origem = p_origem)
    and (p_desde is null or (c.criado_em at time zone 'Europe/Lisbon')::date >= p_desde)
    and (p_ate is null or (c.criado_em at time zone 'Europe/Lisbon')::date <= p_ate)
    and (
      p_etiquetas is null or cardinality(p_etiquetas) = 0
      or exists (
        select 1 from public.clientes_etiquetas ce
        where ce.cliente_id = c.id and ce.etiqueta_id = any (p_etiquetas)
      )
    )
$$;

-- totais por fase (quantos e quanto valem) com os mesmos filtros, exceto a fase
create function public.resumo_leads(
  termo         text   default '',
  p_responsavel uuid   default null,
  p_etiquetas   uuid[] default null,
  p_origem      text   default null,
  p_desde       date   default null,
  p_ate         date   default null
)
returns table (estado text, n bigint, soma numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select f.estado, count(*), coalesce(sum(f.valor_previsto), 0)
  from public.leads_filtrados(termo, null, p_responsavel, p_etiquetas, p_origem, p_desde, p_ate) f
  group by f.estado
$$;

revoke execute on function public.leads_filtrados(text, text, uuid, uuid[], text, date, date) from public, anon;
grant execute on function public.leads_filtrados(text, text, uuid, uuid[], text, date, date) to authenticated;
revoke execute on function public.resumo_leads(text, uuid, uuid[], text, date, date) from public, anon;
grant execute on function public.resumo_leads(text, uuid, uuid[], text, date, date) to authenticated;
revoke all on public.etiquetas, public.clientes_etiquetas, public.vistas_leads from anon;
-- permissões das tabelas novas (o RLS acima diz que linhas; isto diz que operações)
grant select, insert, delete on public.etiquetas to authenticated;
grant update (nome, cor) on public.etiquetas to authenticated;
grant select, insert, delete on public.clientes_etiquetas to authenticated;
grant select, insert, update, delete on public.vistas_leads to authenticated;
