// Testes dos campos próprios dos leads (lib/camposLeads.js). Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lerOpcoes,
  validarDefinicao,
  lerNumero,
  lerValorCampo,
  validarValores,
  juntarValores,
  textoValor,
  valorParaInput,
  lerFiltroCampos,
  textoFiltroCampos,
  filtroParaRpc,
  nomeInput,
  opcoesDe,
  limparDefinicao,
  MAX_OPCOES,
} from "../lib/camposLeads.js";

const A = "3f2a9c1e-8b7d-4e6f-9a1b-2c3d4e5f6a7b";
const B = "4f2a9c1e-8b7d-4e6f-9a1b-2c3d4e5f6a7c";
const C = "5f2a9c1e-8b7d-4e6f-9a1b-2c3d4e5f6a7d";

// ---------- definição do campo ----------
test("lerOpcoes: uma por linha, sem vazias nem repetidas, sem |", () => {
  assert.deepEqual(lerOpcoes("Lisboa\n\n  Porto \r\nlisboa\nA|B"), ["Lisboa", "Porto", "A/B"]);
  assert.deepEqual(lerOpcoes(["x", " x ", "y"]), ["x", "y"]);
  assert.deepEqual(lerOpcoes(undefined), []);
});

test("validarDefinicao: aceita um campo bom e arruma o nome", () => {
  const r = validarDefinicao({ nome: "  Tipo   de casa ", tipo: "escolha", opcoes: "T1\nT2\nT3", obrigatorio: "on" });
  assert.deepEqual(r, { campo: { nome: "Tipo de casa", tipo: "escolha", opcoes: ["T1", "T2", "T3"], obrigatorio: true } });
  const t = validarDefinicao({ nome: "NIF", tipo: "texto", opcoes: "ignorado" });
  assert.deepEqual(t, { campo: { nome: "NIF", tipo: "texto", opcoes: [], obrigatorio: false } });
});

test("validarDefinicao: recusa nome vazio, longo, repetido e tipo desconhecido", () => {
  assert.ok(validarDefinicao({ nome: "  ", tipo: "texto" }).erro);
  assert.ok(validarDefinicao({ nome: "x".repeat(41), tipo: "texto" }).erro);
  assert.match(validarDefinicao({ nome: "nif", tipo: "texto" }, ["NIF"]).erro, /Já existe/);
  assert.ok(validarDefinicao({ nome: "X", tipo: "cor" }).erro);
});

test("validarDefinicao: a escolha precisa de 2 a 30 opções curtas", () => {
  assert.match(validarDefinicao({ nome: "X", tipo: "escolha", opcoes: "só uma" }).erro, /duas opções/);
  const muitas = Array.from({ length: MAX_OPCOES + 1 }, (_, i) => `op${i}`).join("\n");
  assert.ok(validarDefinicao({ nome: "X", tipo: "escolha", opcoes: muitas }).erro);
  assert.ok(validarDefinicao({ nome: "X", tipo: "escolha", opcoes: `a\n${"b".repeat(61)}` }).erro);
});

// ---------- valores ----------
test("lerNumero: vírgula decimal, milhares com ponto ou espaço", () => {
  assert.equal(lerNumero("3,5"), 3.5);
  assert.equal(lerNumero("1.234,5"), 1234.5);
  assert.equal(lerNumero("12.000"), 12000);
  assert.equal(lerNumero("1 200"), 1200);
  assert.equal(lerNumero("1234.5"), 1234.5);
  assert.equal(lerNumero("-3"), -3);
  assert.equal(lerNumero(""), null);
  assert.ok(Number.isNaN(lerNumero("doze")));
});

