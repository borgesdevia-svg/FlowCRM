// Página 5 (Tarefas): as tarefas de hoje e de amanhã, mais a semana. As feitas ficam riscadas.
import { CARGA_SEMANA, DIAS_SEMANA, TAREFAS_AMANHA, TAREFAS_HOJE } from "./dados";
import { Pagina, Visto, i } from "./comuns";
import styles from "../Tour.module.css";

// uma lista de tarefas com título ("Hoje", "Amanhã"); inicio = onde começa a cascata
function Grupo({ nome, lista, inicio }) {
  return (
    <>
      <small className={`${styles.rotulo} ${styles.anim}`} style={i(inicio)}>
        {nome}
      </small>
      <ul className={`${styles.cartao} ${styles.mini} ${styles.miniGrande}`}>
        {lista.map((t, k) => (
          <li
            key={t.titulo}
            className={`${t.feita ? styles.feita : ""} ${styles.anim}`}
            style={i(inicio + k + 1)}
          >
            <span className={styles.visto}>{t.feita && <Visto />}</span>
            <span>{t.titulo}</span>
            <time>{t.hora}</time>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function EcraTarefas() {
  return (
    <Pagina titulo="Tarefas" sub="2 de 4 feitas hoje" acao="+ Nova tarefa">
      <div className={styles.tarefas}>
        <div className={styles.listas}>
          <Grupo nome="Hoje" lista={TAREFAS_HOJE} inicio={1} />
          <Grupo nome="Amanhã" lista={TAREFAS_AMANHA} inicio={6} />
        </div>

        <div
          className={`${styles.cartao} ${styles.semana} ${styles.anim} ${styles.secundario}`}
          style={i(3)}
        >
          <small className={styles.rotulo}>Esta semana</small>
          <div className={styles.dias}>
            {DIAS_SEMANA.map((x, k) => (
              <div key={x.d} className={x.hoje ? styles.diaHoje : ""}>
                <small>{x.d}</small>
                <b>{x.n}</b>
                <span className={styles.carga}>
                  <i style={{ "--h": CARGA_SEMANA[k] }}></i>
                </span>
              </div>
            ))}
          </div>
          <div className={styles.progresso}>
            <span>Hoje</span>
            <div className={styles.trilho}>
              <i></i>
            </div>
            <span>2/4</span>
          </div>
        </div>
      </div>
    </Pagina>
  );
}
