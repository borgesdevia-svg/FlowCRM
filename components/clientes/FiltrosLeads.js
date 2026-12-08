"use client";
// Filtros e vistas da lista de leads.
//  - "Filtros" abre um painel com responsável (só admin), etiquetas, origem, datas de criação e
//    os campos próprios da empresa do tipo escolha (migração 51).
//    Ao aplicar, muda o URL (lib/filtrosLeads.js) e a página de servidor volta a pedir a lista.
//  - Os filtros ligados aparecem como pastilhas com "×" para os tirar um a um.
//  - Vistas: a combinação atual guarda-se com um nome (até 20 por pessoa) e volta-se a ela num clique.
//  - O admin gere as etiquetas da empresa a partir do painel (GerirEtiquetas).

import Link from "next/link";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Icone from "@/components/Icone";
import { Pastilha } from "@/components/clientes/Pastilhas";
import GerirEtiquetas from "@/components/clientes/GerirEtiquetas";
import {
  contarFiltrosExtra,
  lerFiltros,
  linkFiltros,
  paramsDeFiltros,
  temFiltros,
  ORIGENS,
  MAX_VISTAS,
  MAX_NOME_VISTA,
} from "@/lib/filtrosLeads";
import { formatarData } from "@/lib/estados";
import { lerFiltroCampos, opcoesDe, textoFiltroCampos } from "@/lib/camposLeads";
import { guardarVista, apagarVista } from "@/lib/acoes/vistas";
import styles from "./FiltrosLeads.module.css";

// texto canónico dos filtros, para saber que vista está ativa
const chaveFiltros = (f) => paramsDeFiltros(f).toString();

