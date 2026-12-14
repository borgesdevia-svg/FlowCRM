// Página 2 (Leads): a tabela de leads, com filtros e pesquisa. As linhas entram em cascata.
import { iniciais } from "@/lib/texto";
import { FILTROS_LEADS, LEADS } from "./dados";
import { Estado, Pagina, i } from "./comuns";
import styles from "../Tour.module.css";

export default function EcraLeads() {
  return (
    <Pagina titulo="Leads" sub="5 leads, 10 550 € no total" acao="+ Novo lead">
      <div className={`${styles.barraFiltros} ${styles.anim}`} style={i(1)}>
        <div className={styles.filtros}>
          {FILTROS_LEADS.map((f) => (
            <span key={f.nome} className={f.ativo ? styles.filtroAtivo : ""}>
              {f.nome} <em>{f.n}</em>
            </span>
          ))}
        </div>
        <span className={styles.campo}>Filtrar por nome…</span>
      </div>

      <div className={`${styles.cartao} ${styles.tabela}`}>
        <div className={styles.cabecaTabela}>
          <span>Lead</span>
          <span>Estado</span>
          <span className={styles.coluna3}>Origem</span>
          <span className={styles.coluna4}>Último contacto</span>
          <span className={styles.direita}>Valor</span>
        </div>
        {LEADS.map((l, k) => (
          <div
            key={l.nome}
            className={`${styles.linha} ${styles.anim}`}
            style={i(k + 2)}
          >
            <span className={styles.pessoa}>
              <b className={styles.iniciais}>{iniciais(l.nome)}</b>
              <span>
                <strong>{l.nome}</strong>
                <small>
                  {l.empresa}, {l.cidade}
                </small>
              </span>
            </span>
            <Estado estado={l.estado} />
            <span className={`${styles.suave} ${styles.coluna3}`}>
              {l.origem}
            </span>
            <span className={`${styles.suave} ${styles.coluna4}`}>
              {l.ultimo}
            </span>
            <span className={styles.direita}>{l.valor}</span>
          </div>
        ))}
      </div>
    </Pagina>
  );
}
