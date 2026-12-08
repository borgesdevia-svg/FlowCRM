"use server";
// Vistas da lista de leads (migração 48): uma combinação de filtros guardada com um nome,
// para voltar a ela num clique. Cada pessoa tem as suas, até 20.
// Devolvem { ok, vista? } ou { erro }.

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { eUuid } from "@/lib/validacao";
import { filtrosParaGuardar, lerFiltros, limparNomeVista, MAX_NOME_VISTA, MAX_VISTAS } from "@/lib/filtrosLeads";

const ERRO = "Não foi possível guardar a vista. Tenta outra vez.";

// "parametros": o texto do URL da lista (ex.: "estado=novo&et=…"); só os filtros válidos ficam.
// Se já houver uma vista com o mesmo nome, é substituída.
export async function guardarVista(nomeEscrito, parametros) {
  const nome = limparNomeVista(nomeEscrito);
  if (!nome) return { erro: `Escreve um nome até ${MAX_NOME_VISTA} letras.` };
  if (typeof parametros !== "string" || parametros.length > 3000) return { erro: ERRO };

  const { supabase, perfil, eAdmin } = await obterSessao();
  const filtros = filtrosParaGuardar(lerFiltros(new URLSearchParams(parametros), { eAdmin }));

  const { data: minhas } = await supabase.from("vistas_leads").select("id, nome").eq("perfil_id", perfil.id);
  const mesma = (minhas ?? []).find((v) => v.nome.toLowerCase() === nome.toLowerCase());

  let resposta;
  if (mesma) {
    resposta = await supabase
      .from("vistas_leads")
      .update({ nome, filtros })
      .eq("id", mesma.id)
      .select("id, nome, filtros")
      .single();
  } else {
    if ((minhas ?? []).length >= MAX_VISTAS) {
      return { erro: `Já tens ${MAX_VISTAS} vistas. Apaga uma antes de guardar outra.` };
    }
    resposta = await supabase
      .from("vistas_leads")
      .insert({ empresa_id: perfil.empresa_id, perfil_id: perfil.id, nome, filtros })
      .select("id, nome, filtros")
      .single();
  }
  if (resposta.error) return { erro: ERRO };

  revalidatePath("/painel/clientes");
  return { ok: true, vista: resposta.data };
}

export async function apagarVista(id) {
  if (!eUuid(id)) return { erro: ERRO };
  const { supabase, perfil } = await obterSessao();
  const { error } = await supabase.from("vistas_leads").delete().eq("id", id).eq("perfil_id", perfil.id);
  if (error) return { erro: "Não foi possível apagar a vista." };
  revalidatePath("/painel/clientes");
  return { ok: true };
}
