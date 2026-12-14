// Página 4 (Pipeline): a Marta Silva começa em "Novo" e desliza, levantada, para
// "Em negociação", com um cursor a acompanhá-la.
import { COLUNAS_PIPELINE } from "./dados";
import { Pagina, i } from "./comuns";
import styles from "../Tour.module.css";

export default function EcraPipeline() {
  return (
    <Pagina
      titulo="Pipeline"
      sub="Arrasta um lead para mudar de fase"
      acao="+ Novo lead"
    >
      <div className={styles.pipeline}>
        {COLUNAS_PIPELINE.map((col, k) => (
          <div
            key={col.nome}
            className={`${styles.colunaPipeline} ${styles.anim}`}
            style={i(k + 1)}
          >
            <span
              className={styles.nomeColuna}
              data-estado={["novo", "negociacao", "ativo"][k]}
            >
              {col.nome}
            </span>
            {col.cartoes.map((c) => (
              <div
                key={c.nome}
                className={
                  c.move ? `${styles.negocio} ${styles.aMover}` : styles.negocio
                }
              >
                <div className={styles.topoNegocio}>
                  <strong>{c.nome}</strong>
                  <span>{c.valor}</span>
                </div>
                <div className={styles.rodapeNegocio}>
                  <small>{c.empresa}</small>
                  <em>{c.etiqueta}</em>
                </div>
                {c.move && (
                  <svg
                    className={styles.cursor}
                    viewBox="0 0 16 20"
                    width="16"
                    height="20"
                  >
                    <path d="M1 1 L1 15 L5 11.5 L7.8 18 L10.4 16.9 L7.7 10.6 L13 10.4 Z" />
                  </svg>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Pagina>
  );
}
