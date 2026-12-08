"use client";
// Arrastar e largar no pipeline, com o "drag and drop" que já vem no HTML5 (sem bibliotecas).
//
//  - CartaoArrastavel: o cartão de um cliente, que se pode agarrar com o rato.
//  - ColunaArrastavel: uma coluna (fase) onde se pode largar um cartão.
//
// Ao largar, chamamos a MESMA Server Action dos botões (mudarEstado): a validação,
// o RLS e o registo no histórico são exatamente os mesmos.
// O conteúdo dos cartões continua a ser feito no servidor e chega aqui como "children".
// No telemóvel o arrastar não funciona bem, por isso os botões de fase continuam lá.
// Largar na coluna Perdido abre primeiro a janela do motivo (JanelaMotivoPerda): se a pessoa
// cancelar, nada muda e o cartão fica (volta) na coluna onde estava.
//
// Cada cartão está dentro de um <ViewTransition> com o nome do lead: quando o servidor
// devolve o pipeline atualizado, o browser vê que o "lead-123" mudou de sítio e faz o
// cartão deslizar da coluna antiga para a nova (em vez de desaparecer e aparecer).
// Funciona também com os botões de fase. Nos browsers sem suporte, o cartão só salta, como antes.

import { useState, useTransition, ViewTransition } from "react";
import { mudarEstado } from "@/lib/acoes/clientes";
import JanelaMotivoPerda from "@/components/clientes/JanelaMotivoPerda";
import styles from "./Arrastar.module.css";

// "tipo" dos dados arrastados: assim as colunas só aceitam cartões de clientes
// (e não, por exemplo, um texto ou um link arrastado de outro sítio)
const TIPO = "application/x-flowcrm-cliente";

export function CartaoArrastavel({ id, estado, nome = "", className, children }) {
  const [aArrastar, setAArrastar] = useState(false);

  function comecar(e) {
    // guarda o id e a fase de origem dentro do arrasto
    e.dataTransfer.setData(TIPO, JSON.stringify({ id, estado, nome }));
    e.dataTransfer.effectAllowed = "move";
    setAArrastar(true);
  }

  return (
    // share="mover-lead": a classe usada no CSS (globals.css) para o deslizar.
    // default="none": não anima em mais nenhuma situação (ex.: ao mudar de página).
    <ViewTransition name={`lead-${id}`} share="mover-lead" default="none">
      <article
        draggable
        onDragStart={comecar}
        onDragEnd={() => setAArrastar(false)}
        className={`${className} ${styles.cartao} ${aArrastar ? styles.aArrastar : ""}`}
      >
        {children}
      </article>
    </ViewTransition>
  );
}

export function ColunaArrastavel({ estado, className, style, children }) {
  const [porCima, setPorCima] = useState(false); // há um cartão a passar por cima?
  // useTransition: "isPending" fica true enquanto o servidor muda a fase e a página é atualizada
  const [aMover, iniciarTransicao] = useTransition();
  // lead largado na coluna Perdido, à espera do motivo: { id, nome } ou null
  const [perder, setPerder] = useState(null);

  // enquanto se arrasta por cima: aceitar a largada (preventDefault) e iluminar a coluna
  function passarPorCima(e) {
    if (!e.dataTransfer.types.includes(TIPO)) return; // não é um cartão: não aceitamos
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setPorCima(true);
  }

  // "dragleave" também dispara ao passar para um elemento de dentro da coluna:
  // só apagamos o destaque se o rato saiu mesmo da coluna
  function sair(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) setPorCima(false);
  }

  function largar(e) {
    e.preventDefault();
    setPorCima(false);

    let dados;
    try {
      dados = JSON.parse(e.dataTransfer.getData(TIPO));
    } catch {
      return; // dados estranhos: ignorar
    }
    if (dados.estado === estado) return; // largou na mesma coluna: nada a fazer
    if (typeof dados.id !== "string") return;

    // Perdido pede o motivo primeiro; quem grava é a janela (marcarPerdidos)
    if (estado === "perdido") {
      setPerder({ id: dados.id, nome: typeof dados.nome === "string" ? dados.nome : "" });
      return;
    }

    // o mesmo formato que os formulários dos botões enviam
    const formData = new FormData();
    formData.set("id", dados.id);
    formData.set("estado", estado);
    iniciarTransicao(() => mudarEstado(formData));
  }

  return (
    <section
      className={`${className} ${porCima ? styles.porCima : ""} ${aMover ? styles.aMover : ""}`}
      style={style}
      onDragOver={passarPorCima}
      onDragLeave={sair}
      onDrop={largar}
      aria-busy={aMover}
    >
      {children}
      {perder && (
        <JanelaMotivoPerda
          ids={[perder.id]}
          nome={perder.nome}
          aoCancelar={() => setPerder(null)}
          aoTerminar={() => iniciarTransicao(() => setPerder(null))}
        />
      )}
    </section>
  );
}
