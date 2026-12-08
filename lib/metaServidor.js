// Peças do servidor partilhadas pelas rotas da Meta (/api/meta/*) e pelas Server Actions.
// Fica fora de lib/acoes/ de propósito: lá, cada função exportada passava a poder ser
// chamada pelo browser.

import { criarClienteAdmin } from "@/lib/supabase/admin";
import { decifrar } from "@/lib/email/cifra";
import { enviarAvisos } from "@/lib/avisosPush";
import { nomeCanal } from "@/lib/canais";
import { criarGraph } from "@/lib/metaGraph";
import { repoSupabase } from "@/lib/metaLeads";
import { redirectUriMeta } from "@/lib/meta";
import { siteParaLinks } from "@/lib/google/calendario";

export function dependenciasMeta() {
  const admin = criarClienteAdmin();
  return { admin, repo: repoSupabase(admin), graph: criarGraph(), decifrar };
}

// aviso push aos admins: lead novo na Entrada (o aviso no ecrã aparece sozinho, AvisoEntrada.js)
export function avisarLeadAnuncio(origem) {
  return async ({ empresaId, clienteId, nome, canal }) => {
    await enviarAvisos({
      empresaId,
      responsavelId: null,
      origem,
      mensagem: () => ({
        titulo: `Lead novo: ${nome}`,
        texto: `Chegou por um anúncio do ${nomeCanal(canal)}. Está na Entrada à espera de ser aceite.`,
        url: clienteId ? "/painel/entrada" : "/painel",
      }),
    });
  };
}

// A ligação a meio desta pessoa (depois do Facebook Login): o token dela, decifrado, ou null
// se não houver ou já tiver passado os 15 minutos.
export async function tokenDaLigacao(admin, perfil) {
  const { data } = await admin
    .from("meta_ligacoes")
    .select("token_cifrado, expira_em, empresa_id")
    .eq("perfil_id", perfil.id)
    .maybeSingle();
  if (!data) return null;
  if (new Date(data.expira_em) < new Date()) {
    await admin.from("meta_ligacoes").delete().eq("perfil_id", perfil.id).lt("expira_em", new Date().toISOString());
    return null;
  }
  if (data.empresa_id !== perfil.empresa_id) return null;
  try {
    return decifrar(data.token_cifrado);
  } catch {
    return null;
  }
}

// As páginas que a pessoa pode escolher (sem os tokens: isto vai para o browser).
// "ligadaAqui": já ligada nesta empresa; "ligadaNoutra": ligada noutra conta do FlowCRM.
export async function paginasPorEscolher(perfil) {
  const { admin, graph } = dependenciasMeta();
  const token = await tokenDaLigacao(admin, perfil);
  if (!token) return null;
  const paginas = await graph.listarPaginas(token);
  if (!paginas.length) return [];
  const { data: ligadas } = await admin.from("meta_paginas").select("page_id, empresa_id").in("page_id", paginas.map((p) => p.id));
  const mapa = new Map((ligadas ?? []).map((l) => [l.page_id, l.empresa_id]));
  return paginas.map((p) => ({
    id: p.id,
    nome: p.nome,
    ligadaAqui: mapa.get(p.id) === perfil.empresa_id,
    ligadaNoutra: mapa.has(p.id) && mapa.get(p.id) !== perfil.empresa_id,
  }));
}

// endereço do site (links dos avisos push) e endereço de volta do Facebook Login: fixos,
// nunca tirados dos cabeçalhos do pedido
export function siteMeta() {
  return siteParaLinks();
}

export function redirectUri() {
  return redirectUriMeta(siteParaLinks());
}
