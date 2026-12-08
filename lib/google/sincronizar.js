// Sincronização das marcações com o Google Calendar (do CRM para a Google, num só sentido).
// Só SERVIDOR, com a chave secreta (o cliente "admin" vem de fora, para se testar com npm test).
//
// Como funciona (migração 54):
//  - a base de dados marca "google_pendente" quando uma marcação é criada, muda de hora, é
//    cancelada, muda de lead, ou o lead muda de responsável; e põe na fila (google_falhas,
//    acao "apagar") os eventos de marcações apagadas;
//  - sincronizarMarcacoes() acerta as pendentes: o evento fica no calendário principal do
//    RESPONSÁVEL do lead (se tiver o Google ligado); sai de onde estava se o responsável mudou;
//    é atualizado se a hora mudou; é apagado se a marcação foi cancelada;
//  - corre logo a seguir a marcar/cancelar (after() nas Server Actions) e no cron de hora a hora
//    (/api/automacoes/correr), que também volta a tentar o que falhou;
//  - uma falha na Google NUNCA desfaz nem impede a marcação: fica em google_falhas, com a
//    próxima tentativa cada vez mais espaçada.
// Nunca escreve tokens em logs nem os devolve.

import { decifrar } from "../email/cifra.js";
import {
  ErroGoogle,
  apagarEvento,
  atualizarEvento,
  criarEvento,
  esperaDepoisDeFalhas,
  googleConfigurado,
  horasOcupadas,
  montarEvento,
  planoMarcacao,
  renovarToken,
  siteParaLinks,
} from "./calendario.js";

const MAX_TENTATIVAS_APAGAR = 10;
const ERRO_AUTORIZACAO = "A Google deixou de aceitar a ligação. Desliga e liga outra vez a tua conta Google.";

const textoErro = (e) => String(e?.message ?? e ?? "Erro desconhecido").slice(0, 480);

// access tokens de uma volta (um por pessoa), nunca guardados
export function cacheTokens({ admin, fetchFn = fetch, env = process.env }) {
  const tokens = new Map();
  return async function tokenDe(conta) {
    if (tokens.has(conta.perfil_id)) return tokens.get(conta.perfil_id);
    let refreshToken;
    try {
      refreshToken = decifrar(conta.refresh_token_cifrado);
    } catch {
      await marcarContaComErro(admin, conta.perfil_id, ERRO_AUTORIZACAO);
      throw new ErroGoogle(ERRO_AUTORIZACAO, { tipo: "autorizacao" });
    }
    const pedido = renovarToken({ refreshToken, clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, fetchFn }).catch(
      async (e) => {
        tokens.delete(conta.perfil_id);
        if (e instanceof ErroGoogle && e.tipo === "autorizacao") await marcarContaComErro(admin, conta.perfil_id, ERRO_AUTORIZACAO);
        throw e;
      },
    );
    tokens.set(conta.perfil_id, pedido);
    return pedido;
  };
}

async function marcarContaComErro(admin, perfilId, erro) {
  const { error } = await admin
    .from("google_contas")
    .update({ estado: "erro", erro, atualizado_em: new Date().toISOString() })
    .eq("perfil_id", perfilId);
  if (error) console.error("Google: não foi possível guardar o erro da conta", error.message);
}

async function registarFalha(admin, { marcacao, perfilId, erro, agora }) {
  const { data: antes } = await admin
    .from("google_falhas")
    .select("id, tentativas")
    .eq("marcacao_id", marcacao.id)
    .eq("acao", "sincronizar")
    .maybeSingle();
  const tentativas = (antes?.tentativas ?? 0) + 1;
  const linha = {
    empresa_id: marcacao.empresa_id,
    perfil_id: perfilId ?? null,
    marcacao_id: marcacao.id,
    acao: "sincronizar",
    erro: textoErro(erro),
    tentativas,
    proxima_em: new Date(agora + esperaDepoisDeFalhas(tentativas)).toISOString(),
    atualizado_em: new Date(agora).toISOString(),
  };
  const { error } = antes
    ? await admin.from("google_falhas").update(linha).eq("id", antes.id)
    : await admin.from("google_falhas").insert(linha);
  if (error) console.error("Google: não ficou no registo de falhas", error.message);
}