test("lerValorCampo: cada tipo", () => {
  assert.deepEqual(lerValorCampo({ tipo: "texto" }, "  olá "), { valor: "olá" });
  assert.ok(lerValorCampo({ tipo: "texto" }, "x".repeat(501)).erro);
  assert.deepEqual(lerValorCampo({ tipo: "numero" }, "2,5"), { valor: 2.5 });
  assert.ok(lerValorCampo({ tipo: "numero" }, "abc").erro);
  assert.deepEqual(lerValorCampo({ tipo: "data" }, "2026-02-28"), { valor: "2026-02-28" });
  assert.ok(lerValorCampo({ tipo: "data" }, "2026-02-30").erro);
  assert.deepEqual(lerValorCampo({ tipo: "escolha", opcoes: ["T1", "T2"] }, "T2"), { valor: "T2" });
  assert.ok(lerValorCampo({ tipo: "escolha", opcoes: ["T1", "T2"] }, "T9").erro);
  assert.deepEqual(lerValorCampo({ tipo: "sim_nao" }, "sim"), { valor: true });
  assert.deepEqual(lerValorCampo({ tipo: "sim_nao" }, "nao"), { valor: false });
  assert.ok(lerValorCampo({ tipo: "sim_nao" }, "talvez").erro);
});

test("lerValorCampo: vazio só falha se for obrigatório", () => {
  assert.deepEqual(lerValorCampo({ tipo: "texto" }, "  "), { valor: undefined });
  assert.deepEqual(lerValorCampo({ tipo: "sim_nao" }, ""), { valor: undefined });
  assert.match(lerValorCampo({ tipo: "texto", obrigatorio: true }, "").erro, /Preenche/);
  assert.match(lerValorCampo({ tipo: "sim_nao", obrigatorio: true }, undefined).erro, /Preenche/);
});

test("validarValores: só guarda os preenchidos e junta os erros por campo", () => {
  const defs = [
    { id: A, tipo: "texto" },
    { id: B, tipo: "numero", obrigatorio: true },
    { id: C, tipo: "escolha", opcoes: ["x", "y"] },
  ];
  const form = { [nomeInput(A)]: "olá", [nomeInput(B)]: "", [nomeInput(C)]: "y" };
  const r = validarValores(defs, (n) => form[n]);
  assert.deepEqual(r.valores, { [A]: "olá", [C]: "y" });
  assert.deepEqual(Object.keys(r.erros), [B]);
});

test("juntarValores: os campos escondidos guardam o valor; os vazios saem", () => {
  const visiveis = [{ id: A }, { id: B }];
  const antigos = { [A]: "velho", [B]: 3, [C]: "de um campo apagado" };
  assert.deepEqual(juntarValores(antigos, { [A]: "novo" }, visiveis), { [A]: "novo", [C]: "de um campo apagado" });
  assert.deepEqual(juntarValores(null, { [B]: 1 }, visiveis), { [B]: 1 });
});

test("textoValor e valorParaInput", () => {
  assert.equal(textoValor({ tipo: "sim_nao" }, true), "Sim");
  assert.equal(textoValor({ tipo: "sim_nao" }, false), "Não");
  assert.equal(textoValor({ tipo: "numero" }, 2.5), "2,5");
  assert.equal(textoValor({ tipo: "data" }, "2026-03-09"), "2026-03-09");
  assert.equal(textoValor({ tipo: "data" }, "2026-03-09", { paraLer: true }), "09/03/2026");
  assert.equal(textoValor({ tipo: "texto" }, undefined), "");
  assert.equal(valorParaInput({ tipo: "sim_nao" }, false), "nao");
  assert.equal(valorParaInput({ tipo: "numero" }, 1.5), "1,5");
  // ida e volta
  const campo = { tipo: "numero" };
  assert.deepEqual(lerValorCampo(campo, valorParaInput(campo, 1234.75)), { valor: 1234.75 });
});

// ---------- filtro da lista ----------
test("lerFiltroCampos / textoFiltroCampos: ida e volta, ignora lixo", () => {
  const f = lerFiltroCampos(`${B}:Porto|lixo|${A.toUpperCase()}: Lisboa |${A}:outra|x:y|${C}:`);
  assert.deepEqual(f, { [B]: "Porto", [A]: "Lisboa" });
  assert.equal(textoFiltroCampos(f), `${A}:Lisboa|${B}:Porto`);
  assert.deepEqual(lerFiltroCampos(textoFiltroCampos(f)), f);
  assert.deepEqual(lerFiltroCampos(""), {});
});

