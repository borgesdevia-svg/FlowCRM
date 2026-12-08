// Testes dos leads dos anúncios da Meta (lib/meta.js, lib/metaGraph.js, lib/metaLeads.js).
// Nenhum teste fala com a Meta nem com a base de dados: a Graph API e o repo são falsos.
// Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.EMAIL_CHAVE = "c".repeat(64);
process.env.META_APP_ID = "1234567890";
process.env.META_APP_SECRET = "segredo-da-app-de-teste";
process.env.META_VERIFY_TOKEN = "verifica-isto";
delete process.env.META_GRAPH_VERSAO;

const meta = await import("../lib/meta.js");
const { criarGraph } = await import("../lib/metaGraph.js");
const { registarLeadgens, tratarLeadgen, tratarLista, ERRO_TOKEN_PAGINA } = await import("../lib/metaLeads.js");
const { cifrar, decifrar } = await import("../lib/email/cifra.js");

const fixture = (nome) => JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8"));
const corpoWebhook = readFileSync(new URL("./fixtures/meta-webhook-leadgen.json", import.meta.url), "utf8");
const SEGREDO = process.env.META_APP_SECRET;

// ---------- configuração ----------
test("meta: só fica ligada com as três variáveis", () => {
  assert.equal(meta.metaConfigurada({ META_APP_ID: "1", META_APP_SECRET: "2", META_VERIFY_TOKEN: "3" }), true);
  assert.equal(meta.metaConfigurada({ META_APP_ID: "1", META_APP_SECRET: "2" }), false);
  assert.equal(meta.metaConfigurada({}), false);
});

test("meta: versão da Graph API (por omissão e pela variável)", () => {
  assert.equal(meta.versaoGraph(), "v27.0");
  process.env.META_GRAPH_VERSAO = "v28.0";
  assert.equal(meta.versaoGraph(), "v28.0");
  process.env.META_GRAPH_VERSAO = "lixo";
  assert.equal(meta.versaoGraph(), "v27.0");
  delete process.env.META_GRAPH_VERSAO;
});

// ---------- GET de verificação ----------
test("webhook GET: devolve o challenge com o verify token certo", () => {
  const p = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "verifica-isto", "hub.challenge": "1158201444" });
  assert.equal(meta.respostaVerificacao(p, "verifica-isto"), "1158201444");
});

test("webhook GET: recusa token errado, modo errado, challenge estranho ou sem token configurado", () => {
  const base = { "hub.mode": "subscribe", "hub.verify_token": "verifica-isto", "hub.challenge": "42" };
  assert.equal(meta.respostaVerificacao(new URLSearchParams({ ...base, "hub.verify_token": "outro" }), "verifica-isto"), null);
  assert.equal(meta.respostaVerificacao(new URLSearchParams({ ...base, "hub.mode": "unsubscribe" }), "verifica-isto"), null);
  assert.equal(meta.respostaVerificacao(new URLSearchParams({ ...base, "hub.challenge": "<script>" }), "verifica-isto"), null);
  assert.equal(meta.respostaVerificacao(new URLSearchParams(base), ""), null);
  assert.equal(meta.respostaVerificacao(new URLSearchParams({ "hub.mode": "subscribe", "hub.challenge": "1" }), "verifica-isto"), null);
});

// ---------- assinatura do POST ----------
test("webhook POST: assinatura válida (HMAC-SHA256 do corpo em bruto)", () => {
  const assinatura = meta.assinaturaDoCorpo(corpoWebhook, SEGREDO);
  assert.match(assinatura, /^sha256=[0-9a-f]{64}$/);
  assert.equal(meta.assinaturaValida(corpoWebhook, assinatura, SEGREDO), true);
  assert.equal(meta.assinaturaValida(corpoWebhook, assinatura.toUpperCase().replace("SHA256", "sha256"), SEGREDO), true);
});

