"use client";
import { useState, useTransition } from "react";
import { PROXIMOS_PASSOS } from "@/lib/estados";
import { mudarEstado } from "@/lib/acoes/clientes";
import JanelaMotivoPerda from "./JanelaMotivoPerda";
import styles from "./BotoesFase.module.css";

// Botões para mudar um cliente de fase. Usado no pipeline e na ficha do cliente.
// Cada botão é um pequeno formulário que envia o id do cliente e o novo estado
// para a Server Action "mudarEstado" (que corre no servidor).
// O botão "Perdido" é diferente: abre a janela do motivo (JanelaMotivoPerda), que grava
// com marcarPerdidos. Se a pessoa cancelar, o lead fica onde estava.
// Props: cliente (precisa de id, estado e, de preferência, nome), grande (botões maiores, para a ficha)
export default function BotoesFase({ cliente, grande = false, className = "" }) {
  const [pedirMotivo, setPedirMotivo] = useState(false);
  const [, iniciarTransicao] = useTransition();

  return (
    <div className={`${styles.botoes} ${grande ? styles.grande : ""} ${className}`}>
      {PROXIMOS_PASSOS[cliente.estado].map((passo) =>
        passo.para === "perdido" ? (
          <button
            key={passo.para}
            type="button"
            className={passo.principal ? styles.principal : styles.botao}
            onClick={() => setPedirMotivo(true)}
          >
            {passo.texto}
          </button>
        ) : (
          <form key={passo.para} action={mudarEstado}>
            <input type="hidden" name="id" value={cliente.id} />
            <input type="hidden" name="estado" value={passo.para} />
            <button type="submit" className={passo.principal ? styles.principal : styles.botao}>
              {passo.texto}
            </button>
          </form>
        )
      )}
      {pedirMotivo && (
        <JanelaMotivoPerda
          ids={[cliente.id]}
          nome={cliente.nome}
          aoCancelar={() => setPedirMotivo(false)}
          // a página atualiza-se sozinha (revalidatePath); a transição deixa o cartão deslizar
          aoTerminar={() => iniciarTransicao(() => setPedirMotivo(false))}
        />
      )}
    </div>
  );
}
