// Testes do Google Calendar (lib/google/calendario.js e lib/google/sincronizar.js), com fetch
// simulado: nenhuma chamada real à Google. Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.EMAIL_CHAVE = "c".repeat(64);
const ENV = { GOOGLE_CLIENT_ID: "id-teste.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "segredo-teste" };

const { cifrar } = await import("../lib/email/cifra.js");
const g = await import("../lib/google/calendario.js");
const s = await import("../lib/google/sincronizar.js");

// ---------- fetch simulado ----------
// respostas: lista de { status, corpo } (ou função(url, opcoes) -> { status, corpo }); regista os pedidos
function fetchFalso(respostas) {
  const pedidos = [];
  const fn = async (url, opcoes = {}) => {
    pedidos.push({ url: String(url), metodo: opcoes.method ?? "GET", corpo: opcoes.body, cabecalhos: opcoes.headers ?? {} });
    let r = typeof respostas === "function" ? respostas(String(url), opcoes) : respostas.shift();
    if (r instanceof Error) throw r;
    r ??= { status: 200, corpo: {} };
    const texto = r.corpo === undefined ? "" : JSON.stringify(r.corpo);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => texto };
  };
  fn.pedidos = pedidos;
  return fn;
}

// ---------- Supabase "admin" simulado (só o que a sincronização usa) ----------
function adminFalso(tabelas) {
  const registo = [];
  const from = (tabela) => {
    const q = { tabela, op: "select", filtros: [], dados: null };
    const resolver = () => {
      registo.push({ ...q });
      if (q.op !== "select") return { data: null, error: null };
      let linhas = (tabelas[tabela] ?? []).filter((l) => q.filtros.every((f) => f(l)));
      return { data: q.unico ? (linhas[0] ?? null) : linhas, error: null, count: linhas.length };
    };
    const b = {
      select: () => b,
      insert: (d) => ((q.op = "insert"), (q.dados = d), b),
      update: (d) => ((q.op = "update"), (q.dados = d), b),
      upsert: (d) => ((q.op = "upsert"), (q.dados = d), b),
      delete: () => ((q.op = "delete"), b),
      eq: (c, v) => (q.filtros.push((l) => l[c] === undefined || String(l[c]) === String(v)), b),
      in: (c, vs) => (q.filtros.push((l) => vs.map(String).includes(String(l[c]))), b),
      not: () => b,
      gt: () => b,
      lte: () => b,
      order: () => b,
      limit: () => b,
      maybeSingle: () => ((q.unico = true), b),
      then: (ok, erro) => Promise.resolve(resolver()).then(ok, erro),
    };
    return b;
  };
  return { from, registo };
}

const MARCACAO = {
  id: "0b8a6a1e-3c2d-4f5e-9a7b-1234567890ab",
  empresa_id: "e1",
  cliente_id: "c1",
  inicio: "2026-12-10T15:00:00.000Z",
  fim: "2026-12-10T15:30:00.000Z",
  nota: null,
  estado: "marcada",
  google_evento_id: null,
  google_perfil_id: null,
  google_inicio: null,
  google_fim: null,
  clientes: { id: "c1", nome: "Ana Silva", email: "ana@exemplo.pt", telefone: null, responsavel_id: "p1" },
};
const CONTA = { perfil_id: "p1", empresa_id: "e1", estado: "ligada", refresh_token_cifrado: cifrar("refresh-teste") };
const DEPOIS = Date.parse("2026-12-08T10:00:00Z");

// ---------- configuração ----------
test("sem as variáveis GOOGLE_* a integração fica desligada", async () => {
  assert.equal(g.googleConfigurado({}), false);
  assert.equal(g.googleConfigurado({ GOOGLE_CLIENT_ID: "x" }), false);
  assert.equal(g.googleConfigurado(ENV), true);
  const f = fetchFalso([]);
  const admin = adminFalso({ marcacoes: [MARCACAO] });
  assert.deepEqual(await s.sincronizarMarcacoes({ admin, fetchFn: f, env: {} }), { feitos: 0, falhas: 0, saltados: 0 });
  assert.deepEqual(await s.correrGoogle({ admin, fetchFn: f, env: {} }), { ligado: false });
  assert.deepEqual(await s.ocupadosNaGoogle({ admin, empresaId: "e1", de: 0, ate: 1, fetchFn: f, env: {} }), []);
  assert.equal(f.pedidos.length, 0);
});

