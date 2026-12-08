// Tratar os leads avisados pela Meta (só SERVIDOR): usado pelo webhook (/api/meta/webhook)
// e pelo cron que tenta de novo (/api/meta/tentar, de hora a hora).
// Para cada leadgen_id: lê o token cifrado da página, pede o lead à Graph API e cria o lead
// na Entrada da empresa dona da página (função meta_criar_lead da migração 55, que nunca cria
// dois leads para o mesmo leadgen_id). Se falhar, fica registado para tentar mais tarde.
//
// A base de dados entra por um "repo" (repoSupabase abaixo; nos testes, um falso em memória).

import { MAX_TENTATIVAS, erroDeToken, mapearLead, proximaTentativa, textoErroGraph } from "./meta.js";

export const ERRO_TOKEN_PAGINA = "A ligação a esta página deixou de valer. Desliga-a e volta a ligá-la.";

// Regista os leads avisados (os repetidos são ignorados). Os de páginas que não estão ligadas
// a nenhuma empresa nem se registam. Devolve os que eram novos.
export async function registarLeadgens(repo, leadgens) {
  if (!leadgens.length) return [];
  const ligadas = await repo.paginasLigadas([...new Set(leadgens.map((l) => l.pageId))]);
  const daqui = leadgens.filter((l) => ligadas.has(l.pageId));
  if (!daqui.length) return [];
  return repo.registar(daqui);
}

// Trata um leadgen. Devolve { estado: "feito" | "falhou" | "desistiu", clienteId?, empresaId?, nome?, canal? }.
export async function tratarLeadgen({ leadgenId, pageId, tentativas = 0 }, { repo, graph, decifrar }) {
  const pagina = await repo.lerPagina(pageId);
  if (!pagina) {
    await repo.marcarFalha(leadgenId, { estado: "desistiu", tentativas: tentativas + 1, erro: "Esta página não está ligada ao CRM.", proxima: new Date() });
    return { estado: "desistiu" };
  }
  try {
    const token = decifrar(pagina.token_cifrado);
    const lead = await graph.lerLead(leadgenId, token);
    const dados = mapearLead(lead);
    const clienteId = await repo.criarLead(leadgenId, dados);
    return { estado: "feito", clienteId, empresaId: pagina.empresa_id, nome: dados.nome, canal: dados.canal };
  } catch (e) {
    const n = tentativas + 1;
    const estado = n >= MAX_TENTATIVAS ? "desistiu" : "falhou";
    await repo.marcarFalha(leadgenId, { estado, tentativas: n, erro: textoErroGraph(e), proxima: proximaTentativa(n), empresaId: pagina.empresa_id });
    if (erroDeToken(e)) await repo.marcarErroPagina(pageId, ERRO_TOKEN_PAGINA);
    return { estado };
  }
}

// Trata uma lista, um de cada vez (poucos por aviso; a Graph API tem limites por página).
// "aoCriar(resultado)" corre para cada lead criado (avisos push). Pára antes de "ate" (ms).
export async function tratarLista(lista, deps, { aoCriar, ate = Infinity } = {}) {
  const resumo = { feitos: 0, falhados: 0, desistidos: 0 };
  for (const item of lista) {
    if (Date.now() > ate) break;
    const r = await tratarLeadgen(item, deps);
    if (r.estado === "feito") {
      resumo.feitos++;
      if (aoCriar) await aoCriar(r);
    } else if (r.estado === "falhou") resumo.falhados++;
    else resumo.desistidos++;
  }
  return resumo;
}

// ---------- a base de dados (chave secreta: cada consulta filtra pela página / leadgen) ----------
export function repoSupabase(admin) {
  return {
    async registar(leadgens) {
      const { data, error } = await admin
        .from("meta_leadgens")
        .upsert(
          leadgens.map((l) => ({ leadgen_id: l.leadgenId, page_id: l.pageId })),
          { onConflict: "leadgen_id", ignoreDuplicates: true },
        )
        .select("leadgen_id, page_id, tentativas");
      if (error) throw new Error(`meta_leadgens: ${error.message}`);
      return (data ?? []).map((l) => ({ leadgenId: l.leadgen_id, pageId: l.page_id, tentativas: l.tentativas }));
    },

    async paginasLigadas(pageIds) {
      const { data, error } = await admin.from("meta_paginas").select("page_id").in("page_id", pageIds);
      if (error) throw new Error(`meta_paginas: ${error.message}`);
      return new Set((data ?? []).map((p) => p.page_id));
    },

    async lerPagina(pageId) {
      const { data } = await admin.from("meta_paginas").select("empresa_id, token_cifrado").eq("page_id", pageId).maybeSingle();
      return data ?? null;
    },

    async criarLead(leadgenId, dados) {
      const { data, error } = await admin.rpc("meta_criar_lead", {
        p_leadgen_id: leadgenId,
        p_nome: dados.nome,
        p_email: dados.email,
        p_telefone: dados.telefone,
        p_canal: dados.canal,
        p_respostas: dados.respostas,
      });
      if (error) throw new Error(`Não foi possível criar o lead: ${error.message}`);
      return data;
    },

    async marcarFalha(leadgenId, { estado, tentativas, erro, proxima, empresaId = null }) {
      const mudancas = { estado, tentativas, ultimo_erro: String(erro ?? "").slice(0, 300), proxima_tentativa: proxima.toISOString() };
      if (empresaId) mudancas.empresa_id = empresaId; // o admin vê a falha (RLS por empresa)
      const { error } = await admin
        .from("meta_leadgens")
        .update(mudancas)
        .eq("leadgen_id", leadgenId)
        .is("cliente_id", null);
      if (error) console.error("meta_leadgens (falha):", error.message);
    },

    async marcarErroPagina(pageId, erro) {
      await admin.from("meta_paginas").update({ erro, erro_em: new Date().toISOString() }).eq("page_id", pageId);
    },

    // os que estão à espera: falhados cuja hora chegou, e pendentes esquecidos há mais de 10 min
    async porTentar(limite = 50) {
      const agora = new Date().toISOString();
      const esquecidos = new Date(Date.now() - 10 * 60000).toISOString();
      const { data, error } = await admin
        .from("meta_leadgens")
        .select("leadgen_id, page_id, tentativas")
        .or(`and(estado.eq.falhou,proxima_tentativa.lte.${agora}),and(estado.eq.pendente,recebido_em.lte.${esquecidos})`)
        .order("proxima_tentativa", { ascending: true })
        .limit(limite);
      if (error) throw new Error(`meta_leadgens: ${error.message}`);
      return (data ?? []).map((l) => ({ leadgenId: l.leadgen_id, pageId: l.page_id, tentativas: l.tentativas }));
    },
  };
}
