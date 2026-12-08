// Automações que precisam do servidor da app (e não só da base de dados), porque enviam
// e-mails pela conta SMTP de cada pessoa (migração 50):
//   1) lembrete da marcação ao cliente, na véspera (~24 h antes);
//   2) seguimento dos leads sem contacto há X dias (tarefa e, se escolhido, e-mail).
// Corre de hora a hora: o pg_cron chama POST /api/automacoes/correr (job "automacoes-seguimento").
// Usa a chave secreta (sem sessão): cada consulta filtra pela empresa certa.
// As regras (quem recebe, quando, textos) estão em lib/seguimento.js, testadas com npm test.
//
// Modo de ensaio (ensaio = true): lê tudo e devolve o que FARIA, sem enviar e-mails nem
// escrever nada na base de dados.

import { criarClienteAdmin } from "@/lib/supabase/admin";
import { eEmail } from "@/lib/validacao";
import { estadoPlano } from "@/lib/planos";
import { limiteDia } from "@/lib/email/servidores";
import { enviadosHoje, enviarPelaConta, lerPassword, remetente } from "@/lib/email/enviar";
import { diaEmLisboa } from "@/lib/marcacoes";
import { correrGoogle } from "@/lib/google/sincronizar";
import {
  LEMBRETE_ANTES_H,
  LEMBRETE_MINIMO_H,
  TITULO_SEGUIMENTO,
  emailLembrete,
  emailSeguimento,
  escolherRemetente,
  fimDoLembrete,
  horaDeSeguimento,
  ordemRemetentes,
  precisaLembrete,
  precisaSeguimento,
  tituloTarefaLembrete,
} from "@/lib/seguimento";

const HORA = 3600000;
const PARAR_AOS_MS = 50000; // a rota tem 60 s: pára de enviar aos ~50 s (o resto fica para a próxima hora)

// ---------- dados de cada empresa (lidos uma vez por volta) ----------
async function lerEmpresas(admin, ids) {
  const [{ data: empresas }, { data: admins }, { data: contas }] = await Promise.all([
    admin.from("empresas").select("id, nome, dono_id, plano, teste_ate").in("id", ids),
    admin.from("perfis").select("id, empresa_id, nome, email_modelo, papel").in("empresa_id", ids).order("nome"),
    admin.from("contas_email").select("*").in("empresa_id", ids),
  ]);
  const mapa = new Map();
  for (const e of empresas ?? []) {
    const plano = estadoPlano(e);
    mapa.set(e.id, {
      ...e,
      bloqueada: plano.bloqueada,
      limite: limiteDia(plano.pro),
      admins: (admins ?? []).filter((p) => p.empresa_id === e.id && p.papel === "admin").map((p) => p.id),
      perfis: new Map((admins ?? []).filter((p) => p.empresa_id === e.id).map((p) => [p.id, p])),
      contas: new Map((contas ?? []).filter((c) => c.empresa_id === e.id).map((c) => [c.perfil_id, c])),
    });
  }
  return mapa;
}

// conta dos envios de hoje por pessoa (lida só quando é precisa; somada a cada envio)
function contadorEnvios(admin) {
  const enviados = new Map();
  return {
    enviados,
    async carregar(ids) {
      for (const id of ids) {
        if (!enviados.has(id)) {
          const n = await enviadosHoje(admin, id);
          if (n !== null) enviados.set(id, n);
        }
      }
    },
    somar(id) {
      enviados.set(id, (enviados.get(id) ?? 0) + 1);
    },
  };
}

