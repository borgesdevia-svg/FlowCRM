"use client";
// Visita guiada à app, controlada pelo scroll.
//
// Uma janela grande de vidro escuro (o "liquid glass" da Apple) mostra o CRM por dentro,
// com menu lateral, barra de topo e as páginas, uma de cada vez:
// Visão geral -> Leads -> Ficha do lead -> Pipeline -> Tarefas -> Configurações.
//
// Como funciona:
//  - a secção é mais alta do que o ecrã; lá dentro, a janela fica PRESA ao ecrã
//    (position: sticky, no CSS) enquanto o visitante faz scroll;
//  - ao fazer scroll, medimos quanto da secção já passou (um número de 0 a 1);
//  - esse número decide qual a página visível (estado "ecra", guardado com useState);
//  - cada página "gasta" pouco scroll (ver --por-pagina no CSS), para não cansar;
//  - clicar num separador leva o scroll até à posição dessa página.
//
// Entrada: a janela chega inclinada para trás e endireita à medida que sobe no ecrã
// (a variável --inc vai de 1 a 0; ver "inclinar" abaixo). Quando já se vê, a
// página recebe data-entrou e tudo lá dentro anima em cascata (menu, cartões, linhas).
// Cada página tem a sua animação: números que contam, gráfico que se desenha, um aviso
// que aparece, uma nota que se escreve, o cartão da Marta que desliza no Pipeline.
// Na última página (Configurações) os controlos são a sério: o tema (vidro escuro
// ou claro), o gráfico (linha ou barras, 7/14/30 dias) e a cor de destaque mudam
// a janela ao vivo. O estado fica só aqui (useState), não é guardado.
// Os dados são inventados (não são clientes reais) e batem certo entre páginas.

import { useEffect, useId, useRef, useState } from "react";
import { iniciais } from "@/lib/texto";
import styles from "./Tour.module.css";

const ECRAS = [
  {
    separador: "Visão geral",
    url: "flowcrm.app/painel",
    titulo: "O que importa, num relance",
    texto: "Os teus leads, os negócios e o que há para hoje.",
  },
  {
    separador: "Leads",
    url: "flowcrm.app/painel/clientes",
    titulo: "Todos os leads numa lista",
    texto: "Quem são, de onde vieram, em que fase estão e quanto valem.",
  },
  {
    separador: "Ficha",
    url: "flowcrm.app/painel/clientes/marta-silva",
    titulo: "A história de cada lead",
    texto: "Chamadas, reuniões e notas, tudo guardado.",
  },
  {
    separador: "Pipeline",
    url: "flowcrm.app/painel/pipeline",
    titulo: "Cada negócio na sua fase",
    texto: "Arrasta o lead e ele avança de fase.",
  },
  {
    separador: "Tarefas",
    url: "flowcrm.app/painel/tarefas",
    titulo: "Nada fica esquecido",
    texto: "Lembretes com hora. Riscas quando está feito.",
  },
  {
    separador: "Configurações",
    url: "flowcrm.app/painel/configuracoes",
    titulo: "O CRM à maneira da tua empresa",
    texto: "Experimenta: muda o tema, o gráfico e a cor.",
  },
];

// Menu lateral da app. "ecras" diz que páginas da visita pertencem a cada item.
const MENU = [
  {
    nome: "Visão geral",
    ecras: [0],
    d: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
  },
  {
    nome: "Leads",
    ecras: [1, 2],
    d: "M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1 M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7 M20 20v-1a4 4 0 0 0-3-3.9",
  },
  {
    nome: "Pipeline",
    ecras: [3],
    d: "M4 5h4v14H4z M10 5h4v9h-4z M16 5h4v6h-4z",
  },
  {
    nome: "Tarefas",
    ecras: [4],
    d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M8 12l3 3 5-6",
  },
  { nome: "Formulário", ecras: [], d: "M5 4h14v16H5z M9 9h6 M9 13h6 M9 17h3" },
  {
    nome: "Configurações",
    ecras: [5],
    d: "M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4",
  },
];

// Contactos do site por dia nos últimos 30 dias (o último é hoje, 4 dez).
// Valores fixos: o servidor e o browser desenham exatamente o mesmo (sem erro de hidratação).
const CONTACTOS = [
  2, 3, 2, 4, 3, 3, 5, 4, 3, 5, 4, 6, 4, 5, 3, 4, 3, 4, 3, 6, 5, 7, 6, 8, 7, 9,
  8, 11, 10, 12,
];
const INICIO = { 7: "28 nov", 14: "21 nov", 30: "5 nov" }; // primeiro dia de cada período

