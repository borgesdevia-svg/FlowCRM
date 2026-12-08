// Seguimento automático (migração 50): lembrete da marcação ao cliente e seguimento dos
// leads sem contacto. Funções puras (sem base de dados), testadas em testes/seguimento.test.mjs.
// Quem as usa é lib/automatismos.js, chamado de hora a hora pelo cron (/api/automacoes/correr).

import { FUSO, diaEmLisboa, instanteLisboa, linkGoogleCalendar, somarDias, textoMarcacao } from "./marcacoes.js";
import { textoDoEmail } from "./emailModelos.js";

const HORA = 3600000;
const DIA = 24 * HORA;

// ---------- configuração (página Automações) ----------
export const SEGUIMENTO_DIAS = { padrao: 3, min: 1, max: 30 };

export function eDiasSeguimento(valor) {
  const n = Number(valor);
  return valor !== null && valor !== "" && Number.isInteger(n) && n >= SEGUIMENTO_DIAS.min && n <= SEGUIMENTO_DIAS.max;
}

// ---------- 1) lembrete da marcação ----------
// O lembrete sai na véspera, cerca de 24 h antes. O cron corre de hora a hora, por isso a
// marcação apanha o lembrete na primeira volta em que faltam 24 h ou menos. Com menos de
// 2 h já não vale a pena (e a pessoa acabou de marcar ou está a caminho).
export const LEMBRETE_ANTES_H = 24;
export const LEMBRETE_MINIMO_H = 2;

// Os lembretes só saem das 8h às 20h59 de Lisboa (ninguém recebe e-mails de madrugada)...
export const HORAS_LEMBRETE = { inicio: 8, fim: 21 };

// hora (0-23) de Lisboa num instante
const horaEmLisboa = (instante) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" }).format(new Date(instante)));

// início da próxima janela dos lembretes (as 8h de hoje ou de amanhã, em Lisboa), depois de "agora"
export function proximaJanelaLembrete(agora = Date.now()) {
  const hoje = diaEmLisboa(agora);
  const dia = horaEmLisboa(agora) < HORAS_LEMBRETE.inicio ? hoje : somarDias(hoje, 1);
  return instanteLisboa(dia, HORAS_LEMBRETE.inicio * 60);
}

// ...exceto se, à espera da próxima janela, a marcação já ficasse em cima da hora (menos de
// LEMBRETE_MINIMO_H horas, mais 1 h porque o cron só corre de hora a hora): aí sai já.
// Ex.: às 23h, uma marcação às 7h ou às 10h30 do dia seguinte recebe já; uma às 14h espera pelas 8h.
export function horaDeLembrete(inicio, agora = Date.now()) {
  const hora = horaEmLisboa(agora);
  if (hora >= HORAS_LEMBRETE.inicio && hora < HORAS_LEMBRETE.fim) return true;
  const folga = new Date(inicio).getTime() - proximaJanelaLembrete(agora).getTime();
  return folga <= (LEMBRETE_MINIMO_H + 1) * HORA;
}

// esta marcação recebe o lembrete agora?
//  - só as marcadas (nunca as canceladas), que ainda não receberam nenhum (lembrete_em vazio);
//  - a começar daqui a mais de 2 h e até 24 h;
//  - dentro das horas dos lembretes (ver horaDeLembrete).
export function precisaLembrete(marcacao, agora = Date.now()) {
  if (!marcacao || marcacao.estado !== "marcada" || marcacao.lembrete_em) return false;
  const falta = new Date(marcacao.inicio).getTime() - new Date(agora).getTime();
  if (Number.isNaN(falta)) return false;
  if (falta <= LEMBRETE_MINIMO_H * HORA || falta > LEMBRETE_ANTES_H * HORA) return false;
  return horaDeLembrete(marcacao.inicio, agora);
}

// "hoje" ou "amanhã" (dias de Portugal), para o assunto do e-mail; outro dia -> null
export function palavraDia(inicio, agora = Date.now()) {
  const hoje = diaEmLisboa(agora);
  const dia = diaEmLisboa(inicio);
  if (dia === hoje) return "hoje";
  if (dia === somarDias(hoje, 1)) return "amanhã";
  return null;
}

// "15:30" na hora de Portugal
export function horaLisboa(instante) {
  return new Intl.DateTimeFormat("pt-PT", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(instante));
}

const primeiroNome = (nome) => String(nome ?? "").trim().split(/\s+/)[0] ?? "";

