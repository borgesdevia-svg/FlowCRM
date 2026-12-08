-- =====================================================================
-- FlowCRM · 53 · Juntar leads: o registo das automações também passa
-- Revisão final da missão m10 (t11). Igual à juntar_leads da migração 51, mais uma linha:
-- antes de apagar o lead que sai, o seu registo em automacoes_log passa para o lead que fica
-- (antes ficava com cliente_id a null). Só "create or replace": nada é apagado.
-- =====================================================================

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

  -- o registo das automações também passa (antes ficava sem lead, pela FK "on delete set null"):
  -- assim o "lead parado" e o seguimento automático contam o que já foi feito ao lead que saiu
  update public.automacoes_log set cliente_id = f.id where cliente_id = s.id;

  perform privado.registar_evento(f.empresa_id, f.id, 'Juntou-se o lead ' || s.nome);

  -- o que sobrou no lead que sai (e-mails repetidos, as suas etiquetas) vai com ele (cascade)
  delete from public.clientes c where c.id = s.id;

  return f.id;
end;
$$;

revoke execute on function public.juntar_leads(uuid, uuid, jsonb) from public, anon;
grant execute on function public.juntar_leads(uuid, uuid, jsonb) to authenticated;
