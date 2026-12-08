// Testes do seguimento automático (lib/seguimento.js). Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emailLembrete,
  emailSeguimento,
  eDiasSeguimento,
  escolherRemetente,
  fimDoLembrete,
  horaDeLembrete,
  horaDeSeguimento,
  ordemRemetentes,
  palavraDia,
  precisaLembrete,
  precisaSeguimento,
  proximaJanelaLembrete,
  tituloTarefaLembrete,
} from "../lib/seguimento.js";

const H = 3600000;
const marcacao = (inicio, extra = {}) => ({ estado: "marcada", lembrete_em: null, inicio, ...extra });

test("lembrete: só dentro da janela das 24 h (e com mais de 2 h de folga)", () => {
  const inicio = "2026-12-10T15:00:00.000Z"; // 15:00 em Lisboa (inverno)
  const em = (horasAntes) => new Date(new Date(inicio).getTime() - horasAntes * H);
  assert.equal(precisaLembrete(marcacao(inicio), em(25)), false); // ainda cedo
  assert.equal(precisaLembrete(marcacao(inicio), em(24)), true); // exatamente 24 h antes
  assert.equal(precisaLembrete(marcacao(inicio), em(23.5)), true); // o cron atrasou-se
  assert.equal(precisaLembrete(marcacao(inicio), em(3)), true); // marcada há pouco: ainda vai a tempo
  assert.equal(precisaLembrete(marcacao(inicio), em(2)), false); // em cima da hora
  assert.equal(precisaLembrete(marcacao(inicio), em(-1)), false); // já passou
});

test("lembrete: canceladas e as que já receberam nunca recebem", () => {
  const inicio = "2026-12-10T15:00:00.000Z";
  const agora = new Date("2026-12-09T15:30:00.000Z");
  assert.equal(precisaLembrete(marcacao(inicio, { estado: "cancelada" }), agora), false);
  assert.equal(precisaLembrete(marcacao(inicio, { lembrete_em: "2026-12-09T15:00:00.000Z" }), agora), false);
  assert.equal(precisaLembrete(null, agora), false);
  assert.equal(precisaLembrete(marcacao("lixo"), agora), false);
});

test("lembrete: um só lembrete em voltas seguidas do cron (de hora a hora)", () => {
  const m = marcacao("2026-12-10T15:00:00.000Z");
  let enviados = 0;
  for (let h = 30; h >= 0; h--) {
    const agora = new Date(new Date(m.inicio).getTime() - h * H + 2 * 60000); // cron às HH:02
    if (precisaLembrete(m, agora)) {
      enviados++;
      m.lembrete_em = agora.toISOString(); // marcado na base de dados
    }
  }
  assert.equal(enviados, 1);
});

test("lembrete: mudança da hora (março e outubro) não estraga a janela nem o 'amanhã'", () => {
  // segunda 29/3/2027 às 10:00 em Lisboa (já hora de verão, UTC+1) = 09:00 UTC.
  // A hora mudou na madrugada de domingo 28/3.
  const marco = "2027-03-29T09:00:00.000Z";
  const vesperaMarco = new Date("2027-03-28T09:00:00.000Z"); // domingo 10:00 em Lisboa
  assert.equal(precisaLembrete(marcacao(marco), vesperaMarco), true);
  assert.equal(palavraDia(marco, vesperaMarco), "amanhã");
  assert.match(emailLembrete({ nome: "Ana", empresa: "X", inicio: marco, fim: marco, agora: vesperaMarco }).assunto, /amanhã às 10:00$/);

  // segunda 26/10/2026 às 10:00 em Lisboa (já hora de inverno, UTC+0) = 10:00 UTC.
  // A hora mudou na madrugada de domingo 25/10.
  const outubro = "2026-10-26T10:00:00.000Z";
  const vesperaOut = new Date("2026-10-25T10:00:00.000Z");
  assert.equal(precisaLembrete(marcacao(outubro), vesperaOut), true);
  assert.equal(palavraDia(outubro, vesperaOut), "amanhã");
  assert.match(emailLembrete({ nome: "Ana", empresa: "X", inicio: outubro, fim: outubro, agora: vesperaOut }).assunto, /amanhã às 10:00$/);
});

