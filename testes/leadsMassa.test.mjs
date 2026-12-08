// Testes da lista de leads: CSV (lib/csv.js), filtros no URL (lib/filtrosLeads.js)
// e etiquetas (lib/etiquetas.js). Correr com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { celulaCsv, dataLisboaCsv, gerarCsv, numeroCsv } from "../lib/csv.js";
import {
  lerFiltros,
  lerIds,
  eData,
  paramsDeFiltros,
  linkFiltros,
  contarFiltrosExtra,
  temFiltros,
  argumentosRpc,
  filtrosParaGuardar,
  limparNomeVista,
  MAX_IDS_MASSA,
} from "../lib/filtrosLeads.js";
import { corEtiqueta, eCorEtiqueta, limparNomeEtiqueta, CORES_ETIQUETAS } from "../lib/etiquetas.js";

const A = "3f2a9c1e-8b7d-4e6f-9a1b-2c3d4e5f6a7b";
const B = "11111111-2222-4333-8444-555555555555";

// ---------- CSV ----------
test("celulaCsv: texto normal fica igual, vazio fica vazio", () => {
  assert.equal(celulaCsv("Ana Silva"), "Ana Silva");
  assert.equal(celulaCsv(null), "");
  assert.equal(celulaCsv(undefined), "");
  assert.equal(celulaCsv(12), "12");
});

test("celulaCsv: ; aspas e mudanças de linha vão entre aspas", () => {
  assert.equal(celulaCsv("Silva; Lda"), '"Silva; Lda"');
  assert.equal(celulaCsv('O "Zé"'), '"O ""Zé"""');
  assert.equal(celulaCsv("linha1\nlinha2"), '"linha1\nlinha2"');
});

