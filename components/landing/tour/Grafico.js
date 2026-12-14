// O gráfico dos contactos do site (Visão geral e pré-visualização das Configurações).
// tipo: "linha" ou "barras"; dias: 7, 14 ou 30. Desenho de 300 x 100, esticado à caixa.
import { CONTACTOS, INICIO } from "./dados";
import styles from "../Tour.module.css";

export default function Grafico({ tipo, dias }) {
  const serie = CONTACTOS.slice(-dias);
  const y = (n) => 96 - (n / 14) * 90; // 14 contactos = quase o topo

  let desenho;
  if (tipo === "barras") {
    const passo = 300 / serie.length;
    // a barra de hoje (a última) fica na cor cheia; as outras mais suaves
    desenho = serie.map((n, k) => (
      <rect
        key={k}
        className={k === serie.length - 1 ? styles.barraHoje : styles.barra}
        x={(k * passo + passo * 0.2).toFixed(2)}
        width={(passo * 0.6).toFixed(2)}
        y={y(n).toFixed(2)}
        height={(100 - y(n)).toFixed(2)}
      />
    ));
  } else {
    const pontos = serie.map((n, k) => [
      ((k / (serie.length - 1)) * 300).toFixed(2),
      y(n).toFixed(2),
    ]);
    const linha = `M${pontos.map((p) => p.join(" ")).join(" L")}`;
    desenho = (
      <>
        <path className={styles.area} d={`${linha} L300 100 L0 100 Z`} />
        <path className={styles.traco} d={linha} />
      </>
    );
  }

  return (
    <>
      <div className={styles.areaGrafico}>
        {/* linhas de grelha horizontais, muito ténues */}
        <span className={styles.grelha}></span>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none">
          {desenho}
        </svg>
        {/* o ponto de hoje (fora do SVG para não ficar esticado) */}
        {tipo === "linha" && (
          <span
            className={styles.pontoHoje}
            style={{ top: `${y(serie.at(-1))}%` }}
          ></span>
        )}
      </div>
      <div className={styles.eixo}>
        <span>{INICIO[dias]}</span>
        <span>Hoje</span>
      </div>
    </>
  );
}
