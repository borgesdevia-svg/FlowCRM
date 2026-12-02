"use client";
// Visita guiada à app, controlada pelo scroll.
//
// Uma janela de vidro escuro (o "liquid glass" da Apple) mostra as páginas da app, uma de cada vez:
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
// Design: uma ideia por página, com muito espaço à volta (nada de menus, contas
// ou botões a fingir). Há UM só momento de movimento: no Pipeline, a Marta Silva
// desliza de "Novo" para "Em negociação". O resto é só a troca de página em fade.
// Na última página (Configurações) os controlos são a sério: o tema (vidro escuro
// ou claro), o gráfico (linha ou barras, 7/14/30 dias) e a cor de destaque mudam
// a janela ao vivo. O estado fica só aqui (useState), não é guardado.
// Os dados são inventados (não são clientes reais).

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
    texto: "Quem são, em que fase estão e quanto valem.",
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

// Novos leads por dia nos últimos 30 dias (o último é hoje, 2 dez).
// Valores fixos: o servidor e o browser desenham exatamente o mesmo (sem erro de hidratação).
const LEADS = [2, 3, 2, 4, 3, 3, 5, 4, 3, 5, 4, 6, 4, 5, 3, 4, 3, 4, 3, 6, 5, 7, 6, 8, 7, 9, 8, 11, 10, 12];
const INICIO = { 7: "26 nov", 14: "19 nov", 30: "3 nov" }; // primeiro dia de cada período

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

// scroll suave, exceto com "menos movimento" ligado no sistema (aí salta logo)
function comportamentoScroll() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export default function Tour() {
  const [ecra, setEcra] = useState(0); // número da página visível (0 a 5)
  // separador para onde o scroll vai (clique ou teclado). Enquanto o scroll suave
  // não chega lá, é este que fica na ordem do Tab; null = segue o "ecra"
  const [alvo, setAlvo] = useState(null);
  const focavel = alvo ?? ecra;
  // escolhas da página de Configurações (mexem na janela toda)
  const [aspeto, setAspeto] = useState({ tema: "escuro", cor: "verde", tipo: "linha", dias: 14 });
  const mudar = (chave, valor) => setAspeto((a) => ({ ...a, [chave]: valor }));
  const base = useId(); // prefixo único para os id dos separadores e do painel
  const refSeccao = useRef(null); // "ref" = ligação direta ao elemento <section> no browser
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
    fila.scrollTo({ left: fila.scrollLeft + (b.left - f.left) - (f.width - b.width) / 2, behavior: comportamentoScroll() });
  }, [ecra]);

  // O useEffect corre uma vez, depois de o componente aparecer no browser.
  // Aqui: fica a "ouvir" o scroll e calcula que página mostrar.
  useEffect(() => {
    const seccao = refSeccao.current;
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
  function irPara(i) {
    const seccao = refSeccao.current;
    const percurso = seccao.offsetHeight - window.innerHeight;
    const topo = seccao.getBoundingClientRect().top + window.scrollY;
    setAlvo(i === ecra ? null : i);
    window.scrollTo({ top: topo + ((i + 0.5) / ECRAS.length) * percurso, behavior: comportamentoScroll() });
  }

  // teclado nos separadores (padrão "tabs"): setas mudam para o vizinho (dá a volta),
  // Home vai ao primeiro, End ao último. O foco passa logo para o separador novo.
  // Parte do separador com foco: durante o scroll suave o "ecra" ainda é uma página do meio.
  function aoTeclar(evento) {
    const n = ECRAS.length;
    const comFoco = [...refSeparadores.current.children].indexOf(document.activeElement);
    const daqui = comFoco === -1 ? ecra : comFoco;
    const destinos = { ArrowRight: (daqui + 1) % n, ArrowLeft: (daqui - 1 + n) % n, Home: 0, End: n - 1 };
    const novo = destinos[evento.key];
    if (novo === undefined) return;
    evento.preventDefault();
    refSeparadores.current?.children[novo]?.focus();
    irPara(novo);
  }

  const atual = ECRAS[ecra];
  // classe de cada página: a ativa aparece, as outras escondem-se
  const classeEcra = (i) => (i === ecra ? `${styles.ecra} ${styles.ativo}` : styles.ecra);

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
          className={`${styles.palco} entrar`}
          style={{ "--atraso": "350ms", "--subida": "40px" }}
          data-tema={aspeto.tema}
          data-cor={aspeto.cor}
        >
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
                {ECRAS.map((e, i) => (
                  <button
                    key={e.separador}
                    id={`${base}-sep-${i}`}
                    type="button"
                    role="tab"
                    aria-selected={i === ecra}
                    aria-controls={`${base}-painel`}
                    tabIndex={i === focavel ? 0 : -1}
                    onClick={() => irPara(i)}
                    className={i === ecra ? styles.separadorAtivo : ""}
                  >
                    {e.separador}
                  </button>
                ))}
              </div>
            </div>

            {/* o painel do separador ativo: a página falsa (só visual, escondida dos leitores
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
              {/* as páginas escondidas têm visibility: hidden (CSS): não recebem cliques nem foco */}
              <div className={styles.paginas}>
                <div className={classeEcra(0)} aria-hidden="true">
                  <EcraPainel />
                </div>
                <div className={classeEcra(1)} aria-hidden="true">
                  <EcraClientes />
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
    </section>
  );
}

