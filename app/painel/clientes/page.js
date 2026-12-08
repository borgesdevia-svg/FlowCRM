import Link from "next/link";
import IndicadorLink from "@/components/painel/IndicadorLink";
import { obterSessao } from "@/lib/sessao";
import { ESTADOS, formatarEuros } from "@/lib/estados";
import { termoPesquisa } from "@/lib/texto";
import Icone from "@/components/Icone";
import OrdenarLeads from "@/components/clientes/OrdenarLeads";
import ListaLeads from "@/components/clientes/ListaLeads";
import FiltrosLeads from "@/components/clientes/FiltrosLeads";
import { obterOrdem } from "@/lib/ordemLeads";
import { MAX_ETIQUETAS } from "@/lib/etiquetas";
import { lerCamposLeads } from "@/lib/lerCamposLeads";
import {
  argumentosRpc,
  contarFiltrosExtra,
  lerFiltros,
  linkFiltros,
  paramsDeFiltros,
  temFiltros,
  MAX_VISTAS,
} from "@/lib/filtrosLeads";
import styles from "./clientes.module.css";

// Rota /painel/clientes — lista de leads com pesquisa, filtros, seleção e páginas.
// Visual ao estilo das listas da Apple: controlo segmentado para as fases,
// lista com linhas finas a separar e uma seta ">" no fim de cada linha.
// A pesquisa, os filtros e a página vivem no URL (ex.: ?q=oficina&estado=novo&et=<id>&pagina=2):
// assim a página é de servidor, e um link filtrado pode ser guardado ou partilhado.
//
// Escala: só vêm POR_PAGINA leads de cada vez; os números dos separadores e os
// totais vêm da função resumo_leads (migração 48), sem trazer os leads todos.
export const metadata = { title: "Leads · FlowCRM" };

const POR_PAGINA = 50;

const AVISOS = {
  adicionado: "Lead adicionado.",
  guardado: "Alterações guardadas.",
  apagado: "Lead apagado.",
};

const numero = (n) => new Intl.NumberFormat("pt-PT").format(n);

