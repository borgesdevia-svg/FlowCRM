import Icone from "@/components/Icone";
import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./Vantagens.module.css";

// Secção "Vantagens": porque é que uma equipa pequena escolhe o FlowCRM.
// Alinhada como as outras secções: título centrado e as 4 razões lado a lado (2 x 2 no tablet,
// uma por linha no telemóvel), sem cartões. Mesmo fundo do resto da página.
// Só entram razões que as outras secções ainda não disseram.

const vantagens = [
  { icone: "pincel", titulo: "À maneira da empresa", texto: "Gráfico, tema e nomes do menu à escolha. No Pro, o formulário com o teu design." },
  { icone: "cadeado", titulo: "Dados separados", texto: "Nenhuma empresa vê os leads de outra." },
  { icone: "telemovel", titulo: "Sem instalar nada", texto: "Funciona no browser do computador e do telemóvel." },
  { icone: "mensagem", titulo: "Simples e em português", texto: "Só o que se usa todos os dias. Não é preciso formação." },
];

export default function Vantagens() {
  return (
    <section id="vantagens" className={styles.seccao}>
      <CabecalhoSeccao
        titulo="Pensado para equipas pequenas"
        subtitulo="Faz menos do que os CRM das grandes empresas, de propósito."
      />

      <ul className={styles.lista}>
        {vantagens.map((v) => (
          <li key={v.titulo}>
            <span className={styles.icone}>
              <Icone nome={v.icone} tamanho={24} />
            </span>
            <h3>{v.titulo}</h3>
            <p>{v.texto}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
