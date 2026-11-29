// Testes do texto pré-escrito dos e-mails (lib/linkEmail.js). Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { preencherTextoEmail, saudacao } from "../lib/linkEmail.js";

test("saudacao: muda com a hora de Portugal (inverno = UTC)", () => {
  assert.equal(saudacao(new Date("2026-01-15T09:00:00Z")), "Bom dia");
  assert.equal(saudacao(new Date("2026-01-15T12:00:00Z")), "Boa tarde");
  assert.equal(saudacao(new Date("2026-01-15T21:30:00Z")), "Boa noite");
  assert.equal(saudacao(new Date("2026-01-15T03:00:00Z")), "Boa noite");
});

test("saudacao: no verão Portugal está uma hora à frente do UTC", () => {
  // 11:30 UTC em julho = 12:30 em Lisboa
  assert.equal(saudacao(new Date("2026-07-15T11:30:00Z")), "Boa tarde");
});

test("preencherTextoEmail: preenche todas as variáveis", () => {
  const texto = preencherTextoEmail("{saudacao}, {nome}.\nAqui fala o {eu}, da {empresa}.", {
    nome: "Marta Silva",
    empresa: "Clínica Sol",
    eu: "Rui Costa",
    data: new Date("2026-01-15T15:00:00Z"),
  });
  assert.equal(texto, "Boa tarde, Marta.\nAqui fala o Rui, da Clínica Sol.");
});

test("preencherTextoEmail: sem texto pré-escrito devolve vazio", () => {
  assert.equal(preencherTextoEmail(null, { nome: "Marta" }), "");
  assert.equal(preencherTextoEmail("", { nome: "Marta" }), "");
});
