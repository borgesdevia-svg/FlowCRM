// Leads dos anúncios do Facebook e do Instagram (Meta Lead Ads, migração 55).
// Regras puras (sem base de dados nem rede), testadas com npm test (testes/meta.test.mjs):
//   - a integração só existe com META_APP_ID, META_APP_SECRET e META_VERIFY_TOKEN;
//   - verificação do webhook (GET com hub.verify_token) e da assinatura X-Hub-Signature-256;
//   - "state" assinado do Facebook Login;
//   - leitura do aviso "leadgen" e das respostas do lead (field_data) para nome, e-mail,
//     telefone e as outras respostas.
// Guia para criar a app da Meta: GUIA-META-LEADS.md (na raiz do projeto).

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eEmail, eTelefone } from "./validacao.js";

// versão da Graph API (a mais recente quando isto foi feito: v27.0, de 4/11/2026).
// Pode mudar-se sem mexer no código com META_GRAPH_VERSAO=v28.0
export const VERSAO_GRAPH = "v27.0";
export function versaoGraph() {
  const v = process.env.META_GRAPH_VERSAO ?? "";
  return /^v\d{1,3}\.\d$/.test(v) ? v : VERSAO_GRAPH;
}

// permissões pedidas no Facebook Login (ver o guia: precisam da App Review para clientes)
export const PERMISSOES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
  "leads_retrieval",
  "ads_management",
];

// ---------- está ligada? ----------
export function metaConfigurada(env = process.env) {
  return Boolean(env.META_APP_ID && env.META_APP_SECRET && env.META_VERIFY_TOKEN);
}

function iguaisTempoConstante(a, b) {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- endereço de volta do Facebook Login ----------
// Fixo (não vem do pedido, para um "Host" falso não mudar nada): META_REDIRECT_URI, ou o
// endereço do site + /api/meta/callback. Tem de estar em "Valid OAuth Redirect URIs" na app.
export function redirectUriMeta(site, env = process.env) {
  const v = String(env.META_REDIRECT_URI ?? "").trim();
  if (v) {
    try {
      const url = new URL(v);
      if (url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return url.toString();
    } catch {
      // inválido: usa o endereço do site
    }
  }
  return `${String(site).replace(/\/+$/, "")}/api/meta/callback`;
}

// tamanho máximo do corpo de um aviso da Meta (os reais têm poucos KB)
export const MAX_CORPO_WEBHOOK = 256 * 1024;

// Lê o corpo em bruto (ReadableStream) até "maximo" bytes; null se passar (corta a leitura).
// Para quando o pedido não traz content-length.
export async function lerCorpoLimitado(corpo, maximo = MAX_CORPO_WEBHOOK) {
  if (!corpo) return "";
  const leitor = corpo.getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await leitor.cancel().catch(() => {});
      return null;
    }
    partes.push(value);
  }
  return Buffer.concat(partes).toString("utf8");
}

// ---------- webhook: GET de verificação ----------
// A Meta chama ?hub.mode=subscribe&hub.verify_token=<o nosso>&hub.challenge=<número>.
// Devolve o challenge (para responder 200 com ele) ou null (403).
export function respostaVerificacao(parametros, verifyToken) {
  if (!verifyToken) return null;
  const modo = parametros.get("hub.mode");
  const token = parametros.get("hub.verify_token");
  const desafio = parametros.get("hub.challenge") ?? "";
  if (modo !== "subscribe" || !iguaisTempoConstante(token, verifyToken)) return null;
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(desafio)) return null;
  return desafio;
}

// ---------- webhook: assinatura do POST ----------
// X-Hub-Signature-256: "sha256=<hex>" = HMAC-SHA256 do corpo EM BRUTO com o App Secret.
export function assinaturaDoCorpo(corpo, segredo) {
  return "sha256=" + createHmac("sha256", segredo).update(corpo).digest("hex");
}

export function assinaturaValida(corpo, cabecalho, segredo) {
  if (!segredo || typeof cabecalho !== "string" || !/^sha256=[0-9a-f]{64}$/i.test(cabecalho)) return false;
  return iguaisTempoConstante(cabecalho.toLowerCase(), assinaturaDoCorpo(corpo, segredo));
}

