import Link from "next/link";
import Revelar from "@/components/Revelar";
import LightRays from "@/components/reactbits/LightRays";
import styles from "./ChamadaFinal.module.css";

// Última secção da landing: convida o visitante a criar conta.
// Sem caixa: só o título, uma frase e os botões, com um brilho verde muito suave por trás.
export default function ChamadaFinal() {
  return (
    <section className={styles.seccao}>
      {/* React Bits "LightRays": raios verdes a cair do topo, por trás do título */}
      <div className={styles.raios} aria-hidden="true">
        <LightRays raysOrigin="top-center" raysColor="#22c55e" raysSpeed={0.6} lightSpread={0.8} rayLength={1.6} intensity={0.8} fadeDistance={0.9} followMouse={false} cursorShadow={false} clickPulse={false} />
      </div>
      <Revelar>
        <div className={styles.caixa}>
          <h2>Organiza os clientes da equipa a partir de hoje</h2>
          <p className={styles.texto}>Crias a conta, escolhes o plano e começas logo.</p>
          <div className={styles.botoes}>
            <Link href="/#precos" className="botao">
              Escolher um plano
            </Link>
            <Link href="/login" className="botao botao-secundario">
              Já tenho conta
            </Link>
          </div>
        </div>
      </Revelar>
    </section>
  );
}
