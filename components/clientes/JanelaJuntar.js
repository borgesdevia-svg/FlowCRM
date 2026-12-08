"use client";
// Janela "Juntar leads": mostra dois leads repetidos lado a lado. A pessoa escolhe qual fica e,
// campo a campo, que valor guardar. Ao confirmar (dois toques), tudo o que é do outro lead
// (histórico, tarefas, e-mails, documentos, propostas, reuniões, etiquetas e respostas do formulário)
// passa para o que fica, e o outro é apagado (lib/acoes/juntar.js -> juntar_leads, migração 51).
// Usada na ficha do lead (aviso "Parece repetido") e na lista (2 leads selecionados).
//
// Props:
//  - ids: [idA, idB]; o primeiro é o que fica por defeito (na ficha, o lead aberto)
//  - aoFechar(): fechou sem juntar
//  - aoJuntar(idQueFica): opcional; por defeito abre a ficha do lead que fica

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { lerParaJuntar, juntarLeads } from "@/lib/acoes/juntar";
import { CAMPOS_JUNTAR, escolhasPadrao, mesmoValor } from "@/lib/juntarLeads";
import { nomeCanal } from "@/lib/canais";
import { obterEstado, formatarData, formatarEuros } from "@/lib/estados";
import { formatarTelefone } from "@/lib/texto";
import { textoMotivo } from "@/lib/motivosPerda";
import styles from "./JanelaJuntar.module.css";

