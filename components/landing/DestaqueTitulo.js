"use client";

import BlurText from "@/components/reactbits/BlurText/BlurText";
import styles from "./Destaque.module.css";

// Título do herói: as palavras ganham foco uma a uma ao carregar a página (React Bits "BlurText").
export default function DestaqueTitulo({ texto }) {
  return (
    <h1 className={styles.titulo}>
      <BlurText
        text={texto}
        delay={90}
        stepDuration={0.4}
        blur={12}
        distance={24}
        className={styles.tituloTexto}
      />
    </h1>
  );
}
