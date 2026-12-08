-- =====================================================================
-- FlowCRM · 57 · Leads dos anúncios da Meta: entram na distribuição automática
-- Decisão do maestro (revisão t17): os leads com origem "anuncio" (migração 55) são tratados
-- pela distribuição automática do Pro como os do formulário.
-- Só muda a primeira condição de privado.distribuir_lead (definição atual lida da base de dados):
--   origem = 'formulario'  ->  origem in ('formulario', 'anuncio')
-- (A 56 é da frente do Google Calendar.)
-- =====================================================================

create or replace function privado.distribuir_lead()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_perfil uuid;
begin
  if new.origem not in ('formulario', 'anuncio') or new.responsavel_id is not null then
    return new;
  end if;
  if not privado.tem_pro(new.empresa_id) then
    return new;
  end if;
  if not coalesce((select distribuir_ligada from public.automacoes where empresa_id = new.empresa_id), false) then
    return new;
  end if;

  select perfil_id into v_perfil
  from public.automacoes_distribuicao
  where empresa_id = new.empresa_id
  order by ultimo_lead_em asc nulls first, perfil_id
  limit 1
  for update;

  if v_perfil is null then
    return new;
  end if;

  update public.automacoes_distribuicao
  set ultimo_lead_em = clock_timestamp()
  where empresa_id = new.empresa_id and perfil_id = v_perfil;

  new.responsavel_id := v_perfil;
  return new;
end;
$function$;

revoke all on function privado.distribuir_lead() from public;
