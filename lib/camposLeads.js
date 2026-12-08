// Campos próprios dos leads (migração 51): cada empresa define até 15 campos extra
// (texto, número, data, escolha de uma lista ou sim/não). Os valores de cada lead ficam em
// clientes.campos, um objeto { "<id do campo>": valor }.
// Funções puras (sem base de dados), testadas com npm test.
// Quem as usa: Configurações (GerirCampos), formulário do lead, guardarCliente, lista, exportação.

export const MAX_CAMPOS = 15; // o mesmo limite da migração 51
export const MAX_NOME_CAMPO = 40;
export const MAX_OPCOES = 30;
export const MAX_OPCAO = 60;
export const MAX_TEXTO_CAMPO = 500;
// quantos filtros de campos se podem ligar ao mesmo tempo na lista
export const MAX_FILTROS_CAMPOS = 5;

export const TIPOS_CAMPO = [
  { chave: "texto", texto: "Texto" },
  { chave: "numero", texto: "Número" },
  { chave: "data", texto: "Data" },
  { chave: "escolha", texto: "Escolha de uma lista" },
  { chave: "sim_nao", texto: "Sim ou não" },
];

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// sem caracteres de controlo e com os espaços arrumados
function limparLinha(texto) {
  return String(texto ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// As opções de um campo de escolha, só as que são texto (o jsonb da base de dados podia trazer
// outra coisa: nunca deixar aparecer "[object Object]").
export function opcoesDe(campo) {
  const lista = Array.isArray(campo?.opcoes) ? campo.opcoes : [];
  return lista.filter((o) => typeof o === "string" && o.trim() !== "");
}

// Uma linha de campos_leads, arrumada: opções só em texto.
export function limparDefinicao(campo) {
  return { ...campo, opcoes: opcoesDe(campo) };
}

export const textoTipo = (chave) => TIPOS_CAMPO.find((t) => t.chave === chave)?.texto ?? chave;

// Opções de um campo de escolha: uma por linha (ou já em lista). Sem vazias nem repetidas
// (sem ligar a maiúsculas). O "|" não é aceite porque separa os filtros no URL.
export function lerOpcoes(entrada) {
  const linhas = Array.isArray(entrada) ? entrada : String(entrada ?? "").split(/\r?\n/);
  const opcoes = [];
  for (const bruta of linhas) {
    const opcao = limparLinha(bruta).replace(/\|/g, "/");
    if (!opcao) continue;
    if (opcoes.some((o) => o.toLowerCase() === opcao.toLowerCase())) continue;
    opcoes.push(opcao);
  }
  return opcoes;
}

// Valida a definição de um campo (criar ou editar).
//  dados: { nome, tipo, opcoes (texto com uma por linha ou lista), obrigatorio }
//  nomesExistentes: nomes dos outros campos visíveis da empresa (para não repetir)
// Devolve { campo: { nome, tipo, opcoes, obrigatorio } } ou { erro }.
export function validarDefinicao(dados, nomesExistentes = []) {
  const nome = limparLinha(dados?.nome);
  if (!nome || nome.length > MAX_NOME_CAMPO) return { erro: `Escreve um nome até ${MAX_NOME_CAMPO} letras.` };
  if (nomesExistentes.some((n) => limparLinha(n).toLowerCase() === nome.toLowerCase())) {
    return { erro: "Já existe um campo com esse nome." };
  }
  const tipo = String(dados?.tipo ?? "");
  if (!TIPOS_CAMPO.some((t) => t.chave === tipo)) return { erro: "Escolhe o tipo do campo." };

  let opcoes = [];
  if (tipo === "escolha") {
    opcoes = lerOpcoes(dados?.opcoes);
    if (opcoes.length < 2) return { erro: "Escreve pelo menos duas opções, uma por linha." };
    if (opcoes.length > MAX_OPCOES) return { erro: `No máximo ${MAX_OPCOES} opções.` };
    if (opcoes.some((o) => o.length > MAX_OPCAO)) return { erro: `Cada opção pode ter até ${MAX_OPCAO} letras.` };
  }
  const obrigatorio = dados?.obrigatorio === true || dados?.obrigatorio === "on" || dados?.obrigatorio === "true";
  return { campo: { nome, tipo, opcoes, obrigatorio } };
}

// "1 234,5", "1.234,5", "1234.5" e "-3" -> número; "" -> null; lixo -> NaN
export function lerNumero(texto) {
  let t = String(texto ?? "").replace(/[\s ]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); // "12.000" = doze mil
  if (!/^-?\d+(\.\d+)?$/.test(t)) return Number.NaN;
  return Number(t);
}

// "2026-02-30" não é uma data; "2026-02-28" é.
export function eDataCampo(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

// Lê e valida o valor de UM campo, a partir do que veio do formulário (texto).
// "antigo": o valor que o lead já tinha; numa escolha, continua a ser aceite mesmo que a opção
// tenha saído da lista entretanto (para não obrigar a mudar ao guardar outra coisa).
// Devolve { valor } (undefined = vazio, não se guarda) ou { erro }.
export function lerValorCampo(campo, bruto, antigo) {
  const texto = typeof bruto === "string" ? bruto.trim() : bruto;
  const vazio = texto === undefined || texto === null || texto === "";
  if (vazio) return campo.obrigatorio ? { erro: "Preenche este campo." } : { valor: undefined };

  switch (campo.tipo) {
    case "texto": {
      const valor = String(texto).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
      if (valor.length > MAX_TEXTO_CAMPO) return { erro: `No máximo ${MAX_TEXTO_CAMPO} letras.` };
      return { valor };
    }
    case "numero": {
      const n = typeof texto === "number" ? texto : lerNumero(texto);
      if (n === null || !Number.isFinite(n) || Math.abs(n) >= 1e12) return { erro: "Escreve um número (ex.: 12 ou 3,5)." };
      return { valor: n };
    }
    case "data":
      return eDataCampo(String(texto)) ? { valor: String(texto) } : { erro: "Escolhe uma data válida." };
    case "escolha": {
      const opcao = opcoesDe(campo).find((o) => o === String(texto));
      if (opcao !== undefined) return { valor: opcao };
      if (typeof antigo === "string" && antigo === String(texto)) return { valor: antigo };
      return { erro: "Escolhe uma das opções." };
    }
    case "sim_nao":
      if (texto === true || texto === "sim") return { valor: true };
      if (texto === false || texto === "nao") return { valor: false };
      return { erro: "Escolhe sim ou não." };
    default:
      return { valor: undefined };
  }
}

// Nome do campo no formulário do lead
export const nomeInput = (id) => `campo_${id}`;

// Valida todos os campos visíveis a partir de uma função ler(nomeDoInput) -> texto.
// "antigos": os valores que o lead já tinha (na edição).
// Devolve { valores, erros }: valores só com os preenchidos; erros { "<id>": "mensagem" }.
export function validarValores(definicoes, ler, antigos = {}) {
  const valores = {};
  const erros = {};
  for (const campo of definicoes) {
    const r = lerValorCampo(campo, ler(nomeInput(campo.id)), antigos?.[campo.id]);
    if (r.erro) erros[campo.id] = r.erro;
    else if (r.valor !== undefined) valores[campo.id] = r.valor;
  }
  return { valores, erros };
}

// Junta os valores novos aos que o lead já tinha: os campos visíveis ficam com o valor novo
// (ou saem, se ficaram vazios); os campos escondidos (apagados) guardam o que tinham.
export function juntarValores(antigos, novos, definicoes) {
  const resultado = antigos && typeof antigos === "object" && !Array.isArray(antigos) ? { ...antigos } : {};
  for (const campo of definicoes) {
    delete resultado[campo.id];
    if (novos[campo.id] !== undefined) resultado[campo.id] = novos[campo.id];
  }
  return resultado;
}

// Valor guardado -> texto para mostrar ou exportar.
// sim/não -> "Sim"/"Não"; número com vírgula decimal; data "AAAA-MM-DD" (ou "DD/MM/AAAA" se paraLer).
// Um valor com o tipo errado (ex.: um objeto) é ignorado e dá "".
export function textoValor(campo, valor, { paraLer = false } = {}) {
  switch (campo?.tipo) {
    case "sim_nao":
      return valor === true ? "Sim" : valor === false ? "Não" : "";
    case "numero":
      return typeof valor === "number" && Number.isFinite(valor) ? String(valor).replace(".", ",") : "";
    case "data":
      if (!eDataCampo(valor)) return "";
      return paraLer ? valor.split("-").reverse().join("/") : valor;
    case "texto":
    case "escolha":
      return typeof valor === "string" ? valor : "";
    default:
      return "";
  }
}

// Valor guardado -> texto para pôr no formulário (o contrário de lerValorCampo)
// Um valor com o tipo errado é ignorado (a caixa fica vazia).
export function valorParaInput(campo, valor) {
  switch (campo?.tipo) {
    case "sim_nao":
      return valor === true ? "sim" : valor === false ? "nao" : "";
    case "numero":
      return typeof valor === "number" && Number.isFinite(valor) ? String(valor).replace(".", ",") : "";
    case "data":
      return eDataCampo(valor) ? valor : "";
    case "texto":
    case "escolha":
      return typeof valor === "string" ? valor : "";
    default:
      return "";
  }
}

// ---------- filtro da lista pelos campos de escolha ----------
// No URL: ?cp=<id do campo>:<opção>|<id>:<opção>  (até MAX_FILTROS_CAMPOS)
// Devolve um objeto { "<id>": "<opção>" } (ids em minúsculas, sem repetidos).
export function lerFiltroCampos(texto) {
  const filtro = {};
  for (const parte of String(texto ?? "").split("|")) {
    const i = parte.indexOf(":");
    if (i < 0) continue;
    const id = parte.slice(0, i).trim().toLowerCase();
    const valor = limparLinha(parte.slice(i + 1));
    if (!REGEX_UUID.test(id) || !valor || valor.length > MAX_OPCAO || id in filtro) continue;
    filtro[id] = valor;
    if (Object.keys(filtro).length >= MAX_FILTROS_CAMPOS) break;
  }
  return filtro;
}

// O contrário: objeto -> texto do URL (ordenado pelo id, para a mesma escolha dar sempre o mesmo texto)
export function textoFiltroCampos(filtro) {
  return Object.keys(filtro ?? {})
    .sort()
    .map((id) => `${id}:${filtro[id]}`)
    .join("|");
}

// O que vai para a base de dados (leads_filtrados_campos, p_campos): só campos de escolha
// visíveis e opções que existem. null = sem filtro.
export function filtroParaRpc(definicoes, filtro) {
  const resultado = {};
  for (const [id, valor] of Object.entries(filtro ?? {})) {
    const campo = definicoes.find((c) => c.id === id && c.tipo === "escolha");
    if (campo && opcoesDe(campo).includes(valor)) resultado[id] = valor;
  }
  return Object.keys(resultado).length ? resultado : null;
}