test("webhook POST: assinatura inválida é recusada", () => {
  const certa = meta.assinaturaDoCorpo(corpoWebhook, SEGREDO);
  // corpo mexido (até um espaço), outro segredo, sem cabeçalho, formato errado, sha1
  assert.equal(meta.assinaturaValida(corpoWebhook + " ", certa, SEGREDO), false);
  assert.equal(meta.assinaturaValida(JSON.stringify(JSON.parse(corpoWebhook)), certa, SEGREDO), false);
  assert.equal(meta.assinaturaValida(corpoWebhook, meta.assinaturaDoCorpo(corpoWebhook, "outro"), SEGREDO), false);
  assert.equal(meta.assinaturaValida(corpoWebhook, null, SEGREDO), false);
  assert.equal(meta.assinaturaValida(corpoWebhook, "sha256=abc", SEGREDO), false);
  assert.equal(meta.assinaturaValida(corpoWebhook, certa.replace("sha256=", "sha1="), SEGREDO), false);
  assert.equal(meta.assinaturaValida(corpoWebhook, certa, ""), false);
});

// ---------- payload leadgen ----------
test("webhook POST: lê os leadgen do aviso, sem repetidos e sem outros campos", () => {
  assert.deepEqual(meta.lerLeadgens(fixture("meta-webhook-leadgen.json")), [
    { leadgenId: "777777777", pageId: "153125381133" },
    { leadgenId: "777777778", pageId: "153125381133" },
  ]);
});

test("webhook POST: ignora avisos de outros objetos e ids estranhos", () => {
  assert.deepEqual(meta.lerLeadgens({ object: "instagram", entry: [] }), []);
  assert.deepEqual(meta.lerLeadgens(null), []);
  assert.deepEqual(
    meta.lerLeadgens({ object: "page", entry: [{ id: "1", changes: [{ field: "leadgen", value: { leadgen_id: "1 or 1=1", page_id: "1" } }] }] }),
    [],
  );
  // page_id em falta no value: usa o id da entrada
  assert.deepEqual(meta.lerLeadgens({ object: "page", entry: [{ id: "99", changes: [{ field: "leadgen", value: { leadgen_id: "5" } }] }] }), [
    { leadgenId: "5", pageId: "99" },
  ]);
});

// ---------- field_data -> lead ----------
test("lead: nome, e-mail, telefone, canal e as outras respostas", () => {
  const l = meta.mapearLead(fixture("meta-lead.json"));
  assert.equal(l.nome, "Marta Sousa");
  assert.equal(l.email, "marta.sousa@exemplo.pt");
  assert.equal(l.telefone, "+351912345678");
  assert.equal(l.canal, "instagram");
  assert.deepEqual(l.respostas, [
    { pergunta: "Cidade", resposta: "Braga" },
    { pergunta: "Qual é o seu orçamento?", resposta: "500 a 1000 €" },
    { pergunta: "Que serviços procura?", resposta: "Limpeza, Branqueamento" },
    { pergunta: "Campanha", resposta: "Natal 2026" },
    { pergunta: "Anúncio", resposta: "Promo de Natal" },
  ]);
});

test("lead: primeiro e último nome, plataforma Facebook por omissão", () => {
  const l = meta.mapearLead({
    field_data: [
      { name: "first_name", values: ["João"] },
      { name: "last_name", values: ["Pires"] },
      { name: "email", values: ["joao@exemplo.pt"] },
    ],
  });
  assert.equal(l.nome, "João Pires");
  assert.equal(l.canal, "facebook");
  assert.equal(l.telefone, null);
  assert.deepEqual(l.respostas, []);
  assert.equal(meta.mapearLead({ platform: "fb", field_data: [] }).canal, "facebook");
});