test("celulaCsv: fórmulas do Excel não executam (CSV injection)", () => {
  assert.equal(celulaCsv("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(celulaCsv("+351 912"), "'+351 912"); // fora da coluna do telefone, protege
  assert.equal(celulaCsv("-5"), "'-5");
  assert.equal(celulaCsv("@x"), "'@x");
  assert.equal(celulaCsv('=HYPERLINK("x";"y")'), `"'=HYPERLINK(""x"";""y"")"`);
});

test("celulaCsv: na coluna do telefone, o + de um número fica sem apóstrofo", () => {
  assert.equal(celulaCsv("+351 912 345 678", "telefone"), "+351 912 345 678");
  assert.equal(celulaCsv("+351912345678", "telefone"), "+351912345678");
  assert.equal(celulaCsv("912 345 678", "telefone"), "912 345 678");
  // tudo o resto continua protegido, mesmo nesta coluna
  assert.equal(celulaCsv("+1+cmd|' /C calc'!A0", "telefone"), "'+1+cmd|' /C calc'!A0");
  assert.equal(celulaCsv("+", "telefone"), "'+");
  assert.equal(celulaCsv("=1+1", "telefone"), "'=1+1");
  assert.equal(celulaCsv("-5", "telefone"), "'-5");
});

test("gerarCsv: a coluna do telefone mantém o + e as outras continuam protegidas", () => {
  const csv = gerarCsv(["Nome", "Telefone"], [["+Ana", "+351 912"]], [null, "telefone"]);
  assert.equal(csv, "﻿Nome;Telefone\r\n'+Ana;+351 912");
});

test("gerarCsv: BOM, separador ; e linhas \\r\\n", () => {
  const csv = gerarCsv(["Nome", "Etiquetas"], [["Ana", "VIP, Quente"], ["Rui", ""]]);
  assert.ok(csv.startsWith("﻿"));
  assert.equal(csv, "﻿Nome;Etiquetas\r\nAna;VIP, Quente\r\nRui;");
});

test("dataLisboaCsv: o dia em Portugal, não em UTC", () => {
  assert.equal(dataLisboaCsv("2026-12-07T23:30:00Z"), "2026-12-07"); // inverno: UTC+0
  assert.equal(dataLisboaCsv("2026-07-31T23:30:00Z"), "2026-08-01"); // verão: UTC+1
  assert.equal(dataLisboaCsv("2026-07-31T22:59:00+00:00"), "2026-07-31");
  assert.equal(dataLisboaCsv(null), "");
});

test("numeroCsv: vírgula decimal", () => {
  assert.equal(numeroCsv(1200.5), "1200,5");
  assert.equal(numeroCsv("300"), "300");
  assert.equal(numeroCsv(null), "");
});

// ---------- ids ----------
test("lerIds: só UUIDs, sem repetidos, com limite", () => {
  assert.deepEqual(lerIds(`${A}, ${A.toUpperCase()},lixo,,${B}`), [A, B]);
  assert.deepEqual(lerIds([A, "' or 1=1", B]), [A, B]);
  assert.deepEqual(lerIds(null), []);
  assert.deepEqual(lerIds(123), []);
  const muitos = Array.from({ length: 600 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  assert.equal(lerIds(muitos).length, MAX_IDS_MASSA);
  assert.equal(lerIds(muitos, 3).length, 3);
});

test("eData: só datas reais AAAA-MM-DD", () => {
  assert.equal(eData("2026-02-28"), true);
  assert.equal(eData("2024-02-29"), true);
  assert.equal(eData("2026-02-30"), false);
  assert.equal(eData("2026-2-3"), false);
  assert.equal(eData("ontem"), false);
  assert.equal(eData(undefined), false);
});

// ---------- filtros ----------
test("lerFiltros: aceita os valores válidos (objeto ou URLSearchParams)", () => {
  const esperado = {
    q: "ana",
    estado: "novo",
    resp: A,
    et: [A, B],
    origem: "formulario",
    desde: "2026-01-01",
    ate: "2026-01-31",
    ordem: "valor",
    cp: "",
  };
  const obj = { q: " ana ", estado: "novo", resp: A, et: `${A},${B}`, origem: "formulario", desde: "2026-01-01", ate: "2026-01-31", ordem: "valor" };
  assert.deepEqual(lerFiltros(obj), esperado);
  assert.deepEqual(lerFiltros(new URLSearchParams(obj)), esperado);
});

test("lerFiltros: ignora lixo sem dar erro", () => {
  const f = lerFiltros({ estado: "xpto", resp: "1", et: "a,b", origem: "site", desde: "2026-13-01", ordem: "recentes" });
  assert.deepEqual(f, { q: "", estado: "", resp: "", et: [], origem: "", desde: "", ate: "", ordem: "", cp: "" });
  assert.deepEqual(lerFiltros(undefined).et, []);
});

test("lerFiltros: o comercial não filtra por responsável", () => {
  assert.equal(lerFiltros({ resp: A }, { eAdmin: false }).resp, "");
  assert.equal(lerFiltros({ resp: A }, { eAdmin: true }).resp, A);
});

test("lerFiltros: datas trocadas endireitam-se; pesquisa cortada a 80", () => {
  const f = lerFiltros({ desde: "2026-03-10", ate: "2026-03-01", q: "x".repeat(200) });
  assert.equal(f.desde, "2026-03-01");
  assert.equal(f.ate, "2026-03-10");
  assert.equal(f.q.length, 80);
});

test("paramsDeFiltros / linkFiltros: só o que tem valor, ida e volta", () => {
  const f = lerFiltros({ estado: "ativo", et: `${A},${B}`, ordem: "nome" });
  assert.equal(linkFiltros("/painel/clientes", f), `/painel/clientes?estado=ativo&et=${A}%2C${B}&ordem=nome`);
  assert.deepEqual(lerFiltros(paramsDeFiltros(f)), f);
  assert.equal(linkFiltros("/x", lerFiltros({})), "/x");
  assert.equal(linkFiltros("/x", lerFiltros({}), { pagina: 2, vazio: "" }), "/x?pagina=2");
});

test("contarFiltrosExtra e temFiltros", () => {
  assert.equal(contarFiltrosExtra(lerFiltros({})), 0);
  assert.equal(contarFiltrosExtra(lerFiltros({ resp: A, et: A, origem: "manual", desde: "2026-01-01", ate: "2026-02-01" })), 4);
  assert.equal(temFiltros(lerFiltros({})), false);
  assert.equal(temFiltros(lerFiltros({ q: "ana" })), true);
  assert.equal(temFiltros(lerFiltros({ ordem: "valor" })), false); // a ordem não filtra
});

test("argumentosRpc: nulls onde não há filtro", () => {
  const f = lerFiltros({ estado: "novo", et: A });
  assert.deepEqual(argumentosRpc(f, "ana"), {
    termo: "ana",
    p_responsavel: null,
    p_etiquetas: [A],
    p_origem: null,
    p_desde: null,
    p_ate: null,
    p_estado: "novo",
  });
  assert.equal("p_estado" in argumentosRpc(f, "", { comEstado: false }), false);
});

test("filtrosParaGuardar e limparNomeVista", () => {
  assert.deepEqual(filtrosParaGuardar(lerFiltros({ estado: "novo", origem: "manual" })), { estado: "novo", origem: "manual" });
  assert.equal(limparNomeVista("  Quentes   de  março "), "Quentes de março");
  assert.equal(limparNomeVista("   "), null);
  assert.equal(limparNomeVista("x".repeat(41)), null);
});

// ---------- etiquetas ----------
test("etiquetas: cores da paleta e nomes", () => {
  assert.equal(CORES_ETIQUETAS.length, 8);
  assert.equal(eCorEtiqueta("verde"), true);
  assert.equal(eCorEtiqueta("#fff"), false);
  assert.equal(corEtiqueta("xpto"), corEtiqueta("cinza"));
  assert.equal(limparNomeEtiqueta("  Cliente   VIP "), "Cliente VIP");
  assert.equal(limparNomeEtiqueta(""), null);
  assert.equal(limparNomeEtiqueta("a\u0000b"), "ab");
  assert.equal(limparNomeEtiqueta("x".repeat(31)), null);
});