// Acerta UMA marcação (já lida, com o lead em "clientes"). Devolve "feito" | "falhou" | "saltado".
// Nunca lança erro.
export async function acertarMarcacao({ admin, marcacao, contas, tokenDe, fetchFn = fetch, agora = Date.now(), site = siteParaLinks() }) {
  const lead = marcacao.clientes;
  const contaAlvo = lead?.responsavel_id ? contas.get(lead.responsavel_id) : null;
  const alvo = contaAlvo && contaAlvo.estado === "ligada" ? contaAlvo.perfil_id : null;
  const passos = planoMarcacao({ marcacao, alvo, agora });

  const guardado = {
    google_evento_id: marcacao.google_evento_id ?? null,
    google_perfil_id: marcacao.google_perfil_id ?? null,
    google_inicio: marcacao.google_inicio ?? null,
    google_fim: marcacao.google_fim ?? null,
  };
  let perfilDaFalha = null;
  try {
    for (const passo of passos) {
      perfilDaFalha = passo.perfilId;
      if (passo.acao === "nada") continue;
      const conta = contas.get(passo.perfilId);
      if (passo.acao === "apagar") {
        // a pessoa já desligou o Google: o evento ficou para trás (não há como lá chegar)
        if (conta) await apagarEvento({ token: await tokenDe(conta), eventoId: passo.eventoId, fetchFn });
        Object.assign(guardado, { google_evento_id: null, google_perfil_id: null, google_inicio: null, google_fim: null });
        continue;
      }
      const evento = montarEvento({ marcacao, lead, site });
      const token = await tokenDe(conta);
      const id =
        passo.acao === "criar"
          ? await criarEvento({ token, evento, id: passo.eventoId, fetchFn })
          : await atualizarEvento({ token, eventoId: passo.eventoId, evento, fetchFn }).catch((e) => {
              // o evento foi apagado à mão na Google: cria-se outra vez
              if (e instanceof ErroGoogle && e.tipo === "nao_existe") return criarEvento({ token, evento, id: passo.eventoId, fetchFn });
              throw e;
            });
      Object.assign(guardado, { google_evento_id: id, google_perfil_id: passo.perfilId, google_inicio: marcacao.inicio, google_fim: marcacao.fim });
    }
  } catch (e) {
    // guarda o que já ficou feito (ex.: apagou do calendário antigo) e regista a falha
    await admin.from("marcacoes").update(guardado).eq("id", marcacao.id);
    await registarFalha(admin, { marcacao, perfilId: perfilDaFalha, erro: e, agora });
    return "falhou";
  }

  // 1) o que está na Google; 2) "já não está pendente", só se a marcação não mudou entretanto
  //    (se mudou, continua pendente e a volta seguinte trata dela)
  const { error: e1 } = await admin.from("marcacoes").update(guardado).eq("id", marcacao.id);
  if (e1) console.error("Google: evento acertado, mas não ficou na marcação", e1.message);
  await admin
    .from("marcacoes")
    .update({ google_pendente: false })
    .eq("id", marcacao.id)
    .eq("estado", marcacao.estado)
    .eq("inicio", marcacao.inicio)
    .eq("fim", marcacao.fim)
    .eq("cliente_id", marcacao.cliente_id);
  await admin.from("google_falhas").delete().eq("marcacao_id", marcacao.id).eq("acao", "sincronizar");
  return "feito";
}

const COLUNAS =
  "id, empresa_id, cliente_id, inicio, fim, nota, estado, google_evento_id, google_perfil_id, google_inicio, google_fim, clientes(id, nome, email, telefone, responsavel_id)";

