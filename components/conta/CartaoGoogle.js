"use client";
// Cartão "Google Calendar" (A minha conta › Perfil). Só aparece quando a app tem as variáveis
// GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (a página decide). Mostra o e-mail ligado, o erro (se
// houver) e os botões "Ligar a minha conta Google" / "Desligar".
// "Ligar" é um link normal para /api/google/ligar (o fluxo OAuth corre todo no servidor).

import { useActionState, useState } from "react";
import { desligarGoogle } from "@/lib/acoes/google";

const estiloForm = { display: "flex", flexDirection: "column", gap: 14 };
const estiloLinha = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 };
const estiloAjuda = { margin: 0, color: "var(--cor-texto-fraco)", fontSize: "0.88rem" };

// mensagens do regresso da Google (?google=erro&motivo=...)
const MOTIVOS = {
  cancelado: "Cancelaste no ecrã da Google. Nada foi ligado.",
  scope: "Não deste autorização para gerir os eventos do calendário. Liga outra vez e deixa essa caixa marcada.",
  estado: "A ligação expirou ou não veio deste browser. Tenta outra vez.",
  guardar: "A Google aceitou, mas não foi possível guardar a ligação. Tenta outra vez.",
  google: "A Google não aceitou o pedido. Tenta outra vez daqui a pouco.",
};

export default function CartaoGoogle({ conta, retorno, motivo }) {
  const [estado, accao, pendente] = useActionState(desligarGoogle, {});
  const [aConfirmar, setAConfirmar] = useState(false);
  const ligada = conta && !estado.sucesso;

  return (
    <div style={estiloForm}>
      {retorno === "ligada" && ligada && !estado.erro && (
        <p className="alerta alerta-sucesso" role="status">
          Conta Google ligada. As tuas reuniões passam a aparecer no teu calendário.
        </p>
      )}
      {retorno === "erro" && !estado.sucesso && (
        <p className="alerta alerta-erro" role="alert">
          {MOTIVOS[motivo] ?? MOTIVOS.google}
        </p>
      )}
      {estado.erro && (
        <p className="alerta alerta-erro" role="alert">
          {estado.erro}
        </p>
      )}
      {estado.sucesso && (
        <p className="alerta alerta-sucesso" role="status">
          {estado.sucesso}
        </p>
      )}

      {ligada ? (
        <>
          <p style={{ margin: 0 }}>
            Ligada a <strong>{conta.email}</strong>
            <br />
            <span style={estiloAjuda}>
              As reuniões dos teus leads (marcadas online ou na ficha do lead) vão para o teu calendário principal. O cliente
              não é convidado nem recebe e-mails da Google.
            </span>
          </p>
          {conta.estado === "erro" && (
            <p className="alerta alerta-erro" role="alert">
              {conta.erro ?? "A Google deixou de aceitar a ligação."} <a href="/api/google/ligar">Ligar outra vez</a>
            </p>
          )}
          <div style={estiloLinha}>
            {!aConfirmar ? (
              <button type="button" className="botao botao-secundario" onClick={() => setAConfirmar(true)}>
                Desligar
              </button>
            ) : (
              <form action={accao} style={estiloLinha} role="group" aria-label="Desligar a conta Google?">
                <span style={estiloAjuda}>Desligar? As reuniões futuras saem do teu calendário.</span>
                <button type="submit" className="botao" disabled={pendente} aria-busy={pendente}>
                  {pendente ? "A desligar..." : "Sim, desligar"}
                </button>
                <button type="button" className="botao botao-secundario" onClick={() => setAConfirmar(false)} disabled={pendente}>
                  Não
                </button>
              </form>
            )}
          </div>
        </>
      ) : (
        <>
          <p style={estiloAjuda}>
            Liga a tua conta Google para as reuniões dos teus leads aparecerem sozinhas no teu Google Calendar, com o link
            para a ficha do lead. Só pedimos para gerir os eventos que o CRM cria e para ver as tuas horas ocupadas.
          </p>
          <a href="/api/google/ligar" className="botao" style={{ alignSelf: "flex-start" }}>
            Ligar a minha conta Google
          </a>
        </>
      )}
    </div>
  );
}