export default function FiltrosLeads({ filtros, eAdmin, etiquetas, equipa, vistas, campos = [] }) {
  const router = useRouter();
  const caminho = usePathname();
  const [aNavegar, navegar] = useTransition();
  const [aberto, setAberto] = useState(false);
  const [gerir, setGerir] = useState(false);

  // rascunho do painel (só vai para o URL ao carregar em "Aplicar")
  const [resp, setResp] = useState(filtros.resp);
  const [et, setEt] = useState(filtros.et);
  const [origem, setOrigem] = useState(filtros.origem);
  const [desde, setDesde] = useState(filtros.desde);
  const [ate, setAte] = useState(filtros.ate);
  const [cp, setCp] = useState(() => lerFiltroCampos(filtros.cp)); // { "<id do campo>": "<opção>" }

  // o URL mudou por fora (vista, pastilha, voltar atrás): o rascunho acompanha
  const atual = chaveFiltros(filtros);
  const [visto, setVisto] = useState(atual);
  if (visto !== atual) {
    setVisto(atual);
    setResp(filtros.resp);
    setEt(filtros.et);
    setOrigem(filtros.origem);
    setDesde(filtros.desde);
    setAte(filtros.ate);
    setCp(lerFiltroCampos(filtros.cp));
  }

  const nExtra = contarFiltrosExtra(filtros);
  const ir = (novos) => navegar(() => router.push(linkFiltros(caminho, novos)));

  function aplicar(evento) {
    evento.preventDefault();
    ir({ ...filtros, resp, et, origem, desde, ate, cp: textoFiltroCampos(cp) });
    setAberto(false);
  }

  function limparTudo() {
    ir({ ...filtros, resp: "", et: [], origem: "", desde: "", ate: "", cp: "" });
    setAberto(false);
  }

  const alternarEtiqueta = (id) => setEt((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]));

  // pastilhas dos filtros ligados (cada uma tira o seu filtro)
  const ligados = [];
  if (filtros.resp) {
    const nome = equipa.find((p) => p.id === filtros.resp)?.nome ?? "Pessoa";
    ligados.push({ chave: "resp", texto: `Responsável: ${nome}`, tirar: { resp: "" } });
  }
  for (const id of filtros.et) {
    const e = etiquetas.find((x) => x.id === id);
    if (e) ligados.push({ chave: `et-${id}`, etiqueta: e, tirar: { et: filtros.et.filter((x) => x !== id) } });
  }
  if (filtros.origem) {
    ligados.push({ chave: "origem", texto: ORIGENS.find((o) => o.chave === filtros.origem)?.texto, tirar: { origem: "" } });
  }
  if (filtros.desde || filtros.ate) {
    const texto = filtros.desde && filtros.ate
      ? `Criados de ${formatarData(filtros.desde)} a ${formatarData(filtros.ate)}`
      : filtros.desde
        ? `Criados desde ${formatarData(filtros.desde)}`
        : `Criados até ${formatarData(filtros.ate)}`;
    ligados.push({ chave: "datas", texto, tirar: { desde: "", ate: "" } });
  }
  const cpAtual = lerFiltroCampos(filtros.cp);
  for (const [id, valor] of Object.entries(cpAtual)) {
    const campo = campos.find((c) => c.id === id);
    if (!campo) continue;
    const { [id]: _tirado, ...resto } = cpAtual;
    ligados.push({ chave: `cp-${id}`, texto: `${campo.nome}: ${valor}`, tirar: { cp: textoFiltroCampos(resto) } });
  }

  return (
    <div className={styles.filtros} aria-busy={aNavegar}>
      <div className={styles.linha}>
        <button
          type="button"
          className={aberto || nExtra ? styles.botaoAtivo : styles.botao}
          aria-expanded={aberto}
          aria-controls="painel-filtros"
          onClick={() => setAberto((a) => !a)}
        >
          <Icone nome="filtro" tamanho={15} />
          Filtros
          {nExtra > 0 && <span className={styles.numero}>{nExtra}</span>}
        </button>

        {ligados.map((l) => (
          <button
            key={l.chave}
            type="button"
            className={styles.ligado}
            onClick={() => ir({ ...filtros, ...l.tirar })}
            aria-label={`Tirar o filtro ${l.etiqueta ? l.etiqueta.nome : l.texto}`}
            title="Tirar este filtro"
          >
            {l.etiqueta ? <Pastilha etiqueta={l.etiqueta} /> : <span>{l.texto}</span>}
            <span aria-hidden="true" className={styles.cruz}>
              ×
            </span>
          </button>
        ))}

        <Vistas filtros={filtros} vistas={vistas} eAdmin={eAdmin} />
      </div>

      {aberto && (
        <form id="painel-filtros" className={styles.painel} onSubmit={aplicar}>
          <div className={styles.grelha}>
            {eAdmin && (
              <label className={styles.campo}>
                <span>Responsável</span>
                <select value={resp} onChange={(e) => setResp(e.target.value)}>
                  <option value="">Todos</option>
                  {equipa.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className={styles.campo}>
              <span>Origem</span>
              <select value={origem} onChange={(e) => setOrigem(e.target.value)}>
                <option value="">Todas</option>
                {ORIGENS.map((o) => (
                  <option key={o.chave} value={o.chave}>
                    {o.texto}
                  </option>
                ))}
              </select>
            </label>

            {/* campos próprios da empresa do tipo escolha */}
            {campos.map((c) => (
              <label key={c.id} className={styles.campo}>
                <span>{c.nome}</span>
                <select
                  value={cp[c.id] ?? ""}
                  onChange={(e) => {
                    const valor = e.target.value;
                    setCp(({ [c.id]: _antes, ...resto }) => (valor ? { ...resto, [c.id]: valor } : resto));
                  }}
                >
                  <option value="">Todos</option>
                  {opcoesDe(c).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
            ))}

            <fieldset className={styles.campo}>
              <legend>Criado entre</legend>
              <div className={styles.datas}>
                <input type="date" value={desde} max={ate || undefined} onChange={(e) => setDesde(e.target.value)} aria-label="Desde" />
                <span aria-hidden="true">e</span>
                <input type="date" value={ate} min={desde || undefined} onChange={(e) => setAte(e.target.value)} aria-label="Até" />
              </div>
            </fieldset>
          </div>

          <fieldset className={styles.campo}>
            <legend>
              Etiquetas <small>(o lead tem pelo menos uma)</small>
            </legend>
            <div className={styles.etiquetas}>
              {etiquetas.length === 0 && (
                <span className={styles.semEtiquetas}>
                  {eAdmin ? "Ainda não há etiquetas." : "Ainda não há etiquetas. Pede a um administrador para as criar."}
                </span>
              )}
              {etiquetas.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={et.includes(e.id) ? styles.etiquetaEscolhida : styles.etiqueta}
                  aria-pressed={et.includes(e.id)}
                  onClick={() => alternarEtiqueta(e.id)}
                >
                  <Pastilha etiqueta={e} />
                </button>
              ))}
              {eAdmin && (
                <button type="button" className={styles.gerir} onClick={() => setGerir(true)}>
                  <Icone nome="etiqueta" tamanho={14} /> Gerir etiquetas
                </button>
              )}
            </div>
          </fieldset>

          <div className={styles.rodape}>
            <button type="button" className={styles.textoBotao} onClick={limparTudo}>
              Limpar filtros
            </button>
            <button type="submit" className="botao">
              Aplicar
            </button>
          </div>
        </form>
      )}

      {gerir && <GerirEtiquetas etiquetas={etiquetas} onFechar={() => setGerir(false)} />}
    </div>
  );
}

// ---------- vistas guardadas ----------
function Vistas({ filtros, vistas, eAdmin }) {
  const [aGuardar, setAGuardar] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [aApagar, setAApagar] = useState(null); // id da vista a pedir confirmação
  const [pendente, iniciar] = useTransition();

  const atual = chaveFiltros(filtros);
  const podeGuardar = temFiltros(filtros) || filtros.ordem;

  function guardar(evento) {
    evento.preventDefault();
    setErro("");
    iniciar(async () => {
      const r = await guardarVista(nome, atual);
      if (r?.erro) setErro(r.erro);
      else {
        setAGuardar(false);
        setNome("");
      }
    });
  }

  function apagar(id) {
    iniciar(async () => {
      const r = await apagarVista(id);
      if (r?.erro) setErro(r.erro);
      setAApagar(null);
    });
  }

  return (
    <div className={styles.vistas}>
      {vistas.length > 0 && <span className={styles.rotuloVistas}>Vistas</span>}
      {vistas.map((v) => {
        const filtrosVista = lerFiltros(v.filtros ?? {}, { eAdmin });
        const ativa = chaveFiltros(filtrosVista) === atual;
        if (aApagar === v.id) {
          return (
            <span key={v.id} className={styles.confirmar} role="group" aria-label={`Apagar a vista ${v.nome}?`}>
              <span>Apagar «{v.nome}»?</span>
              <button type="button" className={styles.sim} onClick={() => apagar(v.id)} disabled={pendente}>
                {pendente ? "A apagar…" : "Sim, apagar"}
              </button>
              <button type="button" className={styles.nao} onClick={() => setAApagar(null)} disabled={pendente}>
                Não
              </button>
            </span>
          );
        }
        return (
          <span key={v.id} className={ativa ? styles.vistaAtiva : styles.vista}>
            <Link href={linkFiltros("/painel/clientes", filtrosVista)} aria-current={ativa ? "true" : undefined}>
              {v.nome}
            </Link>
            <button
              type="button"
              className={styles.apagarVista}
              onClick={() => setAApagar(v.id)}
              aria-label={`Apagar a vista ${v.nome}`}
              title="Apagar esta vista"
            >
              ×
            </button>
          </span>
        );
      })}

      {aGuardar ? (
        <form className={styles.guardar} onSubmit={guardar}>
          <input
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={MAX_NOME_VISTA}
            placeholder="Nome da vista"
            aria-label="Nome da vista"
            autoFocus
            required
          />
          <button type="submit" className={styles.sim} disabled={pendente || !nome.trim()}>
            {pendente ? "A guardar…" : "Guardar"}
          </button>
          <button
            type="button"
            className={styles.nao}
            onClick={() => {
              setAGuardar(false);
              setErro("");
            }}
          >
            Cancelar
          </button>
        </form>
      ) : (
        podeGuardar &&
        vistas.length < MAX_VISTAS && (
          <button type="button" className={styles.botaoGuardar} onClick={() => setAGuardar(true)}>
            <Icone nome="mais" tamanho={14} /> Guardar vista
          </button>
        )
      )}
      {erro && (
        <span className={styles.erro} role="alert">
          {erro}
        </span>
      )}
    </div>
  );
}