// valor de um campo, em texto para mostrar
function mostrar(lead, chave) {
  const v = lead[chave];
  switch (chave) {
    case "valor_previsto":
      return v === null || v === undefined ? "" : formatarEuros(v);
    case "estado": {
      const texto = obterEstado(v).texto;
      return v === "perdido" && lead.motivo_perda ? `${texto} (${textoMotivo(lead.motivo_perda, lead.motivo_perda_texto)})` : texto;
    }
    case "responsavel_id":
      return lead.responsavel ?? "";
    case "origem": {
      if (v !== "formulario") return "Adicionado à mão";
      const canal = nomeCanal(lead.canal);
      return canal ? `Formulário (${canal})` : "Formulário";
    }
    case "telefone":
      return v ? formatarTelefone(v) : "";
    default:
      return v ?? "";
  }
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// "12 registos do histórico, 2 tarefas e 1 e-mail"
function textoContagem(c) {
  const partes = [
    c.interacoes && plural(c.interacoes, "registo do histórico", "registos do histórico"),
    c.tarefas && plural(c.tarefas, "tarefa", "tarefas"),
    c.emails && plural(c.emails, "e-mail", "e-mails"),
    c.documentos && plural(c.documentos, "documento", "documentos"),
    c.propostas && plural(c.propostas, "proposta", "propostas"),
    c.marcacoes && plural(c.marcacoes, "marcação", "marcações"),
  ].filter(Boolean);
  if (partes.length === 0) return "";
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}

export default function JanelaJuntar({ ids, aoFechar, aoJuntar }) {
  const dialogo = useRef(null);
  const base = useId();
  const router = useRouter();
  const [leads, setLeads] = useState(null); // [A, B]
  const [erro, setErro] = useState(null);
  const [ficaId, setFicaId] = useState(ids[0]);
  const [escolhas, setEscolhas] = useState({}); // { campo: id do lead de onde vem o valor }
  const [confirmar, setConfirmar] = useState(false);
  const [aJuntar, setAJuntar] = useState(false);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  // os dados dos dois leads (o RLS decide se a pessoa os pode ver)
  const [idA, idB] = ids;
  useEffect(() => {
    let ativo = true;
    lerParaJuntar(idA, idB).then((r) => {
      if (!ativo) return;
      if (r?.erro) {
        setErro(r.erro);
        return;
      }
      const [a, b] = r.leads;
      setLeads(r.leads);
      // por defeito fica o valor do primeiro; se estiver vazio e o outro o tiver, vem do outro
      const padrao = escolhasPadrao(a, b);
      setEscolhas(Object.fromEntries(Object.entries(padrao).map(([k, v]) => [k, v === "sai" ? b.id : a.id])));
    });
    return () => {
      ativo = false;
    };
  }, [idA, idB]);

  function fechar() {
    if (aJuntar) return;
    dialogo.current?.close();
    aoFechar?.();
  }

  const fica = leads?.find((l) => l.id === ficaId);
  const sai = leads?.find((l) => l.id !== ficaId);

  async function juntar() {
    if (!fica || !sai) return;
    setErro(null);
    setAJuntar(true);
    // por lead -> "fica"/"sai", como a base de dados espera
    const paraEnviar = Object.fromEntries(CAMPOS_JUNTAR.map(({ chave }) => [chave, escolhas[chave] === sai.id ? "sai" : "fica"]));
    const r = await juntarLeads(fica.id, sai.id, paraEnviar);
    if (r?.erro) {
      setAJuntar(false);
      setConfirmar(false);
      setErro(r.erro);
      return;
    }
    dialogo.current?.close();
    if (aoJuntar) aoJuntar(fica.id);
    else router.push(`/painel/clientes/${fica.id}?sec=atividade&juntou=1`);
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={dialogo}
      className={styles.dialogo}
      aria-labelledby={`${base}-titulo`}
      onCancel={(e) => {
        e.preventDefault();
        fechar();
      }}
      onClick={(e) => e.target === e.currentTarget && fechar()}
    >
      <div className={styles.conteudo}>
        <header className={styles.topo}>
          <h2 id={`${base}-titulo`}>Juntar leads</h2>
          <button type="button" className={styles.fechar} onClick={fechar} aria-label="Fechar" disabled={aJuntar}>
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {!leads && !erro && (
          <p className={styles.aCarregar}>
            <span className="roda" aria-hidden="true"></span> A carregar os dois leads…
          </p>
        )}

        {leads && (
          <>
            <p className={styles.texto}>Escolhe o lead que fica e, em cada linha, o valor a guardar.</p>

            {/* qual fica: dois cartões, um de cada lado */}
            <fieldset className={styles.quem}>
              <legend className="so-leitores">Que lead fica?</legend>
              {leads.map((l) => (
                <label key={l.id} className={l.id === ficaId ? styles.leadFica : styles.leadSai}>
                  <input
                    type="radio"
                    name={`${base}-fica`}
                    checked={l.id === ficaId}
                    onChange={() => {
                      setFicaId(l.id);
                      setConfirmar(false);
                    }}
                    disabled={aJuntar}
                  />
                  <span className={styles.selo}>{l.id === ficaId ? "Fica" : "Sai"}</span>
                  <strong>{l.nome}</strong>
                  <small>Criado em {formatarData(l.criado_em)}</small>
                  <small>{textoContagem(l.contagem) || "Sem histórico"}</small>
                </label>
              ))}
            </fieldset>

            {/* campo a campo */}
            <div className={styles.rolar}>
              <table className={styles.tabela}>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="so-leitores">Campo</span>
                    </th>
                    {leads.map((l) => (
                      <th scope="col" key={l.id}>
                        {l.nome}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CAMPOS_JUNTAR.map(({ chave, texto }) => {
                    const valores = leads.map((l) => mostrar(l, chave));
                    // iguais pelos valores guardados (a origem com o canal, a fase com o motivo)
                    const iguais = mesmoValor(leads[0], leads[1], chave);
                    return (
                      <tr key={chave}>
                        <th scope="row">{texto}</th>
                        {leads.map((l, i) =>
                          iguais ? (
                            i === 0 && (
                              <td key={l.id} colSpan={2} className={styles.igual}>
                                {valores[0] || <em>vazio nos dois</em>}
                              </td>
                            )
                          ) : (
                            <td key={l.id}>
                              <label className={escolhas[chave] === l.id ? styles.valorEscolhido : styles.valor}>
                                <input
                                  type="radio"
                                  name={`${base}-${chave}`}
                                  checked={escolhas[chave] === l.id}
                                  onChange={() => {
                                    setEscolhas((e) => ({ ...e, [chave]: l.id }));
                                    setConfirmar(false);
                                  }}
                                  disabled={aJuntar}
                                />
                                <span>{valores[i] || <em>vazio</em>}</span>
                              </label>
                            </td>
                          ),
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className={styles.resumo}>
              <li>
                {textoContagem(sai.contagem)
                  ? `Passa para «${fica.nome}»: ${textoContagem(sai.contagem)}.`
                  : `«${sai.nome}» não tem histórico, tarefas nem documentos.`}
              </li>
              <li>As etiquetas e as respostas do formulário juntam-se, sem repetir.</li>
              <li>Os campos próprios que faltarem em «{fica.nome}» vêm de «{sai.nome}».</li>
            </ul>
            <p className={styles.aviso}>
              Não dá para desfazer: «{sai.nome}» é apagado depois de juntar.
            </p>
          </>
        )}

        {erro && (
          <p className={styles.erro} role="alert">
            {erro}
          </p>
        )}

        <div className={styles.botoes}>
          {confirmar ? (
            <span className={styles.confirmar} role="group" aria-label="Confirmar juntar os leads">
              <button type="button" className="botao botao-secundario" onClick={() => setConfirmar(false)} disabled={aJuntar}>
                Não
              </button>
              <button type="button" className={`botao ${styles.botaoPerigo}`} onClick={juntar} disabled={aJuntar} aria-busy={aJuntar}>
                {aJuntar ? (
                  <>
                    <span className="roda" aria-hidden="true"></span> A juntar
                  </>
                ) : (
                  `Sim, juntar e apagar «${sai?.nome ?? ""}»`
                )}
              </button>
            </span>
          ) : (
            <>
              <button type="button" className="botao botao-secundario" onClick={fechar}>
                Cancelar
              </button>
              <button type="button" className="botao" onClick={() => setConfirmar(true)} disabled={!leads}>
                Juntar
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