// Envia um e-mail a um lead pela conta de "perfilId" e regista-o como um envio normal:
// tabela emails (conversa) e histórico do lead. Devolve { ok: true } ou { erro }.
async function enviarERegistar(admin, { empresa, perfilId, lead, assunto, corpo }) {
  const conta = empresa.contas.get(perfilId);
  const { password, erro } = lerPassword(conta);
  if (erro) return { erro };
  const mensagem = {
    from: remetente(conta),
    to: { name: lead.nome, address: lead.email },
    subject: assunto,
    text: corpo,
  };
  const envio = await enviarPelaConta(conta, password, mensagem);
  if (envio.erro) return { erro: envio.erro };

  const [{ error: e1 }, { error: e2 }] = await Promise.all([
    admin.from("emails").insert({
      empresa_id: empresa.id,
      cliente_id: lead.id,
      autor_id: perfilId,
      direcao: "enviado",
      de: conta.email,
      para: lead.email,
      assunto,
      corpo,
      message_id: envio.info.messageId ?? null,
      anexos: [],
    }),
    admin.from("interacoes").insert({
      empresa_id: empresa.id,
      cliente_id: lead.id,
      autor_id: perfilId,
      tipo: "email",
      nota: `E-mail enviado: ${assunto}`.slice(0, 5000),
    }),
  ]);
  if (e1) console.error("Automações: e-mail enviado, mas não ficou na tabela emails", e1);
  if (e2) console.error("Automações: e-mail enviado, mas não ficou no histórico", e2);
  return { ok: true };
}

const registar = (admin, linha) =>
  admin
    .from("automacoes_log")
    .insert(linha)
    .then(({ error }) => error && console.error("Automações: não ficou no registo", error));

// ---------- 1) lembretes das marcações ----------
export async function correrLembretes({ admin, ensaio, agora, inicioVolta }) {
  const resumo = { enviados: 0, tarefas: 0, erros: 0, saltados: 0, lista: [] };

  const { data: ligadas } = await admin.from("automacoes").select("empresa_id").eq("lembrete_ligado", true);
  const ids = (ligadas ?? []).map((l) => l.empresa_id);
  if (!ids.length) return resumo;

  const { data: marcacoes, error } = await admin
    .from("marcacoes")
    .select("id, empresa_id, inicio, fim, estado, lembrete_em, clientes(id, nome, email, responsavel_id)")
    .in("empresa_id", ids)
    .eq("estado", "marcada")
    .is("lembrete_em", null)
    .gt("inicio", new Date(agora.getTime() + LEMBRETE_MINIMO_H * HORA).toISOString())
    .lte("inicio", new Date(agora.getTime() + LEMBRETE_ANTES_H * HORA).toISOString())
    .order("inicio")
    .limit(300);
  if (error) throw error;
  const pendentes = (marcacoes ?? []).filter((m) => m.clientes && precisaLembrete(m, agora));
  if (!pendentes.length) return resumo;

  const empresas = await lerEmpresas(admin, [...new Set(pendentes.map((m) => m.empresa_id))]);
  const contador = contadorEnvios(admin);

  for (const m of pendentes) {
    if (Date.now() - inicioVolta > PARAR_AOS_MS) break;
    const empresa = empresas.get(m.empresa_id);
    const lead = m.clientes;
    if (!empresa || empresa.bloqueada) {
      resumo.saltados++;
      continue;
    }

    const ordem = ordemRemetentes({ responsavelId: lead.responsavel_id, donoId: empresa.dono_id, admins: empresa.admins });
    const comConta = new Set(empresa.contas.keys());
    await contador.carregar(ordem.filter((id) => comConta.has(id)));
    const quem = eEmail(lead.email ?? "") ? escolherRemetente({ ordem, comConta, enviados: contador.enviados, limite: empresa.limite }) : null;
    // a tarefa (quando não sai e-mail) fica para o responsável; lead sem responsável -> o dono
    const paraTarefa = lead.responsavel_id ?? empresa.dono_id ?? empresa.admins[0] ?? null;
    const texto = quem
      ? emailLembrete({
          nome: lead.nome,
          empresa: empresa.nome,
          inicio: m.inicio,
          fim: m.fim,
          assinatura: empresa.contas.get(quem).assinatura ?? "",
          remetente: empresa.contas.get(quem).nome_remetente ?? empresa.perfis.get(quem)?.nome ?? "",
          agora,
        })
      : null;

    resumo.lista.push({
      marcacao: m.id,
      lead: lead.id,
      inicio: m.inicio,
      acao: quem ? "email" : "tarefa",
      de: quem ? empresa.contas.get(quem).email : null,
      assunto: texto?.assunto ?? tituloTarefaLembrete(lead.nome, m.inicio, agora),
    });
    if (ensaio) {
      quem ? resumo.enviados++ : resumo.tarefas++;
      if (quem) contador.somar(quem);
      continue;
    }

    // marca primeiro (só passa se ainda ninguém marcou): nunca sai mais de um lembrete,
    // mesmo que duas voltas do cron se cruzem
    const { data: marcada } = await admin
      .from("marcacoes")
      .update({ lembrete_em: new Date().toISOString() })
      .eq("id", m.id)
      .eq("estado", "marcada")
      .is("lembrete_em", null)
      .select("id");
    if (!marcada?.length) {
      resumo.saltados++;
      continue;
    }

    let enviado = false;
    let tarefaCriada = false;
    if (quem) {
      const r = await enviarERegistar(admin, { empresa, perfilId: quem, lead, assunto: texto.assunto, corpo: texto.corpo });
      if (r.ok) {
        enviado = true;
        contador.somar(quem);
      } else {
        resumo.erros++;
        console.error("Automações: o lembrete não saiu", m.id, r.erro);
      }
    }
    if (!enviado) {
      // sem conta ligada (ou o envio falhou): fica a tarefa para alguém avisar o cliente
      const { error: erroTarefa } = await admin.from("tarefas").insert({
        empresa_id: empresa.id,
        cliente_id: lead.id,
        responsavel_id: paraTarefa,
        titulo: tituloTarefaLembrete(lead.nome, m.inicio, agora),
        data_limite: diaEmLisboa(agora),
      });
      if (erroTarefa) console.error("Automações: não foi possível criar a tarefa do lembrete", m.id, erroTarefa);
      else tarefaCriada = true;
    }

    const fim = fimDoLembrete({ enviado, tentouEmail: Boolean(quem), tarefaCriada });
    // um envio falhado já foi contado em "erros" acima: não se conta duas vezes
    if (!(fim.conta === "erros" && quem)) resumo[fim.conta]++;
    if (fim.repor) {
      // nem e-mail nem tarefa: a marcação volta a ficar sem lembrete e a volta seguinte tenta outra vez
      const { error: erroRepor } = await admin.from("marcacoes").update({ lembrete_em: null }).eq("id", m.id);
      if (erroRepor) console.error("Automações: não foi possível repor o lembrete", m.id, erroRepor);
    }
    await registar(admin, {
      empresa_id: empresa.id,
      cliente_id: lead.id,
      tipo: "lembrete_marcacao",
      estado: fim.estado,
      perfil_id: enviado ? quem : paraTarefa,
    });
  }
  return resumo;
}