// Acerta as marcações pendentes (de uma empresa ou de todas). Respeita a espera das que falharam,
// a não ser que "ids" diga quais tratar já (ex.: a marcação acabada de criar).
export async function sincronizarMarcacoes({ admin, fetchFn = fetch, env = process.env, empresaId, ids, limite = 50, agora = Date.now() } = {}) {
  const resumo = { feitos: 0, falhas: 0, saltados: 0 };
  if (!googleConfigurado(env)) return resumo;

  let consulta = admin.from("marcacoes").select(COLUNAS).eq("google_pendente", true).order("inicio").limit(limite);
  if (empresaId) consulta = consulta.eq("empresa_id", empresaId);
  if (ids?.length) consulta = consulta.in("id", ids);
  const { data: marcacoes, error } = await consulta;
  if (error) throw error;
  if (!marcacoes?.length) return resumo;

  // as que falharam há pouco esperam pela sua vez
  const { data: falhas } = await admin
    .from("google_falhas")
    .select("marcacao_id, proxima_em")
    .eq("acao", "sincronizar")
    .in("marcacao_id", marcacoes.map((m) => m.id));
  const aEsperar = new Set((falhas ?? []).filter((f) => !ids?.length && new Date(f.proxima_em).getTime() > agora).map((f) => f.marcacao_id));

  const pessoas = [...new Set(marcacoes.flatMap((m) => [m.clientes?.responsavel_id, m.google_perfil_id]).filter(Boolean))];
  const { data: linhas } = pessoas.length
    ? await admin.from("google_contas").select("perfil_id, empresa_id, estado, refresh_token_cifrado").in("perfil_id", pessoas)
    : { data: [] };
  // só contas da MESMA empresa da marcação contam (nunca um calendário de outra empresa)
  const contasDe = (empresa) => new Map((linhas ?? []).filter((c) => c.empresa_id === empresa).map((c) => [c.perfil_id, c]));
  const tokenDe = cacheTokens({ admin, fetchFn, env });
  const site = siteParaLinks(env);

  for (const m of marcacoes) {
    if (aEsperar.has(m.id)) {
      resumo.saltados++;
      continue;
    }
    const r = await acertarMarcacao({ admin, marcacao: m, contas: contasDe(m.empresa_id), tokenDe, fetchFn, agora, site });
    if (r === "feito") resumo.feitos++;
    else if (r === "falhou") resumo.falhas++;
    else resumo.saltados++;
  }
  return resumo;
}

// Eventos de marcações que já não existem (apagadas com o lead): apaga-os na Google.
export async function apagarOrfaos({ admin, fetchFn = fetch, env = process.env, agora = Date.now(), limite = 50 } = {}) {
  const resumo = { apagados: 0, falhas: 0 };
  if (!googleConfigurado(env)) return resumo;
  const { data: fila } = await admin
    .from("google_falhas")
    .select("id, perfil_id, empresa_id, evento_id, tentativas")
    .eq("acao", "apagar")
    .lte("proxima_em", new Date(agora).toISOString())
    .limit(limite);
  if (!fila?.length) return resumo;
  const { data: linhas } = await admin
    .from("google_contas")
    .select("perfil_id, empresa_id, estado, refresh_token_cifrado")
    .in("perfil_id", [...new Set(fila.map((f) => f.perfil_id).filter(Boolean))]);
  const contas = new Map((linhas ?? []).map((c) => [c.perfil_id, c]));
  const tokenDe = cacheTokens({ admin, fetchFn, env });

  for (const f of fila) {
    const conta = contas.get(f.perfil_id);
    try {
      if (conta && conta.empresa_id === f.empresa_id && f.evento_id) {
        await apagarEvento({ token: await tokenDe(conta), eventoId: f.evento_id, fetchFn });
      }
      await admin.from("google_falhas").delete().eq("id", f.id);
      resumo.apagados++;
    } catch (e) {
      resumo.falhas++;
      const tentativas = (f.tentativas ?? 0) + 1;
      if (tentativas >= MAX_TENTATIVAS_APAGAR) {
        await admin.from("google_falhas").delete().eq("id", f.id); // desiste: o evento fica no calendário
      } else {
        await admin
          .from("google_falhas")
          .update({
            tentativas,
            erro: textoErro(e),
            proxima_em: new Date(agora + esperaDepoisDeFalhas(tentativas)).toISOString(),
            atualizado_em: new Date(agora).toISOString(),
          })
          .eq("id", f.id);
      }
    }
  }
  return resumo;
}

// Uma volta completa (cron de hora a hora). Nunca lança erro: devolve o resumo.
export async function correrGoogle({ admin, fetchFn = fetch, env = process.env, ensaio = false, agora = Date.now() } = {}) {
  if (!googleConfigurado(env)) return { ligado: false };
  if (ensaio) {
    const { count } = await admin.from("marcacoes").select("id", { count: "exact", head: true }).eq("google_pendente", true);
    return { ligado: true, ensaio: true, pendentes: count ?? 0 };
  }
  try {
    const marcacoes = await sincronizarMarcacoes({ admin, fetchFn, env, agora, limite: 100 });
    const orfaos = await apagarOrfaos({ admin, fetchFn, env, agora });
    return { ligado: true, marcacoes, orfaos };
  } catch (e) {
    console.error("Google: a volta falhou", textoErro(e));
    return { ligado: true, erro: "A sincronização com a Google falhou nesta volta." };
  }
}

