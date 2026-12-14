"use client";
// Página 7 (Configurações): controlos a sério. À esquerda as escolhas,
// à direita a pré-visualização do gráfico. O estado vive no Tour (mexe na janela toda).
import { useId } from "react";
import { CORES, PERIODOS, TEMAS, TIPOS } from "./dados";
import { Pagina } from "./comuns";
import Grafico from "./Grafico";
import styles from "../Tour.module.css";

export default function EcraConfiguracoes({ aspeto, mudar }) {
  const id = useId(); // nomes únicos para os grupos de botões de opção

  return (
    <Pagina titulo="Configurações" sub="Aparência do painel" acao="Guardado">
      <div className={styles.aspeto}>
        <div className={`${styles.cartao} ${styles.controlos}`}>
          <Escolha
            legenda="Tema"
            nome={`${id}-tema`}
            opcoes={TEMAS}
            valor={aspeto.tema}
            aoMudar={(v) => mudar("tema", v)}
          />
          <Escolha
            legenda="Gráfico"
            nome={`${id}-tipo`}
            opcoes={TIPOS}
            valor={aspeto.tipo}
            aoMudar={(v) => mudar("tipo", v)}
          />
          <Escolha
            legenda="Período"
            nome={`${id}-dias`}
            opcoes={PERIODOS}
            valor={aspeto.dias}
            aoMudar={(v) => mudar("dias", v)}
          />
          <Escolha
            legenda="Cor"
            nome={`${id}-cor`}
            opcoes={CORES}
            valor={aspeto.cor}
            aoMudar={(v) => mudar("cor", v)}
            amostras
          />
        </div>

        {/* pré-visualização: só visual (o que muda já está dito nos controlos) */}
        <div className={`${styles.cartao} ${styles.previa}`} aria-hidden="true">
          <small className={styles.rotulo}>
            Contactos do site, últimos {aspeto.dias} dias
          </small>
          <Grafico tipo={aspeto.tipo} dias={aspeto.dias} />
        </div>
      </div>
    </Pagina>
  );
}

// Um grupo de escolha única ("segmented control"): botões de opção nativos, por isso
// as setas mudam a escolha e o leitor de ecrã lê "Tema, Escuro, 1 de 2".
// Com amostras=true mostra bolinhas de cor (o nome da cor fica no aria-label).
function Escolha({ legenda, nome, opcoes, valor, aoMudar, amostras = false }) {
  return (
    <fieldset className={styles.escolha}>
      <legend>{legenda}</legend>
      <div className={amostras ? styles.amostras : styles.segmentos}>
        {opcoes.map((o) => (
          <label
            key={o.valor}
            className={o.valor === valor ? styles.escolhido : undefined}
          >
            <input
              type="radio"
              name={nome}
              value={o.valor}
              checked={o.valor === valor}
              onChange={() => aoMudar(o.valor)}
              aria-label={amostras ? o.nome : o.rotulo}
            />
            {amostras ? (
              <span className={styles.amostra} data-cor={o.valor}></span>
            ) : (
              o.nome
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
