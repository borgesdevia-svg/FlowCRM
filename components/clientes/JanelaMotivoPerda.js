"use client";
// Janela pequena que pede o MOTIVO DE PERDA antes de um lead passar a Perdido (migração 49).
// Reutilizável: pipeline (arrastar e botões), ficha do lead, formulário e ações em massa.
//
// Mostra-se quando é desenhada (abre logo) e fecha-se chamando aoCancelar ou aoTerminar.
// Props:
//  - ids: lista de ids dos leads a marcar (um ou vários)
//  - nome: nome do lead (opcional, só para o título quando é um)
//  - aoTerminar(resultado): depois de gravar; resultado = { ok, alterados }
//  - aoCancelar(): a pessoa fechou sem escolher (o lead não muda de fase)
//  - aoEscolher({ motivo, texto }): opcional; se vier, a janela NÃO grava e só devolve a
//    escolha (usado no formulário do lead, que grava tudo junto ao carregar em Guardar)

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { marcarPerdidos } from "@/lib/acoes/clientes";
import { MOTIVOS_PERDA, MAX_TEXTO_MOTIVO } from "@/lib/motivosPerda";
import styles from "./JanelaMotivoPerda.module.css";

export default function JanelaMotivoPerda({ ids = [], nome = "", aoTerminar, aoCancelar, aoEscolher }) {
  const dialogo = useRef(null);
  const base = useId();
  const [motivo, setMotivo] = useState("");
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState(null);
  const [aGravar, setAGravar] = useState(false);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  function cancelar() {
    if (aGravar) return;
    dialogo.current?.close();
    aoCancelar?.();
  }

  async function confirmar(e) {
    e.preventDefault();
    if (!motivo) {
      setErro("Escolhe o motivo da perda.");
      return;
    }
    const escolha = { motivo, texto: motivo === "outro" ? texto.trim() : "" };
    if (aoEscolher) {
      dialogo.current?.close();
      aoEscolher(escolha);
      return;
    }
    setErro(null);
    setAGravar(true);
    const r = await marcarPerdidos(ids, escolha.motivo, escolha.texto);
    setAGravar(false);
    if (r?.erro) {
      setErro(r.erro);
      return;
    }
    dialogo.current?.close();
    aoTerminar?.(r);
  }

  const varios = ids.length > 1;
  const titulo = varios ? `Porque se perderam estes ${ids.length} leads?` : nome ? `Porque se perdeu ${nome}?` : "Porque se perdeu este lead?";

  // a janela vai para o <body>: assim não fica dentro de um cartão arrastável
  // (onde não se conseguiria selecionar o texto) nem herda estilos de quem a abre
  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={dialogo}
      className={styles.dialogo}
      aria-labelledby={`${base}-titulo`}
      // Esc = cancelar (o lead fica onde estava)
      onCancel={(e) => {
        e.preventDefault();
        cancelar();
      }}
      // clicar no fundo escuro também cancela
      onClick={(e) => e.target === e.currentTarget && cancelar()}
    >
      <form className={styles.conteudo} onSubmit={confirmar}>
        <h2 id={`${base}-titulo`}>{titulo}</h2>
        <p className={styles.texto}>Escolhe o motivo. Fica no lead e conta nos Relatórios.</p>

        <fieldset className={styles.opcoes} aria-label="Motivo da perda">
          {MOTIVOS_PERDA.map((m) => (
            <label key={m.chave} className={styles.opcao}>
              <input
                type="radio"
                name="motivo"
                value={m.chave}
                checked={motivo === m.chave}
                onChange={() => {
                  setMotivo(m.chave);
                  setErro(null);
                }}
              />
              <span>{m.texto}</span>
            </label>
          ))}
        </fieldset>

        {motivo === "outro" && (
          <div className="campo">
            <label htmlFor={`${base}-texto`}>
              Qual? <span className={styles.opcional}>opcional</span>
            </label>
            <input
              id={`${base}-texto`}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={MAX_TEXTO_MOTIVO}
              placeholder="Ex.: mudou de cidade"
              autoFocus
            />
          </div>
        )}

        {erro && (
          <p className={styles.erro} role="alert">
            {erro}
          </p>
        )}

        <div className={styles.botoes}>
          <button type="button" className="botao botao-secundario" onClick={cancelar} disabled={aGravar}>
            Cancelar
          </button>
          <button type="submit" className="botao" disabled={aGravar} aria-busy={aGravar}>
            {aGravar ? (
              <>
                <span className="roda" aria-hidden="true"></span> A guardar
              </>
            ) : (
              aoEscolher ? "Continuar" : "Marcar como perdido"
            )}
          </button>
        </div>
      </form>
    </dialog>,
    document.body
  );
}