// opções dos controlos da página de Configurações
const TEMAS = [
  { valor: "escuro", nome: "Escuro" },
  { valor: "claro", nome: "Claro" },
];
const TIPOS = [
  { valor: "linha", nome: "Linha" },
  { valor: "barras", nome: "Barras" },
];
const PERIODOS = [
  { valor: 7, nome: "7 d", rotulo: "7 dias" },
  { valor: 14, nome: "14 d", rotulo: "14 dias" },
  { valor: 30, nome: "30 d", rotulo: "30 dias" },
];
const CORES = [
  { valor: "verde", nome: "Verde" },
  { valor: "azul", nome: "Azul" },
  { valor: "violeta", nome: "Violeta" },
];

// Os 5 leads (os mesmos em todas as páginas).
const LEADS = [
  {
    nome: "Marta Silva",
    empresa: "Ótica Silva",
    cidade: "Braga",
    estado: "negociacao",
    origem: "Formulário do site",
    ultimo: "Hoje",
    valor: "2 400 €",
  },
  {
    nome: "Oficina Lopes",
    empresa: "Auto Lopes",
    cidade: "Porto",
    estado: "negociacao",
    origem: "Indicação",
    ultimo: "2 dez",
    valor: "3 500 €",
  },
  {
    nome: "Padaria Central",
    empresa: "Padaria Central",
    cidade: "Aveiro",
    estado: "novo",
    origem: "Formulário do site",
    ultimo: "Hoje",
    valor: "1 200 €",
  },
  {
    nome: "Studio Mar",
    empresa: "Studio Mar",
    cidade: "Lisboa",
    estado: "ativo",
    origem: "Instagram",
    ultimo: "29 nov",
    valor: "2 800 €",
  },
  {
    nome: "Café Ribeira",
    empresa: "Café Ribeira",
    cidade: "Porto",
    estado: "ativo",
    origem: "Indicação",
    ultimo: "27 nov",
    valor: "650 €",
  },
];
const ESTADOS = { novo: "Novo", negociacao: "Em negociação", ativo: "Ativo" };

// scroll suave, exceto com "menos movimento" ligado no sistema (aí salta logo)
function comportamentoScroll() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

// índice de animação: cada elemento com style={i(n)} espera n * 70ms (cascata)
const i = (n) => ({ "--i": n });

