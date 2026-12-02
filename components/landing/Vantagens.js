import Icone from "@/components/Icone";
import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./Vantagens.module.css";

// Secção "Vantagens": porque é que uma equipa pequena escolhe o FlowCRM.
// Grelha 2 x 2 separada por linhas finas (sem cartões nem caixas à volta dos ícones).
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
            <Icone nome={v.icone} tamanho={22} />
            <div>
              <h3>{v.titulo}</h3>
              <p>{v.texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
