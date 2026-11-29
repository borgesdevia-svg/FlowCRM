"use client";
// Botão "Apagar lead" com confirmação em dois toques (BotaoConfirmar).

import BotaoConfirmar from "@/components/BotaoConfirmar";
import { apagarCliente } from "@/lib/acoes/clientes";

export default function BotaoApagarCliente({ id, nome }) {
  return (
    <BotaoConfirmar
      accao={apagarCliente}
      campos={{ id }}
      pergunta={`Apagar ${nome}? Não dá para desfazer.`}
      className="botao botao-secundario"
      style={{ color: "#fca5a5", borderColor: "rgba(248,113,113,0.35)" }}
    >
      Apagar lead
    </BotaoConfirmar>
  );
}
