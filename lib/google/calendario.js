// Google Calendar (ponto 4a): OAuth 2.0 (web server) e Calendar API v3, só com fetch.
// Só SERVIDOR. Sem imports do Next nem do Supabase, para se testar com npm test (fetch simulado).
//
// Documentação seguida (dez. 2026):
//  - https://developers.google.com/identity/protocols/oauth2/web-server
//  - https://developers.google.com/workspace/calendar/api/auth (scopes)
//  - events.insert / patch / delete e freebusy.query da Calendar API v3
//
// Scopes pedidos (os mínimos para o que fazemos):
//  - openid + email: só para mostrar o e-mail da conta ligada (vem no id_token);
//  - calendar.events.owned: criar, mudar e apagar eventos nos calendários DA PRÓPRIA pessoa
//    (o principal é dela). Mais estreito do que calendar.events, que abrange todos os calendários
//    a que a pessoa tem acesso;
//  - calendar.freebusy: só as horas ocupadas (sem títulos nem detalhes), para a página pública
//    de marcações esconder as horas em que a pessoa está ocupada. calendar.readonly daria a
//    leitura de todos os eventos, o que não é preciso.
// Nunca pedimos o calendário completo ("calendar") nem convidamos ninguém (sendUpdates=none e
// sem "attendees"), para a Google não enviar e-mails ao cliente.

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const FUSO = "Europe/Lisbon";
export const URL_AUTORIZACAO = "https://accounts.google.com/o/oauth2/v2/auth";
export const URL_TOKEN = "https://oauth2.googleapis.com/token";
export const URL_REVOGAR = "https://oauth2.googleapis.com/revoke";
export const URL_CALENDARIO = "https://www.googleapis.com/calendar/v3";
export const SCOPE_EVENTOS = "https://www.googleapis.com/auth/calendar.events.owned";
export const SCOPE_OCUPADO = "https://www.googleapis.com/auth/calendar.freebusy";
export const SCOPES = ["openid", "email", SCOPE_EVENTOS, SCOPE_OCUPADO];
export const CAMINHO_RETORNO = "/api/google/callback";
export const COOKIE_ESTADO = "flowcrm_google_estado";
const ESTADO_VALIDADE_MS = 10 * 60 * 1000; // o "state" serve durante 10 minutos
const TEMPO_LIMITE_MS = 8000; // cada pedido à Google desiste ao fim de 8 s

// ---------- configuração ----------
// Ligado só quando as duas variáveis existem. Sem elas: o cartão não aparece e nada corre.
export function googleConfigurado(env = process.env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

// endereço do site para os links nos eventos (o cron não tem pedido do browser)
export function siteParaLinks(env = process.env) {
  if (env.NEXT_PUBLIC_SITE_URL) return env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "https://flow-crm-blush-psi.vercel.app";
}

// URL de retorno FIXO (nunca calculado a partir do pedido): GOOGLE_REDIRECT_URI, ou o site
// (siteParaLinks) + /api/google/callback. Tem de estar registado, igual, na Google.
export function urlRetorno(env = process.env) {
  const fixo = String(env.GOOGLE_REDIRECT_URI ?? "").trim();
  return fixo || `${siteParaLinks(env)}${CAMINHO_RETORNO}`;
}

// ---------- "state" assinado (contra CSRF) ----------
// state = base64url({ p: perfil, n: nonce, t: instante }) + "." + HMAC-SHA256.
// O nonce também vai num cookie httpOnly: o callback só aceita se o state estiver bem assinado,
// for recente, for da mesma pessoa com sessão E o nonce for igual ao do cookie deste browser.
const b64url = (buf) => Buffer.from(buf).toString("base64url");

function assinatura(dados, segredo) {
  return createHmac("sha256", `flowcrm-google-state:${segredo}`).update(dados).digest("base64url");
}

export function novoNonce() {
  return randomBytes(16).toString("base64url");
}

export function criarEstado({ perfilId, nonce, segredo, agora = Date.now() }) {
  if (!segredo) throw new Error("Falta o segredo para assinar o state.");
  const dados = b64url(JSON.stringify({ p: perfilId, n: nonce, t: agora }));
  return `${dados}.${assinatura(dados, segredo)}`;
}

// Devolve { ok: true } ou { ok: false, motivo }.
export function verificarEstado({ estado, perfilId, nonce, segredo, agora = Date.now() }) {
  const partes = String(estado ?? "").split(".");
  if (partes.length !== 2 || !segredo) return { ok: false, motivo: "formato" };
  const [dados, sig] = partes;
  const esperada = Buffer.from(assinatura(dados, segredo));
  const recebida = Buffer.from(sig);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return { ok: false, motivo: "assinatura" };
  let conteudo;
  try {
    conteudo = JSON.parse(Buffer.from(dados, "base64url").toString("utf8"));
  } catch {
    return { ok: false, motivo: "formato" };
  }
  if (typeof conteudo?.t !== "number" || agora - conteudo.t > ESTADO_VALIDADE_MS || conteudo.t - agora > 60000) {
    return { ok: false, motivo: "expirado" };
  }
  if (!perfilId || conteudo.p !== perfilId) return { ok: false, motivo: "pessoa" };
  const n1 = Buffer.from(String(conteudo.n ?? ""));
  const n2 = Buffer.from(String(nonce ?? ""));
  if (!nonce || n1.length !== n2.length || !timingSafeEqual(n1, n2)) return { ok: false, motivo: "nonce" };
  return { ok: true };
}

// ---------- OAuth ----------
export function urlAutorizacao({ clientId, redirectUri, estado, email }) {
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline", // para receber o refresh token (o cron trabalha sem a pessoa)
    prompt: "consent", // a Google só devolve o refresh token na 1.ª autorização: assim vem sempre
    include_granted_scopes: "true",
    state: estado,
  });
  if (email) p.set("login_hint", email);
  return `${URL_AUTORIZACAO}?${p}`;
}