test("URL de autorização: offline, consent, scopes mínimos e URL de retorno do domínio", () => {
  const url = new URL(g.urlAutorizacao({ clientId: "cid", redirectUri: g.urlRetorno({ NEXT_PUBLIC_SITE_URL: "https://exemplo.pt/" }), estado: "st" }));
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("redirect_uri"), "https://exemplo.pt/api/google/callback");
  assert.equal(url.searchParams.get("state"), "st");
  const scopes = url.searchParams.get("scope").split(" ");
  assert.ok(scopes.includes("https://www.googleapis.com/auth/calendar.events.owned"));
  assert.ok(scopes.includes("https://www.googleapis.com/auth/calendar.freebusy"));
  assert.ok(!scopes.includes("https://www.googleapis.com/auth/calendar"));
});

test("URL de retorno fixo: GOOGLE_REDIRECT_URI, senão o site + /api/google/callback (nunca o pedido)", () => {
  assert.equal(g.urlRetorno({ GOOGLE_REDIRECT_URI: "http://localhost:3001/api/google/callback" }), "http://localhost:3001/api/google/callback");
  assert.equal(g.urlRetorno({ GOOGLE_REDIRECT_URI: "  ", VERCEL_PROJECT_PRODUCTION_URL: "crm.exemplo.pt" }), "https://crm.exemplo.pt/api/google/callback");
  assert.equal(g.urlRetorno({}), "https://flow-crm-blush-psi.vercel.app/api/google/callback");
});

// ---------- state (CSRF) ----------
test("state: aceite quando é da pessoa, recente e com o nonce do cookie", () => {
  const estado = g.criarEstado({ perfilId: "p1", nonce: "n1", segredo: "seg", agora: 1000 });
  assert.deepEqual(g.verificarEstado({ estado, perfilId: "p1", nonce: "n1", segredo: "seg", agora: 2000 }), { ok: true });
});

test("state inválido é recusado (assinatura, outra pessoa, outro browser, expirado, lixo)", () => {
  const estado = g.criarEstado({ perfilId: "p1", nonce: "n1", segredo: "seg", agora: 1000 });
  const [dados, sig] = estado.split(".");
  const outro = Buffer.from(JSON.stringify({ p: "p2", n: "n1", t: 1000 })).toString("base64url");
  const v = (o) => g.verificarEstado({ estado, perfilId: "p1", nonce: "n1", segredo: "seg", agora: 2000, ...o });
  assert.equal(v({ estado: `${outro}.${sig}` }).motivo, "assinatura");
  assert.equal(v({ estado: `${dados}.${sig.slice(0, -2)}xx` }).motivo, "assinatura");
  assert.equal(v({ segredo: "outro" }).motivo, "assinatura");
  assert.equal(v({ perfilId: "p2" }).motivo, "pessoa");
  assert.equal(v({ nonce: "n2" }).motivo, "nonce");
  assert.equal(v({ nonce: undefined }).motivo, "nonce");
  assert.equal(v({ agora: 1000 + 11 * 60 * 1000 }).motivo, "expirado");
  assert.equal(v({ estado: "lixo" }).ok, false);
  assert.equal(v({ estado: null }).ok, false);
});

// ---------- tokens ----------
test("trocar o código: guarda o refresh token e o e-mail; recusa sem o scope dos eventos", async () => {
  const idToken = `x.${Buffer.from(JSON.stringify({ email: "eu@gmail.com", email_verified: true })).toString("base64url")}.y`;
  const f = fetchFalso([
    { status: 200, corpo: { access_token: "at", refresh_token: "rt", scope: `openid email ${g.SCOPE_EVENTOS} ${g.SCOPE_OCUPADO}`, id_token: idToken } },
    { status: 200, corpo: { access_token: "at", refresh_token: "rt", scope: "openid email", id_token: idToken } },
  ]);
  const r = await g.trocarCodigo({ code: "c", clientId: "cid", clientSecret: "cs", redirectUri: "https://x/api/google/callback", fetchFn: f });
  assert.equal(r.refreshToken, "rt");
  assert.equal(r.email, "eu@gmail.com");
  assert.equal(f.pedidos[0].url, "https://oauth2.googleapis.com/token");
  assert.match(f.pedidos[0].corpo, /grant_type=authorization_code/);
  await assert.rejects(
    g.trocarCodigo({ code: "c", clientId: "cid", clientSecret: "cs", redirectUri: "r", fetchFn: f }),
    (e) => e.tipo === "scope",
  );
});

