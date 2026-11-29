-- =====================================================================
-- FlowCRM · 46 · Limpar ficheiros esquecidos no Storage (bucket "documentos")
-- Um documento carrega-se em 3 passos (lib/acoes/documentos.js): o browser envia o ficheiro
-- para o Storage e só depois o servidor cria a linha em public.documentos. Se a pessoa fechar
-- a página a meio, o ficheiro fica no Storage sem linha: ocupa espaço e ninguém o vê.
-- Aqui:
--   · documentos_esquecidos(): devolve esses ficheiros (com mais de 1 dia, para nunca apanhar
--     um carregamento que ainda está a decorrer). Só o servidor a pode chamar.
--   · job pg_cron "limpar-documentos": todos os dias às 04:15 (UTC) chama
--     POST /api/documentos/limpar, que os apaga pela API do Storage (o Supabase não deixa
--     apagar diretamente em storage.objects). Usa o mesmo segredo do Vault da migração 42.
-- =====================================================================

create or replace function public.documentos_esquecidos(p_limite int default 500)
returns table (caminho text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'documentos'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.documentos d where d.caminho = o.name)
  order by o.created_at
  limit least(greatest(coalesce(p_limite, 500), 1), 1000);
$$;

-- só o servidor (chave secreta) chama esta função
revoke execute on function public.documentos_esquecidos(int) from public, anon, authenticated;
grant execute on function public.documentos_esquecidos(int) to service_role;

-- (re)cria o job: se já existir com o mesmo nome, é substituído
select cron.unschedule(jobid) from cron.job where jobname = 'limpar-documentos';
select cron.schedule(
  'limpar-documentos',
  '15 4 * * *',
  $$
  select net.http_post(
    url := 'https://flow-crm-blush-psi.vercel.app/api/documentos/limpar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_emails_segredo')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);
