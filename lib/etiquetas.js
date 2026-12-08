// Etiquetas dos leads (migração 48): paleta curta de cores e validação do nome.
// Funções puras, testadas com npm test.

// "chave" é o que fica na base de dados (a mesma lista do check da migração 48).
// As cores são médias: leem-se bem no tema claro e no escuro (fundo translúcido + texto da cor).
export const CORES_ETIQUETAS = [
  { chave: "cinza", nome: "Cinzento", cor: "#8b8f98" },
  { chave: "vermelho", nome: "Vermelho", cor: "#e5484d" },
  { chave: "laranja", nome: "Laranja", cor: "#f07a28" },
  { chave: "amarelo", nome: "Amarelo", cor: "#d4a106" },
  { chave: "verde", nome: "Verde", cor: "#2fa86b" },
  { chave: "azul", nome: "Azul", cor: "#3b82f6" },
  { chave: "roxo", nome: "Roxo", cor: "#8b5cf6" },
  { chave: "rosa", nome: "Rosa", cor: "#e0559b" },
];

export const MAX_NOME_ETIQUETA = 30;
// quantas etiquetas uma empresa pode ter (confirmado no servidor)
export const MAX_ETIQUETAS = 50;

// cor (hex) de uma chave; uma chave desconhecida fica cinzenta
export function corEtiqueta(chave) {
  return (CORES_ETIQUETAS.find((c) => c.chave === chave) ?? CORES_ETIQUETAS[0]).cor;
}

export function eCorEtiqueta(chave) {
  return CORES_ETIQUETAS.some((c) => c.chave === chave);
}

// Limpa o nome escrito: tira espaços a mais. Devolve null se ficar vazio ou for comprido demais.
export function limparNomeEtiqueta(texto) {
  const nome = String(texto ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!nome || nome.length > MAX_NOME_ETIQUETA) return null;
  return nome;
}
