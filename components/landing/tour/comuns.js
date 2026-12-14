// Peças comuns às páginas falsas da visita guiada (ver ../Tour.js).
import { ESTADOS } from "./dados";
import styles from "../Tour.module.css";

// índice de animação: cada elemento com style={i(n)} espera n * 70ms (cascata)
export const i = (n) => ({ "--i": n });

// Cabeçalho + corpo de cada página da app: título, subtítulo e um botão de ação.
// acao: texto (botão só decorativo) ou um elemento já pronto (um botão a sério).
// decorativa: a página não está escondida dos leitores de ecrã (tem um botão a sério),
// por isso o título e o corpo, que são só visuais, escondem-se aqui.
export function Pagina({ titulo, sub, acao, decorativa = false, children }) {
  const esconder = decorativa ? { "aria-hidden": true } : {};
  return (
    <div className={styles.pagina}>
      <header className={`${styles.cabecaPagina} ${styles.anim}`}>
        <div {...esconder}>
          <h3>{titulo}</h3>
          <p>{sub}</p>
        </div>
        {typeof acao === "string" ? (
          <span className={styles.acao}>{acao}</span>
        ) : (
          acao
        )}
      </header>
      <div className={styles.corpo} {...esconder}>
        {children}
      </div>
    </div>
  );
}

// Etiqueta colorida do estado do lead (Novo, Em negociação, Ativo).
export function Estado({ estado }) {
  return (
    <span className={styles.estado} data-estado={estado}>
      {ESTADOS[estado]}
    </span>
  );
}

// o visto das tarefas feitas
export function Visto() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12">
      <path d="M2.5 6.2 L5 8.6 L9.5 3.6" />
    </svg>
  );
}
