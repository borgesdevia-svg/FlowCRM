// Página 3 (Ficha): a ficha da Marta. Perfil e fase à esquerda; nota a ser escrita
// e histórico à direita.
import { iniciais } from "@/lib/texto";
import { FASES, HISTORICO_MARTA } from "./dados";
import { Pagina, i } from "./comuns";
import styles from "../Tour.module.css";

export default function EcraFicha() {
  return (
    <Pagina titulo="Marta Silva" sub="Ótica Silva, Braga" acao="Editar">
      <div className={styles.ficha}>
        <div
          className={`${styles.cartao} ${styles.perfil} ${styles.anim}`}
          style={i(1)}
        >
          <div className={styles.cabecaFicha}>
            <b className={styles.avatar}>{iniciais("Marta Silva")}</b>
            <div>
              <strong>2 400 €</strong>
              <small>valor do negócio</small>
            </div>
          </div>

          {/* as fases do negócio: a barra preenche até "Em negociação" */}
          <div className={styles.fases}>
            <div className={styles.barraFases}>
              <i></i>
            </div>
            <ol>
              {FASES.map((f, k) => (
                <li key={f} className={k <= 1 ? styles.faseFeita : ""}>
                  {f}
                </li>
              ))}
            </ol>
          </div>

          <dl>
            <div>
              <dt>Email</dt>
              <dd>marta@oticasilva.pt</dd>
            </div>
            <div>
              <dt>Telefone</dt>
              <dd>912 345 678</dd>
            </div>
            <div>
              <dt>Origem</dt>
              <dd>Formulário do site</dd>
            </div>
            <div>
              <dt>Responsável</dt>
              <dd>Diogo Ramos</dd>
            </div>
          </dl>
        </div>

        <div className={styles.atividade}>
          {/* a nota escreve-se sozinha, letra a letra */}
          <div
            className={`${styles.cartao} ${styles.nota} ${styles.anim}`}
            style={i(2)}
          >
            <span className={styles.escrita}>
              <span>Contrato enviado, a aguardar assinatura.</span>
            </span>
            <span className={styles.acao}>Guardar nota</span>
          </div>

          <ol className={styles.historico}>
            {HISTORICO_MARTA.map((h, k) => (
              <li
                key={h.quando}
                className={`${h.nova ? styles.nova : ""} ${styles.anim}`}
                style={i(k + 3)}
              >
                <time>{h.quando}</time>
                <p>{h.texto}</p>
                <span className={styles.tipo}>{h.tipo}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Pagina>
  );
}