test("lead: e-mail ou telefone inválidos não se perdem (vão para as respostas)", () => {
  const l = meta.mapearLead({
    field_data: [
      { name: "full_name", values: ["Rui"] },
      { name: "email", values: ["rui@"] },
      { name: "phone_number", values: ["liga-me"] },
    ],
  });
  assert.equal(l.email, null);
  assert.equal(l.telefone, null);
  assert.deepEqual(l.respostas, [
    { pergunta: "E-mail (como foi escrito)", resposta: "rui@" },
    { pergunta: "Telefone (como foi escrito)", resposta: "liga-me" },
  ]);
});

test("lead: sem nome usa o início do e-mail; sem nada, um nome genérico", () => {
  assert.equal(meta.mapearLead({ field_data: [{ name: "email", values: ["ana.p@x.pt"] }] }).nome, "ana.p");
  assert.equal(meta.mapearLead({ field_data: [] }).nome, "Lead do anúncio");
  assert.equal(meta.mapearLead(null).nome, "Lead do anúncio");
  assert.equal(meta.mapearLead({ field_data: [{ name: "full_name", values: ["x".repeat(300)] }] }).nome.length, 150);
});

// ---------- state do Facebook Login ----------
test("redirect_uri: fixo pela variável, senão o site + /api/meta/callback", () => {
  assert.equal(meta.redirectUriMeta("https://crm.pt/", {}), "https://crm.pt/api/meta/callback");
  assert.equal(
    meta.redirectUriMeta("https://crm.pt", { META_REDIRECT_URI: "https://outro.pt/api/meta/callback" }),
    "https://outro.pt/api/meta/callback",
  );
  assert.equal(
    meta.redirectUriMeta("https://crm.pt", { META_REDIRECT_URI: "http://localhost:3001/api/meta/callback" }),
    "http://localhost:3001/api/meta/callback",
  );
  // http fora do PC ou lixo: ignora a variável
  assert.equal(meta.redirectUriMeta("https://crm.pt", { META_REDIRECT_URI: "http://mau.pt/x" }), "https://crm.pt/api/meta/callback");
  assert.equal(meta.redirectUriMeta("https://crm.pt", { META_REDIRECT_URI: "nada" }), "https://crm.pt/api/meta/callback");
});

test("webhook: o corpo máximo é 256 KB; acima disso a leitura é cortada", async () => {
  assert.equal(meta.MAX_CORPO_WEBHOOK, 256 * 1024);
  const fluxo = (bytes, pedaco = 64 * 1024) =>
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes; i += pedaco) c.enqueue(new Uint8Array(Math.min(pedaco, bytes - i)).fill(97));
        c.close();
      },
    });
  assert.equal((await meta.lerCorpoLimitado(fluxo(256 * 1024))).length, 256 * 1024);
  assert.equal(await meta.lerCorpoLimitado(fluxo(256 * 1024 + 1)), null);
  assert.equal(await meta.lerCorpoLimitado(new Response(corpoWebhook).body), corpoWebhook);
  assert.equal(await meta.lerCorpoLimitado(null), "");
});

test("state: o HMAC leva o prefixo próprio (uma assinatura sem ele não vale)", async () => {
  const { createHmac } = await import("node:crypto");
  const { state } = meta.criarState({ perfilId: "p1", empresaId: "e1" }, SEGREDO, 1000);
  const [dados] = state.split(".");
  const semPrefixo = createHmac("sha256", SEGREDO).update(dados).digest("base64url");
  assert.equal(meta.lerState(`${dados}.${semPrefixo}`, SEGREDO, 2000), null);
  const comPrefixo = createHmac("sha256", SEGREDO).update(`flowcrm-meta-state:${dados}`).digest("base64url");
  assert.equal(meta.lerState(`${dados}.${comPrefixo}`, SEGREDO, 2000)?.perfilId, "p1");
});

