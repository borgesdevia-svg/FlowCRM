-- =====================================================================
-- FlowCRM · 49 · Motivo de perda
-- Quando um lead passa a Perdido, o site pede o motivo (lista fixa em lib/motivosPerda.js).
--  1) colunas novas em clientes: motivo_perda (chave da lista) e motivo_perda_texto
--     (texto livre e curto, só para «Outro»). Leads perdidos antigos ficam sem motivo
--     e aparecem como «Sem motivo» nos Relatórios.
--  2) se o lead sair de Perdido (ex.: Reabrir), o motivo apaga-se sozinho: só conta
--     enquanto o lead continuar perdido (como na migração 47).
--  3) o evento do histórico passa a levar o motivo: "Passou para Perdido: Preço".
--     Continua a começar por "Passou para ", por isso o Início e a Equipa mostram-no igual.
--  4) relatorio_equipa aceita o texto novo (os números de ganhos e perdidos não mudam).
--  5) relatorio_motivos_perda: quantos leads se perderam por motivo, no período.
-- Só acrescenta: não apaga nem altera dados existentes.
-- =====================================================================

-- ---------- 1) colunas ----------
alter table public.clientes
  add column if not exists motivo_perda text
    check (motivo_perda in ('preco', 'concorrencia', 'sem_resposta', 'sem_orcamento', 'publico_errado', 'outro')),
  add column if not exists motivo_perda_texto text
    check (char_length(motivo_perda_texto) <= 200);

-- a tabela usa permissões por coluna (migração 18)
grant select (motivo_perda, motivo_perda_texto) on public.clientes to authenticated;
grant update (motivo_perda, motivo_perda_texto) on public.clientes to authenticated;

-- ---------- 2) sair de Perdido apaga o motivo ----------
create or replace function privado.limpar_motivo_perda()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado is distinct from 'perdido' then
    new.motivo_perda := null;
    new.motivo_perda_texto := null;
  elsif new.motivo_perda is distinct from 'outro' then
    new.motivo_perda_texto := null; -- o texto livre só faz sentido em «Outro»
  end if;
  return new;
end;
$$;

create or replace trigger limpar_motivo_perda
  before insert or update of estado, motivo_perda, motivo_perda_texto on public.clientes
  for each row execute function privado.limpar_motivo_perda();

-- ---------- 3) histórico: "Passou para Perdido: Preço" ----------
-- os textos têm de ser iguais aos de lib/motivosPerda.js
create or replace function privado.texto_motivo_perda(p_motivo text, p_texto text)
returns text
language sql immutable
set search_path = ''
as $$
  select case p_motivo
    when 'preco' then 'Preço'
    when 'concorrencia' then 'Escolheu a concorrência'
    when 'sem_resposta' then 'Não respondeu'
    when 'sem_orcamento' then 'Sem orçamento / não era o momento'
    when 'publico_errado' then 'Não era o público certo'
    when 'outro' then 'Outro' || coalesce(' (' || nullif(btrim(p_texto), '') || ')', '')
    else null
  end;
$$;

create or replace function privado.evento_mudanca_fase()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.estado is distinct from old.estado then
    perform privado.registar_evento(
      new.empresa_id,
      new.id,
      'Passou para ' || privado.texto_estado(new.estado)
        || case when new.estado = 'perdido'
             then coalesce(': ' || privado.texto_motivo_perda(new.motivo_perda, new.motivo_perda_texto), '')
             else '' end
    );
  end if;
  return new;
end;
$$;

