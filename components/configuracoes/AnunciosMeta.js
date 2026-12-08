"use client";
// Configurações › Anúncios do Facebook e Instagram (Meta Lead Ads, migração 55).
// O admin liga uma ou mais páginas do Facebook: os leads dos formulários dos anúncios dessas
// páginas (no Facebook ou no Instagram) chegam sozinhos à Entrada.
// Só aparece quando a app da Meta está configurada (META_APP_ID, META_APP_SECRET e
// META_VERIFY_TOKEN). As Server Actions estão em lib/acoes/meta.js.

import { useState, useTransition } from "react";
import { cancelarLigacao, desligarPagina, ligarPaginas } from "@/lib/acoes/meta";
import { tempoRelativo } from "@/lib/datas";
import base from "./GerirCampos.module.css";
import styles from "./AnunciosMeta.module.css";

const AVISOS = {
  cancelado: "Cancelaste a ligação no Facebook. Nada mudou.",
  expirou: "A ligação demorou demasiado ou veio de outra janela. Tenta outra vez.",
  erro: "O Facebook não deixou terminar a ligação. Tenta outra vez daqui a pouco.",
};

function LinhaPagina({ pagina }) {
  const [aDesligar, setADesligar] = useState(false);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  return (
    <li className={base.linha}>
      <div className={base.info}>
        <strong>{pagina.nome}</strong>
        <span className={base.detalhes}>
          {pagina.ultimo_lead_em ? `Último lead ${tempoRelativo(pagina.ultimo_lead_em)}` : "Ainda não chegou nenhum lead"}
        </span>
        {pagina.erro && (
          <span className={base.erro} role="alert">
            {pagina.erro}
          </span>
        )}
        {erro && (
          <span className={base.erro} role="alert">
            {erro}
          </span>
        )}
      </div>
      {aDesligar ? (
        <span className={base.confirmar} role="group" aria-label={`Desligar ${pagina.nome}?`}>
          <button
            type="button"
            className={base.sim}
            disabled={pendente}
            onClick={() =>
              iniciar(async () => {
                setErro("");
                const r = await desligarPagina(pagina.id);
                if (r?.erro) setErro(r.erro);
              })
            }
          >
            {pendente ? "A desligar…" : "Sim, desligar"}
          </button>
          <button type="button" className={base.acao} onClick={() => setADesligar(false)} disabled={pendente}>
            Não
          </button>
        </span>
      ) : (
        <span className={base.acoes}>
          <button type="button" className={base.apagar} onClick={() => setADesligar(true)}>
            Desligar
          </button>
        </span>
      )}
    </li>
  );
}

function EscolherPaginas({ porEscolher }) {
  const livres = porEscolher.filter((p) => !p.ligadaNoutra);
  const [marcadas, setMarcadas] = useState(() => new Set(livres.filter((p) => !p.ligadaAqui).map((p) => p.id)));
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const mudar = (id) =>
    setMarcadas((m) => {
      const nova = new Set(m);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });

  if (!porEscolher.length) {
    return (
      <div className={styles.escolha}>
        <p>
          A tua conta do Facebook não tem páginas (ou não deste acesso a nenhuma). Só aparecem as páginas em que tens
          um papel de administrador ou de anunciante.
        </p>
        <button type="button" className="botao botao-secundario" disabled={pendente} onClick={() => iniciar(() => cancelarLigacao())}>
          Fechar
        </button>
      </div>
    );
  }

  return (
    <form
      className={styles.escolha}
      onSubmit={(e) => {
        e.preventDefault();
        setErro("");
        iniciar(async () => {
          const r = await ligarPaginas([...marcadas]);
          if (r?.erro) setErro(r.erro);
        });
      }}
    >
      <p>
        <strong>Que páginas queres ligar?</strong> Os leads dos anúncios destas páginas (no Facebook e no Instagram)
        vão chegar à Entrada.
      </p>
      <ul className={styles.opcoes}>
        {porEscolher.map((p) => (
          <li key={p.id}>
            <label className={base.caixa}>
              <input
                type="checkbox"
                checked={marcadas.has(p.id)}
                disabled={p.ligadaNoutra || pendente}
                onChange={() => mudar(p.id)}
              />
              {p.nome}
              {p.ligadaAqui && <em className={styles.etiqueta}>já ligada (volta a ligar)</em>}
              {p.ligadaNoutra && <em className={styles.etiqueta}>ligada a outra conta do FlowCRM</em>}
            </label>
          </li>
        ))}
      </ul>
      {erro && (
        <p className={base.erro} role="alert">
          {erro}
        </p>
      )}
      <div className={base.botoes}>
        <button type="button" className="botao botao-secundario" disabled={pendente} onClick={() => iniciar(() => cancelarLigacao())}>
          Cancelar
        </button>
        <button type="submit" className="botao" disabled={pendente || marcadas.size === 0}>
          {pendente ? "A ligar…" : marcadas.size > 1 ? `Ligar ${marcadas.size} páginas` : "Ligar página"}
        </button>
      </div>
    </form>
  );
}

export default function AnunciosMeta({ paginas = [], porEscolher, aviso, aEspera, indisponivel = false }) {
  // sem as variáveis META_*: o cartão aparece, mas sem botões nem chamadas a /api/meta/*
  if (indisponivel) {
    return (
      <section id="anuncios-meta" className={base.cartao} aria-labelledby="t-meta">
        <header className={base.topo}>
          <div>
            <h2 id="t-meta">
              Anúncios do Facebook e Instagram <span className={styles.naoFuncional}>Ainda não funcional</span>
            </h2>
            <p>A ligação aos anúncios do Facebook e Instagram ainda está a ser preparada.</p>
          </div>
        </header>
      </section>
    );
  }

  return (
    <section id="anuncios-meta" className={base.cartao} aria-labelledby="t-meta">
      <header className={base.topo}>
        <div>
          <h2 id="t-meta">Anúncios do Facebook e Instagram</h2>
          <p>
            Liga a página do Facebook da empresa e os leads dos formulários dos teus anúncios (Facebook e Instagram)
            entram sozinhos na Entrada, com o nome, o e-mail, o telefone e as outras respostas.
          </p>
        </div>
      </header>

      {aviso && AVISOS[aviso] && (
        <p className={styles.aviso} role="status">
          {AVISOS[aviso]}
        </p>
      )}

      {porEscolher === false && (
        <p className={styles.aviso} role="status">
          Não foi possível ler as tuas páginas do Facebook. Tenta ligar outra vez.
        </p>
      )}

      {Array.isArray(porEscolher) && <EscolherPaginas porEscolher={porEscolher} />}

      {paginas.length > 0 ? (
        <ul className={base.lista}>
          {paginas.map((p) => (
            <LinhaPagina key={p.id} pagina={p} />
          ))}
        </ul>
      ) : (
        !Array.isArray(porEscolher) && <p className={base.vazio}>Ainda não há páginas ligadas.</p>
      )}

      {aEspera > 0 && (
        <p className={styles.aviso} role="status">
          {aEspera === 1 ? "1 lead de um anúncio" : `${aEspera} leads de anúncios`} ainda não {aEspera === 1 ? "chegou" : "chegaram"}: o
          CRM volta a tentar de hora a hora.
        </p>
      )}

      {!Array.isArray(porEscolher) && (
        // um link normal (não um pedido do browser): o servidor manda para o Facebook Login
        <a href="/api/meta/ligar" className="botao botao-secundario">
          Ligar página do Facebook
        </a>
      )}
    </section>
  );
}
