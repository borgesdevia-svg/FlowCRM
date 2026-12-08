// Pedidos à Graph API da Meta (só SERVIDOR). Usado pelo Facebook Login (ligar páginas),
// pelo webhook (ler o lead) e pelo cron (tentar de novo). Nos testes, "fetch" é trocado por
// um falso (testes/meta.test.mjs): nenhum teste fala com a Meta a sério.
// Os tokens vão no cabeçalho Authorization (nunca no endereço) e nunca são escritos nos logs.

import { PERMISSOES, provaSegredo, versaoGraph } from "./meta.js";

const BASE = "https://graph.facebook.com";

// erro da Graph API com o corpo { error: { message, type, code, error_subcode } }
export class ErroGraph extends Error {
  constructor(corpo, estado) {
    super(String(corpo?.error?.message ?? `A Meta respondeu ${estado}.`));
    this.error = { ...(corpo?.error ?? {}), estado };
  }
}

export function criarGraph({ fetch = globalThis.fetch, env = process.env } = {}) {
  const appId = env.META_APP_ID;
  const segredo = env.META_APP_SECRET;

  async function pedido(caminho, { token, params = {}, metodo = "GET" } = {}) {
    const url = new URL(`${BASE}/${versaoGraph()}/${caminho}`);
    const corpo = new URLSearchParams();
    const destino = metodo === "GET" || metodo === "DELETE" ? url.searchParams : corpo;
    for (const [k, v] of Object.entries(params)) destino.set(k, String(v));
    if (token) destino.set("appsecret_proof", provaSegredo(token, segredo));

    const resposta = await fetch(url, {
      method: metodo,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: metodo === "POST" ? corpo : undefined,
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    let json = null;
    try {
      json = await resposta.json();
    } catch {
      json = null;
    }
    if (!resposta.ok || json?.error) throw new ErroGraph(json, resposta.status);
    return json;
  }

  return {
    // endereço do Facebook Login (a pessoa entra no Facebook e dá as permissões)
    enderecoLogin({ redirectUri, state }) {
      const url = new URL(`https://www.facebook.com/${versaoGraph()}/dialog/oauth`);
      url.searchParams.set("client_id", appId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("state", state);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", PERMISSOES.join(","));
      return url.toString();
    },

    // code -> token de utilizador (curto) -> token de longa duração (~60 dias)
    async tokenDoCodigo({ code, redirectUri }) {
      const curto = await pedido("oauth/access_token", {
        params: { client_id: appId, client_secret: segredo, redirect_uri: redirectUri, code },
      });
      const longo = await pedido("oauth/access_token", {
        params: { grant_type: "fb_exchange_token", client_id: appId, client_secret: segredo, fb_exchange_token: curto.access_token },
      });
      return longo.access_token;
    },

    // páginas a que a pessoa tem acesso, com o token de cada uma (de longa duração quando
    // o token da pessoa é de longa duração: não expira com o tempo)
    async listarPaginas(tokenUtilizador) {
      const paginas = [];
      let depois = null;
      for (let volta = 0; volta < 5; volta++) {
        const r = await pedido("me/accounts", {
          token: tokenUtilizador,
          params: { fields: "id,name,access_token,tasks", limit: 100, ...(depois ? { after: depois } : {}) },
        });
        for (const p of r.data ?? []) {
          if (/^[0-9]{1,30}$/.test(String(p.id)) && p.access_token) {
            paginas.push({ id: String(p.id), nome: String(p.name ?? "Página").slice(0, 200), token: p.access_token, tarefas: p.tasks ?? [] });
          }
        }
        depois = r.paging?.next ? r.paging?.cursors?.after : null;
        if (!depois) break;
      }
      return paginas;
    },

    // a app passa a receber os avisos "leadgen" desta página
    async subscrever(pageId, tokenPagina) {
      return pedido(`${pageId}/subscribed_apps`, { token: tokenPagina, metodo: "POST", params: { subscribed_fields: "leadgen" } });
    },

    async anularSubscricao(pageId, tokenPagina) {
      return pedido(`${pageId}/subscribed_apps`, { token: tokenPagina, metodo: "DELETE" });
    },

    // as respostas do lead. Primeiro com os campos extra (plataforma, campanha, anúncio);
    // se a Meta recusar algum (código 100), volta a pedir só o essencial.
    async lerLead(leadgenId, tokenPagina) {
      try {
        return await pedido(leadgenId, {
          token: tokenPagina,
          params: { fields: "id,created_time,field_data,form_id,platform,is_organic,ad_name,campaign_name" },
        });
      } catch (e) {
        if (e?.error?.code !== 100) throw e;
        return pedido(leadgenId, { token: tokenPagina, params: { fields: "id,created_time,field_data,form_id" } });
      }
    },
  };
}