test("state: assinado, com prazo, e não aceita alterações", () => {
  const { state, nonce } = meta.criarState({ perfilId: "p1", empresaId: "e1" }, SEGREDO, 1000);
  assert.deepEqual(meta.lerState(state, SEGREDO, 2000), { perfilId: "p1", empresaId: "e1", nonce });
  assert.equal(meta.lerState(state, "outro", 2000), null);
  assert.equal(meta.lerState(state, SEGREDO, 1000 + 11 * 60000), null); // passou os 10 minutos
  const [dados, assinatura] = state.split(".");
  const falso = Buffer.from(JSON.stringify({ p: "outra", e: "e1", n: nonce, t: 9e15 })).toString("base64url");
  assert.equal(meta.lerState(`${falso}.${assinatura}`, SEGREDO, 2000), null);
  assert.equal(meta.lerState(`${dados}`, SEGREDO, 2000), null);
  assert.equal(meta.lerState(null, SEGREDO, 2000), null);
});

// ---------- Graph API (fetch falso) ----------
function fetchFalso(respostas) {
  const pedidos = [];
  const f = async (url, opcoes) => {
    pedidos.push({ url: new URL(url), opcoes });
    const r = respostas.shift();
    return { ok: r.ok ?? true, status: r.status ?? 200, json: async () => r.json };
  };
  return { f, pedidos };
}

test("graph: lê o lead com o token no cabeçalho (nunca no endereço) e appsecret_proof", async () => {
  const { f, pedidos } = fetchFalso([{ json: fixture("meta-lead.json") }]);
  const lead = await criarGraph({ fetch: f }).lerLead("777777777", "TOKEN-DA-PAGINA");
  assert.equal(lead.platform, "ig");
  const { url, opcoes } = pedidos[0];
  assert.equal(url.pathname, "/v27.0/777777777");
  assert.match(url.searchParams.get("fields"), /field_data/);
  assert.equal(url.searchParams.get("appsecret_proof"), meta.provaSegredo("TOKEN-DA-PAGINA", SEGREDO));
  assert.equal(opcoes.headers.Authorization, "Bearer TOKEN-DA-PAGINA");
  assert.ok(!url.toString().includes("TOKEN-DA-PAGINA"));
});

test("graph: se a Meta recusar os campos extra (código 100), pede só o essencial", async () => {
  const { f, pedidos } = fetchFalso([
    { ok: false, status: 400, json: { error: { message: "(#100) Tried accessing nonexisting field (platform)", code: 100 } } },
    { json: { id: "1", field_data: [] } },
  ]);
  const lead = await criarGraph({ fetch: f }).lerLead("1", "T");
  assert.equal(lead.id, "1");
  assert.equal(pedidos.length, 2);
  assert.equal(pedidos[1].url.searchParams.get("fields"), "id,created_time,field_data,form_id");
});

test("graph: subscrever a página ao leadgen (POST subscribed_apps)", async () => {
  const { f, pedidos } = fetchFalso([{ json: { success: true } }]);
  await criarGraph({ fetch: f }).subscrever("153125381133", "T");
  assert.equal(pedidos[0].opcoes.method, "POST");
  assert.equal(pedidos[0].url.pathname, "/v27.0/153125381133/subscribed_apps");
  assert.equal(pedidos[0].opcoes.body.get("subscribed_fields"), "leadgen");
});

test("graph: endereço do Facebook Login com as permissões e o state", () => {
  const url = new URL(criarGraph().enderecoLogin({ redirectUri: "https://crm.pt/api/meta/callback", state: "abc.def" }));
  assert.equal(url.origin + url.pathname, "https://www.facebook.com/v27.0/dialog/oauth");
  assert.equal(url.searchParams.get("client_id"), "1234567890");
  assert.equal(url.searchParams.get("state"), "abc.def");
  assert.match(url.searchParams.get("scope"), /leads_retrieval/);
  assert.match(url.searchParams.get("scope"), /pages_manage_metadata/);
  assert.match(url.searchParams.get("scope"), /ads_management/);
  assert.doesNotMatch(url.searchParams.get("scope"), /pages_manage_ads/);
});