// No Next.js 16, searchParams chega como uma Promise: por isso o "await"
export default async function PaginaClientes({ searchParams }) {
  const parametros = await searchParams;
  const { aviso = "", pagina = "1" } = parametros;
  const { supabase, perfil, eAdmin } = await obterSessao();

  // todos os filtros vivem no URL (lib/filtrosLeads.js): pesquisa, fase, responsável,
  // etiquetas, origem, datas e ordem. O que não for válido é ignorado.
  const filtros = lerFiltros(parametros, { eAdmin });
  const { estado, q: termo } = filtros;
  const estadoValido = Boolean(estado);
  const procura = termoPesquisa(termo); // sem acentos, para a base de dados
  const numPagina = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const inicio = (numPagina - 1) * POR_PAGINA;

  // a lista: só uma página, pela ordem escolhida (mais recentes primeiro, por defeito).
  // Leads sem valor ficam no fim quando se ordena pelo valor; o id desempata (páginas estáveis).
  // leads_filtrados (migração 48) aplica os filtros e deixa de fora os leads da Entrada;
  // é "security invoker", por isso o RLS de sempre aplica-se (o comercial só vê os seus).
  const ordemEscolhida = obterOrdem(filtros.ordem);
  // campos próprios da empresa: os do tipo escolha filtram a lista (?cp=..., migração 51)
  const definicoes = await lerCamposLeads(supabase);
  const consulta = supabase
    .rpc("leads_filtrados_campos", argumentosRpc(filtros, procura, { definicoes }))
    .select(
      "id, nome, email, telefone, estado, valor_previsto, origem, criado_em, perfis(nome), clientes_etiquetas(etiqueta_id)",
    )
    .order(ordemEscolhida.coluna, {
      ascending: ordemEscolhida.ascendente,
      nullsFirst: false,
    })
    .order("id")
    .range(inicio, inicio + POR_PAGINA - 1);

  // em paralelo: a página de leads, os totais por fase (com os mesmos filtros),
  // as etiquetas da empresa, a equipa (só o admin escolhe responsáveis) e as vistas da pessoa
  const [{ data: clientes }, { data: resumo }, { data: etiquetas }, { data: equipa }, { data: vistas }] =
    await Promise.all([
      consulta,
      supabase.rpc("resumo_leads_campos", argumentosRpc(filtros, procura, { comEstado: false, definicoes })),
      supabase.from("etiquetas").select("id, nome, cor").order("nome").limit(MAX_ETIQUETAS),
      eAdmin ? supabase.from("perfis").select("id, nome").order("nome") : Promise.resolve({ data: null }),
      supabase
        .from("vistas_leads")
        .select("id, nome, filtros")
        .eq("perfil_id", perfil.id)
        .order("nome")
        .limit(MAX_VISTAS),
    ]);
  const lista = (clientes ?? []).map(({ clientes_etiquetas, ...c }) => ({
    ...c,
    etiquetas: (clientes_etiquetas ?? []).map((ce) => ce.etiqueta_id),
  }));
  // a própria pessoa aparece como "(eu)" na escolha do responsável
  const membros = (equipa ?? []).map((m) => (m.id === perfil.id ? { ...m, nome: `${m.nome} (eu)` } : m));

  const contagem = {};
  const somas = {};
  for (const r of resumo ?? []) {
    contagem[r.estado] = Number(r.n);
    somas[r.estado] = Number(r.soma);
  }
  const total = Object.values(contagem).reduce((a, b) => a + b, 0);
  const totalFiltro = estadoValido ? (contagem[estado] ?? 0) : total;
  const somaFiltro = estadoValido ? (somas[estado] ?? 0) : Object.values(somas).reduce((a, b) => a + b, 0);
  const ultimaPagina = Math.max(1, Math.ceil(totalFiltro / POR_PAGINA));
  const filtrado = temFiltros(filtros);

  // monta um link mantendo os filtros (e a fase escolhida, se não se pedir outra)
  const linkPara = ({ chave = estado, pag = 1 } = {}) =>
    linkFiltros("/painel/clientes", { ...filtros, estado: chave }, { pagina: pag > 1 ? pag : "" });
  const consultaFiltros = paramsDeFiltros(filtros).toString();
  const linkExportar = `/painel/clientes/exportar${consultaFiltros ? `?${consultaFiltros}` : ""}`;

  let frase = `${numero(total)} ${total === 1 ? "lead" : "leads"}`;
  if (termo) frase += ` com "${termo}"`;
  else if (contarFiltrosExtra(filtros)) frase += " com estes filtros";
  else frase += eAdmin ? " na empresa" : " teus";

  return (
    <div className={`entrar ${styles.pagina}`}>
      {/* cabeçalho: título grande à esquerda, ações à direita */}
      <header className={styles.cabecalho}>
        <div>
          <h1>Leads</h1>
          <p className={styles.resumo}>{frase}</p>
        </div>
        <div className={styles.acoesTopo}>
          {/* exporta o que está a ser visto (com os filtros). É um <a> normal (não <Link>) porque descarrega um ficheiro */}
          <a href={linkExportar} className={styles.botaoTexto} download>
            <Icone nome="folha" tamanho={16} /> Exportar
          </a>
          <Link href="/painel/clientes/importar" className={styles.botaoTexto}>
            <Icone nome="caixaEntrada" tamanho={16} /> Importar
          </Link>
          <Link href="/painel/clientes/novo" className="botao">
            <Icone nome="mais" tamanho={16} /> Novo lead
          </Link>
        </div>
      </header>

      {AVISOS[aviso] && (
        <p className={`alerta alerta-sucesso ${styles.aviso}`} role="status">
          {AVISOS[aviso]}
        </p>
      )}

      {/* barra: controlo segmentado com os estados à esquerda, pesquisa à direita */}
      <div className={styles.ferramentas}>
        <nav className={styles.segmentos} aria-label="Filtrar por fase">
          <Link
            href={linkPara({ chave: "" })}
            className={!estadoValido ? styles.segmentoAtivo : styles.segmento}
            aria-current={!estadoValido ? "page" : undefined}
          >
            Todos <span>{numero(total)}</span>
            <IndicadorLink className={styles.aCarregar} classeAtiva={styles.aCarregarAtivo} />
          </Link>
          {ESTADOS.map((e) => (
            <Link
              key={e.chave}
              href={linkPara({ chave: e.chave })}
              className={estado === e.chave ? styles.segmentoAtivo : styles.segmento}
              aria-current={estado === e.chave ? "page" : undefined}
            >
              <i style={{ background: e.cor }}></i>
              {e.texto} <span>{numero(contagem[e.chave] ?? 0)}</span>
              <IndicadorLink className={styles.aCarregar} classeAtiva={styles.aCarregarAtivo} />
            </Link>
          ))}
        </nav>

        <div className={styles.direita}>
          <OrdenarLeads ordem={ordemEscolhida.chave} />
          {/* pesquisa: um formulário GET normal, que só muda o URL (Enter para pesquisar).
            Os outros filtros vão escondidos, para não se perderem. */}
          <form className={styles.pesquisa} role="search">
            {[...paramsDeFiltros({ ...filtros, q: "" }).entries()].map(([nome, valor]) => (
              <input key={nome} type="hidden" name={nome} value={valor} />
            ))}
            <Icone nome="pesquisa" tamanho={16} className={styles.lupa} />
            <input
              type="search"
              name="q"
              defaultValue={termo}
              placeholder="Pesquisar nome ou email"
              aria-label="Pesquisar leads"
            />
          </form>
        </div>
      </div>

      {/* filtros (responsável, etiquetas, origem, datas) e vistas guardadas */}
      <FiltrosLeads
        filtros={filtros}
        eAdmin={eAdmin}
        etiquetas={etiquetas ?? []}
        equipa={membros}
        vistas={vistas ?? []}
        campos={definicoes.filter((c) => c.tipo === "escolha")}
      />

      {/* a lista */}
      <section className={styles.bloco}>
        {/* tabela com seleção e ações em massa (components/clientes/ListaLeads.js).
            Fica sempre desenhada, mesmo sem leads (mostra então o "vazio"): assim a mensagem
            do resultado ("3 leads apagados.") aparece mesmo depois de se apagar a página toda. */}
        <ListaLeads
          leads={lista}
          eAdmin={eAdmin}
          etiquetas={etiquetas ?? []}
          equipa={membros}
          vazio={
            lista.length === 0 ? (
              <div className={styles.vazio}>
                {total === 0 && !filtrado ? (
                  <>
                    <h2>Ainda não tens leads</h2>
                    <p>
                      Adiciona o primeiro à mão, importa uma folha de Excel ou partilha o formulário público da empresa.
                    </p>
                    <div className={styles.acoesTopo}>
                      <Link href="/painel/clientes/novo" className="botao">
                        Adicionar lead
                      </Link>
                      <Link href="/painel/clientes/importar" className="botao botao-secundario">
                        Importar CSV
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <h2>Nenhum lead encontrado</h2>
                    <p>Experimenta outra pesquisa ou tira alguns filtros.</p>
                    <Link href="/painel/clientes" className="botao botao-secundario">
                      Limpar filtros
                    </Link>
                  </>
                )}
              </div>
            ) : null
          }
        />

        {/* rodapé: que clientes estão a ser vistos, o valor total e as páginas */}
        {lista.length > 0 && (
          <footer className={styles.rodape}>
            <span>
              {numero(inicio + 1)}–{numero(inicio + lista.length)} de {numero(totalFiltro)}
              <span className={styles.somaTotal}> · {formatarEuros(somaFiltro)} no total</span>
            </span>
            {ultimaPagina > 1 && (
              <nav className={styles.paginas} aria-label="Páginas">
                {numPagina > 1 ? (
                  <Link href={linkPara({ pag: numPagina - 1 })} className={styles.botaoPagina}>
                    Anterior
                  </Link>
                ) : (
                  <span className={`${styles.botaoPagina} ${styles.desligado}`}>Anterior</span>
                )}
                <span className={styles.numPagina}>
                  {numPagina} de {ultimaPagina}
                </span>
                {numPagina < ultimaPagina ? (
                  <Link href={linkPara({ pag: numPagina + 1 })} className={styles.botaoPagina}>
                    Seguinte
                  </Link>
                ) : (
                  <span className={`${styles.botaoPagina} ${styles.desligado}`}>Seguinte</span>
                )}
              </nav>
            )}
          </footer>
        )}
      </section>
    </div>
  );
}
