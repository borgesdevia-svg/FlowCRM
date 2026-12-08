// Filtros da lista de leads, que vivem no URL:
//   ?q=ana&estado=novo&resp=<uuid>&et=<uuid>,<uuid>&origem=formulario&desde=2026-01-01&ate=2026-01-31&ordem=valor
//   &cp=<id do campo>:<opção>|<id>:<opção>  (campos próprios do tipo escolha, migração 51)
// O mesmo código lê o URL na lista, na exportação e nas vistas guardadas.
// Funções puras (sem base de dados), testadas com npm test.

import { ESTADOS } from "./estados.js";
import { ORDENS_LEADS } from "./ordemLeads.js";
import { eUuid } from "./validacao.js";
import { filtroParaRpc, lerFiltroCampos, textoFiltroCampos } from "./camposLeads.js";

export const ORIGENS = [
  { chave: "manual", texto: "Adicionado à mão" },
  { chave: "formulario", texto: "Formulário" },
  { chave: "anuncio", texto: "Anúncio (Facebook/Instagram)" },
];

// quantas etiquetas se podem escolher no filtro
export const MAX_ETIQUETAS_FILTRO = 20;
// quantas vistas cada pessoa pode guardar (o mesmo limite da migração 48)
export const MAX_VISTAS = 20;
export const MAX_NOME_VISTA = 40;
// quantos leads uma ação em massa pode mexer de uma vez
export const MAX_IDS_MASSA = 500;

// parâmetros do URL que contam como "filtro" (e que uma vista guarda)
export const CHAVES_FILTRO = ["q", "estado", "resp", "et", "origem", "desde", "ate", "ordem", "cp"];

// Lista de ids separados por vírgulas (ou já em lista): só UUIDs, sem repetidos, até "max".
export function lerIds(valor, max = MAX_IDS_MASSA) {
  const lista = Array.isArray(valor) ? valor : String(valor ?? "").split(",");
  const ids = [];
  for (const bruto of lista) {
    const id = String(bruto ?? "").trim().toLowerCase();
    if (eUuid(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= max) break;
  }
  return ids;
}

// "2026-02-30" não é uma data; "2026-02-28" é.
export function eData(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

// Lê os filtros de um objeto de parâmetros (searchParams da página, URLSearchParams ou o
// jsonb de uma vista). Tudo o que não for válido é ignorado, sem erro.
// "eAdmin": o filtro por responsável só existe para o admin (o comercial só vê os seus).
export function lerFiltros(parametros, { eAdmin = true } = {}) {
  const ler = (chave) => {
    const v = typeof parametros?.get === "function" ? parametros.get(chave) : parametros?.[chave];
    return String((Array.isArray(v) ? v[0] : v) ?? "").trim();
  };

  const estado = ler("estado");
  const ordem = ler("ordem");
  const resp = ler("resp").toLowerCase();
  const origem = ler("origem");
  let desde = eData(ler("desde")) ? ler("desde") : "";
  let ate = eData(ler("ate")) ? ler("ate") : "";
  if (desde && ate && desde > ate) [desde, ate] = [ate, desde];

  return {
    q: ler("q").slice(0, 80),
    estado: ESTADOS.some((e) => e.chave === estado) ? estado : "",
    resp: eAdmin && eUuid(resp) ? resp : "",
    et: lerIds(ler("et"), MAX_ETIQUETAS_FILTRO),
    origem: ORIGENS.some((o) => o.chave === origem) ? origem : "",
    desde,
    ate,
    ordem: ORDENS_LEADS.some((o) => o.chave === ordem) && ordem !== ORDENS_LEADS[0].chave ? ordem : "",
    // campos próprios: texto canónico "<id>:<opção>|..." (lib/camposLeads.js)
    cp: textoFiltroCampos(lerFiltroCampos(ler("cp"))),
  };
}

// Filtros -> URLSearchParams (só o que tem valor). "extra" junta, por ex., { pagina: 2 }.
export function paramsDeFiltros(filtros, extra = {}) {
  const params = new URLSearchParams();
  for (const chave of CHAVES_FILTRO) {
    const v = filtros[chave];
    const texto = Array.isArray(v) ? v.join(",") : String(v ?? "");
    if (texto) params.set(chave, texto);
  }
  for (const [chave, v] of Object.entries(extra)) {
    if (v !== undefined && v !== null && v !== "") params.set(chave, String(v));
  }
  return params;
}

// "/painel/clientes?estado=novo" (sem "?" se não houver filtros)
export function linkFiltros(base, filtros, extra) {
  const texto = paramsDeFiltros(filtros, extra).toString();
  return `${base}${texto ? `?${texto}` : ""}`;
}

// Quantos filtros do painel "Filtros" estão ligados (a fase e a pesquisa têm controlos próprios).
export function contarFiltrosExtra(filtros) {
  return [filtros.resp, filtros.et.length > 0, filtros.origem, filtros.desde || filtros.ate, filtros.cp].filter(Boolean).length;
}

// Há algum filtro ligado (pesquisa, fase ou do painel)?
export function temFiltros(filtros) {
  return Boolean(filtros.q || filtros.estado || contarFiltrosExtra(filtros));
}

// Argumentos das funções leads_filtrados / resumo_leads (migração 48).
// "termo" já vem sem acentos (termoPesquisa, lib/texto.js).
// "definicoes": os campos próprios da empresa; se vier, junta p_campos, para as funções
// leads_filtrados_campos / resumo_leads_campos (migração 51).
export function argumentosRpc(filtros, termo, { comEstado = true, definicoes = null } = {}) {
  const args = {
    termo,
    p_responsavel: filtros.resp || null,
    p_etiquetas: filtros.et.length ? filtros.et : null,
    p_origem: filtros.origem || null,
    p_desde: filtros.desde || null,
    p_ate: filtros.ate || null,
  };
  if (comEstado) args.p_estado = filtros.estado || null;
  if (definicoes) args.p_campos = filtroParaRpc(definicoes, lerFiltroCampos(filtros.cp));
  return args;
}

// O que uma vista guarda: só os filtros com valor, em texto (o jsonb da tabela vistas_leads).
export function filtrosParaGuardar(filtros) {
  return Object.fromEntries(paramsDeFiltros(filtros).entries());
}

// Nome de uma vista: sem espaços a mais, de 1 a MAX_NOME_VISTA letras. null se não servir.
export function limparNomeVista(texto) {
  const nome = String(texto ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return nome && nome.length <= MAX_NOME_VISTA ? nome : null;
}
