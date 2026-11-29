"use client";
// Botão reutilizável que pede confirmação antes de executar uma Server Action.
// Confirmação em dois toques, igual à dos documentos: o 1.º toque mostra a pergunta
// com "Sim, apagar" / "Não"; só o "Sim" envia o formulário (sem a janela do browser).
// Props:
//  - accao: a Server Action a chamar
//  - campos: dados escondidos a enviar, ex.: { id: "123", cliente_id: "456" }
//  - pergunta: texto da confirmação
//  - children: o texto do botão
//  - className / style: classe e estilo do botão
//  - textoSim: texto do botão de confirmar (por defeito "Sim, apagar")

import { useState } from "react";
import { useFormStatus } from "react-dom";
import styles from "./BotaoConfirmar.module.css";

function BotaoSim({ texto }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={styles.sim} disabled={pending} aria-busy={pending}>
      {pending ? "A apagar…" : texto}
    </button>
  );
}

export default function BotaoConfirmar({ accao, campos, pergunta, children, className, style, textoSim = "Sim, apagar" }) {
  const [aConfirmar, setAConfirmar] = useState(false);

  if (!aConfirmar) {
    return (
      <button type="button" className={className} style={style} onClick={() => setAConfirmar(true)}>
        {children}
      </button>
    );
  }

  return (
    <form action={accao} className={styles.confirmacao} role="group" aria-label={pergunta}>
      {/* Object.entries transforma { id: "1" } em [["id", "1"]] para criar os inputs */}
      {Object.entries(campos).map(([nome, valor]) => (
        <input key={nome} type="hidden" name={nome} value={valor} />
      ))}
      {pergunta && <span className={styles.pergunta}>{pergunta}</span>}
      <span className={styles.botoes}>
        <BotaoSim texto={textoSim} />
        <button type="button" className={styles.nao} onClick={() => setAConfirmar(false)}>
          Não
        </button>
      </span>
    </form>
  );
}
