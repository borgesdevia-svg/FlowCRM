"use server";
// Ações em massa da lista de leads: mudar fase, mudar responsável, pôr/tirar etiqueta e apagar.
// Usam o cliente Supabase NORMAL (com a sessão), por isso o RLS aplica-se: o comercial só mexe
// nos leads que vê, mesmo que alguém mande ids de outros. Os efeitos são os mesmos da ação
// individual, porque vêm da base de dados: o histórico ("Passou para…", migração 21), a tarefa
// "Contactar" ao atribuir (migração 16), as tarefas que seguem o lead (migração 28) e a data de
// atribuição (migração 45) são triggers que correm em cada lead alterado.
// Cada ação devolve { n } (quantos leads mudaram) ou { erro }.

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { eUuid } from "@/lib/validacao";
import { ESTADOS } from "@/lib/estados";
import { lerIds } from "@/lib/filtrosLeads";
import { marcarPerdidos } from "@/lib/acoes/clientes";

const ERRO = "Não foi possível concluir. Recarrega a página e tenta outra vez.";

// Todas as fases. "Perdido" exige o motivo de perda: passa por marcarPerdidos (lib/acoes/clientes.js),
// que o valida e grava junto com a fase. Na lista, a JanelaMotivoPerda chama-a diretamente.
const FASES_MASSA = ESTADOS.map((e) => e.chave);

function atualizarPaginas() {
  revalidatePath("/painel/clientes");
  revalidatePath("/painel/pipeline");
  revalidatePath("/painel");
}

// Ids que vêm do browser -> só UUIDs (até 500). null se não vier nenhum válido.
function idsValidos(ids) {
  if (!Array.isArray(ids)) return null;
  const lista = lerIds(ids);
  return lista.length ? lista : null;
}

// ---------- mudar fase ----------
export async function mudarFaseLeads(ids, estado, motivo, texto = "") {
  const lista = idsValidos(ids);
  if (!lista || !FASES_MASSA.includes(estado)) return { erro: ERRO };
  if (estado === "perdido") {
    // nunca sem motivo: marcarPerdidos recusa se faltar ou for inválido
    const r = await marcarPerdidos(lista, motivo, texto);
    return r?.erro ? { erro: r.erro } : { n: r?.alterados ?? 0 };
  }
  const { supabase } = await obterSessao();

  // .neq: só os que estão noutra fase (como na ação individual). .select diz quais mudaram.
  const { data, error } = await supabase
    .from("clientes")
    .update({ estado })
    .in("id", lista)
    .not("responsavel_id", "is", null) // os da Entrada (sem responsável) ficam de fora
    .neq("estado", estado)
    .select("id");
  if (error) return { erro: ERRO };

  atualizarPaginas();
  return { n: data.length };
}

// ---------- mudar responsável (só admin) ----------
export async function mudarResponsavelLeads(ids, perfilId) {
  const lista = idsValidos(ids);
  if (!lista || !eUuid(perfilId)) return { erro: ERRO };
  const { supabase, perfil, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: "Só um administrador pode mudar o responsável." };

  // a pessoa tem de ser da mesma empresa (o RLS de perfis só mostra os colegas)
  const { data: pessoa } = await supabase
    .from("perfis")
    .select("id")
    .eq("id", perfilId)
    .eq("empresa_id", perfil.empresa_id)
    .maybeSingle();
  if (!pessoa) return { erro: ERRO };

  const { data, error } = await supabase
    .from("clientes")
    .update({ responsavel_id: pessoa.id })
    .in("id", lista)
    .neq("responsavel_id", pessoa.id)
    .select("id");
  if (error) return { erro: ERRO };

  atualizarPaginas();
  revalidatePath("/painel/tarefas");
  return { n: data.length };
}

// ---------- pôr ou tirar uma etiqueta ----------
export async function etiquetarLeads(ids, etiquetaId, juntar) {
  const lista = idsValidos(ids);
  if (!lista || !eUuid(etiquetaId)) return { erro: ERRO };
  const { supabase, perfil } = await obterSessao();

  // a etiqueta tem de existir na empresa (RLS) …
  const { data: etiqueta } = await supabase.from("etiquetas").select("id").eq("id", etiquetaId).maybeSingle();
  if (!etiqueta) return { erro: "Essa etiqueta já não existe." };

  // … e só contam os leads que a pessoa vê (RLS de clientes)
  const { data: visiveis, error: erroVer } = await supabase
    .from("clientes")
    .select("id")
    .in("id", lista)
    .not("responsavel_id", "is", null); // os da Entrada (sem responsável) ficam de fora
  if (erroVer) return { erro: ERRO };
  const permitidos = visiveis.map((c) => c.id);
  if (permitidos.length === 0) return { n: 0 };

  let resultado;
  if (juntar) {
    // ignoreDuplicates: os leads que já a tinham ficam como estavam
    resultado = await supabase
      .from("clientes_etiquetas")
      .upsert(
        permitidos.map((id) => ({ cliente_id: id, etiqueta_id: etiqueta.id, empresa_id: perfil.empresa_id })),
        { onConflict: "cliente_id,etiqueta_id", ignoreDuplicates: true }
      )
      .select("cliente_id");
  } else {
    resultado = await supabase
      .from("clientes_etiquetas")
      .delete()
      .eq("etiqueta_id", etiqueta.id)
      .in("cliente_id", permitidos)
      .select("cliente_id");
  }
  if (resultado.error) return { erro: ERRO };

  revalidatePath("/painel/clientes");
  return { n: resultado.data.length };
}

// ---------- apagar ----------
export async function apagarLeads(ids) {
  const lista = idsValidos(ids);
  if (!lista) return { erro: ERRO };
  const { supabase } = await obterSessao();

  // ficheiros dos Documentos: as linhas vão com o lead (cascade), os ficheiros no Storage não
  // (igual a apagarCliente, em lib/acoes/clientes.js)
  const { data: documentos } = await supabase
    .from("documentos")
    .select("caminho, cliente_id")
    .in("cliente_id", lista)
    .limit(100000);

  const { data: apagados, error } = await supabase
    .from("clientes")
    .delete()
    .in("id", lista)
    .not("responsavel_id", "is", null) // os da Entrada (sem responsável) ficam de fora
    .select("id");
  if (error) return { erro: ERRO };

  const foram = new Set(apagados.map((c) => c.id));
  const caminhos = (documentos ?? []).filter((d) => foram.has(d.cliente_id)).map((d) => d.caminho);
  if (caminhos.length) {
    const { error: erroFicheiros } = await criarClienteAdmin().storage.from("documentos").remove(caminhos);
    if (erroFicheiros) console.error("Apagar leads: os ficheiros dos documentos ficaram no Storage", erroFicheiros);
  }

  atualizarPaginas();
  revalidatePath("/painel/tarefas");
  return { n: apagados.length };
}
