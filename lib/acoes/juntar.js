"use server";
// Juntar dois leads repetidos (migração 51, função juntar_leads).
//  - lerParaJuntar: os dados dos dois leads, para a janela os mostrar lado a lado
//  - juntarLeads: junta-os de vez (não dá para desfazer)
// Usam o cliente Supabase com a sessão: lerParaJuntar passa pelo RLS (o comercial só vê os seus);
// juntar_leads volta a confirmar tudo na base de dados (mesma empresa, nenhum na Entrada,
// o comercial só junta os seus), numa única transação.

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { eUuid } from "@/lib/validacao";
import { limparEscolhas } from "@/lib/juntarLeads";

const ERRO = "Não foi possível juntar os leads. Recarrega a página e tenta outra vez.";
const NAO_ENCONTRADOS = "Não encontrámos os dois leads. Confirma que tens acesso a ambos.";
const NA_ENTRADA = "Um dos leads ainda está na Entrada: atribui-o primeiro.";

const COLUNAS =
  "id, nome, email, telefone, cidade, valor_previsto, estado, motivo_perda, motivo_perda_texto, responsavel_id, origem, canal, criado_em, perfis(nome)";

// quantos registos de cada coisa tem um lead (para a janela dizer o que passa para o outro)
async function contagens(supabase, id) {
  const contar = (tabela) =>
    supabase.from(tabela).select("cliente_id", { count: "exact", head: true }).eq("cliente_id", id);
  const [interacoes, tarefas, emails, documentos, propostas, marcacoes] = await Promise.all([
    contar("interacoes"),
    contar("tarefas"),
    contar("emails"),
    contar("documentos"),
    contar("propostas"),
    contar("marcacoes"),
  ]);
  return {
    interacoes: interacoes.count ?? 0,
    tarefas: tarefas.count ?? 0,
    emails: emails.count ?? 0,
    documentos: documentos.count ?? 0,
    propostas: propostas.count ?? 0,
    marcacoes: marcacoes.count ?? 0,
  };
}

export async function lerParaJuntar(idA, idB) {
  if (!eUuid(idA) || !eUuid(idB) || idA === idB) return { erro: ERRO };
  const { supabase } = await obterSessao();

  const { data, error } = await supabase.from("clientes").select(COLUNAS).in("id", [idA, idB]);
  if (error) return { erro: ERRO };
  const a = data?.find((c) => c.id === idA);
  const b = data?.find((c) => c.id === idB);
  if (!a || !b) return { erro: NAO_ENCONTRADOS };
  if (!a.responsavel_id || !b.responsavel_id) return { erro: NA_ENTRADA };

  const [contaA, contaB, etiquetasRes] = await Promise.all([
    contagens(supabase, idA),
    contagens(supabase, idB),
    supabase.from("clientes_etiquetas").select("cliente_id, etiqueta_id").in("cliente_id", [idA, idB]),
  ]);
  const etiquetasDe = (id) => (etiquetasRes.data ?? []).filter((e) => e.cliente_id === id).map((e) => e.etiqueta_id);
  const arrumar = ({ perfis, ...c }, contagem) => ({
    ...c,
    responsavel: perfis?.nome ?? null,
    contagem,
    etiquetas: etiquetasDe(c.id),
  });
  return { leads: [arrumar(a, contaA), arrumar(b, contaB)] };
}

// fica: o lead que fica; sai: o que é juntado e apagado; escolhas: { nome: "fica" | "sai", ... }
export async function juntarLeads(fica, sai, escolhas) {
  if (!eUuid(fica) || !eUuid(sai) || fica === sai) return { erro: ERRO };
  const { supabase } = await obterSessao();

  const { error } = await supabase.rpc("juntar_leads", {
    p_fica: fica,
    p_sai: sai,
    p_escolhas: limparEscolhas(escolhas),
  });
  if (error) {
    if (error.code === "P0002") return { erro: NAO_ENCONTRADOS };
    if (error.code === "22023" && /Entrada/.test(error.message)) return { erro: NA_ENTRADA };
    if (error.code === "42501") return { erro: "Não tens permissão para juntar estes leads." };
    console.error("Juntar leads", error);
    return { erro: ERRO };
  }

  revalidatePath("/painel/clientes");
  revalidatePath(`/painel/clientes/${fica}`);
  revalidatePath(`/painel/clientes/${sai}`);
  revalidatePath("/painel/pipeline");
  revalidatePath("/painel");
  return { ok: true, id: fica };
}
