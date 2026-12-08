-- =====================================================================
-- FlowCRM · 51 · Arrumação dos dados: campos próprios e juntar leads duplicados
-- Missão m10, ponto 3.
--
-- 1) campos_leads: cada empresa define até 15 campos extra para os leads (nome, tipo,
--    opções da lista, ordem, obrigatório). Só o admin/dono os cria e muda. Apagar um campo
--    é "esconder" (apagado_em): os valores que os leads já tinham ficam guardados.
-- 2) clientes.campos (jsonb): os valores de cada lead, { "<id do campo>": valor }.
--    Porquê uma coluna jsonb e não uma tabela à parte:
--     - os valores vêm sempre com o lead (ficha, lista, exportação) sem mais pedidos nem joins;
--     - o RLS de clientes já protege a coluna (o comercial só vê os seus), sem policies novas;
--     - os valores de um campo escondido ficam no jsonb sem fazer nada;
--     - o filtro "campo = opção" é um @> com índice GIN.
--    A forma de cada valor (texto, número, data, escolha, sim/não) é confirmada no servidor
--    (lib/camposLeads.js); aqui só se garante que é um objeto e que não cresce sem limite.
-- 3) leads_filtrados_campos / resumo_leads_campos: as funções da migração 48 com mais um
--    filtro (p_campos), para filtrar a lista pelos campos do tipo escolha.
-- 4) juntar_leads: junta dois leads repetidos numa só transação (tudo ou nada).
--
-- Só acrescenta (tabela, coluna, índices, policies e funções novas): nada é apagado nem alterado.
-- =====================================================================

-- ---------- 1) campos próprios da empresa ----------
create table if not exists public.campos_leads (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references public.empresas (id) on delete cascade,
  nome         text not null check (char_length(btrim(nome)) between 1 and 40),
  tipo         text not null check (tipo in ('texto', 'numero', 'data', 'escolha', 'sim_nao')),
  -- só para o tipo "escolha": a lista de opções, ex.: ["Lisboa", "Porto"]
  opcoes       jsonb not null default '[]'::jsonb
               check (jsonb_typeof(opcoes) = 'array' and jsonb_array_length(opcoes) <= 30 and pg_column_size(opcoes) <= 4000),
  ordem        integer not null default 0 check (ordem between 0 and 1000),
  obrigatorio  boolean not null default false,
  -- "apagado": deixa de aparecer, mas os valores nos leads não se perdem
  apagado_em   timestamptz,
  criado_em    timestamptz not null default now()
);
-- não há dois campos visíveis com o mesmo nome na empresa (sem ligar a maiúsculas)
create unique index if not exists campos_leads_nome_unico
  on public.campos_leads (empresa_id, lower(btrim(nome))) where apagado_em is null;
create index if not exists campos_leads_empresa_idx on public.campos_leads (empresa_id, ordem);
alter table public.campos_leads enable row level security;

create policy "ver os campos da empresa"
  on public.campos_leads for select to authenticated
  using (empresa_id = (select privado.minha_empresa()));

create policy "admin cria campos"
  on public.campos_leads for insert to authenticated
  with check (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()) and apagado_em is null);

create policy "admin muda campos"
  on public.campos_leads for update to authenticated
  using (empresa_id = (select privado.minha_empresa()) and (select privado.sou_admin()))
  with check (empresa_id = (select privado.minha_empresa()));
-- (não há delete: apagar é esconder, com apagado_em)

-- no máximo 15 campos visíveis por empresa (o servidor também confirma, com uma mensagem simpática)
create or replace function privado.limite_campos_leads()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.apagado_em is null and (
    select count(*) from public.campos_leads
    where empresa_id = new.empresa_id and apagado_em is null and id <> new.id
  ) >= 15 then
    raise exception 'Já tens 15 campos próprios.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace trigger limite_campos_leads
  before insert or update of apagado_em on public.campos_leads
  for each row execute function privado.limite_campos_leads();

revoke all on public.campos_leads from anon;
-- o RLS acima diz que linhas; isto diz que operações e que colunas
-- (o tipo e a empresa ficam fixos depois de criado: os valores já guardados continuam a fazer sentido).
-- O Supabase dá todas as permissões às tabelas novas: tiram-se as que não se usam.
revoke update, delete, truncate, references, trigger on public.campos_leads from authenticated;
grant select, insert on public.campos_leads to authenticated;
grant update (nome, opcoes, ordem, obrigatorio, apagado_em) on public.campos_leads to authenticated;

-- ---------- 2) valores de cada lead ----------
alter table public.clientes
  add column if not exists campos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(campos) = 'object' and pg_column_size(campos) <= 8000);

-- a tabela usa permissões por coluna (migração 18)
grant select (campos), insert (campos), update (campos) on public.clientes to authenticated;

