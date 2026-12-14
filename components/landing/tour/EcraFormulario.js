"use client";
// Página 6 (Formulário): o formulário do site. À esquerda o formulário público (os campos
// preenchem-se e a mensagem escreve-se sozinha); à direita os pedidos que já
// entraram como leads, com o mais recente a chegar por último.
// O "Copiar link" é a única coisa a sério: copia o endereço do formulário.
import { useEffect, useRef, useState } from "react";
import { CAMINHO_FORMULARIO, CAMPOS_FORMULARIO, PEDIDOS_RECEBIDOS } from "./dados";
import { Pagina, i } from "./comuns";
import styles from "../Tour.module.css";

// Copia texto sem navigator.clipboard: uma caixa de texto escondida e execCommand("copy").
// Devolve true se o browser diz que copiou.
function copiarSemClipboard(texto) {
  const caixa = document.createElement("textarea");
  caixa.value = texto;
  caixa.setAttribute("readonly", "");
  caixa.style.position = "fixed";
  caixa.style.opacity = "0";
  document.body.appendChild(caixa);
  caixa.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  caixa.remove();
  return ok;
}

export default function EcraFormulario() {
  // "Copiar link": copia o endereço do formulário e o botão diz "Link copiado" durante ~2 s
  const [copia, setCopia] = useState(null); // null | "copiado" | "falhou"
  const timer = useRef(null);
  // false depois de a página sair: a resposta do clipboard (que é assíncrona) pode
  // chegar mais tarde, e aí já não se mexe no estado nem se arma o timer
  const montado = useRef(false);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  async function copiarLink() {
    const url = `${window.location.origin}${CAMINHO_FORMULARIO}`;
    let ok;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      // sem navigator.clipboard (página sem https, browser antigo): o método antigo
      ok = copiarSemClipboard(url);
    }
    if (!montado.current) return;
    setCopia(ok ? "copiado" : "falhou");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopia(null), 2000);
  }

  return (
    <Pagina
      titulo="Formulário"
      sub="O formulário do teu site"
      decorativa
      acao={
        <button
          type="button"
          className={styles.acao}
          onClick={copiarLink}
          aria-live="polite"
        >
          {copia === "copiado"
            ? "Link copiado"
            : copia === "falhou"
              ? "Não deu para copiar"
              : "Copiar link"}
        </button>
      }
    >
      <div className={styles.formulario}>
        <div
          className={`${styles.cartao} ${styles.formPublico} ${styles.anim}`}
          style={i(1)}
        >
          <small className={styles.rotulo}>Pedir contacto</small>
          {CAMPOS_FORMULARIO.map((c, k) => (
            <div key={c.rotulo} className={`${styles.campoForm} ${styles.anim}`} style={i(k + 2)}>
              <small>{c.rotulo}</small>
              <span>{c.valor}</span>
            </div>
          ))}
          <div className={`${styles.campoForm} ${styles.anim}`} style={i(5)}>
            <small>Mensagem</small>
            <span className={styles.escrita}>
              <span>Queria um orçamento para o site novo.</span>
            </span>
          </div>
          <span className={`${styles.enviar} ${styles.anim}`} style={i(6)}>
            Enviar pedido
          </span>
        </div>

        <div
          className={`${styles.cartao} ${styles.anim} ${styles.secundario}`}
          style={i(3)}
        >
          <small className={styles.rotulo}>Entraram como leads</small>
          <ul className={styles.mini}>
            {PEDIDOS_RECEBIDOS.map((r) => (
              <li key={r.nome} className={r.novo ? styles.leadNovo : ""}>
                <b className={styles.pontoForm}></b>
                <span>{r.nome}</span>
                <time>{r.quando}</time>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Pagina>
  );
}
