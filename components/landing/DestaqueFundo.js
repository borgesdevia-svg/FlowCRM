"use client";

import Waves from "@/components/reactbits/Waves";
import styles from "./Destaque.module.css";

// Fundo do herói: linhas onduladas (React Bits "Waves") a reagir ao rato.
// Fica atrás do texto, com um fade em cima e em baixo para se fundir com a página.
export default function DestaqueFundo() {
  return (
    <div className={styles.fundo} aria-hidden="true">
      <Waves
        lineColor="#ffffff"
        accentColor="#22c55e"
        spacing={14}
        amplitude={28}
        speed={0.6}
        opacity={0.35}
        fade={0.4}
        clickRipple={false}
      />
    </div>
  );
}
