"use client";
// Página 1 (Visão geral): quatro números (que contam), o gráfico (que se desenha),
// as tarefas de hoje e um aviso que aparece por cima ("Novo contacto do site").
import { useEffect, useState } from "react";
import { NUMEROS_INICIAIS, TAREFAS_HOJE } from "./dados";
import { Pagina, Visto, i } from "./comuns";
import Conta from "./Conta";
import Grafico from "./Grafico";
import styles from "../Tour.module.css";

export default function EcraPainel({ dias, tipo, viva }) {
  // números inventados que vão mudando enquanto esta página está visível
  // (começam nos valores fixos de cima: servidor e browser desenham o mesmo)
  const [vivo, setVivo] = useState(NUMEROS_INICIAIS);
  useEffect(() => {
    if (!viva) return;
    // com "menos movimento" os números também mudam, mas sem a contagem (ver CSS)
    const sorteio = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    // só começa depois da animação de entrada (≈1,6 s)
    let intervalo;
    const inicio = setTimeout(() => {
      intervalo = setInterval(() => {
        setVivo({
          leads: sorteio(5, 14),
          negocios: sorteio(2, 6),
          tarefas: sorteio(3, 9),
          valor: sorteio(59, 240) * 100,
        });
      }, 2200);
    }, 1800);
    return () => {
      clearTimeout(inicio);
      clearInterval(intervalo);
    };
  }, [viva]);

  const numeros = [
    { rotulo: "Leads", valor: vivo.leads, nota: "1 novo esta semana" },
    { rotulo: "Em negociação", valor: vivo.negocios, nota: "Marta e Oficina Lopes" },
    { rotulo: "Tarefas hoje", valor: vivo.tarefas, nota: "2 já feitas" },
  ];

  return (
    <Pagina
      titulo="Bom dia, Diogo"
      sub="Quinta-feira, 4 de dezembro"
      acao="+ Novo lead"
    >
      <div className={styles.kpis}>
        {numeros.map((n, k) => (
          <div
            key={n.rotulo}
            className={`${styles.cartao} ${styles.kpi} ${styles.anim}`}
            style={i(k + 1)}
          >
            <small>{n.rotulo}</small>
            <Conta valor={n.valor} viva={viva} />
            <span>{n.nota}</span>
          </div>
        ))}
        <div
          className={`${styles.cartao} ${styles.kpi} ${styles.anim}`}
          style={i(4)}
        >
          <small>Valor em aberto</small>
          <Conta valor={vivo.valor} viva={viva} euro />
          <span>{vivo.negocios} negócios</span>
        </div>
      </div>

      <div className={styles.duas}>
        <div className={`${styles.cartao} ${styles.anim}`} style={i(5)}>
          <small className={styles.rotulo}>
            Contactos do site, últimos {dias} dias
          </small>
          <Grafico tipo={tipo} dias={dias} />
        </div>
        <div
          className={`${styles.cartao} ${styles.anim} ${styles.secundario}`}
          style={i(6)}
        >
          <small className={styles.rotulo}>Para hoje</small>
          <ul className={styles.mini}>
            {TAREFAS_HOJE.map((t) => (
              <li key={t.titulo} className={t.feita ? styles.feita : ""}>
                <span className={styles.visto}>{t.feita && <Visto />}</span>
                <span>{t.titulo}</span>
                <time>{t.hora}</time>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* o aviso chega com atraso, como uma notificação a sério */}
      <div className={styles.aviso}>
        <b className={styles.pontoNovo}></b>
        <div>
          <strong>Novo contacto do site</strong>
          <small>Padaria Central pediu um orçamento</small>
        </div>
      </div>
    </Pagina>
  );
}
