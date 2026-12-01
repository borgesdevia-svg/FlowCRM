"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./BarraTopo.module.css";
import SimboloLogo from "@/components/SimboloLogo";

// Ponto de corte do menu (tem de coincidir com o @media do CSS).
const LARGURA_MENU = 960;

// Barra no topo das páginas públicas (landing, privacidade).
// Fica fixa ao fazer scroll, com fundo transparente desfocado (efeito "vidro").
// Em ecrãs estreitos as ligações passam para um painel aberto pelo botão ☰.
export default function BarraTopo() {
  const [aberto, setAberto] = useState(false);
  const barra = useRef(null);
  const botao = useRef(null);

  // Com o menu aberto: Esc e clique fora fecham (o foco volta ao botão),
  // o fundo não desliza e, se a janela alargar, o menu fecha.
  useEffect(() => {
    if (!aberto) return;

    function fechar() {
      setAberto(false);
      botao.current?.focus();
    }
    function aoTeclar(e) {
      if (e.key === "Escape") fechar();
    }
    function aoCarregar(e) {
      if (barra.current && !barra.current.contains(e.target)) {
        setAberto(false);
      }
    }
    function aoRedimensionar() {
      if (window.innerWidth > LARGURA_MENU) setAberto(false);
    }

    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", aoTeclar);
    document.addEventListener("pointerdown", aoCarregar);
    window.addEventListener("resize", aoRedimensionar);
    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("pointerdown", aoCarregar);
      window.removeEventListener("resize", aoRedimensionar);
    };
  }, [aberto]);

  // Ao escolher uma ligação o painel fecha e o foco volta ao botão.
  function aoEscolher() {
    setAberto(false);
    botao.current?.focus();
  }

  return (
    <header className={styles.barra} ref={barra}>
      <div className={styles.interior}>
        <Link href="/" className={styles.logo}>
          <SimboloLogo tamanho={22} className={styles.simbolo} />
          <span>
            Flow<span className={styles.crm}>CRM</span>
          </span>
        </Link>

        <button
          type="button"
          ref={botao}
          className={styles.botaoMenu}
          aria-expanded={aberto}
          aria-controls="menu-topo"
          aria-label={aberto ? "Fechar menu" : "Abrir menu"}
          onClick={() => setAberto((v) => !v)}
        >
          <span aria-hidden="true">{aberto ? "✕" : "☰"}</span>
        </button>

        {/* painel: no computador é a própria barra; no telemóvel abre por baixo */}
        <div
          id="menu-topo"
          className={`${styles.painel} ${aberto ? styles.painelAberto : ""}`}
        >
          {/* links para secções da própria landing (#id) */}
          <nav className={styles.menu} aria-label="Principal" onClick={aoEscolher}>
            <Link href="/#demonstracao">O que é</Link>
            <Link href="/#precos">Preços</Link>
            <Link href="/#funcionalidades">Funcionalidades</Link>
            <Link href="/#como-funciona">Como funciona</Link>
            <Link href="/#perguntas">Perguntas</Link>
          </nav>

          <div className={styles.acoes} onClick={aoEscolher}>
            <Link href="/login" className={styles.entrar}>
              Entrar
            </Link>
            <Link href="/#precos" className="botao">
              Escolher um plano
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