// ---------- tratar os leads (repo e graph falsos) ----------
function repoFalso({ paginas = {} } = {}) {
  const leadgens = new Map();
  const clientes = [];
  const errosPagina = {};
  return {
    leadgens,
    clientes,
    errosPagina,
    async paginasLigadas(ids) {
      return new Set(ids.filter((id) => paginas[id]));
    },
    async registar(lista) {
      const novos = [];
      for (const l of lista) {
        if (leadgens.has(l.leadgenId)) continue; // unique (leadgen_id)
        leadgens.set(l.leadgenId, { ...l, estado: "pendente", tentativas: 0, clienteId: null });
        novos.push({ ...l, tentativas: 0 });
      }
      return novos;
    },
    async lerPagina(pageId) {
      return paginas[pageId] ?? null;
    },
    // como meta_criar_lead: um leadgen só cria um lead
    async criarLead(leadgenId, dados) {
      const linha = leadgens.get(leadgenId);
      if (linha.clienteId) return linha.clienteId;
      const id = `cliente-${clientes.length + 1}`;
      clientes.push({ id, ...dados, origem: "anuncio", responsavel_id: null });
      Object.assign(linha, { clienteId: id, estado: "feito" });
      return id;
    },
    async marcarFalha(leadgenId, f) {
      Object.assign(leadgens.get(leadgenId), { estado: f.estado, tentativas: f.tentativas, erro: f.erro, proxima: f.proxima });
    },
    async marcarErroPagina(pageId, erro) {
      errosPagina[pageId] = erro;
    },
  };
}

const PAGINA = { "153125381133": { empresa_id: "empresa-1", token_cifrado: cifrar("TOKEN-DA-PAGINA") } };

test("tratar: cria o lead na Entrada (sem responsável) com origem anúncio", async () => {
  const repo = repoFalso({ paginas: PAGINA });
  let tokenUsado = null;
  const graph = { lerLead: async (id, token) => ((tokenUsado = token), { ...fixture("meta-lead.json"), id }) };
  const novos = await registarLeadgens(repo, meta.lerLeadgens(fixture("meta-webhook-leadgen.json")));
  const criados = [];
  const resumo = await tratarLista(novos, { repo, graph, decifrar }, { aoCriar: (r) => criados.push(r) });
  assert.deepEqual(resumo, { feitos: 2, falhados: 0, desistidos: 0 });
  assert.equal(tokenUsado, "TOKEN-DA-PAGINA");
  assert.equal(repo.clientes.length, 2);
  assert.equal(repo.clientes[0].origem, "anuncio");
  assert.equal(repo.clientes[0].canal, "instagram");
  assert.equal(repo.clientes[0].responsavel_id, null);
  assert.deepEqual(criados[0], { estado: "feito", clienteId: "cliente-1", empresaId: "empresa-1", nome: "Marta Sousa", canal: "instagram" });
});

test("idempotência: o mesmo leadgen_id avisado outra vez não cria outro lead", async () => {
  const repo = repoFalso({ paginas: PAGINA });
  const graph = { lerLead: async () => fixture("meta-lead.json") };
  const aviso = meta.lerLeadgens(fixture("meta-webhook-leadgen.json"));
  await tratarLista(await registarLeadgens(repo, aviso), { repo, graph, decifrar });
  // a Meta reenvia o mesmo aviso: nada de novo para tratar
  const repetidos = await registarLeadgens(repo, aviso);
  assert.deepEqual(repetidos, []);
  // e mesmo que o mesmo leadgen seja tratado duas vezes (webhook e cron ao mesmo tempo), fica um lead
  await tratarLeadgen({ leadgenId: "777777777", pageId: "153125381133" }, { repo, graph, decifrar });
  assert.equal(repo.clientes.length, 2);
});

