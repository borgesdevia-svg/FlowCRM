-- =====================================================================
-- FlowCRM · 54 · Google Calendar (ponto 4a). Só aditiva.
--   · google_contas: a conta Google de cada pessoa (refresh token CIFRADO, e-mail, estado).
--     O browser só lê o e-mail, o estado e o erro da SUA ligação: a coluna do token não tem
--     grant para "authenticated" e quem escreve é sempre o servidor (chave secreta).
--   · marcacoes ganha o id do evento na Google, em que calendário (pessoa) está, as horas
--     que lá estão e "google_pendente" (falta acertar com a Google).
--   · google_falhas: registo das falhas (e dos eventos a apagar de marcações já apagadas),
--     para o cron de hora a hora tentar outra vez. Sem acesso pelo browser.
--   · gatilhos: mudar a hora, cancelar, mudar o lead ou o responsável marca a marcação como
--     pendente; apagar uma marcação com evento deixa o evento na fila para ser apagado.
-- Nada disto corre enquanto GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET não existirem na app.
-- Nota: as "reuniões" criadas na ficha do lead são marcações (marcarPeloPainel); a tarefa
-- "Reunião marcada: …" só tem dia (sem hora), por isso o evento fica ligado à marcação.
-- =====================================================================

-- ---------- contas Google ----------
create table public.google_contas (
  perfil_id            uuid primary key references public.perfis (id) on delete cascade,
  empresa_id           uuid not null references public.empresas (id) on delete cascade,
  email                text not null check (char_length(email) <= 320),
  refresh_token_cifrado text not null,
  scopes               text not null default '',
  estado               text not null default 'ligada' check (estado in ('ligada', 'erro')),
  erro                 text check (erro is null or char_length(erro) <= 500),
  ligada_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now()
);

create index google_contas_empresa on public.google_contas (empresa_id);

alter table public.google_contas enable row level security;

-- cada pessoa só vê a SUA ligação
create policy "ver a minha conta google"
  on public.google_contas for select to authenticated
  using (perfil_id = (select auth.uid()));

-- o browser nunca escreve nem lê o token: só estas colunas
revoke all on public.google_contas from anon, authenticated;
grant select (perfil_id, email, estado, erro, ligada_em) on public.google_contas to authenticated;

-- ---------- eventos das marcações ----------
alter table public.marcacoes
  add column if not exists google_evento_id text check (google_evento_id is null or char_length(google_evento_id) <= 1024),
  add column if not exists google_perfil_id uuid references public.perfis (id) on delete set null,
  add column if not exists google_inicio    timestamptz,
  add column if not exists google_fim       timestamptz,
  add column if not exists google_pendente  boolean not null default false;

create index if not exists marcacoes_google_pendente on public.marcacoes (inicio) where google_pendente;

-- ---------- registo de falhas / fila ----------
create table public.google_falhas (
  id           uuid primary key default gen_random_uuid(),
  -- sem FKs: o gatilho de apagar escreve aqui mesmo quando a empresa, a pessoa ou a
  -- marcação estão a ser apagadas (uma FK faria falhar esse apagar)
  empresa_id   uuid,
  perfil_id    uuid,
  marcacao_id  uuid,
  evento_id    text,
  acao         text not null check (acao in ('sincronizar', 'apagar')),
  erro         text check (erro is null or char_length(erro) <= 500),
  tentativas   integer not null default 0,
  proxima_em   timestamptz not null default now(),
  criado_em    timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create unique index google_falhas_marcacao on public.google_falhas (marcacao_id) where acao = 'sincronizar';
create index google_falhas_proxima on public.google_falhas (proxima_em);

alter table public.google_falhas enable row level security;
revoke all on public.google_falhas from anon, authenticated;
-- (sem políticas: só o servidor, com a chave secreta)

-- ---------- gatilhos ----------
-- a empresa tem alguém com o Google ligado? (só então vale a pena marcar como pendente)
create or replace function privado.empresa_tem_google(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.google_contas g where g.empresa_id = p_empresa);
$$;

revoke all on function privado.empresa_tem_google(uuid) from public, anon, authenticated;

-- marcação nova ou alterada (hora, estado, lead): fica pendente
create or replace function privado.marcacao_google_pendente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or new.inicio is distinct from old.inicio
     or new.fim is distinct from old.fim
     or new.estado is distinct from old.estado
     or new.cliente_id is distinct from old.cliente_id then
    if new.google_evento_id is not null or privado.empresa_tem_google(new.empresa_id) then
      new.google_pendente := true;
    end if;
  end if;
  return new;
end;
$$;

create trigger marcacoes_google_pendente
  before insert or update of inicio, fim, estado, cliente_id on public.marcacoes
  for each row execute function privado.marcacao_google_pendente();

-- lead muda de responsável (ex.: aceite na Entrada, passado a outra pessoa): as marcações
-- futuras passam para o calendário da pessoa nova
create or replace function privado.cliente_google_responsavel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.responsavel_id is distinct from old.responsavel_id and privado.empresa_tem_google(new.empresa_id) then
    update public.marcacoes m
       set google_pendente = true
     where m.cliente_id = new.id
       and m.fim > now()
       and (m.estado = 'marcada' or m.google_evento_id is not null);
  end if;
  return null;
end;
$$;

create trigger clientes_google_responsavel
  after update of responsavel_id on public.clientes
  for each row execute function privado.cliente_google_responsavel();

-- marcação apagada (ex.: o lead foi apagado) com evento na Google: o evento vai para a fila
create or replace function privado.marcacao_google_apagada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.google_evento_id is not null and old.google_perfil_id is not null then
    insert into public.google_falhas (empresa_id, perfil_id, marcacao_id, evento_id, acao)
    values (old.empresa_id, old.google_perfil_id, old.id, old.google_evento_id, 'apagar');
  end if;
  return old;
end;
$$;

create trigger marcacoes_google_apagada
  after delete on public.marcacoes
  for each row execute function privado.marcacao_google_apagada();

revoke all on function privado.marcacao_google_pendente() from public, anon, authenticated;
revoke all on function privado.cliente_google_responsavel() from public, anon, authenticated;
revoke all on function privado.marcacao_google_apagada() from public, anon, authenticated;