// ---------- webhook: os leads avisados ----------
// { object: "page", entry: [{ id, time, changes: [{ field: "leadgen", value: { leadgen_id, page_id, form_id, ... } }] }] }
// Devolve [{ leadgenId, pageId }] sem repetidos (no máximo 200 por aviso).
const ID_META = /^[0-9]{1,30}$/;
export function lerLeadgens(payload) {
  if (!payload || payload.object !== "page" || !Array.isArray(payload.entry)) return [];
  const vistos = new Set();
  const lista = [];
  for (const entrada of payload.entry) {
    for (const mudanca of Array.isArray(entrada?.changes) ? entrada.changes : []) {
      if (mudanca?.field !== "leadgen") continue;
      const v = mudanca.value ?? {};
      const leadgenId = String(v.leadgen_id ?? "");
      const pageId = String(v.page_id ?? entrada.id ?? "");
      if (!ID_META.test(leadgenId) || !ID_META.test(pageId) || vistos.has(leadgenId)) continue;
      vistos.add(leadgenId);
      lista.push({ leadgenId, pageId });
      if (lista.length >= 200) return lista;
    }
  }
  return lista;
}

// ---------- state do Facebook Login ----------
// "<dados em base64url>.<assinatura>": quem, de que empresa, um número ao acaso (que também
// fica num cookie do browser) e até quando vale (10 minutos).
const VALIDADE_STATE = 10 * 60 * 1000;

// o prefixo separa esta assinatura de qualquer outra feita com o mesmo App Secret
function assinar(texto, segredo) {
  return createHmac("sha256", segredo).update(`flowcrm-meta-state:${texto}`).digest("base64url");
}

export function criarState({ perfilId, empresaId }, segredo, agora = Date.now()) {
  const nonce = randomBytes(16).toString("base64url");
  const dados = Buffer.from(JSON.stringify({ p: perfilId, e: empresaId, n: nonce, t: agora + VALIDADE_STATE })).toString("base64url");
  return { state: `${dados}.${assinar(dados, segredo)}`, nonce };
}

// Devolve { perfilId, empresaId, nonce } ou null (assinatura errada, expirado, estragado).
export function lerState(state, segredo, agora = Date.now()) {
  const [dados, assinatura, ...resto] = String(state ?? "").split(".");
  if (!dados || !assinatura || resto.length || !segredo) return null;
  if (!iguaisTempoConstante(assinatura, assinar(dados, segredo))) return null;
  try {
    const j = JSON.parse(Buffer.from(dados, "base64url").toString("utf8"));
    if (typeof j.t !== "number" || j.t < agora) return null;
    return { perfilId: String(j.p), empresaId: String(j.e), nonce: String(j.n) };
  } catch {
    return null;
  }
}

// appsecret_proof: a Graph API confirma que o pedido vem do servidor que tem o App Secret
export function provaSegredo(token, segredo) {
  return createHmac("sha256", segredo).update(token).digest("hex");
}

// ---------- respostas do lead (field_data) ----------
// field_data = [{ name: "full_name", values: ["Ana Silva"] }, { name: "email", values: [...] }, ...]
const NOMES = {
  nome: ["full_name", "nome_completo", "name", "nome"],
  primeiro: ["first_name", "primeiro_nome"],
  ultimo: ["last_name", "apelido", "ultimo_nome"],
  email: ["email", "e-mail", "work_email"],
  telefone: ["phone_number", "phone", "telefone", "telemovel", "work_phone_number"],
};

// nomes bonitos das perguntas-padrão da Meta (as perguntas próprias vêm com o texto da pergunta)
const ROTULOS = {
  city: "Cidade",
  state: "Distrito / região",
  province: "Província",
  country: "País",
  zip_code: "Código postal",
  post_code: "Código postal",
  street_address: "Morada",
  company_name: "Empresa",
  job_title: "Cargo",
  date_of_birth: "Data de nascimento",
  gender: "Género",
  marital_status: "Estado civil",
  relationship_status: "Estado civil",
  military_status: "Situação militar",
  full_name: "Nome",
  first_name: "Primeiro nome",
  last_name: "Apelido",
  email: "E-mail",
  work_email: "E-mail do trabalho",
  phone_number: "Telefone",
  work_phone_number: "Telefone do trabalho",
};