// ---------- As páginas falsas da app ----------
// Cada página tem UMA ideia. Os números batem certo entre páginas
// (5 leads, a Marta com 2 400 €).

// O gráfico dos novos leads (pré-visualização nas Configurações).
// tipo: "linha" ou "barras"; dias: 7, 14 ou 30. Desenho de 300 x 100, esticado à caixa.
function Grafico({ tipo, dias }) {
  const serie = LEADS.slice(-dias);
  const y = (n) => 96 - (n / 14) * 90; // 14 leads = quase o topo

  let desenho;
  if (tipo === "barras") {
    const passo = 300 / serie.length;
    // a barra de hoje (a última) fica na cor cheia; as outras mais suaves
    desenho = serie.map((n, i) => (
      <rect
        key={i}
        className={i === serie.length - 1 ? styles.barraHoje : styles.barra}
        x={(i * passo + passo * 0.2).toFixed(2)}
        width={(passo * 0.6).toFixed(2)}
        y={y(n).toFixed(2)}
        height={(100 - y(n)).toFixed(2)}
      />
    ));
  } else {
    const pontos = serie.map((n, i) => [((i / (serie.length - 1)) * 300).toFixed(2), y(n).toFixed(2)]);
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
        <svg viewBox="0 0 300 100" preserveAspectRatio="none">
          {desenho}
        </svg>
        {/* o ponto de hoje (fora do SVG para não ficar esticado) */}
        {tipo === "linha" && <span className={styles.pontoHoje} style={{ top: `${y(serie.at(-1))}%` }}></span>}
      </div>
      <div className={styles.eixo}>
        <span>{INICIO[dias]}</span>
        <span>Hoje</span>
      </div>
    </>
  );
}

// Página 1: três números simples, lado a lado. Batem certo com as outras páginas
// (5 leads, 2 em negociação, 4 tarefas para hoje com 2 feitas).
function EcraPainel() {
  const numeros = [
    { rotulo: "Leads", valor: "5", nota: "1 novo esta semana" },
    { rotulo: "Em negociação", valor: "2", nota: "Marta e Oficina Lopes" },
    { rotulo: "Tarefas hoje", valor: "4", nota: "2 já feitas" },
  ];

  return (
    <div className={styles.visao}>
      {numeros.map((n) => (
        <div key={n.rotulo} className={styles.numero}>
          <small>{n.rotulo}</small>
          <strong>{n.valor}</strong>
          <span>{n.nota}</span>
        </div>
      ))}
    </div>
  );
}

// Página 2: cinco leads, uma linha cada. Sem filtros nem colunas a mais.
function EcraClientes() {
  const clientes = [
    { nome: "Marta Silva", estado: "Em negociação", valor: "2 400 €" },
    { nome: "Oficina Lopes", estado: "Em negociação", valor: "3 500 €" },
    { nome: "Padaria Central", estado: "Novo", valor: "1 200 €" },
    { nome: "Studio Mar", estado: "Ativo", valor: "2 800 €" },
    { nome: "Café Ribeira", estado: "Ativo", valor: "650 €" },
  ];

  return (
    <ul className={`${styles.folha} ${styles.lista}`}>
      {clientes.map((c) => (
        <li key={c.nome}>
          <b className={styles.iniciais}>{iniciais(c.nome)}</b>
          <strong>{c.nome}</strong>
          <span className={styles.estado}>{c.estado}</span>
          <span className={styles.valor}>{c.valor}</span>
        </li>
      ))}
    </ul>
  );
}

