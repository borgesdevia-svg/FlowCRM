import Icone from "@/components/Icone";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./Funcionalidades.module.css";

// Secção de funcionalidades: grelha de cartões com luz que segue o cursor (React Bits).
// (O texto abaixo descreve a versão anterior, em lista.)
// Antes tinha cinco "demonstrações" da app, mas repetiam o que o Tour (lá em cima)
// já mostra com as páginas verdadeiras, e o formato título + ✓ + imagem, cinco vezes,
// parecia um modelo de site feito por IA. Aqui fica só o texto: o que a app faz.
// Só entram coisas que a app já faz de verdade. No máximo 8 itens, uma frase por item.

const FUNCIONALIDADES = [
  { icone: "utilizador", titulo: "Ficha de cada lead", texto: "Contactos, valor, responsável e histórico num só ecrã." },
  { icone: "lista", titulo: "Pipeline com quatro fases", texto: "Arrasta o cartão ou muda de fase com um botão." },
  { icone: "calendario", titulo: "Tarefas com data", texto: "Em lista, calendário ou modo fila." },
  { icone: "ligacao", titulo: "Formulário público", texto: "Um link com as tuas perguntas. Quem o preenche entra como lead." },
  { icone: "relogio", titulo: "Marcações online", texto: "O cliente escolhe uma hora livre e a reunião entra no CRM." },
  { icone: "conversa", titulo: "WhatsApp num clique", texto: "Mensagens prontas, guardadas no histórico do lead." },
  { icone: "raio", titulo: "Automações", texto: "Ao aceitar na Entrada, entrega o lead à vez pela equipa. Avisa se um ficar parado. (CRM Pro)" },
  { icone: "documento", titulo: "Propostas aceites online", texto: "O cliente aceita pelo link e o lead passa a Ativo. (CRM Pro)" },
];

export default function Funcionalidades() {
  return (
    <section id="funcionalidades" className={styles.seccao}>
      <CabecalhoSeccao titulo="O que o FlowCRM faz" />

      <ul className={styles.lista}>
        {FUNCIONALIDADES.map((f) => (
          <li key={f.titulo}>
            {/* React Bits "SpotlightCard": uma luz verde segue o cursor por cima do cartão */}
            <SpotlightCard
              className={styles.cartao}
              spotlightColor="#22c55e"
              intensity={0.16}
              spotlightSize={220}
            >
              <span className={styles.icone}>
                <Icone nome={f.icone} tamanho={24} />
              </span>
              <h3>{f.titulo}</h3>
              <p>{f.texto}</p>
            </SpotlightCard>
          </li>
        ))}
      </ul>
    </section>
  );
}
