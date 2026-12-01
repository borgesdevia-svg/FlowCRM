import Link from "next/link";
import Revelar from "@/components/Revelar";
import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./ComoFunciona.module.css";

// Secção "Como funciona": 3 passos ligados por uma linha
// que se "desenha" quando a secção aparece no ecrã.

const passos = [
  { titulo: "Regista a empresa", texto: "Escolhe o plano e paga com cartão, por mês ou por ano." },
  { titulo: "Junta a equipa", texto: "Cada comercial vê os seus leads; o admin vê todos." },
  { titulo: "Recebe leads", texto: "Partilha o formulário e segue cada negócio no painel." },
];

export default function ComoFunciona() {
  return (
    <section id="como-funciona" className={styles.seccao}>
      <CabecalhoSeccao titulo="Começar em 3 passos" />

      <Revelar>
        <div className={styles.trilho}>
          {/* linha que liga os números (anima quando o <Revelar> fica visível) */}
          <span className={styles.linha} aria-hidden="true"></span>

          <ol className={styles.passos}>
            {passos.map((p, indice) => (
              <li key={p.titulo} style={{ "--atraso": `${300 + indice * 250}ms` }}>
                <span className={styles.numero}>{indice + 1}</span>
                <h3>{p.titulo}</h3>
                <p>{p.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </Revelar>

      {/* logo a seguir aos passos, o primeiro passo à distância de um clique */}
      <Revelar atraso={200} className={styles.acao}>
        <Link href="/registo" className="botao">
          Criar a conta da empresa
        </Link>
      </Revelar>
    </section>
  );
}