-- ---------- 4) relatorio_equipa: igual à 47, mas aceita "Passou para Perdido: <motivo>" ----------
create or replace function public.relatorio_equipa(p_desde timestamptz)
returns table (
  perfil_id uuid,
  recebidos bigint,
  ganhos bigint,
  perdidos bigint,
  valor_ganho numeric,
  fechos_medidos bigint,
  dias_ate_fechar numeric,
  registos bigint,
  tarefas_feitas bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with
  recebidos as (
    select c.responsavel_id as perfil_id, count(*) as n
    from public.clientes c
    where c.criado_em >= p_desde
    group by c.responsavel_id
  ),
  -- a ÚLTIMA decisão (Ativo ou Perdido) de cada lead dentro do período;
  -- "Passou para Perdido: Preço" conta como "Passou para Perdido"
  decisao as (
    select distinct on (i.cliente_id)
      i.cliente_id,
      case when i.nota = 'Passou para Ativo' then 'Passou para Ativo' else 'Passou para Perdido' end as nota
    from public.interacoes i
    where i.tipo = 'sistema'
      and i.criado_em >= p_desde
      and (i.nota in ('Passou para Ativo', 'Passou para Perdido') or i.nota like 'Passou para Perdido: %')
    order by i.cliente_id, i.criado_em desc
  ),
  primeiro_ativo as (
    select i.cliente_id, min(i.criado_em) as quando
    from public.interacoes i
    where i.tipo = 'sistema' and i.nota = 'Passou para Ativo'
    group by i.cliente_id
  ),
  decisoes as (
    select
      c.responsavel_id as perfil_id,
      count(*) filter (where d.nota = 'Passou para Ativo') as ganhos,
      count(*) filter (where d.nota = 'Passou para Perdido') as perdidos,
      coalesce(sum(c.valor_previsto) filter (where d.nota = 'Passou para Ativo'), 0) as valor_ganho,
      count(*) filter (where d.nota = 'Passou para Ativo' and pa.quando >= p_desde) as fechos_medidos,
      coalesce(
        sum(greatest(0, extract(epoch from (pa.quando - c.criado_em)) / 86400))
          filter (where d.nota = 'Passou para Ativo' and pa.quando >= p_desde),
        0
      ) as dias_ate_fechar
    from decisao d
    join public.clientes c on c.id = d.cliente_id
    left join primeiro_ativo pa on pa.cliente_id = d.cliente_id
    where (d.nota = 'Passou para Ativo' and c.estado = 'ativo')
       or (d.nota = 'Passou para Perdido' and c.estado = 'perdido')
    group by c.responsavel_id
  ),
  atividade as (
    select
      i.autor_id as perfil_id,
      count(*) filter (where i.tipo <> 'sistema') as registos,
      count(*) filter (where i.tipo = 'sistema' and i.nota like 'Concluiu a tarefa: %') as tarefas_feitas
    from public.interacoes i
    where i.criado_em >= p_desde and i.autor_id is not null
    group by i.autor_id
  ),
  pessoas as (
    select r.perfil_id from recebidos r
    union
    select d.perfil_id from decisoes d
    union
    select a.perfil_id from atividade a
  )
  select
    p.perfil_id,
    coalesce(r.n, 0),
    coalesce(d.ganhos, 0),
    coalesce(d.perdidos, 0),
    coalesce(d.valor_ganho, 0),
    coalesce(d.fechos_medidos, 0),
    coalesce(d.dias_ate_fechar, 0),
    coalesce(a.registos, 0),
    coalesce(a.tarefas_feitas, 0)
  from pessoas p
  left join recebidos r on r.perfil_id is not distinct from p.perfil_id
  left join decisoes d on d.perfil_id is not distinct from p.perfil_id
  left join atividade a on a.perfil_id is not distinct from p.perfil_id
$$;

revoke execute on function public.relatorio_equipa(timestamptz) from public, anon;
grant execute on function public.relatorio_equipa(timestamptz) to authenticated;

-- ---------- 5) "Porque se perdem leads" ----------
-- Os mesmos leads que relatorio_equipa conta como perdidos (última decisão do período foi
-- Perdido e o lead continua perdido), agrupados pelo motivo. motivo vazio = «Sem motivo».
-- security invoker: o RLS decide que leads cada pessoa vê.
create or replace function public.relatorio_motivos_perda(p_desde timestamptz)
returns table (motivo text, n bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with decisao as (
    select distinct on (i.cliente_id) i.cliente_id, i.nota
    from public.interacoes i
    where i.tipo = 'sistema'
      and i.criado_em >= p_desde
      and (i.nota in ('Passou para Ativo', 'Passou para Perdido') or i.nota like 'Passou para Perdido: %')
    order by i.cliente_id, i.criado_em desc
  )
  select c.motivo_perda as motivo, count(*) as n
  from decisao d
  join public.clientes c on c.id = d.cliente_id
  where d.nota <> 'Passou para Ativo' and c.estado = 'perdido'
  group by c.motivo_perda
$$;

revoke execute on function public.relatorio_motivos_perda(timestamptz) from public, anon;
grant execute on function public.relatorio_motivos_perda(timestamptz) to authenticated;