// Página 3: a ficha da Marta. Quem é, quanto vale e os últimos contactos.
function EcraFicha() {
  const historico = [
    { quando: "Hoje", texto: "Enviar contrato até sexta.", nova: true },
    { quando: "1 dez", texto: "Reunião: gostou do plano anual." },
    { quando: "29 nov", texto: "Chamada: quer orçamento para as 3 lojas." },
  ];

  return (
    <div className={styles.ficha}>
      <div className={styles.cabecaFicha}>
        <b className={styles.avatar}>{iniciais("Marta Silva")}</b>
        <div>
          <strong>Marta Silva</strong>
          <small>Ótica Silva, Braga</small>
        </div>
        <div className={styles.valorFicha}>
          <strong>2 400 €</strong>
          <small>Em negociação</small>
        </div>
      </div>

      <ol className={styles.historico}>
        {historico.map((h) => (
          <li key={h.quando} className={h.nova ? styles.nova : ""}>
            <time>{h.quando}</time>
            <p>{h.texto}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

// Página 4: o único momento de movimento da visita. A Marta Silva começa em "Novo"
// e desliza, levantada, para "Em negociação", com um cursor a acompanhá-la.
function EcraPipeline() {
  const colunas = [
    {
      nome: "Novo",
      cartoes: [
        { nome: "Padaria Central", valor: "1 200 €" },
        { nome: "Marta Silva", valor: "2 400 €", move: true },
      ],
    },
    { nome: "Em negociação", cartoes: [{ nome: "Oficina Lopes", valor: "3 500 €" }] },
    {
      nome: "Ativo",
      cartoes: [
        { nome: "Studio Mar", valor: "2 800 €" },
        { nome: "Café Ribeira", valor: "650 €" },
      ],
    },
  ];

  return (
    <div className={styles.pipeline}>
      {colunas.map((col) => (
        <div key={col.nome} className={styles.coluna}>
          <span className={styles.nomeColuna}>{col.nome}</span>
          {col.cartoes.map((c) => (
            <div key={c.nome} className={c.move ? `${styles.negocio} ${styles.aMover}` : styles.negocio}>
              <strong>{c.nome}</strong>
              <span>{c.valor}</span>
              {c.move && (
                <svg className={styles.cursor} viewBox="0 0 16 20" width="16" height="20">
                  <path d="M1 1 L1 15 L5 11.5 L7.8 18 L10.4 16.9 L7.7 10.6 L13 10.4 Z" />
                </svg>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// Página 5: as tarefas de hoje. As feitas ficam riscadas, com o visto verde.
function EcraTarefas() {
  const tarefas = [
    { titulo: "Ligar à Marta Silva", hora: "09:30", feita: true },
    { titulo: "Enviar proposta à Oficina Lopes", hora: "11:00", feita: true },
    { titulo: "Preparar contrato", hora: "16:00" },
    { titulo: "Reunião com a Padaria Central", hora: "17:30" },
  ];

  return (
    <div className={styles.tarefas}>
      <small className={styles.rotulo}>Hoje</small>
      <ul className={`${styles.folha} ${styles.lista}`}>
        {tarefas.map((t) => (
          <li key={t.titulo} className={t.feita ? styles.feita : ""}>
            <span className={styles.visto}>
              {t.feita && (
                <svg viewBox="0 0 12 12" width="12" height="12">
                  <path d="M2.5 6.2 L5 8.6 L9.5 3.6" />
                </svg>
              )}
            </span>
            <strong>{t.titulo}</strong>
            <span className={styles.suave}>{t.hora}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Página 6: as Configurações, com controlos a sério. À esquerda as escolhas,
// à direita a pré-visualização do gráfico.
function EcraPersonalizar({ aspeto, mudar }) {
  const id = useId(); // nomes únicos para os grupos de botões de opção

  return (
    <div className={styles.aspeto}>
      <div className={styles.controlos}>
        <Escolha legenda="Tema" nome={`${id}-tema`} opcoes={TEMAS} valor={aspeto.tema} aoMudar={(v) => mudar("tema", v)} />
        <Escolha legenda="Gráfico" nome={`${id}-tipo`} opcoes={TIPOS} valor={aspeto.tipo} aoMudar={(v) => mudar("tipo", v)} />
        <Escolha legenda="Período" nome={`${id}-dias`} opcoes={PERIODOS} valor={aspeto.dias} aoMudar={(v) => mudar("dias", v)} />
        <Escolha legenda="Cor" nome={`${id}-cor`} opcoes={CORES} valor={aspeto.cor} aoMudar={(v) => mudar("cor", v)} amostras />
      </div>

      {/* pré-visualização: só visual (o que muda já está dito nos controlos) */}
      <div className={`${styles.folha} ${styles.previa}`} aria-hidden="true">
        <small className={styles.rotulo}>Novos leads, últimos {aspeto.dias} dias</small>
        <Grafico tipo={aspeto.tipo} dias={aspeto.dias} />
      </div>
    </div>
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
          <label key={o.valor} className={o.valor === valor ? styles.escolhido : undefined}>
            <input
              type="radio"
              name={nome}
              value={o.valor}
              checked={o.valor === valor}
              onChange={() => aoMudar(o.valor)}
              aria-label={amostras ? o.nome : o.rotulo}
            />
            {amostras ? <span className={styles.amostra} data-cor={o.valor}></span> : o.nome}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