// Depois de marcar/cancelar (Server Actions, dentro de after()): tenta já. Nunca lança erro.
export async function sincronizarAgora({ admin, empresaId, ids, fetchFn = fetch, env = process.env }) {
  if (!googleConfigurado(env)) return null;
  try {
    return await sincronizarMarcacoes({ admin, fetchFn, env, empresaId, ids, limite: 20 });
  } catch (e) {
    console.error("Google: sincronização imediata falhou (fica para o cron)", textoErro(e));
    return null;
  }
}

// ---------- access token em memória (só para as horas ocupadas da página pública) ----------
// Cada access token dura ~1 h: guarda-se ~50 min, só na memória deste servidor (nunca na base de
// dados, na cache partilhada do Next nem no browser). A chave inclui o token cifrado: se a pessoa
// voltar a ligar a conta, o antigo deixa de ser usado.
const TOKEN_MEMORIA_MS = 50 * 60 * 1000;
const tokensEmMemoria = new Map();

export function limparTokensEmMemoria() {
  tokensEmMemoria.clear();
}

async function tokenEmMemoria(conta, { fetchFn, env, agora = Date.now() }) {
  const chave = `${conta.perfil_id}:${conta.refresh_token_cifrado}`;
  const guardado = tokensEmMemoria.get(chave);
  if (guardado && guardado.ate > agora) return guardado.token;
  const token = await renovarToken({
    refreshToken: decifrar(conta.refresh_token_cifrado),
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    fetchFn,
  });
  for (const k of tokensEmMemoria.keys()) if (k.startsWith(`${conta.perfil_id}:`)) tokensEmMemoria.delete(k);
  tokensEmMemoria.set(chave, { token, ate: agora + TOKEN_MEMORIA_MS });
  return token;
}

const BLOCO_OCUPADOS_MS = 31 * 86400000; // pede-se à Google em blocos de 31 dias

// Horas ocupadas na Google do responsável das marcações (o dono da empresa), para a página
// pública. Se a Google falhar ou não estiver ligada, devolve [] (as horas aparecem como hoje).
// Usada através de lib/google/ocupados.js (com cache por empresa); nunca devolve o token.
export async function ocupadosNaGoogle({ admin, empresaId, de, ate, fetchFn = fetch, env = process.env, tempoLimiteMs = 2500 }) {
  if (!googleConfigurado(env)) return [];
  try {
    const { data: empresa } = await admin.from("empresas").select("dono_id").eq("id", empresaId).maybeSingle();
    if (!empresa?.dono_id) return [];
    const { data: conta } = await admin
      .from("google_contas")
      .select("perfil_id, empresa_id, estado, refresh_token_cifrado, scopes")
      .eq("perfil_id", empresa.dono_id)
      .eq("empresa_id", empresaId)
      .eq("estado", "ligada")
      .maybeSingle();
    if (!conta || !String(conta.scopes ?? "").includes("calendar.freebusy")) return [];
    const sinal = AbortSignal.timeout(tempoLimiteMs);
    const comSinal = (url, o) => fetchFn(url, { ...o, signal: sinal });
    const token = await tokenEmMemoria(conta, { fetchFn: comSinal, env });
    const inicio = new Date(de).getTime();
    const fim = new Date(ate).getTime();
    const blocos = [];
    for (let t = inicio; t < fim; t += BLOCO_OCUPADOS_MS) blocos.push([t, Math.min(t + BLOCO_OCUPADOS_MS, fim)]);
    const partes = await Promise.all(blocos.map(([a, b]) => horasOcupadas({ token, de: a, ate: b, fetchFn, signal: sinal })));
    return partes.flat();
  } catch (e) {
    // token revogado: não se volta a usar o que está em memória
    if (e instanceof ErroGoogle && e.tipo === "autorizacao") tokensEmMemoria.clear();
    console.error("Google: horas ocupadas indisponíveis", textoErro(e));
    return [];
  }
}
