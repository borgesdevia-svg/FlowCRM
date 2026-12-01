import Link from "next/link";
import Revelar from "@/components/Revelar";
import styles from "./ChamadaFinal.module.css";

// Última secção da landing: convida o visitante a criar conta.
// Sem caixa: só o título, uma frase e os botões, com um brilho verde muito suave por trás.
export default function ChamadaFinal() {
  return (
    <section className={styles.seccao}>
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
