// Envio de e-mails pela conta SMTP ligada de uma pessoa (só SERVIDOR).
// Fica fora de lib/acoes/email.js (que é "use server") para poder ser usado também sem
// sessão: o envio manual (Server Action enviarEmail) e as automações chamadas pelo cron
// (lib/automatismos.js) usam exatamente o mesmo código.
//
// Nada aqui lê a sessão nem confirma permissões: quem chama já tem de o ter feito.

import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import { ImapFlow } from "imapflow";
import { decifrar } from "@/lib/email/cifra";
import { imapSeguro, inicioDoDiaLisboa, smtpSeguro, traduzirErroLigacao } from "@/lib/email/servidores";

export const ESPERA = 15000; // 15 s para cada servidor responder

// ---------- ligações aos servidores ----------
export function transporteSmtp(conta, password) {
  return nodemailer.createTransport({
    host: conta.smtp_host,
    port: conta.smtp_porta,
    secure: smtpSeguro(conta.smtp_porta),
    auth: { user: conta.utilizador, pass: password },
    connectionTimeout: ESPERA,
    greetingTimeout: ESPERA,
    socketTimeout: ESPERA * 2,
  });
}

export function clienteImap(conta, password) {
  const cliente = new ImapFlow({
    host: conta.imap_host,
    port: conta.imap_porta,
    secure: imapSeguro(conta.imap_porta),
    auth: { user: conta.utilizador, pass: password },
    logger: false,
    connectionTimeout: ESPERA,
    greetingTimeout: ESPERA,
    socketTimeout: ESPERA * 2,
  });
  cliente.on("error", (e) => console.error("E-mail: erro na ligação IMAP", e?.message ?? e)); // sem isto um erro de rede derrubava o servidor
  return cliente;
}

// ---------- guardar uma cópia em "Enviados" (IMAP) ----------
function montarMensagem(mensagem) {
  return new Promise((resolve, reject) => {
    new MailComposer(mensagem).compile().build((e, bytes) => (e ? reject(e) : resolve(bytes)));
  });
}

async function guardarEmEnviados(conta, password, mensagem) {
  const imap = clienteImap(conta, password);
  try {
    await imap.connect();
    const caixas = await imap.list();
    const enviados =
      caixas.find((c) => c.specialUse === "\\Sent") ??
      caixas.find((c) => ["sent", "enviados", "inbox.sent", "sent items", "itens enviados"].includes(c.path.toLowerCase()));
    if (!enviados) throw new Error("Pasta de enviados não encontrada");
    await imap.append(enviados.path, await montarMensagem(mensagem), ["\\Seen"]);
    await imap.logout();
  } catch (e) {
    imap.close();
    console.error("E-mail: enviado, mas não foi possível guardar a cópia em Enviados", e?.message ?? e);
  }
}

// Password guardada da conta. Devolve { password } ou { erro } (ex.: a EMAIL_CHAVE mudou).
export function lerPassword(conta) {
  try {
    return { password: decifrar(conta.password_cifrada) };
  } catch (e) {
    console.error("E-mail: não foi possível ler a password guardada", e?.message ?? e);
    return { erro: "Liga outra vez a tua conta de e-mail em A minha conta." };
  }
}

// Remetente "Nome <email>" (ou só o email) da conta
export const remetente = (conta) => (conta.nome_remetente ? { name: conta.nome_remetente, address: conta.email } : conta.email);

// Envia a mensagem (formato do nodemailer) pela conta e guarda a cópia em "Enviados"
// (o Gmail já a guarda sozinho; uma falha aí não desfaz o envio).
// Devolve { info } ou { erro } (em português).
export async function enviarPelaConta(conta, password, mensagem) {
  const smtp = transporteSmtp(conta, password);
  let info;
  try {
    info = await smtp.sendMail(mensagem);
  } catch (e) {
    console.error("E-mail: o envio falhou", e?.message ?? e);
    return { erro: traduzirErroLigacao(e, "SMTP") };
  } finally {
    smtp.close();
  }
  if (conta.smtp_host !== "smtp.gmail.com") {
    await guardarEmEnviados(conta, password, { ...mensagem, messageId: info.messageId, date: new Date() });
  }
  return { info };
}

// Quantos e-mails esta pessoa já enviou hoje (hora de Lisboa), para o limite diário.
// "admin" = cliente com a chave secreta. Devolve um número ou null se a contagem falhar.
export async function enviadosHoje(admin, perfilId, agora = new Date()) {
  const { count, error } = await admin
    .from("emails")
    .select("id", { count: "exact", head: true })
    .eq("autor_id", perfilId)
    .eq("direcao", "enviado")
    .gte("enviado_em", inicioDoDiaLisboa(agora));
  if (error) {
    console.error("E-mail: não foi possível contar os envios de hoje", error);
    return null;
  }
  return count ?? 0;
}