test("lembrete: 'hoje' e 'amanhã' contam pelos dias de Portugal, não pelos de UTC", () => {
  // 23:30 UTC de 9/7 já é 00:30 de 10/7 em Lisboa (verão)
  assert.equal(palavraDia("2026-07-10T08:00:00.000Z", new Date("2026-07-09T23:30:00.000Z")), "hoje");
  assert.equal(palavraDia("2026-07-10T08:00:00.000Z", new Date("2026-07-09T22:30:00.000Z")), "amanhã");
  assert.equal(palavraDia("2026-07-12T08:00:00.000Z", new Date("2026-07-09T22:30:00.000Z")), null);
});

test("lembrete: texto do e-mail", () => {
  const { assunto, corpo } = emailLembrete({
    nome: "Ana Maria Silva",
    empresa: "Clínica Sorriso",
    inicio: "2026-12-10T15:30:00.000Z",
    fim: "2026-12-10T16:00:00.000Z",
    assinatura: "Rui Costa\nClínica Sorriso",
    agora: new Date("2026-12-09T16:00:00.000Z"),
  });
  assert.equal(assunto, "Lembrete: a sua marcação amanhã às 15:30");
  assert.match(corpo, /^Olá Ana,/);
  assert.match(corpo, /marcação com Clínica Sorriso amanhã, quinta-feira, 10 de dezembro às 15:30 \(hora de Portugal\)/);
  assert.match(corpo, /https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  assert.match(corpo, /dates=20261210T153000Z%2F20261210T160000Z/);
  assert.match(corpo, /Rui Costa\nClínica Sorriso$/);

  // sem assinatura: fecha com o nome de quem envia e o da empresa
  const sem = emailLembrete({ nome: "", empresa: "Clínica", inicio: "2026-12-10T15:30:00.000Z", fim: "2026-12-10T16:00:00.000Z", remetente: "Rui", agora: new Date("2026-12-10T09:00:00.000Z") });
  assert.equal(sem.assunto, "Lembrete: a sua marcação hoje às 15:30");
  assert.match(sem.corpo, /^Olá,/);
  assert.match(sem.corpo, /Rui\nClínica$/);
});

test("lembrete: título da tarefa quando não há conta de e-mail", () => {
  assert.equal(tituloTarefaLembrete("Ana Silva"), "Lembrar Ana Silva da marcação de amanhã");
  assert.ok(tituloTarefaLembrete("x".repeat(300)).length <= 200);
});

test("remetente: responsável, depois o dono, depois um administrador", () => {
  const ordem = ordemRemetentes({ responsavelId: "c1", donoId: "d", admins: ["d", "a1", "a2"] });
  assert.deepEqual(ordem, ["c1", "d", "a1", "a2"]);
  assert.deepEqual(ordemRemetentes({ responsavelId: null, donoId: "d", admins: ["a1"] }), ["d", "a1"]);

  const enviados = new Map([["c1", 0], ["d", 0], ["a1", 0], ["a2", 0]]);
  assert.equal(escolherRemetente({ ordem, comConta: new Set(["c1", "a1"]), enviados, limite: 100 }), "c1");
  assert.equal(escolherRemetente({ ordem, comConta: new Set(["a2", "d"]), enviados, limite: 100 }), "d");
  assert.equal(escolherRemetente({ ordem, comConta: new Set(["a2"]), enviados, limite: 100 }), "a2");
  assert.equal(escolherRemetente({ ordem, comConta: new Set(), enviados, limite: 100 }), null); // ninguém: fica a tarefa
});

test("remetente: quem chegou ao limite do dia fica de fora", () => {
  const ordem = ["c1", "d"];
  const comConta = new Set(["c1", "d"]);
  assert.equal(escolherRemetente({ ordem, comConta, enviados: new Map([["c1", 100], ["d", 3]]), limite: 100 }), "d");
  assert.equal(escolherRemetente({ ordem, comConta, enviados: new Map([["c1", 100], ["d", 100]]), limite: 100 }), null);
  assert.equal(escolherRemetente({ ordem, comConta, enviados: new Map([["c1", 120]]), limite: 400 }), "c1"); // Pro
  // contagem falhou (sem número): não arrisca passar o limite
  assert.equal(escolherRemetente({ ordem: ["c1"], comConta, enviados: new Map(), limite: 100 }), null);
});

const agora = new Date("2026-12-08T10:00:00.000Z");
const diasAtras = (n) => new Date(agora.getTime() - n * 24 * H).toISOString();
const lead = (extra = {}) => ({
  estado: "negociacao",
  responsavel_id: "c1",
  ultimo_contacto: diasAtras(4),
  tem_tarefa_aberta: false,
  ultimo_seguimento: null,
  ...extra,
});

test("seguimento: lead ativo sem contacto há X dias recebe a tarefa", () => {
  assert.equal(precisaSeguimento(lead(), 3, agora), true);
  assert.equal(precisaSeguimento(lead({ estado: "novo" }), 3, agora), true);
  assert.equal(precisaSeguimento(lead({ ultimo_contacto: diasAtras(3) }), 3, agora), true); // exatamente 3 dias
  assert.equal(precisaSeguimento(lead({ ultimo_contacto: diasAtras(2.9) }), 3, agora), false); // ainda não
});

test("seguimento: ganhos, perdidos e leads da Entrada ficam de fora", () => {
  assert.equal(precisaSeguimento(lead({ estado: "ativo" }), 3, agora), false);
  assert.equal(precisaSeguimento(lead({ estado: "perdido" }), 3, agora), false);
  assert.equal(precisaSeguimento(lead({ responsavel_id: null }), 3, agora), false);
});

test("seguimento: sem duplicar tarefas e no máximo uma vez por período", () => {
  assert.equal(precisaSeguimento(lead({ tem_tarefa_aberta: true }), 3, agora), false);
  assert.equal(precisaSeguimento(lead({ ultimo_seguimento: diasAtras(1) }), 3, agora), false);
  assert.equal(precisaSeguimento(lead({ ultimo_seguimento: diasAtras(3) }), 3, agora), true); // novo período

  // voltas do cron de hora a hora durante 2 dias: uma só tarefa enquanto ninguém lhe pega
  const l = lead();
  let tarefas = 0;
  for (let h = 0; h < 48; h++) {
    const t = new Date(agora.getTime() + h * H);
    if (precisaSeguimento(l, 3, t)) {
      tarefas++;
      l.tem_tarefa_aberta = true;
      l.ultimo_seguimento = t.toISOString();
    }
  }
  assert.equal(tarefas, 1);
});

test("seguimento: número de dias entre 1 e 30", () => {
  assert.equal(eDiasSeguimento(1), true);
  assert.equal(eDiasSeguimento("30"), true);
  assert.equal(eDiasSeguimento(0), false);
  assert.equal(eDiasSeguimento(31), false);
  assert.equal(eDiasSeguimento(2.5), false);
  assert.equal(eDiasSeguimento(""), false);
  assert.equal(precisaSeguimento(lead(), 0, agora), false);
});

test("seguimento: só em horas de trabalho, na hora de Portugal", () => {
  assert.equal(horaDeSeguimento(new Date("2026-12-08T09:00:00.000Z")), true); // 9h no inverno
  assert.equal(horaDeSeguimento(new Date("2026-12-08T08:59:00.000Z")), false);
  assert.equal(horaDeSeguimento(new Date("2026-07-08T08:00:00.000Z")), true); // 9h no verão
  assert.equal(horaDeSeguimento(new Date("2026-07-08T18:00:00.000Z")), false); // 19h no verão
  assert.equal(horaDeSeguimento(new Date("2026-12-08T02:00:00.000Z")), false);
});

test("seguimento: e-mail a partir do modelo, com as variáveis preenchidas", () => {
  const { assunto, corpo } = emailSeguimento({
    modelo: { assunto: "Proposta da {empresa}", corpo: "Olá {nome}, ficou alguma dúvida?" },
    inicio: "{saudacao} {nome},",
    assinatura: "Rui\nSorriso",
    nome: "Ana Silva",
    empresa: "Sorriso",
    eu: "Rui Costa",
    agora: new Date("2026-12-08T10:00:00.000Z"),
  });
  assert.equal(assunto, "Proposta da Sorriso");
  assert.equal(corpo, "Bom dia Ana,\n\nOlá Ana, ficou alguma dúvida?\n\nRui\nSorriso");
  // modelo sem assunto: um assunto simples
  assert.equal(emailSeguimento({ modelo: { assunto: "", corpo: "x" }, nome: "A" }).assunto, "Ficou alguma dúvida?");
});

test("lembrete: só sai das 8h às 21h de Lisboa", () => {
  // marcação quinta 10/12 às 15:00 (inverno, Lisboa = UTC)
  const m = () => marcacao("2026-12-10T15:00:00.000Z");
  assert.equal(precisaLembrete(m(), new Date("2026-12-09T15:02:00.000Z")), true); // 15h: dentro
  assert.equal(precisaLembrete(m(), new Date("2026-12-09T20:59:00.000Z")), true); // 20h59: dentro
  assert.equal(precisaLembrete(m(), new Date("2026-12-09T21:02:00.000Z")), false); // 21h: espera
  assert.equal(precisaLembrete(m(), new Date("2026-12-10T03:02:00.000Z")), false); // 3h: espera pelas 8h
  assert.equal(precisaLembrete(m(), new Date("2026-12-10T08:02:00.000Z")), true); // 8h: sai
  // verão (Lisboa = UTC+1): 7h30 em Lisboa ainda é cedo, 8h já pode
  const verao = () => marcacao("2026-07-10T14:00:00.000Z"); // 15:00 em Lisboa
  assert.equal(precisaLembrete(verao(), new Date("2026-07-10T06:30:00.000Z")), false);
  assert.equal(precisaLembrete(verao(), new Date("2026-07-10T07:02:00.000Z")), true);
});

test("lembrete: de noite sai já se a marcação for antes da próxima janela (ou logo a seguir)", () => {
  const noite = new Date("2026-12-09T23:02:00.000Z"); // 23h de quarta em Lisboa
  assert.equal(proximaJanelaLembrete(noite).toISOString(), "2026-12-10T08:00:00.000Z");
  assert.equal(proximaJanelaLembrete(new Date("2026-12-10T05:00:00.000Z")).toISOString(), "2026-12-10T08:00:00.000Z");
  assert.equal(proximaJanelaLembrete(new Date("2026-07-10T05:00:00.000Z")).toISOString(), "2026-07-10T07:00:00.000Z"); // 8h de verão
  // 7h de quinta: às 8h já tinha passado -> sai já
  assert.equal(precisaLembrete(marcacao("2026-12-10T07:00:00.000Z"), noite), true);
  // 10h30: às 8h02 faltariam menos de 2h30 (em cima da hora) -> sai já
  assert.equal(precisaLembrete(marcacao("2026-12-10T10:30:00.000Z"), noite), true);
  assert.equal(horaDeLembrete("2026-12-10T11:00:00.000Z", noite), true); // limite: 8h + 3 h
  // 14h: ainda vai a tempo às 8h -> espera
  assert.equal(precisaLembrete(marcacao("2026-12-10T14:00:00.000Z"), noite), false);
  assert.equal(horaDeLembrete("2026-12-10T11:01:00.000Z", noite), false);
});

test("lembrete: o título da tarefa diz hoje ou amanhã", () => {
  const agora = new Date("2026-12-09T16:00:00.000Z");
  assert.equal(tituloTarefaLembrete("Ana Silva", "2026-12-10T15:00:00.000Z", agora), "Lembrar Ana Silva da marcação de amanhã");
  assert.equal(tituloTarefaLembrete("Ana Silva", "2026-12-09T20:00:00.000Z", agora), "Lembrar Ana Silva da marcação de hoje");
  // de noite, para uma marcação de manhã cedo do mesmo dia de Lisboa
  assert.equal(tituloTarefaLembrete("Rui", "2026-12-10T07:00:00.000Z", new Date("2026-12-10T00:30:00.000Z")), "Lembrar Rui da marcação de hoje");
  assert.equal(tituloTarefaLembrete("", "2026-12-10T15:00:00.000Z", agora), "Lembrar o lead da marcação de amanhã");
  // noutro dia (não devia acontecer): diz o dia
  assert.match(tituloTarefaLembrete("Ana", "2026-12-12T15:00:00.000Z", agora), /^Lembrar Ana da marcação de sábado, 12 de dezembro às 15:00$/);
});

test("lembrete: o que fica depois de tentar (e quando volta a tentar)", () => {
  assert.deepEqual(fimDoLembrete({ enviado: true, tentouEmail: true }), { estado: "enviado", conta: "enviados", repor: false });
  // sem conta ligada: fica a tarefa
  assert.deepEqual(fimDoLembrete({ tentouEmail: false, tarefaCriada: true }), { estado: "feito", conta: "tarefas", repor: false });
  // o envio falhou mas a tarefa ficou: erro no registo, sem nova tentativa
  assert.deepEqual(fimDoLembrete({ tentouEmail: true, tarefaCriada: true }), { estado: "erro", conta: "tarefas", repor: false });
  // a tarefa não ficou gravada: erro e lembrete_em volta a null para a volta seguinte tentar
  assert.deepEqual(fimDoLembrete({ tentouEmail: false, tarefaCriada: false }), { estado: "erro", conta: "erros", repor: true });
  assert.deepEqual(fimDoLembrete({ tentouEmail: true, tarefaCriada: false }), { estado: "erro", conta: "erros", repor: true });
});