test("renovar o token: pede um access token novo; token revogado dá erro de autorização", async () => {
  const f = fetchFalso([{ status: 200, corpo: { access_token: "novo", expires_in: 3599 } }, { status: 400, corpo: { error: "invalid_grant" } }]);
  assert.equal(await g.renovarToken({ refreshToken: "rt", clientId: "cid", clientSecret: "cs", fetchFn: f }), "novo");
  assert.match(f.pedidos[0].corpo, /grant_type=refresh_token/);
  assert.match(f.pedidos[0].corpo, /refresh_token=rt/);
  await assert.rejects(g.renovarToken({ refreshToken: "rt", clientId: "cid", clientSecret: "cs", fetchFn: f }), (e) => e.tipo === "autorizacao");
});

// ---------- evento ----------
test("montar o evento: hora de Portugal (inverno e verão), link da ficha, e-mail e sem convidados", () => {
  const inverno = g.montarEvento({ marcacao: MARCACAO, lead: MARCACAO.clientes, site: "https://crm.pt" });
  assert.deepEqual(inverno.start, { dateTime: "2026-12-10T15:00:00", timeZone: "Europe/Lisbon" });
  assert.deepEqual(inverno.end, { dateTime: "2026-12-10T15:30:00", timeZone: "Europe/Lisbon" });
  assert.equal(inverno.summary, "Reunião: Ana Silva");
  assert.match(inverno.description, /https:\/\/crm\.pt\/painel\/clientes\/c1/);
  assert.match(inverno.description, /ana@exemplo\.pt/);
  assert.equal(inverno.attendees, undefined);

  const verao = g.montarEvento({
    marcacao: { ...MARCACAO, inicio: "2027-07-15T08:00:00.000Z", fim: "2027-07-15T09:00:00.000Z" },
    lead: MARCACAO.clientes,
    site: "https://crm.pt",
  });
  assert.equal(verao.start.dateTime, "2027-07-15T09:00:00"); // UTC+1
  // dia da mudança da hora (25/10/2026, volta a UTC+0)
  assert.equal(g.horaLocalLisboa("2026-10-25T12:00:00.000Z"), "2026-10-25T12:00:00");
  assert.equal(g.horaLocalLisboa("2026-10-24T11:00:00.000Z"), "2026-10-24T12:00:00");
});

test("id do evento: só a-v e 0-9, sempre o mesmo para a mesma marcação", () => {
  const id = g.idEvento(MARCACAO.id);
  assert.match(id, /^[a-v0-9]{5,1024}$/);
  assert.equal(id, g.idEvento(MARCACAO.id));
});

test("criar evento: POST no calendário principal, sendUpdates=none e com o nosso id", async () => {
  const f = fetchFalso([{ status: 200, corpo: { id: "fcrmabc" } }]);
  const evento = g.montarEvento({ marcacao: MARCACAO, lead: MARCACAO.clientes, site: "https://crm.pt" });
  const id = await g.criarEvento({ token: "at", evento, id: "fcrmabc", fetchFn: f });
  assert.equal(id, "fcrmabc");
  const p = f.pedidos[0];
  assert.equal(p.metodo, "POST");
  assert.equal(p.url, "https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none");
  assert.equal(p.cabecalhos.Authorization, "Bearer at");
  const corpo = JSON.parse(p.corpo);
  assert.equal(corpo.id, "fcrmabc");
  assert.equal(corpo.attendees, undefined);
});

test("criar evento que já existe (409): passa a atualizar em vez de duplicar", async () => {
  const f = fetchFalso([{ status: 409, corpo: { error: { message: "duplicate" } } }, { status: 200, corpo: { id: "fcrmabc" } }]);
  await g.criarEvento({ token: "at", evento: { summary: "x" }, id: "fcrmabc", fetchFn: f });
  assert.equal(f.pedidos[1].metodo, "PATCH");
  assert.match(f.pedidos[1].url, /\/events\/fcrmabc\?sendUpdates=none$/);
});

