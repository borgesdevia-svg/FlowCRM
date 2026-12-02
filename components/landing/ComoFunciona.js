import Link from "next/link";
import Revelar from "@/components/Revelar";
import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./ComoFunciona.module.css";

// Secção "Como funciona": à esquerda o título e o botão (fixos ao fazer scroll),
// à direita 3 passos numa linha de tempo vertical que se "desenha" ao entrar no ecrã.

const passos = [
  { titulo: "Regista a empresa", texto: "Escolhe o plano e paga com cartão, por mês ou por ano." },
  { titulo: "Junta a equipa", texto: "Cada comercial vê os seus leads; o admin vê todos." },
  { titulo: "Recebe leads", texto: "Partilha o formulário e segue cada negócio no painel." },
];

export default function ComoFunciona() {
  return (
    <section id="como-funciona" className={styles.seccao}>
      <div className={styles.lado}>
        <CabecalhoSeccao alinhar="esquerda" titulo="Começar em 3 passos" subtitulo="Em poucos minutos tens a equipa a trabalhar." />
        <Link href="/registo" className="botao">
          Criar a conta da empresa
        </Link>
      </div>

      <Revelar>
        <ol className={styles.passos}>
          {passos.map((p, indice) => (
            <li key={p.titulo} style={{ "--atraso": `${250 + indice * 250}ms` }}>
              <span className={styles.numero} aria-hidden="true">
                {indice + 1}
              </span>
              <h3>{p.titulo}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
      </Revelar>
    </section>
  );
}
