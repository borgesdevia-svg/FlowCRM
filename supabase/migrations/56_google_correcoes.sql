-- =====================================================================
-- FlowCRM · 56 · Google Calendar: correções da revisão (só "create or replace function").
--   · marcacao_google_pendente: só marca como pendente se a reunião ainda não acabou
--     (new.fim > now()) ou se o estado mudou (ex.: cancelar). Mexer numa reunião antiga não
--     volta a pô-la na fila.
--   · marcacao_google_apagada: ao apagar uma marcação, apaga as falhas de "sincronizar" dela
--     (já não há nada a sincronizar) e só põe o evento na fila para apagar se a reunião ainda
--     não acabou (os eventos passados ficam no calendário, como registo).
-- Os gatilhos (migração 54) continuam os mesmos: só mudam as funções.
-- =====================================================================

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
    if (new.fim > now() or (tg_op = 'UPDATE' and new.estado is distinct from old.estado))
       and (new.google_evento_id is not null or privado.empresa_tem_google(new.empresa_id)) then
      new.google_pendente := true;
    end if;
  end if;
  return new;
end;
$$;

create or replace function privado.marcacao_google_apagada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.google_falhas f
   where f.marcacao_id = old.id
     and f.acao = 'sincronizar';
  if old.google_evento_id is not null and old.google_perfil_id is not null and old.fim > now() then
    insert into public.google_falhas (empresa_id, perfil_id, marcacao_id, evento_id, acao)
    values (old.empresa_id, old.google_perfil_id, old.id, old.google_evento_id, 'apagar');
  end if;
  return old;
end;
$$;

revoke all on function privado.marcacao_google_pendente() from public, anon, authenticated;
revoke all on function privado.marcacao_google_apagada() from public, anon, authenticated;