test("atualizar e apagar evento; apagar um evento que já não existe conta como feito", async () => {
  const f = fetchFalso([{ status: 200, corpo: { id: "e1" } }, { status: 204 }, { status: 410, corpo: { error: { message: "deleted" } } }]);
  await g.atualizarEvento({ token: "at", eventoId: "e1", evento: { summary: "y" }, fetchFn: f });
  assert.equal(f.pedidos[0].metodo, "PATCH");
  assert.equal(await g.apagarEvento({ token: "at", eventoId: "e1", fetchFn: f }), true);
  assert.equal(f.pedidos[1].metodo, "DELETE");
  assert.match(f.pedidos[1].url, /sendUpdates=none/);
  assert.equal(await g.apagarEvento({ token: "at", eventoId: "e1", fetchFn: f }), true);
});

// ---------- o que fazer a cada marcação ----------
test("plano: criar, nada, atualizar (mudou de hora), apagar (cancelada) e mudar de calendário", () => {
  const agora = DEPOIS;
  assert.deepEqual(g.planoMarcacao({ marcacao: MARCACAO, alvo: "p1", agora }).map((p) => p.acao), ["criar"]);
  const comEvento = { ...MARCACAO, google_evento_id: "ev", google_perfil_id: "p1", google_inicio: MARCACAO.inicio, google_fim: MARCACAO.fim };
  assert.deepEqual(g.planoMarcacao({ marcacao: comEvento, alvo: "p1", agora }).map((p) => p.acao), ["nada"]);
  assert.deepEqual(
    g.planoMarcacao({ marcacao: { ...comEvento, inicio: "2026-12-11T15:00:00.000Z", fim: "2026-12-11T15:30:00.000Z" }, alvo: "p1", agora }).map((p) => p.acao),
    ["atualizar"],
  );
  assert.deepEqual(g.planoMarcacao({ marcacao: { ...comEvento, estado: "cancelada" }, alvo: "p1", agora }).map((p) => p.acao), ["apagar"]);
  assert.deepEqual(
    g.planoMarcacao({ marcacao: comEvento, alvo: "p2", agora }).map((p) => `${p.acao}:${p.perfilId}`),
    ["apagar:p1", "criar:p2"],
  );
  // lead sem responsável (Entrada) ou sem Google: nada a criar
  assert.deepEqual(g.planoMarcacao({ marcacao: MARCACAO, alvo: null, agora }), []);
  // já passou (e não foi cancelada): «nada», nunca se cria nem se apaga um evento passado
  const passou = Date.parse("2026-12-11T00:00:00Z");
  assert.deepEqual(g.planoMarcacao({ marcacao: MARCACAO, alvo: "p1", agora: passou }).map((p) => p.acao), ["nada"]);
  assert.deepEqual(g.planoMarcacao({ marcacao: comEvento, alvo: null, agora: passou }).map((p) => p.acao), ["nada"]);
  assert.deepEqual(g.planoMarcacao({ marcacao: comEvento, alvo: "p2", agora: passou }).map((p) => p.acao), ["nada"]);
});

// ---------- sincronização ----------
test("sincronizar: cria o evento no calendário do responsável e guarda o id", async () => {
  const f = fetchFalso((url) =>
    url.includes("oauth2") ? { status: 200, corpo: { access_token: "at" } } : { status: 200, corpo: { id: g.idEvento(MARCACAO.id) } },
  );
  const admin = adminFalso({ marcacoes: [{ ...MARCACAO, google_pendente: true }], google_contas: [CONTA], google_falhas: [] });
  const r = await s.sincronizarMarcacoes({ admin, fetchFn: f, env: ENV, agora: DEPOIS });
  assert.deepEqual(r, { feitos: 1, falhas: 0, saltados: 0 });
  const guardar = admin.registo.find((q) => q.tabela === "marcacoes" && q.op === "update" && q.dados.google_evento_id);
  assert.equal(guardar.dados.google_evento_id, g.idEvento(MARCACAO.id));
  assert.equal(guardar.dados.google_perfil_id, "p1");
  assert.ok(admin.registo.some((q) => q.tabela === "marcacoes" && q.op === "update" && q.dados.google_pendente === false));
  // o token nunca vai para a base de dados nem para o URL
  assert.ok(f.pedidos.every((p) => !p.url.includes("refresh-teste")));
});

