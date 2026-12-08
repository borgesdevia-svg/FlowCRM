// Juntar dois leads repetidos (migração 51, função juntar_leads).
// Funções puras (sem base de dados), testadas com npm test. A base de dados faz o mesmo
// (juntar_leads); aqui servem para a janela mostrar o resultado antes de confirmar e para
// limpar as escolhas que vêm do browser.

// Os campos que a pessoa escolhe, um a um (a chave é a mesma que juntar_leads espera)
export const CAMPOS_JUNTAR = [
  { chave: "nome", texto: "Nome" },
  { chave: "email", texto: "E-mail" },
  { chave: "telefone", texto: "Telefone" },
  { chave: "cidade", texto: "Cidade" },
  { chave: "valor_previsto", texto: "Valor previsto" },
  { chave: "estado", texto: "Fase" },
  { chave: "responsavel_id", texto: "Responsável" },
  { chave: "origem", texto: "Origem" },
];

const vazio = (v) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

// Escolhas por defeito: fica o valor do lead que fica, a não ser que esteja vazio
// e o outro o tenha (ex.: o que fica não tem e-mail e o que sai tem).
export function escolhasPadrao(fica, sai) {
  const escolhas = {};
  for (const { chave } of CAMPOS_JUNTAR) {
    escolhas[chave] = vazio(fica?.[chave]) && !vazio(sai?.[chave]) ? "sai" : "fica";
  }
  return escolhas;
}

// Só as chaves conhecidas, só "fica" ou "sai" (o que faltar é "fica"). Nunca confiar no browser.
export function limparEscolhas(entrada) {
  const escolhas = {};
  for (const { chave } of CAMPOS_JUNTAR) {
    escolhas[chave] = entrada && typeof entrada === "object" && entrada[chave] === "sai" ? "sai" : "fica";
  }
  return escolhas;
}

// O lead como vai ficar: campo a campo, o valor escolhido.
// A fase leva o motivo de perda e a origem leva o canal (vêm sempre juntos).
export function valoresFinais(fica, sai, escolhas) {
  const e = limparEscolhas(escolhas);
  const de = (chave) => (e[chave] === "sai" ? sai : fica);
  const final = {};
  for (const { chave } of CAMPOS_JUNTAR) final[chave] = de(chave)?.[chave] ?? null;
  final.motivo_perda = de("estado")?.motivo_perda ?? null;
  final.motivo_perda_texto = de("estado")?.motivo_perda_texto ?? null;
  final.canal = de("origem")?.canal ?? null;
  return final;
}

// Os dois leads têm o mesmo valor neste campo? Compara os valores guardados (não o texto mostrado),
// com o que vai junto: a fase leva o motivo de perda e a origem leva o canal.
// Vazio (null, undefined ou "") conta como igual a vazio.
const COMPANHEIROS = {
  estado: ["estado", "motivo_perda", "motivo_perda_texto"],
  origem: ["origem", "canal"],
};
export function mesmoValor(a, b, chave) {
  const normal = (v) => (vazio(v) ? null : typeof v === "number" ? String(v) : v);
  return (COMPANHEIROS[chave] ?? [chave]).every((k) => normal(a?.[k]) === normal(b?.[k]));
}

// Etiquetas: as dos dois, sem repetir (as do que fica primeiro).
export function juntarEtiquetas(fica = [], sai = []) {
  return [...new Set([...(fica ?? []), ...(sai ?? [])])];
}

// Respostas do formulário ([{ pergunta, resposta }]): as do que fica e depois as do que sai,
// sem repetir a mesma pergunta com a mesma resposta. Sem nenhuma -> null (como na base de dados).
export function juntarRespostas(fica, sai) {
  const lista = [];
  const vistas = new Set();
  for (const r of [...(Array.isArray(fica) ? fica : []), ...(Array.isArray(sai) ? sai : [])]) {
    if (!r || typeof r !== "object") continue;
    const chave = JSON.stringify([r.pergunta ?? null, r.resposta ?? null]);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    lista.push(r);
  }
  return lista.length ? lista : null;
}

// Campos próprios: os do lead que fica ganham; os que ele não tem vêm do outro.
export function juntarCampos(fica, sai) {
  const objeto = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  return { ...objeto(sai), ...objeto(fica) };
}
