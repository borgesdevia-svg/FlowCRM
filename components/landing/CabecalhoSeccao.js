import styles from "./CabecalhoSeccao.module.css";

// Cabeçalho reutilizado em várias secções da landing.
// Recebe o texto por props, por isso não repetimos o mesmo HTML/CSS em cada secção.
// alinhar="esquerda" põe o bloco à esquerda (por defeito fica centrado).
// Não tem animação de entrada: os títulos aparecem logo.
export default function CabecalhoSeccao({ sobretitulo, titulo, subtitulo, alinhar = "centro" }) {
  const classe = alinhar === "esquerda" ? `${styles.cabecalho} ${styles.esquerda}` : styles.cabecalho;
  return (
    <div className={classe}>
      {sobretitulo && <p className={styles.sobretitulo}>{sobretitulo}</p>}
      <h2>{titulo}</h2>
      {/* o subtítulo é opcional: só aparece se for passado */}
      {subtitulo && <p className={styles.subtitulo}>{subtitulo}</p>}
    </div>
  );
}
