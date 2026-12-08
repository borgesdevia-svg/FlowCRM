"use client";
// Janela pequena para o admin gerir as etiquetas da empresa: criar, mudar o nome ou a cor, apagar.
// Apagar pede confirmação em dois toques («Sim, apagar» / «Não») e tira a etiqueta de todos os leads.
// As Server Actions (lib/acoes/etiquetas.js) e o RLS confirmam que é admin.

import { useEffect, useRef, useState, useTransition } from "react";
import { CORES_ETIQUETAS, MAX_NOME_ETIQUETA, corEtiqueta } from "@/lib/etiquetas";
import { apagarEtiqueta, criarEtiqueta, editarEtiqueta } from "@/lib/acoes/etiquetas";
import styles from "./GerirEtiquetas.module.css";

function Paleta({ valor, onChange, nome }) {
  return (
    <div className={styles.paleta} role="radiogroup" aria-label={`Cor ${nome}`}>
      {CORES_ETIQUETAS.map((c) => (
        <button
          key={c.chave}
          type="button"
          role="radio"
          aria-checked={valor === c.chave}
          aria-label={c.nome}
          title={c.nome}
          className={valor === c.chave ? styles.corEscolhida : styles.cor}
          style={{ "--cor-etiqueta": c.cor }}
          onClick={() => onChange(c.chave)}
        />
      ))}
    </div>
  );
}

function LinhaEtiqueta({ etiqueta }) {
  const [nome, setNome] = useState(etiqueta.nome);
  const [cor, setCor] = useState(etiqueta.cor);
  const [aApagar, setAApagar] = useState(false);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const mudou = nome.trim() !== etiqueta.nome || cor !== etiqueta.cor;

  function guardar(evento) {
    evento.preventDefault();
    setErro("");
    iniciar(async () => {
      const r = await editarEtiqueta(etiqueta.id, nome, cor);
      if (r?.erro) setErro(r.erro);
    });
  }

  function apagar() {
    setErro("");
    iniciar(async () => {
      const r = await apagarEtiqueta(etiqueta.id);
      if (r?.erro) {
        setErro(r.erro);
        setAApagar(false);
      }
    });
  }

  return (
    <li className={styles.linha}>
      <form onSubmit={guardar} className={styles.editar}>
        <span className={styles.bolinha} style={{ "--cor-etiqueta": corEtiqueta(cor) }} aria-hidden="true" />
        <input
          type="text"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={MAX_NOME_ETIQUETA}
          aria-label={`Nome da etiqueta ${etiqueta.nome}`}
          required
        />
        {mudou && (
          <button type="submit" className={styles.guardar} disabled={pendente}>
            {pendente ? "A guardar…" : "Guardar"}
          </button>
        )}
        {aApagar ? (
          <span className={styles.confirmar} role="group" aria-label={`Apagar ${etiqueta.nome}?`}>
            <button type="button" className={styles.sim} onClick={apagar} disabled={pendente}>
              {pendente ? "A apagar…" : "Sim, apagar"}
            </button>
            <button type="button" className={styles.nao} onClick={() => setAApagar(false)} disabled={pendente}>
              Não
            </button>
          </span>
        ) : (
          <button type="button" className={styles.apagar} onClick={() => setAApagar(true)} disabled={pendente}>
            Apagar
          </button>
        )}
      </form>
      <Paleta valor={cor} onChange={setCor} nome={etiqueta.nome} />
      {aApagar && <p className={styles.nota}>Sai de todos os leads que a têm.</p>}
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </li>
  );
}

export default function GerirEtiquetas({ etiquetas, onFechar }) {
  const janela = useRef(null);
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("azul");
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  // <dialog> nativo: prende o foco lá dentro e fecha com Esc
  useEffect(() => {
    const d = janela.current;
    if (d && !d.open) d.showModal();
  }, []);

  function criar(evento) {
    evento.preventDefault();
    setErro("");
    iniciar(async () => {
      const r = await criarEtiqueta(nome, cor);
      if (r?.erro) setErro(r.erro);
      else setNome("");
    });
  }

  return (
    <dialog
      ref={janela}
      className={styles.janela}
      aria-labelledby="titulo-etiquetas"
      onClose={onFechar}
      // carregar fora da janela fecha-a
      onClick={(e) => e.target === janela.current && janela.current.close()}
    >
      <div className={styles.conteudo}>
        <header className={styles.topo}>
          <h2 id="titulo-etiquetas">Etiquetas</h2>
          <button type="button" className={styles.fechar} onClick={() => janela.current?.close()} aria-label="Fechar">
            ×
          </button>
        </header>
        <p className={styles.explica}>Toda a equipa as pode pôr nos seus leads. Só os administradores as criam e mudam.</p>

        <form onSubmit={criar} className={styles.nova}>
          <div className={styles.editar}>
            <span className={styles.bolinha} style={{ "--cor-etiqueta": corEtiqueta(cor) }} aria-hidden="true" />
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={MAX_NOME_ETIQUETA}
              placeholder="Nova etiqueta (ex.: VIP)"
              aria-label="Nome da nova etiqueta"
            />
            <button type="submit" className={`botao ${styles.criar}`} disabled={pendente || !nome.trim()}>
              {pendente ? "A criar…" : "Criar"}
            </button>
          </div>
          <Paleta valor={cor} onChange={setCor} nome="da nova etiqueta" />
          {erro && (
            <p className={styles.erro} role="alert">
              {erro}
            </p>
          )}
        </form>

        {etiquetas.length > 0 ? (
          <ul className={styles.lista}>
            {etiquetas.map((e) => (
              // a key junta o nome e a cor: depois de guardar, a linha recomeça com os valores novos
              <LinhaEtiqueta key={`${e.id}-${e.nome}-${e.cor}`} etiqueta={e} />
            ))}
          </ul>
        ) : (
          <p className={styles.vazio}>Ainda não há etiquetas.</p>
        )}
      </div>
    </dialog>
  );
}