function chaveCampo(nome) {
  return String(nome ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // tira os acentos
    .toLowerCase()
    .trim();
}

// "qual_é_o_seu_orçamento?" -> "Qual é o seu orçamento?"
export function rotuloPergunta(nome) {
  const chave = chaveCampo(nome);
  if (ROTULOS[chave]) return ROTULOS[chave];
  const texto = String(nome ?? "").replace(/_/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : "Pergunta";
}

function valorCampo(campo) {
  const valores = Array.isArray(campo?.values) ? campo.values : [];
  return valores
    .map((v) => String(v ?? "").trim())
    .filter(Boolean)
    .join(", ")
    .slice(0, 2000);
}

// telefone como a Meta o manda ("+351912345678") -> válido para o CRM ou null
export function limparTelefone(texto) {
  const t = String(texto ?? "").trim().replace(/[^\d+ ().-]/g, "").slice(0, 20);
  return eTelefone(t) ? t : null;
}

// "fb" / "ig" (campo platform do lead) -> canal do CRM
export function canalDaPlataforma(platform) {
  const p = String(platform ?? "").toLowerCase();
  return p === "ig" || p === "instagram" ? "instagram" : "facebook";
}

// Transforma o lead da Graph API no lead do CRM:
// { nome, email, telefone, canal, respostas: [{ pergunta, resposta }] }
// O que não é um e-mail/telefone válido não se perde: vai para as respostas.
export function mapearLead(lead) {
  const campos = Array.isArray(lead?.field_data) ? lead.field_data : [];
  const usados = new Set();
  const procurar = (lista) => {
    for (const c of campos) {
      if (lista.includes(chaveCampo(c?.name)) && valorCampo(c)) {
        usados.add(c);
        return valorCampo(c);
      }
    }
    return "";
  };

  let nome = procurar(NOMES.nome);
  if (!nome) {
    nome = [procurar(NOMES.primeiro), procurar(NOMES.ultimo)].filter(Boolean).join(" ");
  }
  let email = procurar(NOMES.email).toLowerCase();
  let telefone = procurar(NOMES.telefone);

  const respostas = [];
  if (email && !eEmail(email)) {
    respostas.push({ pergunta: "E-mail (como foi escrito)", resposta: email.slice(0, 2000) });
    email = "";
  }
  if (telefone) {
    const limpo = limparTelefone(telefone);
    if (!limpo) respostas.push({ pergunta: "Telefone (como foi escrito)", resposta: telefone });
    telefone = limpo ?? "";
  }

  for (const c of campos) {
    if (usados.has(c)) continue;
    const resposta = valorCampo(c);
    if (resposta) respostas.push({ pergunta: rotuloPergunta(c?.name), resposta });
    if (respostas.length >= 40) break;
  }
  if (lead?.campaign_name) respostas.push({ pergunta: "Campanha", resposta: String(lead.campaign_name).slice(0, 300) });
  if (lead?.ad_name) respostas.push({ pergunta: "Anúncio", resposta: String(lead.ad_name).slice(0, 300) });

  nome = nome.replace(/\s+/g, " ").trim().slice(0, 150);
  if (!nome) nome = email ? email.split("@")[0].slice(0, 150) : telefone || "Lead do anúncio";

  return {
    nome,
    email: email || null,
    telefone: telefone || null,
    canal: canalDaPlataforma(lead?.platform),
    respostas,
  };
}

// erro da Graph API -> texto curto para guardar (nunca leva tokens)
export function textoErroGraph(erro) {
  const e = erro?.error ?? erro ?? {};
  const codigo = e.code ? ` (código ${e.code}${e.error_subcode ? `/${e.error_subcode}` : ""})` : "";
  const msg = String(e.message ?? "Erro desconhecido da Meta.").replace(/access_token=[^&\s]+/gi, "access_token=…");
  return (msg + codigo).slice(0, 300);
}

// o token deixou de valer (palavra-passe mudada, app removida da página, papel retirado)?
export function erroDeToken(erro) {
  const e = erro?.error ?? erro ?? {};
  return e.code === 190 || e.code === 102 || (e.type === "OAuthException" && e.code === 200);
}

// quando tentar outra vez: 1.ª falha logo no cron seguinte, depois cada vez mais espaçado
export const MAX_TENTATIVAS = 8;
export function proximaTentativa(tentativas, agora = Date.now()) {
  const horas = Math.min(2 ** Math.max(0, tentativas - 1), 24);
  return new Date(agora + horas * 3600000);
}
