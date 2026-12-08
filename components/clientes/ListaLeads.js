"use client";
// Tabela da lista de leads, com seleção e ações em massa.
// A caixa de cada linha só SELECIONA (o mesmo padrão das Tarefas: components/tarefas/Selecao.js);
// a caixa do cabeçalho seleciona todos os desta página. Com leads selecionados aparece uma
// barra em baixo com: mudar fase, mudar responsável (só admin), pôr/tirar etiqueta,
// exportar os selecionados, juntar (só com 2 selecionados: JanelaJuntar) e apagar (confirmação em dois toques).
// Tudo é validado outra vez no servidor (lib/acoes/leadsMassa.js) e o RLS aplica-se.

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useSelecao, Caixa } from "@/components/tarefas/Selecao";
import Pastilhas from "@/components/clientes/Pastilhas";
import JanelaMotivoPerda from "@/components/clientes/JanelaMotivoPerda";
import JanelaJuntar from "@/components/clientes/JanelaJuntar";
import { ESTADOS, obterEstado, formatarEuros, formatarData } from "@/lib/estados";
import { formatarTelefone, linkTelefone } from "@/lib/texto";
import { apagarLeads, etiquetarLeads, mudarFaseLeads, mudarResponsavelLeads } from "@/lib/acoes/leadsMassa";
import styles from "@/app/painel/clientes/clientes.module.css";
import barra from "./BarraLeads.module.css";

// todas as fases; "Perdido" abre primeiro a janela do motivo de perda (JanelaMotivoPerda)
const FASES_MASSA = ESTADOS;

const leads1 = (n) => `${n} ${n === 1 ? "lead" : "leads"}`;

