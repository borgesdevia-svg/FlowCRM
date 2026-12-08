-- =====================================================================
-- FlowCRM · 50 · Seguimento automático (nos dois planos, Essencial e Pro)
--   1) Lembrete da marcação: na véspera (~24 h antes) o cliente recebe um e-mail, pela conta
--      ligada do responsável do lead (ou do dono / de um administrador). Sem conta ligada,
--      fica uma tarefa "Lembrar <nome> da marcação de amanhã". Um lembrete por marcação, no
--      máximo: marcacoes.lembrete_em.
--   2) Seguimento sem resposta: lead Novo ou Em negociação, com responsável, sem contacto há X
--      dias -> tarefa "Fazer seguimento" (uma vez por período, sem duplicar) e, se o admin
--      escolher, um e-mail a partir de um modelo, pela conta do responsável.
-- Quem faz o trabalho é a app (precisa de enviar e-mails por SMTP): o job pg_cron
-- "automacoes-seguimento" chama POST /api/automacoes/correr de hora a hora, com o mesmo
-- segredo do Vault das migrações 42 e 46 ("cron_emails_segredo").
-- O automatismo "lead parado" (migração 16) continua igual (Pro, só tarefa, às 8h): o
-- seguimento não cria a sua tarefa se já houver uma "Retomar contacto" aberta, e vice-versa
-- (o "lead parado" já salta leads com tarefas por fazer).
-- Só aditiva: colunas, índice, função, grants e um job novo.
-- =====================================================================

-- ---------- configuração (página Automações; desligadas por omissão) ----------
alter table public.automacoes
  add column if not exists lembrete_ligado      boolean not null default false,
  add column if not exists seguimento_ligado    boolean not null default false,
  add column if not exists seguimento_dias      integer not null default 3 check (seguimento_dias between 1 and 30),
  add column if not exists seguimento_email     boolean not null default false,
  add column if not exists seguimento_modelo_id uuid references public.email_modelos (id) on delete set null;

-- o admin muda estes interruptores como os outros (migração 16: grant por coluna)
grant update (lembrete_ligado, seguimento_ligado, seguimento_dias, seguimento_email, seguimento_modelo_id)
  on public.automacoes to authenticated;

-- ---------- lembrete: quando saiu (vazio = ainda não) ----------
alter table public.marcacoes
  add column if not exists lembrete_em timestamptz;

create index if not exists marcacoes_lembrete_pendente
  on public.marcacoes (inicio)
  where estado = 'marcada' and lembrete_em is null;

-- ---------- registo: dois tipos novos ----------
-- (a regra só fica mais larga: nenhuma linha existente muda; NOT VALID + VALIDATE para
--  não trancar a tabela enquanto confirma as linhas antigas)
alter table public.automacoes_log drop constraint if exists automacoes_log_tipo_check;
alter table public.automacoes_log
  add constraint automacoes_log_tipo_check
  check (tipo in ('boas_vindas', 'tarefa_novo_cliente', 'distribuir', 'cliente_parado', 'lembrete_marcacao', 'seguimento'))
  not valid;
alter table public.automacoes_log validate constraint automacoes_log_tipo_check;

create index if not exists automacoes_log_cliente_tipo on public.automacoes_log (cliente_id, tipo, criado_em desc);

-- ---------- seguimento: leads candidatos ----------
-- Devolve os leads das empresas com o seguimento ligado que estão sem contacto há pelo menos
-- "seguimento_dias" dias. "Contacto" = o mais recente de: lead criado, qualquer entrada no
-- histórico (notas, chamadas, e-mails, mudanças de fase...), e-mail enviado ou recebido,
-- tarefa concluída. A decisão final (lib/seguimento.js, precisaSeguimento) volta a confirmar
-- tudo e trata do "uma vez por período" com ultimo_seguimento.
-- Só o servidor (chave secreta) a chama.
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
         exists (
           select 1 from public.tarefas t
           where t.cliente_id = c.id and not t.concluida
             and (t.titulo = 'Fazer seguimento' or t.titulo like 'Retomar contacto com %')),
         (select max(l.criado_em) from public.automacoes_log l where l.cliente_id = c.id and l.tipo = 'seguimento')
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
  where c.estado in ('novo', 'negociacao')
    and c.responsavel_id is not null
    and u.ultimo <= now() - make_interval(days => a.seguimento_dias)
  order by u.ultimo
  limit least(greatest(coalesce(p_limite, 500), 1), 1000);
$$;

revoke execute on function public.seguimento_candidatos(int) from public, anon, authenticated;
grant execute on function public.seguimento_candidatos(int) to service_role;

-- ---------- job pg_cron: de hora a hora (aos 2 minutos) ----------
-- (re)cria o job: se já existir com o mesmo nome, é substituído
select cron.unschedule(jobid) from cron.job where jobname = 'automacoes-seguimento';
select cron.schedule(
  'automacoes-seguimento',
  '2 * * * *',
  $$
  select net.http_post(
    url := 'https://flow-crm-blush-psi.vercel.app/api/automacoes/correr',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_emails_segredo')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);