// Erro de uma chamada à Google: "tipo" diz o que fazer a seguir.
//  - "autorizacao": o token já não serve (revogado/expirado) -> a pessoa tem de ligar outra vez
//  - "nao_existe": o evento já não existe (404/410)
//  - "conflito": já existe um evento com esse id (409)
//  - "temporario": rede, 429, 5xx... -> tentar mais tarde
export class ErroGoogle extends Error {
  constructor(mensagem, { estado = 0, tipo = "temporario" } = {}) {
    super(mensagem);
    this.name = "ErroGoogle";
    this.estado = estado;
    this.tipo = tipo;
  }
}

function tipoDoEstado(estado, corpo) {
  if (estado === 404 || estado === 410) return "nao_existe";
  if (estado === 409) return "conflito";
  if (estado === 401 || corpo?.error === "invalid_grant") return "autorizacao";
  if (estado === 403) {
    const motivo = corpo?.error?.errors?.[0]?.reason ?? "";
    // limites de uso são temporários; o resto (sem permissão, scope em falta) não
    return /rateLimit|quota|userRateLimitExceeded/i.test(motivo) ? "temporario" : "autorizacao";
  }
  if (estado === 400) return "pedido";
  return "temporario";
}

// fetch com tempo limite; nunca escreve tokens em logs
async function pedir(fetchFn, url, opcoes = {}) {
  let resposta;
  try {
    resposta = await fetchFn(url, { ...opcoes, signal: opcoes.signal ?? AbortSignal.timeout(TEMPO_LIMITE_MS) });
  } catch (e) {
    throw new ErroGoogle(`Sem resposta da Google (${e?.name === "TimeoutError" ? "tempo esgotado" : "rede"}).`);
  }
  const texto = await resposta.text();
  let corpo = null;
  try {
    corpo = texto ? JSON.parse(texto) : null;
  } catch {
    corpo = null;
  }
  if (!resposta.ok) {
    const descricao = corpo?.error_description ?? corpo?.error?.message ?? (typeof corpo?.error === "string" ? corpo.error : "");
    throw new ErroGoogle(`A Google respondeu ${resposta.status}${descricao ? `: ${String(descricao).slice(0, 200)}` : ""}.`, {
      estado: resposta.status,
      tipo: tipoDoEstado(resposta.status, corpo),
    });
  }
  return corpo;
}

const formulario = (dados) => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(dados).toString(),
});

// e-mail da conta, lido do id_token. O id_token vem diretamente do endpoint de token da Google
// por HTTPS, por isso (como diz a documentação do OpenID Connect da Google) não é preciso
// verificar a assinatura aqui.
export function emailDoIdToken(idToken) {
  try {
    const carga = JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8"));
    return carga?.email_verified === false ? null : (carga?.email ?? null);
  } catch {
    return null;
  }
}

