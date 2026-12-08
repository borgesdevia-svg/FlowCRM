-- =====================================================================
-- FlowCRM · 52 · Seguimento automático: sem repetidos (reparos da revisão da migração 50)
--   1) seguimento_candidatos() já não devolve os leads tratados (com uma tarefa de seguimento
--      aberta, ou com um seguimento automático há menos de X dias): não gastam os 500 lugares.
--      O servidor volta a confirmar (lib/seguimento.js, precisaSeguimento).
--   2) Uma só tarefa "Fazer seguimento" aberta por lead (índice único parcial). Se duas voltas
--      do cron se cruzarem, o segundo insert falha (23505) e o servidor salta o lead, ANTES de
--      enviar o e-mail: nunca saem duas tarefas nem dois e-mails.
--      Porquê o índice e não pg_try_advisory_lock: pela API (PostgREST) cada RPC é uma
--      transação numa ligação do pool; um bloqueio de sessão ficava preso nessa ligação (e o
--      desbloqueio podia ir para outra), e um de transação acaba logo no fim da RPC. O índice
--      protege sempre, venha o insert de onde vier.
--      Confirmado antes de criar: não há nenhuma tarefa "Fazer seguimento" aberta (0 linhas).
-- Só aditiva: create or replace e um índice novo.
-- =====================================================================

create unique index if not exists tarefas_um_seguimento_aberto
  on public.tarefas (cliente_id)
  where not concluida and titulo = 'Fazer seguimento';

create or replace function public.seguimento_candidatos(p_limite int default 500)
returns table (
  cliente_id uuid,
  empresa_id uuid,
  nome text,
  email text,
  estado text,
  responsavel_id uuid,
  ultimo_contacto timestamptz,
  tem_tarefa_aberta boolean,
  ultimo_seguimento timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.empresa_id, c.nome, c.email, c.estado, c.responsavel_id, u.ultimo,
         false, -- os que têm tarefa aberta já ficaram de fora (abaixo)
         s.ultimo_seguimento
  from public.clientes c
  join public.automacoes a on a.empresa_id = c.empresa_id and a.seguimento_ligado
  join public.empresas e on e.id = c.empresa_id and (e.teste_ate is null or e.teste_ate > now())
  cross join lateral (
    select greatest(
      c.criado_em,
      (select max(i.criado_em) from public.interacoes i where i.cliente_id = c.id),
      (select max(m.enviado_em) from public.emails m where m.cliente_id = c.id),
      (select max(t.concluida_em) from public.tarefas t where t.cliente_id = c.id)
    ) as ultimo
  ) u
  cross join lateral (
    select max(l.criado_em) as ultimo_seguimento
    from public.automacoes_log l
    where l.cliente_id = c.id and l.tipo = 'seguimento'
  ) s
  where c.estado in ('novo', 'negociacao')
    and c.responsavel_id is not null
    and u.ultimo <= now() - make_interval(days => a.seguimento_dias)
    -- sem tarefa de seguimento aberta (a do "lead parado" também conta)
    and not exists (
      select 1 from public.tarefas t
      where t.cliente_id = c.id and not t.concluida
        and (t.titulo = 'Fazer seguimento' or t.titulo like 'Retomar contacto com %'))
    -- no máximo um seguimento automático por período
    and (s.ultimo_seguimento is null or s.ultimo_seguimento <= now() - make_interval(days => a.seguimento_dias))
  order by u.ultimo
  limit least(greatest(coalesce(p_limite, 500), 1), 1000);
$$;

revoke execute on function public.seguimento_candidatos(int) from public, anon, authenticated;
grant execute on function public.seguimento_candidatos(int) to service_role;