// ---------- 2) seguimento sem resposta ----------
export async function correrSeguimentos({ admin, ensaio, agora, inicioVolta }) {
  const resumo = { tarefas: 0, emails: 0, erros: 0, saltados: 0, foraDeHoras: false, lista: [] };
  if (!horaDeSeguimento(agora)) {
    resumo.foraDeHoras = true;
    if (!ensaio) return resumo; // em ensaio mostra na mesma o que faria
  }

  const { data: candidatos, error } = await admin.rpc("seguimento_candidatos");
  if (error) throw error;
  if (!candidatos?.length) return resumo;

  const ids = [...new Set(candidatos.map((c) => c.empresa_id))];
  const [empresas, { data: configs }] = await Promise.all([
    lerEmpresas(admin, ids),
    admin.from("automacoes").select("empresa_id, seguimento_dias, seguimento_email, seguimento_modelo_id").in("empresa_id", ids),
  ]);
  const idsModelos = (configs ?? []).filter((c) => c.seguimento_email && c.seguimento_modelo_id).map((c) => c.seguimento_modelo_id);
  const { data: modelos } = idsModelos.length
    ? await admin.from("email_modelos").select("id, empresa_id, assunto, corpo").in("id", idsModelos)
    : { data: [] };
  const config = new Map((configs ?? []).map((c) => [c.empresa_id, c]));
  const contador = contadorEnvios(admin);

  for (const lead of candidatos) {
    if (Date.now() - inicioVolta > PARAR_AOS_MS) break;
    const empresa = empresas.get(lead.empresa_id);
    const c = config.get(lead.empresa_id);
    if (!empresa || empresa.bloqueada || !c || !precisaSeguimento(lead, c.seguimento_dias, agora)) continue;

    // e-mail só pela conta do RESPONSÁVEL, com o modelo escolhido (da mesma empresa)
    const modelo = c.seguimento_email ? (modelos ?? []).find((m) => m.id === c.seguimento_modelo_id && m.empresa_id === empresa.id) : null;
    let quem = null;
    if (modelo && eEmail(lead.email ?? "") && empresa.contas.has(lead.responsavel_id)) {
      await contador.carregar([lead.responsavel_id]);
      quem = escolherRemetente({ ordem: [lead.responsavel_id], comConta: new Set(empresa.contas.keys()), enviados: contador.enviados, limite: empresa.limite });
    }
    const pessoa = empresa.perfis.get(lead.responsavel_id);
    const texto = quem
      ? emailSeguimento({
          modelo,
          inicio: pessoa?.email_modelo ?? "",
          assinatura: empresa.contas.get(quem).assinatura ?? "",
          nome: lead.nome,
          empresa: empresa.nome,
          eu: pessoa?.nome ?? "",
          agora,
        })
      : null;

    resumo.lista.push({ lead: lead.cliente_id, ultimoContacto: lead.ultimo_contacto, email: Boolean(quem), assunto: texto?.assunto ?? null });
    if (ensaio) {
      resumo.tarefas++;
      if (quem) {
        resumo.emails++;
        contador.somar(quem);
      }
      continue;
    }

    const { error: erroTarefa } = await admin.from("tarefas").insert({
      empresa_id: empresa.id,
      cliente_id: lead.cliente_id,
      responsavel_id: lead.responsavel_id,
      titulo: TITULO_SEGUIMENTO,
      data_limite: diaEmLisboa(agora),
    });
    if (erroTarefa) {
      // 23505 = já há uma "Fazer seguimento" aberta (índice único, migração 52): outra volta do
      // cron tratou este lead ao mesmo tempo. Salta-o, sem e-mail nem registo.
      if (erroTarefa.code === "23505") {
        resumo.saltados++;
        continue;
      }
      resumo.erros++;
      console.error("Automações: não foi possível criar a tarefa de seguimento", erroTarefa);
      continue;
    }
    resumo.tarefas++;

    let enviado = false;
    if (quem) {
      const r = await enviarERegistar(admin, {
        empresa,
        perfilId: quem,
        lead: { id: lead.cliente_id, nome: lead.nome, email: lead.email },
        assunto: texto.assunto,
        corpo: texto.corpo,
      });
      if (r.ok) {
        enviado = true;
        contador.somar(quem);
        resumo.emails++;
      } else {
        resumo.erros++;
        console.error("Automações: o e-mail de seguimento não saiu", lead.cliente_id, r.erro);
      }
    }
    await registar(admin, {
      empresa_id: empresa.id,
      cliente_id: lead.cliente_id,
      tipo: "seguimento",
      estado: enviado ? "enviado" : "feito",
      perfil_id: lead.responsavel_id,
    });
  }
  return resumo;
}

// ---------- uma volta completa (chamada pela rota do cron) ----------
export async function correrAutomatismos({ ensaio = false, agora = new Date() } = {}) {
  const admin = criarClienteAdmin();
  const inicioVolta = Date.now();
  const lembretes = await correrLembretes({ admin, ensaio, agora, inicioVolta });
  const seguimentos = await correrSeguimentos({ admin, ensaio, agora, inicioVolta });
  // Google Calendar (migração 54): volta a tentar o que falhou e acerta o que mudou (ex.: lead
  // aceite na Entrada). Sem as variáveis GOOGLE_* não faz nada. Nunca lança erro.
  const google = await correrGoogle({ admin, ensaio, agora: agora.getTime() });
  return { ensaio, agora: agora.toISOString(), lembretes, seguimentos, google };
}
