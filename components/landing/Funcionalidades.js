import { ESTADOS, obterEstado } from "@/lib/estados";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import CabecalhoSeccao from "./CabecalhoSeccao";
import styles from "./Funcionalidades.module.css";

// Secção "O que o FlowCRM faz": grelha tipo "bento" (cartões de tamanhos diferentes).
// Hierarquia: os dois cartões grandes são o coração do produto (a ficha e o pipeline) e têm
// uma miniatura desenhada em CSS; os cartões do meio são o dia a dia; a última linha tem
// o que acelera o trabalho (WhatsApp) e o que é do CRM Pro (marcado com uma etiqueta).
// Só entram coisas que a app já faz de verdade. Cada cartão: um título e uma frase.

// leads inventados (plausíveis) para as miniaturas; fases e cores vêm de lib/estados.js
const LEADS_FASE = {
  novo: [
    { nome: "Inês Costa", valor: "1 800 €" },
    { nome: "Rui Matos", valor: "950 €" },
  ],
  negociacao: [
    { nome: "Café Aurora", valor: "4 200 €" },
    { nome: "Clínica Sol", valor: "7 500 €" },
  ],
  ativo: [{ nome: "Oficina Neto", valor: "3 100 €" }],
  perdido: [{ nome: "Ana Pinto", valor: "1 200 €" }],
};

const FUNCIONALIDADES = [
  { id: "ficha", tam: "grande", titulo: "Ficha de cada lead", texto: "Contactos, valor, responsável e histórico num só ecrã." },
  { id: "pipeline", tam: "grande", titulo: "Pipeline com quatro fases", texto: "Arrasta o cartão ou muda de fase com um botão." },
  { id: "tarefas", marca: { hora: "10:30", texto: "Ligar à Clínica Sol" }, titulo: "Tarefas com data", texto: "Em lista, calendário ou modo fila." },
  { id: "formulario", marca: { fase: "novo", texto: "Novo lead" }, titulo: "Formulário público", texto: "Um link com as tuas perguntas. Quem o preenche entra como lead." },
  { id: "marcacoes", marca: { hora: "Qui 15:00", texto: "Reunião" }, titulo: "Marcações online", texto: "O cliente escolhe uma hora livre e a reunião entra no CRM." },
  { id: "whatsapp", marca: { hora: "14:02", texto: "Mensagem enviada" }, titulo: "WhatsApp num clique", texto: "Mensagens prontas, guardadas no histórico do lead." },
  { id: "automacoes", pro: true, marca: { texto: "À vez pela equipa" }, titulo: "Automações", texto: "Entrega o lead à vez pela equipa e avisa se um ficar parado." },
  { id: "propostas", pro: true, marca: { fase: "ativo", texto: "Proposta aceite" }, titulo: "Propostas aceites online", texto: "O cliente aceita pelo link e o lead passa a Ativo." },
];

// miniatura da ficha: um pedaço da ficha de um lead, com dados inventados
function MiniFicha() {
  const estado = obterEstado("negociacao");
  return (
    <div className={styles.miniFicha} aria-hidden="true">
      <span className={styles.avatar}>CA</span>
      <span className={styles.identidade}>
        <strong>Café Aurora</strong>
        <small>Sofia Andrade · Braga</small>
      </span>
      <span className={styles.valor}>4 200 €</span>
      <span className={styles.contactos}>
        <span>sofia@exemplo.pt</span>
        <span>+351 912 345 678</span>
      </span>
      <span className={styles.rodape}>
        <span className={styles.estado} style={{ "--fase": estado.cor }}>
          {estado.texto}
        </span>
        <span className={styles.responsavel}>
          <i>MS</i> Responsável: Miguel
        </span>
      </span>
    </div>
  );
}

// miniatura do pipeline: quatro colunas com cartões de leads, nas cores dos estados da app
function MiniPipeline() {
  return (
    <div className={styles.miniPipeline} aria-hidden="true">
      {ESTADOS.map((fase) => (
        <span key={fase.chave} className={styles.coluna} style={{ "--fase": fase.cor }}>
          <em>{fase.texto}</em>
          {(LEADS_FASE[fase.chave] ?? []).map((lead) => (
            <span key={lead.nome} className={styles.lead}>
              <b>{lead.nome}</b>
              <small>{lead.valor}</small>
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

export default function Funcionalidades() {
  return (
    <section id="funcionalidades" className={styles.seccao}>
      <CabecalhoSeccao titulo="O que o FlowCRM faz" />

      <ul className={styles.lista}>
        {FUNCIONALIDADES.map((f) => {
          return (
            <li key={f.id} className={f.tam === "grande" ? `${styles.item} ${styles.grande}` : styles.item}>
              {/* React Bits "SpotlightCard": uma luz verde segue o cursor por cima do cartão */}
              <SpotlightCard className={styles.cartao} spotlightColor="#22c55e" intensity={0.16} spotlightSize={240}>
                {(f.marca || f.pro) && (
                  <span className={styles.topo}>
                    {f.marca && (
                      <span className={styles.marca} aria-hidden="true" data-fase={f.marca.fase ? f.marca.fase : undefined}>
                        {f.marca.hora && <time>{f.marca.hora}</time>}
                        {f.marca.texto}
                      </span>
                    )}
                    {f.pro && <span className={styles.pro}>CRM Pro</span>}
                  </span>
                )}
                <h3>{f.titulo}</h3>
                <p>{f.texto}</p>
                {f.id === "ficha" && <MiniFicha />}
                {f.id === "pipeline" && <MiniPipeline />}
              </SpotlightCard>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