// troca o "code" do callback pelos tokens. Confirma que a pessoa deu o scope dos eventos
// (no ecrã da Google pode desmarcar caixas).
export async function trocarCodigo({ code, clientId, clientSecret, redirectUri, fetchFn = fetch }) {
  const corpo = await pedir(
    fetchFn,
    URL_TOKEN,
    formulario({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
  );
  const scopes = String(corpo?.scope ?? "").split(/\s+/).filter(Boolean);
  if (!corpo?.refresh_token) {
    throw new ErroGoogle("A Google não devolveu autorização permanente. Tenta ligar outra vez.", { tipo: "pedido" });
  }
  if (!scopes.includes(SCOPE_EVENTOS)) {
    throw new ErroGoogle("Não deste autorização para gerir os eventos do calendário. Liga outra vez e deixa essa caixa marcada.", {
      tipo: "scope",
    });
  }
  return {
    refreshToken: corpo.refresh_token,
    accessToken: corpo.access_token,
    scopes,
    email: emailDoIdToken(corpo.id_token),
  };
}

// novo access token a partir do refresh token (cada um dura ~1 h; não se guarda)
export async function renovarToken({ refreshToken, clientId, clientSecret, fetchFn = fetch }) {
  const corpo = await pedir(
    fetchFn,
    URL_TOKEN,
    formulario({ refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token" }),
  );
  if (!corpo?.access_token) throw new ErroGoogle("A Google não devolveu o token.", { tipo: "temporario" });
  return corpo.access_token;
}

// revoga o token na Google (ao desligar). Um token que já não vale conta como revogado.
export async function revogarToken({ token, fetchFn = fetch }) {
  try {
    await pedir(fetchFn, URL_REVOGAR, formulario({ token }));
    return true;
  } catch (e) {
    if (e instanceof ErroGoogle && (e.estado === 400 || e.tipo === "autorizacao")) return true;
    throw e;
  }
}

// ---------- eventos ----------
// id do evento a partir do id da marcação: a Google aceita letras a-v e algarismos (base32hex),
// de 5 a 1024 caracteres. Um UUID sem traços cumpre. Assim, tentar outra vez nunca duplica o
// evento: a Google responde 409 e passamos a atualizar o que lá está.
export function idEvento(marcacaoId) {
  const id = `fcrm${String(marcacaoId).toLowerCase().replace(/[^0-9a-f]/g, "")}`;
  // "fcrm": f, c, r, m estão entre a e v
  return id;
}

// "2026-12-02T09:30:00.000Z" -> "2026-12-02T09:30:00" na hora de Portugal (com a mudança da hora)
export function horaLocalLisboa(iso) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSO,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}:${partes.second}`;
}

// O evento que vai para a Google: título, hora de Portugal, link para a ficha e o e-mail do
// cliente na descrição. SEM "attendees": o cliente não é convidado nem recebe e-mails.
export function montarEvento({ marcacao, lead, site }) {
  const nome = String(lead?.nome ?? "Lead").trim() || "Lead";
  const linhas = [
    `Reunião com ${nome} (FlowCRM).`,
    "",
    `Ficha do lead: ${site}/painel/clientes/${lead?.id ?? marcacao.cliente_id}`,
    lead?.email ? `E-mail do cliente: ${lead.email}` : null,
    lead?.telefone ? `Telefone: ${lead.telefone}` : null,
    marcacao.nota ? `\nNota: ${String(marcacao.nota).slice(0, 1000)}` : null,
  ].filter((l) => l !== null);
  return {
    summary: `Reunião: ${nome}`.slice(0, 200),
    description: linhas.join("\n"),
    start: { dateTime: horaLocalLisboa(marcacao.inicio), timeZone: FUSO },
    end: { dateTime: horaLocalLisboa(marcacao.fim), timeZone: FUSO },
    status: "confirmed",
    transparency: "opaque",
    reminders: { useDefault: true },
    source: { title: "FlowCRM", url: `${site}/painel/clientes/${lead?.id ?? marcacao.cliente_id}` },
    extendedProperties: { private: { flowcrm_marcacao: String(marcacao.id) } },
  };
}

const urlEventos = (calendario = "primary") => `${URL_CALENDARIO}/calendars/${encodeURIComponent(calendario)}/events`;
const comToken = (token, extra = {}) => ({ ...extra, headers: { Authorization: `Bearer ${token}`, ...(extra.headers ?? {}) } });
const json = (token, method, corpo) =>
  comToken(token, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

// cria o evento (com o nosso id). Se já existir (409: tentativa anterior que chegou lá, ou
// evento antigo apagado com o mesmo id), atualiza-o e volta a pô-lo "confirmado".
export async function criarEvento({ token, evento, id, fetchFn = fetch }) {
  try {
    const r = await pedir(fetchFn, `${urlEventos()}?sendUpdates=none`, json(token, "POST", { ...evento, id }));
    return r?.id ?? id;
  } catch (e) {
    if (e instanceof ErroGoogle && e.tipo === "conflito") return atualizarEvento({ token, eventoId: id, evento, fetchFn });
    throw e;
  }
}

export async function atualizarEvento({ token, eventoId, evento, fetchFn = fetch }) {
  const r = await pedir(fetchFn, `${urlEventos()}/${encodeURIComponent(eventoId)}?sendUpdates=none`, json(token, "PATCH", evento));
  return r?.id ?? eventoId;
}

// apaga o evento. Se já não existir (404/410), está feito.
export async function apagarEvento({ token, eventoId, fetchFn = fetch }) {
  try {
    await pedir(fetchFn, `${urlEventos()}/${encodeURIComponent(eventoId)}?sendUpdates=none`, comToken(token, { method: "DELETE" }));
  } catch (e) {
    if (e instanceof ErroGoogle && e.tipo === "nao_existe") return true;
    throw e;
  }
  return true;
}

// horas ocupadas no calendário principal entre dois instantes: [{ inicio, fim }] (ISO)
export async function horasOcupadas({ token, de, ate, fetchFn = fetch, signal }) {
  const corpo = await pedir(fetchFn, `${URL_CALENDARIO}/freeBusy`, {
    ...json(token, "POST", { timeMin: new Date(de).toISOString(), timeMax: new Date(ate).toISOString(), items: [{ id: "primary" }] }),
    ...(signal ? { signal } : {}),
  });
  const cal = corpo?.calendars?.primary;
  if (!cal || cal.errors?.length) throw new ErroGoogle("A Google não deu as horas ocupadas.", { tipo: "temporario" });
  return (cal.busy ?? []).map((b) => ({ inicio: new Date(b.start).toISOString(), fim: new Date(b.end).toISOString() }));
}

// ---------- o que fazer a uma marcação ----------
// Compara o que está na Google (google_perfil_id, google_evento_id, google_inicio/fim) com o que
// devia estar e devolve a lista de passos. Função pura (testada).
//  - alvo: a pessoa cujo calendário deve ter o evento (o responsável do lead com o Google ligado)
//    ou null (marcação cancelada, já passou, lead sem responsável ou sem Google).
export function planoMarcacao({ marcacao, alvo, agora = Date.now() }) {
  const passos = [];
  const atual = marcacao.google_evento_id && marcacao.google_perfil_id ? marcacao.google_perfil_id : null;
  // reunião que já passou (e não foi cancelada): não se mexe, nunca se apagam eventos passados
  if (marcacao.estado === "marcada" && new Date(marcacao.fim).getTime() <= agora) {
    return [{ acao: "nada", perfilId: atual, eventoId: marcacao.google_evento_id ?? null }];
  }
  const destino = marcacao.estado === "marcada" ? alvo : null;
  if (atual && atual !== destino) passos.push({ acao: "apagar", perfilId: atual, eventoId: marcacao.google_evento_id });
  if (destino) {
    if (atual === destino) {
      const mudou =
        new Date(marcacao.google_inicio ?? 0).getTime() !== new Date(marcacao.inicio).getTime() ||
        new Date(marcacao.google_fim ?? 0).getTime() !== new Date(marcacao.fim).getTime();
      passos.push({ acao: mudou ? "atualizar" : "nada", perfilId: destino, eventoId: marcacao.google_evento_id });
    } else {
      passos.push({ acao: "criar", perfilId: destino, eventoId: idEvento(marcacao.id) });
    }
  }
  return passos;
}

// espera até à próxima tentativa depois de N falhas: 15 min, 30, 1 h, 2 h... até 24 h
export function esperaDepoisDeFalhas(tentativas) {
  return Math.min(15 * 60000 * 2 ** Math.max(0, tentativas - 1), 24 * 3600000);
}