test("falha da Google não parte nada: fica no registo e a marcação continua pendente", async () => {
  const f = fetchFalso((url) => (url.includes("oauth2") ? { status: 200, corpo: { access_token: "at" } } : { status: 503, corpo: {} }));
  const admin = adminFalso({ marcacoes: [{ ...MARCACAO, google_pendente: true }], google_contas: [CONTA], google_falhas: [] });
  const r = await s.sincronizarMarcacoes({ admin, fetchFn: f, env: ENV, agora: DEPOIS });
  assert.deepEqual(r, { feitos: 0, falhas: 1, saltados: 0 });
  const falha = admin.registo.find((q) => q.tabela === "google_falhas" && q.op === "insert");
  assert.equal(falha.dados.marcacao_id, MARCACAO.id);
  assert.equal(falha.dados.tentativas, 1);
  assert.ok(Date.parse(falha.dados.proxima_em) > DEPOIS);
  assert.ok(!admin.registo.some((q) => q.tabela === "marcacoes" && q.op === "update" && q.dados.google_pendente === false));

  // rede em baixo / exceção no meio: sincronizarAgora (usada depois de marcar) nunca lança erro
  const rebenta = { from: () => { throw new Error("base de dados em baixo"); } };
  assert.equal(await s.sincronizarAgora({ admin: rebenta, empresaId: "e1", fetchFn: f, env: ENV }), null);
  const semRede = fetchFalso(() => new TypeError("fetch failed"));
  const admin2 = adminFalso({ marcacoes: [{ ...MARCACAO, google_pendente: true }], google_contas: [CONTA], google_falhas: [] });
  const r2 = await s.sincronizarAgora({ admin: admin2, empresaId: "e1", fetchFn: semRede, env: ENV });
  assert.equal(r2.falhas, 1);
});

test("token revogado: a conta fica com erro (para a pessoa ligar outra vez)", async () => {
  const f = fetchFalso([{ status: 400, corpo: { error: "invalid_grant" } }]);
  const admin = adminFalso({ marcacoes: [{ ...MARCACAO, google_pendente: true }], google_contas: [CONTA], google_falhas: [] });
  const r = await s.sincronizarMarcacoes({ admin, fetchFn: f, env: ENV, agora: DEPOIS });
  assert.equal(r.falhas, 1);
  const erro = admin.registo.find((q) => q.tabela === "google_contas" && q.op === "update");
  assert.equal(erro.dados.estado, "erro");
});

test("marcação cancelada: apaga o evento e limpa o id", async () => {
  const f = fetchFalso((url) => (url.includes("oauth2") ? { status: 200, corpo: { access_token: "at" } } : { status: 204 }));
  const m = { ...MARCACAO, estado: "cancelada", google_pendente: true, google_evento_id: "ev1", google_perfil_id: "p1", google_inicio: MARCACAO.inicio, google_fim: MARCACAO.fim };
  const admin = adminFalso({ marcacoes: [m], google_contas: [CONTA], google_falhas: [] });
  assert.deepEqual(await s.sincronizarMarcacoes({ admin, fetchFn: f, env: ENV, agora: DEPOIS }), { feitos: 1, falhas: 0, saltados: 0 });
  assert.equal(f.pedidos.at(-1).metodo, "DELETE");
  const guardar = admin.registo.find((q) => q.tabela === "marcacoes" && q.op === "update" && "google_evento_id" in q.dados);
  assert.equal(guardar.dados.google_evento_id, null);
});

test("conta de outra empresa nunca recebe o evento", async () => {
  const f = fetchFalso([]);
  const admin = adminFalso({ marcacoes: [{ ...MARCACAO, google_pendente: true }], google_contas: [{ ...CONTA, empresa_id: "outra" }], google_falhas: [] });
  const r = await s.sincronizarMarcacoes({ admin, fetchFn: f, env: ENV, agora: DEPOIS });
  assert.equal(r.feitos, 1); // nada a fazer: fica acertada sem evento
  assert.equal(f.pedidos.length, 0);
});

