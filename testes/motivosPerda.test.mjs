// Testes do motivo de perda (lib/motivosPerda.js). Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { MOTIVOS_PERDA, SEM_MOTIVO, textoMotivo, validarMotivo, resumoMotivos } from "../lib/motivosPerda.js";

test("MOTIVOS_PERDA: a lista fixa, com «Outro» no fim", () => {
  assert.deepEqual(
    MOTIVOS_PERDA.map((m) => m.texto),
    ["Preço", "Escolheu a concorrência", "Não respondeu", "Sem orçamento / não era o momento", "Não era o público certo", "Outro"]
  );
});

test("textoMotivo: texto do motivo, «Outro (…)» e «Sem motivo»", () => {
  assert.equal(textoMotivo("preco"), "Preço");
  assert.equal(textoMotivo("outro", "  mudou de cidade "), "Outro (mudou de cidade)");
  assert.equal(textoMotivo("outro", ""), "Outro");
  assert.equal(textoMotivo("outro", null), "Outro");
  assert.equal(textoMotivo("preco", "ignorado"), "Preço");
  assert.equal(textoMotivo(null), SEM_MOTIVO);
  assert.equal(textoMotivo("inventado"), SEM_MOTIVO);
});

test("validarMotivo: o motivo é obrigatório e tem de ser da lista", () => {
  assert.ok(validarMotivo("", "").erro);
  assert.ok(validarMotivo(undefined).erro);
  assert.ok(validarMotivo("barato").erro);
  assert.deepEqual(validarMotivo("concorrencia", "texto"), { motivo: "concorrencia", texto: null });
  assert.deepEqual(validarMotivo(" sem_resposta ", ""), { motivo: "sem_resposta", texto: null });
});

test("validarMotivo: texto livre só em «Outro», limpo e com limite", () => {
  assert.deepEqual(validarMotivo("outro", "  mudou   de cidade "), { motivo: "outro", texto: "mudou de cidade" });
  assert.deepEqual(validarMotivo("outro", "   "), { motivo: "outro", texto: null });
  assert.deepEqual(validarMotivo("outro", "a".repeat(200)), { motivo: "outro", texto: "a".repeat(200) });
  assert.ok(validarMotivo("outro", "a".repeat(201)).erro);
});

test("resumoMotivos: contagem e percentagem, do mais frequente para o menos", () => {
  const r = resumoMotivos([
    { motivo: "preco", n: "3" },
    { motivo: null, n: 1 },
    { motivo: "concorrencia", n: 4 },
    { motivo: "sem_orcamento", n: 0 },
  ]);
  assert.equal(r.total, 8);
  assert.deepEqual(
    r.itens.map((i) => [i.chave, i.texto, i.n, i.percentagem]),
    [
      ["concorrencia", "Escolheu a concorrência", 4, 50],
      ["preco", "Preço", 3, 38],
      ["sem_motivo", "Sem motivo", 1, 13],
    ]
  );
});

test("resumoMotivos: empates pela ordem da lista, «Sem motivo» no fim; motivos desconhecidos contam como sem motivo", () => {
  const r = resumoMotivos([
    { motivo: null, n: 2 },
    { motivo: "outro", n: 2 },
    { motivo: "preco", n: 2 },
    { motivo: "antigo", n: 1 },
  ]);
  assert.deepEqual(r.itens.map((i) => [i.chave, i.n]), [["sem_motivo", 3], ["preco", 2], ["outro", 2]]);
  assert.equal(r.total, 7);
});

test("resumoMotivos: sem dados", () => {
  assert.deepEqual(resumoMotivos(null), { total: 0, itens: [] });
  assert.deepEqual(resumoMotivos([]), { total: 0, itens: [] });
});