-- filtro "campo = opção" (campos @> '{"<id>": "Porto"}')
create index if not exists clientes_campos_idx on public.clientes using gin (campos jsonb_path_ops);

-- ---------- 3) lista e totais com o filtro dos campos ----------
-- Iguais às da migração 48 (chamam-nas), mais p_campos: o lead tem de ter TODOS os pares pedidos.
-- security invoker: o RLS de sempre aplica-se (o comercial só vê os seus; a Entrada fica de fora).
create or replace function public.leads_filtrados_campos(
  termo         text   default '',
  p_estado      text   default null,
  p_responsavel uuid   default null,
  p_etiquetas   uuid[] default null,
  p_origem      text   default null,
  p_desde       date   default null,
  p_ate         date   default null,
  p_campos      jsonb  default null
)
returns setof public.clientes
language sql
stable
security invoker
set search_path = ''
as $$
  select f.*
  from public.leads_filtrados(termo, p_estado, p_responsavel, p_etiquetas, p_origem, p_desde, p_ate) f
  where p_campos is null or p_campos = '{}'::jsonb or f.campos @> p_campos
$$;

create or replace function public.resumo_leads_campos(
  termo         text   default '',
  p_responsavel uuid   default null,
  p_etiquetas   uuid[] default null,
  p_origem      text   default null,
  p_desde       date   default null,
  p_ate         date   default null,
  p_campos      jsonb  default null
)
returns table (estado text, n bigint, soma numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select f.estado, count(*), coalesce(sum(f.valor_previsto), 0)
  from public.leads_filtrados_campos(termo, null, p_responsavel, p_etiquetas, p_origem, p_desde, p_ate, p_campos) f
  group by f.estado
$$;

revoke execute on function public.leads_filtrados_campos(text, text, uuid, uuid[], text, date, date, jsonb) from public, anon;
grant execute on function public.leads_filtrados_campos(text, text, uuid, uuid[], text, date, date, jsonb) to authenticated;
revoke execute on function public.resumo_leads_campos(text, uuid, uuid[], text, date, date, jsonb) from public, anon;
grant execute on function public.resumo_leads_campos(text, uuid, uuid[], text, date, date, jsonb) to authenticated;

-- ---------- 4) juntar dois leads repetidos ----------
-- p_fica: o lead que fica; p_sai: o que é juntado e apagado.
-- p_escolhas: que valor guardar em cada campo, { "nome": "sai", "email": "fica", ... };
--   o que faltar fica com o valor do lead que fica. Campos: nome, email, telefone, cidade,
--   valor_previsto, estado (leva o motivo de perda), responsavel_id e origem (leva o canal).
-- Tudo o que é do lead que sai passa para o que fica: histórico, tarefas, e-mails, documentos
-- (só as linhas: os ficheiros continuam no mesmo sítio do Storage e abrem-se pelo caminho),
-- propostas, marcações e etiquetas (sem repetir). As respostas do formulário juntam-se
-- (sem repetir) e os campos próprios também (os do lead que fica ganham).
-- No fim, o lead que sai é apagado e o histórico do que fica diz "Juntou-se o lead <nome>".
--
-- Porquê SECURITY DEFINER (e não invoker): o RLS e as permissões de sempre não deixam ninguém
-- mudar o lead de um e-mail, de uma marcação, de um documento, de uma proposta ou de um evento
-- automático do histórico (e ainda bem). Por isso a função faz ela própria as mesmas contas
-- do RLS de clientes antes de mexer em alguma coisa:
--   - os dois leads são da empresa de quem chama e nenhum está na Entrada (sem responsável);
--   - o admin/dono junta quaisquer leads da empresa; o comercial só se os dois forem seus;
--   - a empresa tem de estar ativa (como as policies "empresa ativa").
create or replace function public.juntar_leads(p_fica uuid, p_sai uuid, p_escolhas jsonb default '{}'::jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_eu       uuid := (select auth.uid());
  v_empresa  uuid := privado.minha_empresa();
  v_admin    boolean := privado.sou_admin();
  v_esc      jsonb := coalesce(p_escolhas, '{}'::jsonb);
  f          public.clientes;
  s          public.clientes;
  v_respostas jsonb;
begin
  if v_eu is null or v_empresa is null then
    raise exception 'Sem sessão.' using errcode = '42501';
  end if;
  if not coalesce(privado.minha_empresa_ativa(), false) then
    raise exception 'A conta da empresa não está ativa.' using errcode = '42501';
  end if;
  if p_fica is null or p_sai is null or p_fica = p_sai then
    raise exception 'Escolhe dois leads diferentes.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_esc) <> 'object' then
    raise exception 'Escolhas inválidas.' using errcode = '22023';
  end if;

  -- trancar os dois (sempre pela mesma ordem, para dois pedidos ao mesmo tempo não se encravarem)
  perform 1 from public.clientes c where c.id in (p_fica, p_sai) order by c.id for update;
  select * into f from public.clientes c where c.id = p_fica;
  select * into s from public.clientes c where c.id = p_sai;

  -- as mesmas regras do RLS de clientes ("ver/editar clientes")
  if f.id is null or s.id is null or f.empresa_id <> v_empresa or s.empresa_id <> v_empresa
     or (not v_admin and (f.responsavel_id is distinct from v_eu or s.responsavel_id is distinct from v_eu)) then
    raise exception 'Lead não encontrado.' using errcode = 'P0002';
  end if;
  if f.responsavel_id is null or s.responsavel_id is null then
    raise exception 'Um dos leads ainda está na Entrada: atribui-o primeiro.' using errcode = '22023';
  end if;

  -- respostas do formulário: as do que fica, depois as do que sai, sem repetir
  select case when count(*) = 0 then null else jsonb_agg(x.elem order by x.ord) end
    into v_respostas
  from (
    select distinct on (t.elem) t.elem, t.ord
    from (
      select a.elem, a.ord from jsonb_array_elements(coalesce(f.respostas, '[]'::jsonb)) with ordinality a(elem, ord)
      union all
      select b.elem, b.ord + 100000 from jsonb_array_elements(coalesce(s.respostas, '[]'::jsonb)) with ordinality b(elem, ord)
    ) t
    order by t.elem, t.ord
  ) x;

  -- ---------- passar tudo para o lead que fica ----------
  update public.interacoes set cliente_id = f.id where cliente_id = s.id;
  update public.tarefas    set cliente_id = f.id where cliente_id = s.id;
  update public.documentos set cliente_id = f.id where cliente_id = s.id;
  update public.propostas  set cliente_id = f.id where cliente_id = s.id;
  update public.marcacoes  set cliente_id = f.id where cliente_id = s.id;
  -- o mesmo e-mail recebido pode estar guardado nos dois (mesmo message_id): fica uma cópia só
  update public.emails e set cliente_id = f.id
   where e.cliente_id = s.id
     and (e.message_id is null
          or not exists (select 1 from public.emails e2 where e2.cliente_id = f.id and e2.message_id = e.message_id));
  -- etiquetas: as que o que fica ainda não tem
  insert into public.clientes_etiquetas (cliente_id, etiqueta_id, empresa_id)
  select f.id, ce.etiqueta_id, f.empresa_id
    from public.clientes_etiquetas ce
   where ce.cliente_id = s.id
  on conflict do nothing;

  -- ---------- os valores escolhidos, campo a campo ----------
  -- (as tarefas por fazer seguem o responsável novo e o histórico regista a mudança de fase:
  --  são os triggers de sempre das migrações 21, 28 e 49)
  update public.clientes c set
    nome               = case when v_esc->>'nome' = 'sai' then s.nome else f.nome end,
    email              = case when v_esc->>'email' = 'sai' then s.email else f.email end,
    telefone           = case when v_esc->>'telefone' = 'sai' then s.telefone else f.telefone end,
    cidade             = case when v_esc->>'cidade' = 'sai' then s.cidade else f.cidade end,
    valor_previsto     = case when v_esc->>'valor_previsto' = 'sai' then s.valor_previsto else f.valor_previsto end,
    estado             = case when v_esc->>'estado' = 'sai' then s.estado else f.estado end,
    motivo_perda       = case when v_esc->>'estado' = 'sai' then s.motivo_perda else f.motivo_perda end,
    motivo_perda_texto = case when v_esc->>'estado' = 'sai' then s.motivo_perda_texto else f.motivo_perda_texto end,
    responsavel_id     = case when v_esc->>'responsavel_id' = 'sai' then s.responsavel_id else f.responsavel_id end,
    origem             = case when v_esc->>'origem' = 'sai' then s.origem else f.origem end,
    canal              = case when v_esc->>'origem' = 'sai' then s.canal else f.canal end,
    respostas          = v_respostas,
    campos             = coalesce(s.campos, '{}'::jsonb) || coalesce(f.campos, '{}'::jsonb)
  where c.id = f.id;

  perform privado.registar_evento(f.empresa_id, f.id, 'Juntou-se o lead ' || s.nome);

  -- o que sobrou no lead que sai (e-mails repetidos, as suas etiquetas) vai com ele (cascade)
  delete from public.clientes c where c.id = s.id;

  return f.id;
end;
$$;

revoke execute on function public.juntar_leads(uuid, uuid, jsonb) from public, anon;
grant execute on function public.juntar_leads(uuid, uuid, jsonb) to authenticated;