test("reunião que já passou: não chama a Google e não apaga o evento", async () => {
  const f = fetchFalso([]);
  const m = { ...MARCACAO, google_pendente: true, google_evento_id: "ev1", google_perfil_id: "p1", google_inicio: MARCACAO.inicio, google_fim: MARCACAO.fim, clientes: { ...MARCACAO.clientes, responsavel_id: null } };
  const admin = adminFalso({ marcacoes: [m], google_contas: [CONTA], google_falhas: [] });
  const r = await s.sincronizarMarcacoes({ admin, fetchFn: f, env: ENV, agora: Date.parse("2026-12-11T00:00:00Z") });
  assert.equal(r.feitos, 1);
  assert.equal(f.pedidos.length, 0);
  const guardar = admin.registo.find((q) => q.tabela === "marcacoes" && q.op === "update" && "google_evento_id" in q.dados);
  assert.equal(guardar.dados.google_evento_id, "ev1");
});

test("horas ocupadas: lidas da Google; se a Google falhar, devolve []", async () => {
  s.limparTokensEmMemoria();
  const contaDono = { ...CONTA, scopes: `openid ${g.SCOPE_EVENTOS} ${g.SCOPE_OCUPADO}` };
  const tabelas = { empresas: [{ id: "e1", dono_id: "p1" }], google_contas: [contaDono] };
  const ok = fetchFalso([
    { status: 200, corpo: { access_token: "at" } },
    { status: 200, corpo: { calendars: { primary: { busy: [{ start: "2026-12-10T15:00:00Z", end: "2026-12-10T16:00:00Z" }] } } } },
  ]);
  const ocupados = await s.ocupadosNaGoogle({ admin: adminFalso(tabelas), empresaId: "e1", de: DEPOIS, ate: DEPOIS + 86400000, fetchFn: ok, env: ENV });
  assert.deepEqual(ocupados, [{ inicio: "2026-12-10T15:00:00.000Z", fim: "2026-12-10T16:00:00.000Z" }]);
  assert.equal(ok.pedidos[1].url, "https://www.googleapis.com/calendar/v3/freeBusy");

  s.limparTokensEmMemoria();
  const falha = fetchFalso([{ status: 200, corpo: { access_token: "at" } }, { status: 500, corpo: {} }]);
  assert.deepEqual(await s.ocupadosNaGoogle({ admin: adminFalso(tabelas), empresaId: "e1", de: 0, ate: 1, fetchFn: falha, env: ENV }), []);
  const semRede = fetchFalso(() => new TypeError("fetch failed"));
  assert.deepEqual(await s.ocupadosNaGoogle({ admin: adminFalso(tabelas), empresaId: "e1", de: 0, ate: 1, fetchFn: semRede, env: ENV }), []);
});

test("horas ocupadas: o access token fica em memória (~50 min) e períodos longos vão em blocos", async () => {
  s.limparTokensEmMemoria();
  const contaDono = { ...CONTA, scopes: `openid ${g.SCOPE_EVENTOS} ${g.SCOPE_OCUPADO}` };
  const tabelas = { empresas: [{ id: "e1", dono_id: "p1" }], google_contas: [contaDono] };
  const f = fetchFalso((url, o) =>
    url.includes("oauth2")
      ? { status: 200, corpo: { access_token: "at" } }
      : { status: 200, corpo: { calendars: { primary: { busy: [{ start: JSON.parse(o.body).timeMin, end: JSON.parse(o.body).timeMin }] } } } },
  );
  const DIA = 86400000;
  const r1 = await s.ocupadosNaGoogle({ admin: adminFalso(tabelas), empresaId: "e1", de: DEPOIS, ate: DEPOIS + 94 * DIA, fetchFn: f, env: ENV });
  assert.equal(r1.length, 4); // 94 dias = 4 blocos de até 31 dias
  const tokens1 = f.pedidos.filter((p) => p.url.includes("oauth2")).length;
  assert.equal(tokens1, 1);
  await s.ocupadosNaGoogle({ admin: adminFalso(tabelas), empresaId: "e1", de: DEPOIS, ate: DEPOIS + DIA, fetchFn: f, env: ENV });
  assert.equal(f.pedidos.filter((p) => p.url.includes("oauth2")).length, 1); // reutilizou o token
  // o resultado nunca traz o token
  assert.ok(!JSON.stringify(r1).includes("at\""));
  s.limparTokensEmMemoria();
});