test("filtroParaRpc: só campos de escolha e opções que existem", () => {
  const defs = [
    { id: A, tipo: "escolha", opcoes: ["Lisboa", "Porto"] },
    { id: B, tipo: "texto" },
  ];
  assert.deepEqual(filtroParaRpc(defs, { [A]: "Porto", [B]: "x", [C]: "y" }), { [A]: "Porto" });
  assert.equal(filtroParaRpc(defs, { [A]: "Faro" }), null);
  assert.equal(filtroParaRpc(defs, {}), null);
});

test("filtros da lista: cp vai e volta pelo URL, conta como filtro e chega a p_campos", async () => {
  const { lerFiltros, paramsDeFiltros, contarFiltrosExtra, argumentosRpc } = await import("../lib/filtrosLeads.js");
  const f = lerFiltros({ cp: `${A}:Porto` });
  assert.equal(f.cp, `${A}:Porto`);
  assert.deepEqual(lerFiltros(paramsDeFiltros(f)), f);
  assert.equal(contarFiltrosExtra(f), 1);
  const defs = [{ id: A, tipo: "escolha", opcoes: ["Lisboa", "Porto"] }];
  assert.deepEqual(argumentosRpc(f, "", { definicoes: defs }).p_campos, { [A]: "Porto" });
  assert.equal(argumentosRpc(lerFiltros({}), "", { definicoes: defs }).p_campos, null);
  assert.equal("p_campos" in argumentosRpc(f, ""), false);
});

test("lerValorCampo: uma opção que saiu da lista continua aceite se já era a do lead", () => {
  const campo = { tipo: "escolha", opcoes: ["T1", "T2"] };
  assert.deepEqual(lerValorCampo(campo, "T0", "T0"), { valor: "T0" });
  assert.ok(lerValorCampo(campo, "T0", "T1").erro);
});

test("valores e opções com o tipo errado são ignorados (nunca [object Object])", () => {
  for (const tipo of ["texto", "numero", "data", "escolha", "sim_nao"]) {
    for (const lixo of [{ a: 1 }, [1, 2], { toString: null }]) {
      assert.equal(textoValor({ tipo }, lixo), "", `${tipo} textoValor`);
      assert.equal(valorParaInput({ tipo }, lixo), "", `${tipo} valorParaInput`);
    }
  }
  assert.equal(textoValor({ tipo: "texto" }, 12), "");
  assert.equal(textoValor({ tipo: "numero" }, "12"), "");
  assert.equal(textoValor({ tipo: "numero" }, Number.NaN), "");
  assert.equal(textoValor({ tipo: "data" }, "ontem"), "");
  assert.equal(textoValor({ tipo: "sim_nao" }, "sim"), "");
  assert.equal(valorParaInput({ tipo: "data" }, 20260101), "");
  assert.equal(textoValor({ tipo: "desconhecido" }, "x"), "");
  assert.deepEqual(opcoesDe({ opcoes: ["a", { x: 1 }, 3, "", " ", "b", null] }), ["a", "b"]);
  assert.deepEqual(opcoesDe({ opcoes: "a,b" }), []);
  assert.deepEqual(opcoesDe(null), []);
  assert.deepEqual(limparDefinicao({ id: "x", opcoes: [{}, "T1"] }), { id: "x", opcoes: ["T1"] });
  // uma opção estragada não serve de filtro nem de valor
  assert.equal(filtroParaRpc([{ id: A, tipo: "escolha", opcoes: [{}, "Porto"] }], { [A]: "[object Object]" }), null);
  assert.ok(lerValorCampo({ tipo: "escolha", opcoes: [{}] }, "[object Object]").erro);
});
