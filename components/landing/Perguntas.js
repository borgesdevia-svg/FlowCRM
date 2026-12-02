import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./Perguntas.module.css";

// Perguntas frequentes. Usa <details> e <summary>, elementos do próprio HTML:
// clicar na pergunta abre/fecha a resposta, sem precisar de JavaScript.

const perguntas = [
  {
    pergunta: "O que é um CRM?",
    resposta: "A ferramenta onde a empresa guarda os clientes e acompanha cada negócio, do primeiro contacto à venda.",
  },
  {
    pergunta: "Os dados da minha empresa estão seguros?",
    resposta: "Sim. As passwords são encriptadas e a base de dados separa as empresas: cada utilizador só lê os leads da sua.",
  },
  {
    pergunta: "Preciso de instalar alguma coisa?",
    resposta: "Não. Funciona no browser. Se quiseres, o botão Instalar a app põe o FlowCRM no ecrã inicial.",
  },
  {
    pergunta: "Como junto a minha equipa?",
    resposta: "Na página Equipa adicionas cada pessoa com o email e uma password inicial, como administrador ou comercial.",
  },
  {
    pergunta: "E se me esquecer da password?",
    resposta: "Usas a chave de recuperação que recebes ao entrar pela primeira vez, em Entrar › Esqueci-me da password.",
  },
  {
    pergunta: "Como funciona o formulário público?",
    resposta: "Cada empresa tem um link próprio para pôr no site ou nas redes. Quem o preenche chega à Entrada como lead novo.",
  },
  {
    pergunta: "Qual é a diferença entre o CRM Essencial e o CRM Pro?",
    resposta: "O Essencial organiza os leads de até 5 pessoas. O Pro junta automações, propostas online, design do formulário e relatórios, para até 20. O preço é por empresa.",
  },
  {
    pergunta: "Como pago e como cancelo?",
    resposta: "Pagas com cartão, por mês ou por ano. Cancelas na página Cobrança e o plano fica ativo até ao fim do período pago. Os dados ficam guardados.",
  },
  {
    pergunta: "Posso tirar os meus leads do FlowCRM?",
    resposta: "Sim. Na página Leads exportas a lista em CSV, que abre no Excel ou no Google Sheets.",
  },
];

export default function Perguntas() {
  return (
    <section id="perguntas" className={styles.seccao}>
      <CabecalhoSeccao titulo="Perguntas frequentes" />

      <div className={styles.lista}>
        {perguntas.map((p) => (
          <details key={p.pergunta} className={styles.item}>
            <summary>
              <span>{p.pergunta}</span>
            </summary>
            <p>{p.resposta}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