// Assunto e texto do e-mail do lembrete. "assinatura" é a da conta de quem envia (pode faltar).
export function emailLembrete({ nome, empresa, inicio, fim, assinatura = "", remetente = "", agora = Date.now() }) {
  const palavra = palavraDia(inicio, agora) ?? "no dia";
  const hora = horaLisboa(inicio);
  const quando = textoMarcacao(inicio); // "terça-feira, 2 de dezembro às 15:30"
  const nomeEmpresa = String(empresa ?? "").trim();
  const calendario = linkGoogleCalendar({
    inicio,
    fim,
    titulo: nomeEmpresa ? `Marcação com ${nomeEmpresa}` : "Marcação",
    descricao: nomeEmpresa ? `Marcação com ${nomeEmpresa}.` : "",
  });

  const ola = primeiroNome(nome) ? `Olá ${primeiroNome(nome)},` : "Olá,";
  const fecho = String(assinatura ?? "").trim() || [remetente, nomeEmpresa].map((t) => String(t ?? "").trim()).filter(Boolean).join("\n");
  const corpo = [
    ola,
    `Lembramos que tem uma marcação${nomeEmpresa ? ` com ${nomeEmpresa}` : ""} ${palavra}, ${quando} (hora de Portugal).`,
    `Para a juntar ao seu calendário (Google Calendar):\n${calendario}`,
    "Se precisar de mudar a hora, basta responder a este e-mail.",
    "Até breve!",
    fecho,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { assunto: `Lembrete: a sua marcação ${palavra} às ${hora}`, corpo };
}

// tarefa criada quando o lembrete não pode sair por e-mail: "Lembrar Ana da marcação de hoje/amanhã"
// (noutro dia, que não devia acontecer, diz o dia e a hora)
export function tituloTarefaLembrete(nome, inicio, agora = Date.now()) {
  const quem = String(nome ?? "").trim() || "o lead";
  const palavra = inicio ? palavraDia(inicio, agora) : "amanhã";
  const quando = palavra ? `de ${palavra}` : `de ${textoMarcacao(inicio)}`;
  return `Lembrar ${quem} da marcação ${quando}`.slice(0, 200);
}

// O que fica de um lembrete depois de tentar: o estado no registo, o que se conta no resumo e
// se a marcação volta a ficar sem lembrete (lembrete_em = null) para a volta seguinte tentar.
//  enviado: o e-mail saiu; tentouEmail: havia remetente mas o envio falhou;
//  tarefaCriada: a tarefa (quando não saiu e-mail) ficou gravada.
export function fimDoLembrete({ enviado = false, tentouEmail = false, tarefaCriada = false } = {}) {
  if (enviado) return { estado: "enviado", conta: "enviados", repor: false };
  if (tarefaCriada) return { estado: tentouEmail ? "erro" : "feito", conta: "tarefas", repor: false };
  // nem e-mail nem tarefa: o cliente ficava sem lembrete e ninguém sabia -> tenta outra vez
  return { estado: "erro", conta: "erros", repor: true };
}

// ---------- quem envia ----------
// Por ordem: o responsável do lead, o dono da empresa, depois os administradores (por nome/id).
// Sem repetidos e sem vazios.
export function ordemRemetentes({ responsavelId = null, donoId = null, admins = [] } = {}) {
  return [...new Set([responsavelId, donoId, ...admins].filter(Boolean))];
}

// O primeiro da ordem que tem a conta de e-mail ligada e ainda não chegou ao limite do dia.
//  comConta: Set com os perfis que têm conta; enviados: Map perfil -> nº enviados hoje
//  (sem número = não se sabe, não envia por essa pessoa). Devolve o perfil ou null.
export function escolherRemetente({ ordem, comConta, enviados, limite }) {
  for (const id of ordem) {
    if (!comConta.has(id)) continue;
    const n = enviados.get(id);
    if (typeof n === "number" && n < limite) return id;
  }
  return null;
}

// ---------- 2) seguimento sem resposta ----------
export const TITULO_SEGUIMENTO = "Fazer seguimento";
// títulos de tarefas abertas que já tratam do seguimento (a do automatismo "lead parado" também
// conta, para os dois não se juntarem no mesmo lead)
export const TITULOS_SEGUIMENTO_ABERTO = [TITULO_SEGUIMENTO, "Retomar contacto com "];

export const ESTADOS_SEGUIMENTO = ["novo", "negociacao"]; // nem ganho (ativo) nem perdido

// Este lead precisa da tarefa "Fazer seguimento" agora?
//  lead: { estado, responsavel_id, ultimo_contacto, tem_tarefa_aberta, ultimo_seguimento }
//  - ativo no pipeline (Novo ou Em negociação) e fora da Entrada (com responsável);
//  - sem contacto há pelo menos "dias" dias (nota, chamada, e-mail, mudança de fase, tarefa feita...);
//  - sem uma tarefa de seguimento por fazer;
//  - no máximo um seguimento automático por período de "dias" dias.
export function precisaSeguimento(lead, dias, agora = Date.now()) {
  if (!lead || !ESTADOS_SEGUIMENTO.includes(lead.estado) || !lead.responsavel_id) return false;
  if (!eDiasSeguimento(dias)) return false;
  if (lead.tem_tarefa_aberta) return false;
  const limite = new Date(agora).getTime() - Number(dias) * DIA;
  const contacto = new Date(lead.ultimo_contacto).getTime();
  if (Number.isNaN(contacto) || contacto > limite) return false;
  if (lead.ultimo_seguimento && new Date(lead.ultimo_seguimento).getTime() > limite) return false;
  return true;
}

// O seguimento corre só em horas de trabalho (hora de Portugal), para nunca mandar e-mails de noite.
export const HORAS_SEGUIMENTO = { inicio: 9, fim: 19 }; // das 9h às 18h59
export function horaDeSeguimento(agora = Date.now()) {
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" }).format(new Date(agora)));
  return hora >= HORAS_SEGUIMENTO.inicio && hora < HORAS_SEGUIMENTO.fim;
}

// E-mail do seguimento a partir do modelo escolhido pelo administrador, montado como na janela
// de escrever: mensagem do início de quem envia + texto do modelo + assinatura, com as
// variáveis ({nome}, {empresa}, {eu}, {saudacao}) preenchidas.
export function emailSeguimento({ modelo, inicio = "", assinatura = "", nome, empresa, eu, agora = Date.now() }) {
  const dados = { nome, empresa, eu, data: new Date(agora) };
  const assunto = textoDoEmail({ modelo: modelo?.assunto ?? "", ...dados }).trim() || "Ficou alguma dúvida?";
  const corpo = textoDoEmail({ inicio, modelo: modelo?.corpo ?? "", assinatura, ...dados });
  return { assunto: assunto.replace(/\s+/g, " ").slice(0, 300), corpo };
}
