"use server";
// Etiquetas (migração 48): o admin cria, muda e apaga as da empresa;
// toda a gente as põe e tira nos leads que vê (ficha do lead e ações em massa).
// O RLS confirma tudo na base de dados; aqui valida-se antes, com mensagens simples.
// Devolvem { ok, etiqueta? } ou { erro }.

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { eUuid } from "@/lib/validacao";
import { eCorEtiqueta, limparNomeEtiqueta, MAX_ETIQUETAS, MAX_NOME_ETIQUETA } from "@/lib/etiquetas";
import { lerIds } from "@/lib/filtrosLeads";

const ERRO = "Não foi possível guardar. Recarrega a página e tenta outra vez.";
const SO_ADMIN = "Só um administrador pode gerir as etiquetas.";
const NOME_INVALIDO = `Escreve um nome até ${MAX_NOME_ETIQUETA} letras.`;
const REPETIDA = "Já existe uma etiqueta com esse nome.";

function atualizar(clienteId) {
  revalidatePath("/painel/clientes");
  if (clienteId) revalidatePath(`/painel/clientes/${clienteId}`);
}

export async function criarEtiqueta(nomeEscrito, cor) {
  const nome = limparNomeEtiqueta(nomeEscrito);
  if (!nome) return { erro: NOME_INVALIDO };
  if (!eCorEtiqueta(cor)) return { erro: ERRO };
  const { supabase, perfil, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };

  const { count } = await supabase.from("etiquetas").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_ETIQUETAS) return { erro: `A empresa já tem ${MAX_ETIQUETAS} etiquetas. Apaga alguma antes.` };

  const { data, error } = await supabase
    .from("etiquetas")
    .insert({ empresa_id: perfil.empresa_id, nome, cor })
    .select("id, nome, cor")
    .single();
  if (error) return { erro: error.code === "23505" ? REPETIDA : ERRO };

  atualizar();
  return { ok: true, etiqueta: data };
}

export async function editarEtiqueta(id, nomeEscrito, cor) {
  const nome = limparNomeEtiqueta(nomeEscrito);
  if (!nome) return { erro: NOME_INVALIDO };
  if (!eUuid(id) || !eCorEtiqueta(cor)) return { erro: ERRO };
  const { supabase, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };

  const { data, error } = await supabase.from("etiquetas").update({ nome, cor }).eq("id", id).select("id, nome, cor");
  if (error) return { erro: error.code === "23505" ? REPETIDA : ERRO };
  if (data.length === 0) return { erro: ERRO };

  revalidatePath("/painel/clientes", "layout"); // a etiqueta aparece na lista e nas fichas
  return { ok: true, etiqueta: data[0] };
}

export async function apagarEtiqueta(id) {
  if (!eUuid(id)) return { erro: ERRO };
  const { supabase, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };

  // os leads perdem-na sozinhos (on delete cascade em clientes_etiquetas)
  const { data, error } = await supabase.from("etiquetas").delete().eq("id", id).select("id");
  if (error || data.length === 0) return { erro: ERRO };

  revalidatePath("/painel/clientes", "layout");
  return { ok: true };
}

// Ficha do lead: as etiquetas passam a ser exatamente estas.
export async function definirEtiquetasLead(clienteId, etiquetaIds) {
  if (!eUuid(clienteId) || !Array.isArray(etiquetaIds)) return { erro: ERRO };
  const pedidas = lerIds(etiquetaIds, MAX_ETIQUETAS);
  const { supabase, perfil } = await obterSessao();

  // o lead tem de ser visível para a pessoa (RLS de clientes)
  const { data: lead } = await supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
  if (!lead) return { erro: ERRO };

  // só etiquetas que existem na empresa
  const { data: existentes } = pedidas.length
    ? await supabase.from("etiquetas").select("id").in("id", pedidas)
    : { data: [] };
  const novas = new Set((existentes ?? []).map((e) => e.id));

  const { data: atuais, error: erroLer } = await supabase
    .from("clientes_etiquetas")
    .select("etiqueta_id")
    .eq("cliente_id", lead.id);
  if (erroLer) return { erro: ERRO };
  const tinha = new Set(atuais.map((a) => a.etiqueta_id));

  const tirar = [...tinha].filter((id) => !novas.has(id));
  const por = [...novas].filter((id) => !tinha.has(id));

  if (tirar.length) {
    const { error } = await supabase
      .from("clientes_etiquetas")
      .delete()
      .eq("cliente_id", lead.id)
      .in("etiqueta_id", tirar);
    if (error) return { erro: ERRO };
  }
  if (por.length) {
    const { error } = await supabase
      .from("clientes_etiquetas")
      .upsert(
        por.map((id) => ({ cliente_id: lead.id, etiqueta_id: id, empresa_id: perfil.empresa_id })),
        { onConflict: "cliente_id,etiqueta_id", ignoreDuplicates: true }
      );
    if (error) return { erro: ERRO };
  }

  atualizar(lead.id);
  return { ok: true };
}