// vazio: o que mostrar quando não há leads (a barra continua montada, para a mensagem do resultado)
export default function ListaLeads({ leads, eAdmin, etiquetas, equipa, vazio = null }) {
  const selecao = useSelecao(leads);
  const { escolhidas, marcada, alternar, todas, selecionarTodas, limpar } = selecao;
  const algumas = escolhidas.length > 0 && !todas;

  return (
    <>
      {leads.length === 0 ? (
        vazio
      ) : (
        <div className={styles.rolar}>
          <table className={styles.tabela}>
            <thead>
              <tr>
                <th className={styles.colCaixa}>
                  <Caixa
                    marcada={todas}
                    onChange={() => (todas ? limpar() : selecionarTodas())}
                    rotulo={todas ? "Tirar a seleção" : "Selecionar todos os leads desta página"}
                  />
                  {/* "algumas": o traço no meio, como o Gmail (só visual) */}
                  {algumas && <span className={styles.caixaParcial} aria-hidden="true" />}
                </th>
                <th>Nome</th>
                <th className={styles.colTelefone}>Telefone</th>
                {eAdmin && <th className={styles.colResponsavel}>Responsável</th>}
                <th className={styles.colValor}>Valor</th>
                <th className={styles.colEstado}>Estado</th>
                <th className={styles.colData}>Criado</th>
                <th className={styles.colEmail}>
                  <span className="so-leitores">Enviar e-mail</span>
                </th>
                <th className={styles.colSeta}>
                  <span className="so-leitores">Abrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {leads.map((c) => {
                const est = obterEstado(c.estado);
                const escolhido = marcada(c.id);
                return (
                  <tr key={c.id} className={escolhido ? styles.linhaEscolhida : undefined}>
                    <td className={styles.colCaixa}>
                      <Caixa marcada={escolhido} onChange={() => alternar(c.id)} rotulo={`Selecionar ${c.nome}`} />
                    </td>
                    <td>
                      <div className={styles.pessoa}>
                        <div className={styles.nomeEmail}>
                          {/* o link ocupa a linha toda (ver CSS) para a linha inteira ser clicável */}
                          <Link href={`/painel/clientes/${c.id}`} className={styles.linkCliente}>
                            {c.nome}
                          </Link>
                          <small>
                            {/* o email fica num span próprio: assim pode partir se for muito comprido */}
                            <span className={styles.email}>{c.email ?? "Sem email"}</span>
                            {c.origem === "formulario" && <em className={styles.origem}>Formulário</em>}
                            {c.origem === "anuncio" && <em className={styles.origem}>Anúncio</em>}
                          </small>
                          <Pastilhas
                            etiquetas={etiquetas}
                            ids={c.etiquetas}
                            max={3}
                            className={styles.etiquetasLinha}
                          />
                        </div>
                      </div>
                    </td>
                    <td className={styles.colTelefone}>
                      {/* o número liga ao carregar (fica por cima do link que ocupa a linha) */}
                      {c.telefone ? (
                        <a href={linkTelefone(c.telefone)} className={styles.linkTelefone}>
                          {formatarTelefone(c.telefone)}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    {eAdmin && (
                      <td className={styles.colResponsavel}>
                        {c.perfis?.nome ?? <span className={styles.semResponsavel}>Por atribuir</span>}
                      </td>
                    )}
                    <td className={styles.colValor}>
                      {c.valor_previsto !== null ? formatarEuros(c.valor_previsto) : "—"}
                    </td>
                    <td className={styles.colEstado}>
                      {/* bolinha com a cor do estado + nome (no telemóvel, só a bolinha) */}
                      <span className={styles.estado} style={{ "--cor": est.cor }} title={est.texto}>
                        <span className={styles.textoEstado}>{est.texto}</span>
                      </span>
                    </td>
                    <td className={styles.colData}>{formatarData(c.criado_em)}</td>
                    <td className={styles.colEmail}>
                      {/* abre a ficha no separador E-mails, pronto a escrever (fica por cima do link da linha) */}
                      {c.email && (
                        <Link href={`/painel/clientes/${c.id}?sec=emails`} className={styles.botaoEmail}>
                          Email
                        </Link>
                      )}
                    </td>
                    <td aria-hidden="true" className={styles.colSeta}>
                      <svg width="8" height="13" viewBox="0 0 8 13">
                        <path
                          d="M1.5 1.5l5 5-5 5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <BarraLeads selecao={selecao} eAdmin={eAdmin} etiquetas={etiquetas} equipa={equipa} />
    </>
  );
}

// ---------- barra das ações em massa ----------
function BarraLeads({ selecao, eAdmin, etiquetas, equipa }) {
  // o que está aberto: null | "fase" | "responsavel" | "etiqueta" | "apagar"
  const [aberto, setAberto] = useState(null);
  const [etiquetaId, setEtiquetaId] = useState("");
  const [responsavelId, setResponsavelId] = useState("");
  const [acaoAtual, setAcaoAtual] = useState(null);
  const [mensagem, setMensagem] = useState(null); // { texto, erro }
  const [pedirMotivo, setPedirMotivo] = useState(false); // janela do motivo de perda aberta
  const [juntar, setJuntar] = useState(false); // janela "Juntar leads" aberta (só com 2 selecionados)
  const [pendente, iniciar] = useTransition();

  const { escolhidas, limpar } = selecao;
  const n = escolhidas.length;
  const ids = escolhidas.map((c) => c.id);

  // a mensagem do resultado desaparece sozinha
  useEffect(() => {
    if (!mensagem) return;
    const t = setTimeout(() => setMensagem(null), 5000);
    return () => clearTimeout(t);
  }, [mensagem]);

  // Esc fecha o que estiver aberto (e depois tira a seleção)
  useEffect(() => {
    if (n === 0) return;
    function tecla(e) {
      // com a janela do motivo aberta, o Esc é dela (fecha só a janela)
      if (e.key !== "Escape" || pendente || pedirMotivo || juntar) return;
      if (aberto) setAberto(null);
      else limpar();
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [n, aberto, pendente, pedirMotivo, juntar, limpar]);

  if (n === 0) {
    return mensagem ? (
      <p className={`${barra.resultado} ${mensagem.erro ? barra.resultadoErro : ""}`} role="status">
        {mensagem.texto}
      </p>
    ) : null;
  }

  function executar(nome, acao, textoFeito) {
    setAcaoAtual(nome);
    setMensagem(null);
    iniciar(async () => {
      const r = await acao(ids);
      if (r?.erro) {
        setMensagem({ texto: r.erro, erro: true });
        return;
      }
      setAberto(null);
      limpar();
      setMensagem({ texto: textoFeito(r?.n ?? 0) });
    });
  }

  const ocupado = (nome) => pendente && acaoAtual === nome;
  const abrir = (qual) => {
    setMensagem(null);
    setAberto((atual) => (atual === qual ? null : qual));
  };
  const linkExportar = `/painel/clientes/exportar?ids=${ids.join(",")}`;
  const etiquetaEscolhida = etiquetas.find((e) => e.id === etiquetaId);

  return (
    <div className={barra.flutuante} role="region" aria-label="Ações para os leads selecionados">
      {/* Perdido: primeiro o motivo; a janela grava (marcarPerdidos) e só depois muda a fase */}
      {pedirMotivo && (
        <JanelaMotivoPerda
          ids={ids}
          aoCancelar={() => setPedirMotivo(false)}
          aoTerminar={(r) => {
            const m = r?.alterados ?? 0;
            setPedirMotivo(false);
            setAberto(null);
            limpar();
            setMensagem({
              texto:
                m === 0
                  ? "Nenhum lead mudou: já estavam em Perdido."
                  : `${leads1(m)} ${m === 1 ? "passou" : "passaram"} para Perdido.`,
            });
          }}
        />
      )}
      {/* Juntar: os dois leads lado a lado; ao juntar, abre a ficha do que fica */}
      {juntar && n === 2 && <JanelaJuntar ids={ids} aoFechar={() => setJuntar(false)} />}
      {/* linha de cima: escolhas da ação aberta */}
      {aberto === "fase" && (
        <div className={barra.escolhas}>
          <span className={barra.pergunta}>Passar para</span>
          {FASES_MASSA.map((f) => (
            <button
              key={f.chave}
              type="button"
              className={barra.opcao}
              style={{ "--cor": f.cor }}
              disabled={pendente || pedirMotivo}
              onClick={() =>
                f.chave === "perdido"
                  ? (setMensagem(null), setPedirMotivo(true))
                  : executar(
                      `fase-${f.chave}`,
                      (lista) => mudarFaseLeads(lista, f.chave),
                      (m) =>
                        m === 0
                          ? `Nenhum lead mudou: já estavam em ${f.texto}.`
                          : `${leads1(m)} ${m === 1 ? "passou" : "passaram"} para ${f.texto}.`,
                    )
              }
            >
              <i aria-hidden="true" />
              {ocupado(`fase-${f.chave}`) ? "A mudar…" : f.texto}
            </button>
          ))}
        </div>
      )}

      {aberto === "responsavel" && eAdmin && (
        <div className={barra.escolhas}>
          <label className={barra.pergunta} htmlFor="massa-responsavel">
            Entregar a
          </label>
          <select
            id="massa-responsavel"
            className={barra.lista}
            value={responsavelId}
            onChange={(e) => setResponsavelId(e.target.value)}
            disabled={pendente}
          >
            <option value="">Escolhe uma pessoa</option>
            {equipa.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`botao ${barra.botao}`}
            disabled={pendente || !responsavelId}
            onClick={() => {
              const nome = equipa.find((p) => p.id === responsavelId)?.nome?.replace(" (eu)", "") ?? "";
              executar(
                "responsavel",
                (lista) => mudarResponsavelLeads(lista, responsavelId),
                (m) =>
                  m === 0
                    ? `Nenhum lead mudou: já eram de ${nome}.`
                    : `${leads1(m)} ${m === 1 ? "entregue" : "entregues"} a ${nome}.`,
              );
            }}
          >
            {ocupado("responsavel") ? "A entregar…" : "Entregar"}
          </button>
        </div>
      )}

      {aberto === "etiqueta" && (
        <div className={barra.escolhas}>
          {etiquetas.length === 0 ? (
            <span className={barra.pergunta}>
              {eAdmin
                ? "Ainda não há etiquetas. Cria-as em «Filtros» › «Gerir etiquetas»."
                : "Ainda não há etiquetas. Pede a um administrador para as criar."}
            </span>
          ) : (
            <>
              <label className={barra.pergunta} htmlFor="massa-etiqueta">
                Etiqueta
              </label>
              <select
                id="massa-etiqueta"
                className={barra.lista}
                value={etiquetaId}
                onChange={(e) => setEtiquetaId(e.target.value)}
                disabled={pendente}
              >
                <option value="">Escolhe uma etiqueta</option>
                {etiquetas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`botao ${barra.botao}`}
                disabled={pendente || !etiquetaEscolhida}
                onClick={() =>
                  executar(
                    "juntar",
                    (lista) => etiquetarLeads(lista, etiquetaId, true),
                    (m) =>
                      m === 0
                        ? `Todos já tinham «${etiquetaEscolhida.nome}».`
                        : `«${etiquetaEscolhida.nome}» posta em ${leads1(m)}.`,
                  )
                }
              >
                {ocupado("juntar") ? "A pôr…" : "Pôr"}
              </button>
              <button
                type="button"
                className={`botao botao-secundario ${barra.botao}`}
                disabled={pendente || !etiquetaEscolhida}
                onClick={() =>
                  executar(
                    "tirar",
                    (lista) => etiquetarLeads(lista, etiquetaId, false),
                    (m) =>
                      m === 0
                        ? `Nenhum tinha «${etiquetaEscolhida.nome}».`
                        : `«${etiquetaEscolhida.nome}» tirada de ${leads1(m)}.`,
                  )
                }
              >
                {ocupado("tirar") ? "A tirar…" : "Tirar"}
              </button>
            </>
          )}
        </div>
      )}

      {mensagem?.erro && (
        <p className={`${barra.resultado} ${barra.resultadoErro} ${barra.dentro}`} role="alert">
          {mensagem.texto}
        </p>
      )}

      {/* linha principal */}
      <div className={barra.principal}>
        <span className={barra.contagem} aria-live="polite">
          {n} {n === 1 ? "selecionado" : "selecionados"}
        </span>

        <div className={barra.acoes}>
          <button
            type="button"
            className={aberto === "fase" ? barra.acaoAberta : barra.acao}
            aria-expanded={aberto === "fase"}
            onClick={() => abrir("fase")}
            disabled={pendente}
          >
            Mudar fase
          </button>
          {eAdmin && (
            <button
              type="button"
              className={aberto === "responsavel" ? barra.acaoAberta : barra.acao}
              aria-expanded={aberto === "responsavel"}
              onClick={() => abrir("responsavel")}
              disabled={pendente}
            >
              Responsável
            </button>
          )}
          <button
            type="button"
            className={aberto === "etiqueta" ? barra.acaoAberta : barra.acao}
            aria-expanded={aberto === "etiqueta"}
            onClick={() => abrir("etiqueta")}
            disabled={pendente}
          >
            Etiqueta
          </button>
          {/* <a> normal: descarrega o CSV só com os selecionados */}
          <a href={linkExportar} className={barra.acao} download>
            Exportar
          </a>
          {n === 2 && (
            <button
              type="button"
              className={barra.acao}
              onClick={() => {
                setAberto(null);
                setMensagem(null);
                setJuntar(true);
              }}
              disabled={pendente}
              title="Juntar os dois leads num só"
            >
              Juntar
            </button>
          )}

          {aberto === "apagar" ? (
            <span className={barra.confirmar} role="group" aria-label={`Apagar ${leads1(n)}?`}>
              <button
                type="button"
                className={barra.apagarSim}
                disabled={pendente}
                onClick={() =>
                  executar("apagar", apagarLeads, (m) => (m === 1 ? "1 lead apagado." : `${m} leads apagados.`))
                }
              >
                {ocupado("apagar") ? "A apagar…" : n === 1 ? "Sim, apagar" : `Sim, apagar ${n}`}
              </button>
              <button type="button" className={barra.acao} onClick={() => setAberto(null)} disabled={pendente}>
                Não
              </button>
            </span>
          ) : (
            <button type="button" className={barra.apagar} onClick={() => abrir("apagar")} disabled={pendente}>
              Apagar
            </button>
          )}

          <button
            type="button"
            className={barra.fechar}
            onClick={() => {
              setAberto(null);
              limpar();
            }}
            disabled={pendente}
            aria-label="Tirar a seleção"
            title="Tirar a seleção"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
