// MOTIVOS DE PERDA: porque é que um lead passou a Perdido (migração 49).
// "chave" é o valor guardado em clientes.motivo_perda; "texto" é o que se vê.
// Os textos têm de ser iguais aos de privado.texto_motivo_perda (histórico: "Passou para Perdido: Preço").

export const MOTIVOS_PERDA = [
  { chave: "preco", texto: "Preço" },
  { chave: "concorrencia", texto: "Escolheu a concorrência" },
  { chave: "sem_resposta", texto: "Não respondeu" },
  { chave: "sem_orcamento", texto: "Sem orçamento / não era o momento" },
  { chave: "publico_errado", texto: "Não era o público certo" },
  { chave: "outro", texto: "Outro" },
];

// tamanho máximo do texto livre de «Outro» (igual ao check da base de dados)
export const MAX_TEXTO_MOTIVO = 200;

export const SEM_MOTIVO = "Sem motivo";

// "Preço", "Outro (mudou de cidade)", ou «Sem motivo» para leads antigos
export function textoMotivo(chave, texto = "") {
  const motivo = MOTIVOS_PERDA.find((m) => m.chave === chave);
  if (!motivo) return SEM_MOTIVO;
  const extra = String(texto ?? "").trim();
  return chave === "outro" && extra ? `Outro (${extra})` : motivo.texto;
}

// Confirma o que vem do browser. Devolve { motivo, texto } (texto só em «Outro», senão null)
// ou { erro } com a frase a mostrar.
export function validarMotivo(motivo, texto) {
  const chave = String(motivo ?? "").trim();
  if (!MOTIVOS_PERDA.some((m) => m.chave === chave)) return { erro: "Escolhe o motivo da perda." };
  const livre = String(texto ?? "").trim().replace(/\s+/g, " ");
  if (livre.length > MAX_TEXTO_MOTIVO) return { erro: `O motivo pode ter até ${MAX_TEXTO_MOTIVO} caracteres.` };
  return { motivo: chave, texto: chave === "outro" && livre ? livre : null };
}

// Linhas da função relatorio_motivos_perda ([{ motivo, n }], motivo null = sem motivo)
// -> uma linha por motivo com contagem e percentagem, do mais frequente para o menos.
// Só aparecem os motivos com pelo menos um lead. As percentagens são arredondadas.
export function resumoMotivos(linhas) {
  const contagem = new Map();
  for (const l of linhas ?? []) {
    const chave = MOTIVOS_PERDA.some((m) => m.chave === l.motivo) ? l.motivo : null;
    contagem.set(chave, (contagem.get(chave) ?? 0) + (Number(l.n) || 0));
  }
  const total = [...contagem.values()].reduce((a, b) => a + b, 0);
  const ordem = [...MOTIVOS_PERDA.map((m) => m.chave), null];
  const itens = [...contagem]
    .filter(([, n]) => n > 0)
    .map(([chave, n]) => ({
      chave: chave ?? "sem_motivo",
      texto: chave ? textoMotivo(chave) : SEM_MOTIVO,
      n,
      percentagem: total ? Math.round((n / total) * 100) : 0,
    }))
    .sort((a, b) => b.n - a.n || ordem.indexOf(a.chave === "sem_motivo" ? null : a.chave) - ordem.indexOf(b.chave === "sem_motivo" ? null : b.chave));
  return { total, itens };
}
