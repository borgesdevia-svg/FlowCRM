"use client";
// Visita guiada à app, controlada pelo scroll.
//
// Uma janela grande de vidro escuro (o "liquid glass" da Apple) mostra o CRM por dentro,
// com menu lateral, barra de topo e as páginas, uma de cada vez:
// Visão geral -> Leads -> Ficha do lead -> Pipeline -> Tarefas -> Formulário -> Configurações.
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
//
// Onde está o quê: este ficheiro é o orquestrador (scroll, separadores, menu, moldura
// da janela e página ativa). Cada página da app está em tour/Ecra*.js, os dados
// inventados em tour/dados.js, e as peças comuns em tour/comuns.js, Conta.js e Grafico.js.

import { useEffect, useId, useRef, useState } from "react";
import SimboloLogo from "@/components/SimboloLogo";
import { ASPETO_INICIAL, ECRAS, ECRA_CONFIG, MENU } from "./tour/dados";
import { i } from "./tour/comuns";
import EcraPainel from "./tour/EcraPainel";
import EcraLeads from "./tour/EcraLeads";
import EcraFicha from "./tour/EcraFicha";
import EcraPipeline from "./tour/EcraPipeline";
import EcraTarefas from "./tour/EcraTarefas";
import EcraFormulario from "./tour/EcraFormulario";
import EcraConfiguracoes from "./tour/EcraConfiguracoes";
import styles from "./Tour.module.css";

// scroll suave, exceto com "menos movimento" ligado no sistema (aí salta logo)
function comportamentoScroll() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

export default function Tour() {
  const [ecra, setEcra] = useState(0); // número da página visível (0 a 6)
  const [entrou, setEntrou] = useState(false); // a janela já se vê (começam os números)
  // separador para onde o scroll vai (clique ou teclado). Enquanto o scroll suave
  // não chega lá, é este que fica na ordem do Tab; null = segue o "ecra"
  const [alvo, setAlvo] = useState(null);
  const focavel = alvo ?? ecra;
  // escolhas da página de Configurações (mexem na janela toda)
  const [aspeto, setAspeto] = useState(ASPETO_INICIAL);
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
      if (caixa.top < window.innerHeight * 0.6) {
        palco.dataset.entrou = "";
        setEntrou(true);
      }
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
                tabIndex={ecra === ECRA_CONFIG ? undefined : 0}
              >
                <div className={styles.app}>
                  {/* menu lateral: só decoração, acompanha a página ativa */}
                  <aside className={styles.lateral} aria-hidden="true">
                    <div className={styles.marca}>
                      <SimboloLogo tamanho={20} className={styles.logo} />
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
                        <EcraPainel dias={aspeto.dias} tipo={aspeto.tipo} viva={ecra === 0 && entrou} />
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
                      {/* sem aria-hidden: o "Copiar link" é um botão a sério (o resto esconde-se lá dentro) */}
                      <div className={classeEcra(5)}>
                        <EcraFormulario />
                      </div>
                      <div className={classeEcra(ECRA_CONFIG)}>
                        <EcraConfiguracoes aspeto={aspeto} mudar={mudar} />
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
