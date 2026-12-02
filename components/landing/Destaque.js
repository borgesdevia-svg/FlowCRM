import Link from "next/link";
import styles from "./Destaque.module.css";
import DestaqueFundo from "./DestaqueFundo";
import DestaqueTitulo from "./DestaqueTitulo";

// Secção de destaque: a primeira coisa que se vê na landing.
// Tem de responder logo a "o que é isto?" e "para quem é?".
// Fundo liso, igual ao resto da página. Logo por baixo vem a janela da app (componente Tour).
// A classe global "entrar" faz cada elemento aparecer ao carregar a página;
// a variável --atraso faz com que apareçam um a seguir ao outro.
export default function Destaque() {
  return (
    <section className={styles.destaque}>
      <DestaqueFundo />
      <div className={styles.conteudo}>
        <DestaqueTitulo texto="Todos os teus clientes, num só fluxo." />

        <p className={`entrar ${styles.descricao}`} style={{ "--atraso": "700ms" }}>
          O CRM para pequenas equipas de vendas: clientes, negócios e contactos do site
          num só lugar.
        </p>

        <div className={`entrar ${styles.botoes}`} style={{ "--atraso": "850ms" }}>
          <Link href="/#precos" className="botao">
            Escolher um plano
          </Link>
          <Link href="/#demonstracao" className="botao botao-secundario">
            Explorar plataforma
          </Link>
        </div>
      </div>
    </section>
  );
}