test("falha da Graph API: fica registado para tentar de novo, e depois cria", async () => {
  const repo = repoFalso({ paginas: PAGINA });
  let falhar = true;
  const graph = {
    lerLead: async () => {
      if (falhar) throw { error: { message: "Service temporarily unavailable", code: 2 } };
      return fixture("meta-lead.json");
    },
  };
  const [primeiro] = await registarLeadgens(repo, [{ leadgenId: "1001", pageId: "153125381133" }]);
  const r = await tratarLeadgen(primeiro, { repo, graph, decifrar });
  assert.equal(r.estado, "falhou");
  const linha = repo.leadgens.get("1001");
  assert.equal(linha.estado, "falhou");
  assert.equal(linha.tentativas, 1);
  assert.match(linha.erro, /temporarily unavailable \(código 2\)/);
  assert.ok(linha.proxima > new Date());
  assert.equal(repo.clientes.length, 0);

  // o cron volta a tentar
  falhar = false;
  const r2 = await tratarLeadgen({ leadgenId: "1001", pageId: "153125381133", tentativas: linha.tentativas }, { repo, graph, decifrar });
  assert.equal(r2.estado, "feito");
  assert.equal(repo.clientes.length, 1);
});

test("falha: token da página inválido marca o erro na página; muitas falhas = desiste", async () => {
  const repo = repoFalso({ paginas: PAGINA });
  const graph = { lerLead: async () => Promise.reject({ error: { message: "Error validating access token", type: "OAuthException", code: 190 } }) };
  await registarLeadgens(repo, [{ leadgenId: "2002", pageId: "153125381133" }]);
  const r = await tratarLeadgen({ leadgenId: "2002", pageId: "153125381133", tentativas: meta.MAX_TENTATIVAS - 1 }, { repo, graph, decifrar });
  assert.equal(r.estado, "desistiu");
  assert.equal(repo.errosPagina["153125381133"], ERRO_TOKEN_PAGINA);
});

test("páginas não ligadas: os avisos nem se registam", async () => {
  const repo = repoFalso({ paginas: PAGINA });
  const novos = await registarLeadgens(repo, [
    { leadgenId: "3001", pageId: "42" },
    { leadgenId: "3002", pageId: "153125381133" },
  ]);
  assert.deepEqual(novos.map((n) => n.leadgenId), ["3002"]);
  assert.equal(repo.leadgens.has("3001"), false);
});

test("falha: página desligada entretanto não vai à Graph API", async () => {
  const repo = repoFalso({ paginas: { ...PAGINA, 42: PAGINA["153125381133"] } });
  let chamada = false;
  await registarLeadgens(repo, [{ leadgenId: "3003", pageId: "42" }]);
  repo.lerPagina = async () => null; // desligada depois de o aviso chegar
  const r = await tratarLeadgen({ leadgenId: "3003", pageId: "42" }, { repo, graph: { lerLead: async () => (chamada = true) }, decifrar });
  assert.equal(r.estado, "desistiu");
  assert.equal(chamada, false);
});

test("erros da Graph API: texto curto e sem tokens", () => {
  const t = meta.textoErroGraph({ error: { message: "Bad request access_token=EAAB123secret&x=1", code: 100, error_subcode: 33 } });
  assert.ok(!t.includes("EAAB123secret"));
  assert.match(t, /código 100\/33/);
  assert.equal(meta.erroDeToken({ error: { code: 190 } }), true);
  assert.equal(meta.erroDeToken({ error: { code: 2 } }), false);
});

test("tentar de novo: cada vez mais espaçado, até um dia", () => {
  const agora = 0;
  assert.equal(meta.proximaTentativa(1, agora).getTime(), 3600000);
  assert.equal(meta.proximaTentativa(2, agora).getTime(), 2 * 3600000);
  assert.equal(meta.proximaTentativa(4, agora).getTime(), 8 * 3600000);
  assert.equal(meta.proximaTentativa(10, agora).getTime(), 24 * 3600000);
});