export default function Tour() {
  const [ecra, setEcra] = useState(0); // número da página visível (0 a 5)
  // separador para onde o scroll vai (clique ou teclado). Enquanto o scroll suave
  // não chega lá, é este que fica na ordem do Tab; null = segue o "ecra"
  const [alvo, setAlvo] = useState(null);
  const focavel = alvo ?? ecra;
  // escolhas da página de Configurações (mexem na janela toda)
  const [aspeto, setAspeto] = useState({
    tema: "escuro",
    cor: "verde",
    tipo: "linha",
    dias: 14,
  });
  const mudar = (chave, valor) => setAspeto((a) => ({ ...a, [chave]: valor }));
  const base = useId(); // prefixo único para os id dos separadores e do painel
  const refSeccao = useRef(null); // "ref" = ligação direta ao elemento <section> no browser
  const refPalco = useRef(null);
  const refSeparadores = useRef(null);

  // no telemóvel os separadores não cabem todos: a fila desliza para mostrar o ativo
  // (só mexe na fila, nunca no scroll da página)
  useEffect(() => {
    const fila = refSeparadores.current;
    const botao = fila?.children[ecra];
    if (!botao || fila.scrollWidth <= fila.clientWidth) return;
    const f = fila.getBoundingClientRect();
    const b = botao.getBoundingClientRect();
    // põe o separador ativo ao meio da fila
    fila.scrollTo({
      left: fila.scrollLeft + (b.left - f.left) - (f.width - b.width) / 2,
      behavior: comportamentoScroll(),
    });
  }, [ecra]);

  // O useEffect corre uma vez, depois de o componente aparecer no browser.
  // Aqui: fica a "ouvir" o scroll e calcula que página mostrar e quanto a janela se inclina.
  useEffect(() => {
    const seccao = refSeccao.current;
    const palco = refPalco.current;
    const semMovimento = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let pedido = null;

    function medir() {
      pedido = null;
      const caixa = seccao.getBoundingClientRect(); // posição da secção no ecrã
      // percurso: quanto scroll "cabe" dentro da secção enquanto a janela está presa
      const percurso = caixa.height - window.innerHeight;
      // progresso: 0 quando a secção chega ao topo do ecrã, 1 quando acaba
      const progresso = Math.min(0.999, Math.max(0, -caixa.top / percurso));
      const agora = Math.floor(progresso * ECRAS.length);
      setEcra(agora); // se o valor não mudar, o React não redesenha
      setAlvo((a) => (a === agora ? null : a)); // chegou ao alvo: volta a seguir o "ecra"

      // inclinar: 1 = deitada para trás (a secção ainda está em baixo), 0 = direita
      // (a secção chegou ao topo). Escreve direto no elemento: sem redesenhar o React.
      const inclinacao = semMovimento
        ? 0
        : Math.min(1, Math.max(0, caixa.top / (window.innerHeight * 0.75)));
      palco.style.setProperty("--inc", inclinacao.toFixed(3));
      // quando a janela já se vê, começam as animações lá de dentro (só uma vez)
      if (caixa.top < window.innerHeight * 0.6) palco.dataset.entrou = "";
    }

    // o scroll parou (talvez interrompido a meio): o alvo deixa de contar
    function aoParar() {
      setAlvo(null);
    }

    // requestAnimationFrame: mede no máximo uma vez por imagem desenhada (fica suave)
    function aoMexer() {
      if (pedido === null) pedido = requestAnimationFrame(medir);
    }

    medir();
    window.addEventListener("scroll", aoMexer, { passive: true });
    window.addEventListener("resize", aoMexer);
    window.addEventListener("scrollend", aoParar);
    // limpeza: quando o componente sai da página, deixamos de ouvir o scroll
    return () => {
      window.removeEventListener("scroll", aoMexer);
      window.removeEventListener("resize", aoMexer);
      window.removeEventListener("scrollend", aoParar);
      if (pedido !== null) cancelAnimationFrame(pedido);
    };
  }, []);

  // clicar num separador leva o scroll até ao meio do troço dessa página
  // (o separador escolhido fica logo com tabIndex=0, sem esperar pelo scroll)
  function irPara(n) {
    const seccao = refSeccao.current;
    const percurso = seccao.offsetHeight - window.innerHeight;
    const topo = seccao.getBoundingClientRect().top + window.scrollY;
    setAlvo(n === ecra ? null : n);
    window.scrollTo({
      top: topo + ((n + 0.5) / ECRAS.length) * percurso,
      behavior: comportamentoScroll(),
    });
  }

  // teclado nos separadores (padrão "tabs"): setas mudam para o vizinho (dá a volta),
  // Home vai ao primeiro, End ao último. O foco passa logo para o separador novo.
  // Parte do separador com foco: durante o scroll suave o "ecra" ainda é uma página do meio.
  function aoTeclar(evento) {
    const n = ECRAS.length;
    const comFoco = [...refSeparadores.current.children].indexOf(
      document.activeElement,
    );
    const daqui = comFoco === -1 ? ecra : comFoco;
    const destinos = {
      ArrowRight: (daqui + 1) % n,
      ArrowLeft: (daqui - 1 + n) % n,
      Home: 0,
      End: n - 1,
    };
    const novo = destinos[evento.key];
    if (novo === undefined) return;
    evento.preventDefault();
    refSeparadores.current?.children[novo]?.focus();
    irPara(novo);
  }

  const atual = ECRAS[ecra];
  // classe de cada página: a ativa aparece, as outras escondem-se
  const classeEcra = (n) =>
    n === ecra ? `${styles.ecra} ${styles.ativo}` : styles.ecra;

  // "movimento-suave": com "menos movimento" ligado, os fades continuam (ver globals.css)
  return (
    <section
      id="demonstracao"
      ref={refSeccao}
      className={`${styles.tour} movimento-suave`}
      style={{ "--n": ECRAS.length }}
    >
      {/* esta parte fica presa ao ecrã enquanto a secção passa */}
      <div className={styles.fixo}>
        {/* a janela entra ao carregar a página, depois do título e dos botões, e sobe mais (40px) */}
        {/* data-tema e data-cor trocam as variáveis de cor da janela (ver o CSS) */}
        <div
          ref={refPalco}
          className={`${styles.palco} entrar`}
          style={{ "--atraso": "350ms", "--subida": "40px" }}
          data-tema={aspeto.tema}
          data-cor={aspeto.cor}
        >
          {/* .inclina: a perspetiva e a inclinação (controladas pelo scroll) */}
          <div className={styles.inclina}>
            <div className={styles.janela}>
              {/* barra de título do macOS: semáforos e endereço, discretos */}
              <div className={styles.barraJanela} aria-hidden="true">
                <span className={styles.pontos}>
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
                <span className={styles.endereco}>{atual.url}</span>
              </div>

              {/* separadores em "segmented control": pílula de vidro, o ativo é mais claro.
                  Mostram em que página vamos; clicar salta para essa página.
                  "roving tabindex": só o separador ativo entra na ordem do Tab; as setas mudam entre eles */}
              <div className={styles.barraSeparadores}>
                <div
                  ref={refSeparadores}
                  className={styles.separadores}
                  role="tablist"
                  aria-label="Páginas da app"
                  onKeyDown={aoTeclar}
                >
                  {ECRAS.map((e, n) => (
                    <button
                      key={e.separador}
                      id={`${base}-sep-${n}`}
                      type="button"
                      role="tab"
                      aria-selected={n === ecra}
                      aria-controls={`${base}-painel`}
                      tabIndex={n === focavel ? 0 : -1}
                      onClick={() => irPara(n)}
                      className={n === ecra ? styles.separadorAtivo : ""}
                    >
                      {e.separador}
                    </button>
                  ))}
                </div>
              </div>

              {/* o painel do separador ativo: a app falsa (só visual, escondida dos leitores
                  de ecrã) e a legenda, que diz em texto o que a página mostra.
                  Exceção: as Configurações têm controlos a sério, por isso essa página
                  não está escondida (só a pré-visualização do gráfico está). */}
              <div
                id={`${base}-painel`}
                className={styles.painel}
                role="tabpanel"
                aria-labelledby={`${base}-sep-${ecra}`}
                // nas Configurações o Tab vai direto aos controlos (sem paragem vazia no painel)
                tabIndex={ecra === 5 ? undefined : 0}
              >
                <div className={styles.app}>
                  {/* menu lateral: só decoração, acompanha a página ativa */}
                  <aside className={styles.lateral} aria-hidden="true">
                    <div className={styles.marca}>
                      <span className={styles.logo}></span>
                      <strong>FlowCRM</strong>
                    </div>
                    <ul>
                      {MENU.map((m, n) => (
                        <li
                          key={m.nome}
                          style={i(n)}
                          className={
                            m.ecras.includes(ecra) ? styles.menuAtivo : ""
                          }
                        >
                          <svg viewBox="0 0 24 24" width="16" height="16">
                            <path d={m.d} />
                          </svg>
                          {m.nome}
                        </li>
                      ))}
                    </ul>
                    <div className={styles.utilizador}>
                      <b className={styles.iniciais}>DR</b>
                      <div>
                        <strong>Diogo Ramos</strong>
                        <small>Plano Pro</small>
                      </div>
                    </div>
                  </aside>

                  <div className={styles.principal}>
                    {/* barra de topo da app: pesquisa, sino e conta */}
                    <div className={styles.topo} aria-hidden="true">
                      <span className={styles.pesquisa}>
                        <svg viewBox="0 0 24 24" width="14" height="14">
                          <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14 M20 20l-4-4" />
                        </svg>
                        Pesquisar leads, tarefas…
                      </span>
                      <span className={styles.sino}>
                        <svg viewBox="0 0 24 24" width="16" height="16">
                          <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 21h4" />
                        </svg>
                        <i></i>
                      </span>
                    </div>

                    {/* as páginas escondidas têm visibility: hidden (CSS): não recebem cliques nem foco */}
                    <div className={styles.paginas}>
                      <div className={classeEcra(0)} aria-hidden="true">
                        <EcraPainel dias={aspeto.dias} tipo={aspeto.tipo} />
                      </div>
                      <div className={classeEcra(1)} aria-hidden="true">
                        <EcraLeads />
                      </div>
                      <div className={classeEcra(2)} aria-hidden="true">
                        <EcraFicha />
                      </div>
                      <div className={classeEcra(3)} aria-hidden="true">
                        <EcraPipeline />
                      </div>
                      <div className={classeEcra(4)} aria-hidden="true">
                        <EcraTarefas />
                      </div>
                      <div className={classeEcra(5)}>
                        <EcraPersonalizar aspeto={aspeto} mudar={mudar} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* legenda no fundo da janela. O "3 de 6" diz quanto falta da visita */}
                <div className={styles.legenda} aria-live="polite">
                  <span className={styles.passo} aria-hidden="true">
                    {ecra + 1} de {ECRAS.length}
                  </span>
                  <h2>{atual.titulo}</h2>
                  <p>{atual.texto}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- Peças comuns ----------

// Cabeçalho + corpo de cada página da app: título, subtítulo e um botão de ação.
function Pagina({ titulo, sub, acao, children }) {
  return (
    <div className={styles.pagina}>
      <header className={`${styles.cabecaPagina} ${styles.anim}`}>
        <div>
          <h3>{titulo}</h3>
          <p>{sub}</p>
        </div>
        {acao && <span className={styles.acao}>{acao}</span>}
      </header>
      <div className={styles.corpo}>{children}</div>
    </div>
  );
}

// Etiqueta colorida do estado do lead (Novo, Em negociação, Ativo).
function Estado({ estado }) {
  return (
    <span className={styles.estado} data-estado={estado}>
      {ESTADOS[estado]}
    </span>
  );
}

// Número que conta de 0 até ao valor (só CSS: ver @property --v no ficheiro de estilos).
function Conta({ valor }) {
  return <strong className={styles.conta} style={{ "--v": valor }}></strong>;
}

// O gráfico dos contactos do site (Visão geral e pré-visualização das Configurações).
// tipo: "linha" ou "barras"; dias: 7, 14 ou 30. Desenho de 300 x 100, esticado à caixa.
function Grafico({ tipo, dias }) {
  const serie = CONTACTOS.slice(-dias);
  const y = (n) => 96 - (n / 14) * 90; // 14 contactos = quase o topo

  let desenho;
  if (tipo === "barras") {
    const passo = 300 / serie.length;
    // a barra de hoje (a última) fica na cor cheia; as outras mais suaves
    desenho = serie.map((n, k) => (
      <rect
        key={k}
        className={k === serie.length - 1 ? styles.barraHoje : styles.barra}
        x={(k * passo + passo * 0.2).toFixed(2)}
        width={(passo * 0.6).toFixed(2)}
        y={y(n).toFixed(2)}
        height={(100 - y(n)).toFixed(2)}
      />
    ));
  } else {
    const pontos = serie.map((n, k) => [
      ((k / (serie.length - 1)) * 300).toFixed(2),
      y(n).toFixed(2),
    ]);
    const linha = `M${pontos.map((p) => p.join(" ")).join(" L")}`;
    desenho = (
      <>
        <path className={styles.area} d={`${linha} L300 100 L0 100 Z`} />
        <path className={styles.traco} d={linha} />
      </>
    );
  }

  return (
    <>
      <div className={styles.areaGrafico}>
        {/* linhas de grelha horizontais, muito ténues */}
        <span className={styles.grelha}></span>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none">
          {desenho}
        </svg>
        {/* o ponto de hoje (fora do SVG para não ficar esticado) */}
        {tipo === "linha" && (
          <span
            className={styles.pontoHoje}
            style={{ top: `${y(serie.at(-1))}%` }}
          ></span>
        )}
      </div>
      <div className={styles.eixo}>
        <span>{INICIO[dias]}</span>
        <span>Hoje</span>
      </div>
    </>
  );
}

// ---------- As páginas falsas da app ----------

// Página 1: quatro números (que contam), o gráfico (que se desenha), as tarefas de hoje
// e um aviso que aparece por cima ("Novo contacto do site").
function EcraPainel({ dias, tipo }) {
  const numeros = [
    { rotulo: "Leads", valor: 5, nota: "1 novo esta semana" },
    { rotulo: "Em negociação", valor: 2, nota: "Marta e Oficina Lopes" },
    { rotulo: "Tarefas hoje", valor: 4, nota: "2 já feitas" },
  ];
  const hoje = [
    { titulo: "Ligar à Marta Silva", hora: "09:30", feita: true },
    { titulo: "Enviar proposta à Oficina Lopes", hora: "11:00", feita: true },
    { titulo: "Preparar contrato", hora: "16:00" },
    { titulo: "Reunião com a Padaria Central", hora: "17:30" },
  ];

  return (
    <Pagina
      titulo="Bom dia, Diogo"
      sub="Quinta-feira, 4 de dezembro"
      acao="+ Novo lead"
    >
      <div className={styles.kpis}>
        {numeros.map((n, k) => (
          <div
            key={n.rotulo}
            className={`${styles.cartao} ${styles.kpi} ${styles.anim}`}
            style={i(k + 1)}
          >
            <small>{n.rotulo}</small>
            <Conta valor={n.valor} />
            <span>{n.nota}</span>
          </div>
        ))}
        <div
          className={`${styles.cartao} ${styles.kpi} ${styles.anim}`}
          style={i(4)}
        >
          <small>Valor em aberto</small>
          <strong>5 900 €</strong>
          <span>2 negócios</span>
        </div>
      </div>

      <div className={styles.duas}>
        <div className={`${styles.cartao} ${styles.anim}`} style={i(5)}>
          <small className={styles.rotulo}>
            Contactos do site, últimos {dias} dias
          </small>
          <Grafico tipo={tipo} dias={dias} />
        </div>
        <div
          className={`${styles.cartao} ${styles.anim} ${styles.secundario}`}
          style={i(6)}
        >
          <small className={styles.rotulo}>Para hoje</small>
          <ul className={styles.mini}>
            {hoje.map((t) => (
              <li key={t.titulo} className={t.feita ? styles.feita : ""}>
                <span className={styles.visto}>{t.feita && <Visto />}</span>
                <span>{t.titulo}</span>
                <time>{t.hora}</time>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* o aviso chega com atraso, como uma notificação a sério */}
      <div className={styles.aviso}>
        <b className={styles.pontoNovo}></b>
        <div>
          <strong>Novo contacto do site</strong>
          <small>Padaria Central pediu um orçamento</small>
        </div>
      </div>
    </Pagina>
  );
}

function Visto() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12">
      <path d="M2.5 6.2 L5 8.6 L9.5 3.6" />
    </svg>
  );
}

// Página 2: a tabela de leads, com filtros e pesquisa. As linhas entram em cascata.
function EcraLeads() {
  const filtros = [
    { nome: "Todos", n: 5, ativo: true },
    { nome: "Novo", n: 1 },
    { nome: "Em negociação", n: 2 },
    { nome: "Ativo", n: 2 },
  ];

  return (
    <Pagina titulo="Leads" sub="5 leads, 10 550 € no total" acao="+ Novo lead">
      <div className={`${styles.barraFiltros} ${styles.anim}`} style={i(1)}>
        <div className={styles.filtros}>
          {filtros.map((f) => (
            <span key={f.nome} className={f.ativo ? styles.filtroAtivo : ""}>
              {f.nome} <em>{f.n}</em>
            </span>
          ))}
        </div>
        <span className={styles.campo}>Filtrar por nome…</span>
      </div>

      <div className={`${styles.cartao} ${styles.tabela}`}>
        <div className={styles.cabecaTabela}>
          <span>Lead</span>
          <span>Estado</span>
          <span className={styles.coluna3}>Origem</span>
          <span className={styles.coluna4}>Último contacto</span>
          <span className={styles.direita}>Valor</span>
        </div>
        {LEADS.map((l, k) => (
          <div
            key={l.nome}
            className={`${styles.linha} ${styles.anim}`}
            style={i(k + 2)}
          >
            <span className={styles.pessoa}>
              <b className={styles.iniciais}>{iniciais(l.nome)}</b>
              <span>
                <strong>{l.nome}</strong>
                <small>
                  {l.empresa}, {l.cidade}
                </small>
              </span>
            </span>
            <Estado estado={l.estado} />
            <span className={`${styles.suave} ${styles.coluna3}`}>
              {l.origem}
            </span>
            <span className={`${styles.suave} ${styles.coluna4}`}>
              {l.ultimo}
            </span>
            <span className={styles.direita}>{l.valor}</span>
          </div>
        ))}
      </div>
    </Pagina>
  );
}

// Página 3: a ficha da Marta. Perfil e fase à esquerda; nota a ser escrita e histórico à direita.
function EcraFicha() {
  const historico = [
    {
      quando: "Hoje",
      texto: "Enviar contrato até sexta.",
      tipo: "Tarefa",
      nova: true,
    },
    {
      quando: "1 dez",
      texto: "Reunião: gostou do plano anual.",
      tipo: "Reunião",
    },
    {
      quando: "29 nov",
      texto: "Chamada: quer orçamento para as 3 lojas.",
      tipo: "Chamada",
    },
    {
      quando: "27 nov",
      texto: "Preencheu o formulário do site.",
      tipo: "Site",
    },
  ];
  const fases = ["Novo", "Em negociação", "Ativo"];

  return (
    <Pagina titulo="Marta Silva" sub="Ótica Silva, Braga" acao="Editar">
      <div className={styles.ficha}>
        <div
          className={`${styles.cartao} ${styles.perfil} ${styles.anim}`}
          style={i(1)}
        >
          <div className={styles.cabecaFicha}>
            <b className={styles.avatar}>{iniciais("Marta Silva")}</b>
            <div>
              <strong>2 400 €</strong>
              <small>valor do negócio</small>
            </div>
          </div>

          {/* as fases do negócio: a barra preenche até "Em negociação" */}
          <div className={styles.fases}>
            <div className={styles.barraFases}>
              <i></i>
            </div>
            <ol>
              {fases.map((f, k) => (
                <li key={f} className={k <= 1 ? styles.faseFeita : ""}>
                  {f}
                </li>
              ))}
            </ol>
          </div>

          <dl>
            <div>
              <dt>Email</dt>
              <dd>marta@oticasilva.pt</dd>
            </div>
            <div>
              <dt>Telefone</dt>
              <dd>912 345 678</dd>
            </div>
            <div>
              <dt>Origem</dt>
              <dd>Formulário do site</dd>
            </div>
            <div>
              <dt>Responsável</dt>
              <dd>Diogo Ramos</dd>
            </div>
          </dl>
        </div>

        <div className={styles.atividade}>
          {/* a nota escreve-se sozinha, letra a letra */}
          <div
            className={`${styles.cartao} ${styles.nota} ${styles.anim}`}
            style={i(2)}
          >
            <span className={styles.escrita}>
              <span>Contrato enviado, a aguardar assinatura.</span>
            </span>
            <span className={styles.acao}>Guardar nota</span>
          </div>

          <ol className={styles.historico}>
            {historico.map((h, k) => (
              <li
                key={h.quando}
                className={`${h.nova ? styles.nova : ""} ${styles.anim}`}
                style={i(k + 3)}
              >
                <time>{h.quando}</time>
                <p>{h.texto}</p>
                <span className={styles.tipo}>{h.tipo}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Pagina>
  );
}

// Página 4: o pipeline. A Marta Silva começa em "Novo" e desliza, levantada, para
// "Em negociação", com um cursor a acompanhá-la.
function EcraPipeline() {
  const colunas = [
    {
      nome: "Novo",
      cartoes: [
        {
          nome: "Padaria Central",
          empresa: "Aveiro",
          valor: "1 200 €",
          etiqueta: "Orçamento",
        },
        {
          nome: "Marta Silva",
          empresa: "Braga",
          valor: "2 400 €",
          etiqueta: "Contrato",
          move: true,
        },
      ],
    },
    {
      nome: "Em negociação",
      cartoes: [
        {
          nome: "Oficina Lopes",
          empresa: "Porto",
          valor: "3 500 €",
          etiqueta: "Proposta",
        },
      ],
    },
    {
      nome: "Ativo",
      cartoes: [
        {
          nome: "Studio Mar",
          empresa: "Lisboa",
          valor: "2 800 €",
          etiqueta: "Anual",
        },
        {
          nome: "Café Ribeira",
          empresa: "Porto",
          valor: "650 €",
          etiqueta: "Mensal",
        },
      ],
    },
  ];

  return (
    <Pagina
      titulo="Pipeline"
      sub="Arrasta um lead para mudar de fase"
      acao="+ Novo lead"
    >
      <div className={styles.pipeline}>
        {colunas.map((col, k) => (
          <div
            key={col.nome}
            className={`${styles.colunaPipeline} ${styles.anim}`}
            style={i(k + 1)}
          >
            <span
              className={styles.nomeColuna}
              data-estado={["novo", "negociacao", "ativo"][k]}
            >
              {col.nome}
            </span>
            {col.cartoes.map((c) => (
              <div
                key={c.nome}
                className={
                  c.move ? `${styles.negocio} ${styles.aMover}` : styles.negocio
                }
              >
                <div className={styles.topoNegocio}>
                  <strong>{c.nome}</strong>
                  <span>{c.valor}</span>
                </div>
                <div className={styles.rodapeNegocio}>
                  <small>{c.empresa}</small>
                  <em>{c.etiqueta}</em>
                </div>
                {c.move && (
                  <svg
                    className={styles.cursor}
                    viewBox="0 0 16 20"
                    width="16"
                    height="20"
                  >
                    <path d="M1 1 L1 15 L5 11.5 L7.8 18 L10.4 16.9 L7.7 10.6 L13 10.4 Z" />
                  </svg>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Pagina>
  );
}

function Grupo({ nome, lista, inicio }) {
  return (
    <>
      <small className={`${styles.rotulo} ${styles.anim}`} style={i(inicio)}>
        {nome}
      </small>
      <ul className={`${styles.cartao} ${styles.mini} ${styles.miniGrande}`}>
        {lista.map((t, k) => (
          <li
            key={t.titulo}
            className={`${t.feita ? styles.feita : ""} ${styles.anim}`}
            style={i(inicio + k + 1)}
          >
            <span className={styles.visto}>{t.feita && <Visto />}</span>
            <span>{t.titulo}</span>
            <time>{t.hora}</time>
          </li>
        ))}
      </ul>
    </>
  );
}

// Página 5: as tarefas de hoje e de amanhã, mais a semana. As feitas ficam riscadas.
function EcraTarefas() {
  const hoje = [
    { titulo: "Ligar à Marta Silva", hora: "09:30", feita: true },
    { titulo: "Enviar proposta à Oficina Lopes", hora: "11:00", feita: true },
    { titulo: "Preparar contrato", hora: "16:00" },
    { titulo: "Reunião com a Padaria Central", hora: "17:30" },
  ];
  const amanha = [
    { titulo: "Enviar contrato à Marta", hora: "10:00" },
    { titulo: "Pedir feedback ao Studio Mar", hora: "15:00" },
  ];
  const dias = [
    { d: "Seg", n: 1 },
    { d: "Ter", n: 2 },
    { d: "Qua", n: 3 },
    { d: "Qui", n: 4, hoje: true },
    { d: "Sex", n: 5 },
    { d: "Sáb", n: 6 },
    { d: "Dom", n: 7 },
  ];
  const carga = [2, 3, 1, 4, 2, 0, 0]; // tarefas por dia

  return (
    <Pagina titulo="Tarefas" sub="2 de 4 feitas hoje" acao="+ Nova tarefa">
      <div className={styles.tarefas}>
        <div className={styles.listas}>
          <Grupo nome="Hoje" lista={hoje} inicio={1} />
          <Grupo nome="Amanhã" lista={amanha} inicio={6} />
        </div>

        <div
          className={`${styles.cartao} ${styles.semana} ${styles.anim} ${styles.secundario}`}
          style={i(3)}
        >
          <small className={styles.rotulo}>Esta semana</small>
          <div className={styles.dias}>
            {dias.map((x, k) => (
              <div key={x.d} className={x.hoje ? styles.diaHoje : ""}>
                <small>{x.d}</small>
                <b>{x.n}</b>
                <span className={styles.carga}>
                  <i style={{ "--h": carga[k] }}></i>
                </span>
              </div>
            ))}
          </div>
          <div className={styles.progresso}>
            <span>Hoje</span>
            <div className={styles.trilho}>
              <i></i>
            </div>
            <span>2/4</span>
          </div>
        </div>
      </div>
    </Pagina>
  );
}

// Página 6: as Configurações, com controlos a sério. À esquerda as escolhas,
// à direita a pré-visualização do gráfico.
function EcraPersonalizar({ aspeto, mudar }) {
  const id = useId(); // nomes únicos para os grupos de botões de opção

  return (
    <Pagina titulo="Configurações" sub="Aparência do painel" acao="Guardado">
      <div className={styles.aspeto}>
        <div className={`${styles.cartao} ${styles.controlos}`}>
          <Escolha
            legenda="Tema"
            nome={`${id}-tema`}
            opcoes={TEMAS}
            valor={aspeto.tema}
            aoMudar={(v) => mudar("tema", v)}
          />
          <Escolha
            legenda="Gráfico"
            nome={`${id}-tipo`}
            opcoes={TIPOS}
            valor={aspeto.tipo}
            aoMudar={(v) => mudar("tipo", v)}
          />
          <Escolha
            legenda="Período"
            nome={`${id}-dias`}
            opcoes={PERIODOS}
            valor={aspeto.dias}
            aoMudar={(v) => mudar("dias", v)}
          />
          <Escolha
            legenda="Cor"
            nome={`${id}-cor`}
            opcoes={CORES}
            valor={aspeto.cor}
            aoMudar={(v) => mudar("cor", v)}
            amostras
          />
        </div>

        {/* pré-visualização: só visual (o que muda já está dito nos controlos) */}
        <div className={`${styles.cartao} ${styles.previa}`} aria-hidden="true">
          <small className={styles.rotulo}>
            Contactos do site, últimos {aspeto.dias} dias
          </small>
          <Grafico tipo={aspeto.tipo} dias={aspeto.dias} />
        </div>
      </div>
    </Pagina>
  );
}

// Um grupo de escolha única ("segmented control"): botões de opção nativos, por isso
// as setas mudam a escolha e o leitor de ecrã lê "Tema, Escuro, 1 de 2".
// Com amostras=true mostra bolinhas de cor (o nome da cor fica no aria-label).
function Escolha({ legenda, nome, opcoes, valor, aoMudar, amostras = false }) {
  return (
    <fieldset className={styles.escolha}>
      <legend>{legenda}</legend>
      <div className={amostras ? styles.amostras : styles.segmentos}>
        {opcoes.map((o) => (
          <label
            key={o.valor}
            className={o.valor === valor ? styles.escolhido : undefined}
          >
            <input
              type="radio"
              name={nome}
              value={o.valor}
              checked={o.valor === valor}
              onChange={() => aoMudar(o.valor)}
              aria-label={amostras ? o.nome : o.rotulo}
            />
            {amostras ? (
              <span className={styles.amostra} data-cor={o.valor}></span>
            ) : (
              o.nome
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
