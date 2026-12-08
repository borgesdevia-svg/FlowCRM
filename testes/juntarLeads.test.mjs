// Testes de juntar leads repetidos (lib/juntarLeads.js). Correr com: npm test
// A função da base de dados (juntar_leads, migração 51) segue as mesmas regras.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CAMPOS_JUNTAR,
  escolhasPadrao,
  limparEscolhas,
  valoresFinais,
  juntarEtiquetas,
  juntarRespostas,
  juntarCampos,
  mesmoValor,
} from "../lib/juntarLeads.js";

const fica = {
  nome: "Marta Silva",
  email: "",
  telefone: "912345678",
  cidade: null,
  valor_previsto: 100,
  estado: "novo",
  motivo_perda: null,
  motivo_perda_texto: null,
  responsavel_id: "r1",
  origem: "manual",
  canal: null,
};
const sai = {
  nome: "Marta S.",
  email: "marta@exemplo.pt",
  telefone: "+351 912 345 678",
  cidade: "Porto",
  valor_previsto: 500,
  estado: "perdido",
  motivo_perda: "outro",
  motivo_perda_texto: "mudou-se",
  responsavel_id: "r2",
  origem: "formulario",
  canal: "instagram",
};

test("escolhasPadrao: fica o do lead que fica, a não ser que esteja vazio", () => {
  const e = escolhasPadrao(fica, sai);
  assert.equal(e.nome, "fica");
  assert.equal(e.email, "sai"); // "" conta como vazio
  assert.equal(e.cidade, "sai");
  assert.equal(e.valor_previsto, "fica");
  assert.equal(e.estado, "fica");
  assert.deepEqual(Object.keys(e), CAMPOS_JUNTAR.map((c) => c.chave));
  // os dois vazios: fica
  assert.equal(escolhasPadrao({ cidade: null }, { cidade: "" }).cidade, "fica");
});

test("limparEscolhas: só chaves conhecidas e só fica/sai", () => {
  const e = limparEscolhas({ nome: "sai", email: "outro", empresa_id: "sai", estado: "sai" });
  assert.equal(e.nome, "sai");
  assert.equal(e.email, "fica");
  assert.equal(e.estado, "sai");
  assert.equal("empresa_id" in e, false);
  assert.equal(limparEscolhas(null).nome, "fica");
  assert.equal(limparEscolhas("sai").nome, "fica");
});

test("valoresFinais: que valor fica, campo a campo", () => {
  const f = valoresFinais(fica, sai, { nome: "fica", email: "sai", valor_previsto: "sai" });
  assert.equal(f.nome, "Marta Silva");
  assert.equal(f.email, "marta@exemplo.pt");
  assert.equal(f.valor_previsto, 500);
  assert.equal(f.telefone, "912345678");
  assert.equal(f.estado, "novo");
  assert.equal(f.motivo_perda, null);
});

test("valoresFinais: a fase leva o motivo de perda e a origem leva o canal", () => {
  const f = valoresFinais(fica, sai, { estado: "sai", origem: "sai" });
  assert.equal(f.estado, "perdido");
  assert.equal(f.motivo_perda, "outro");
  assert.equal(f.motivo_perda_texto, "mudou-se");
  assert.equal(f.origem, "formulario");
  assert.equal(f.canal, "instagram");
});

test("juntarEtiquetas: as dos dois, sem repetir", () => {
  assert.deepEqual(juntarEtiquetas(["a", "b"], ["b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(juntarEtiquetas([], ["c", "c"]), ["c"]);
  assert.deepEqual(juntarEtiquetas(undefined, null), []);
});

test("juntarRespostas: juntas, as do que fica primeiro, sem repetir", () => {
  const r = juntarRespostas(
    [
      { pergunta: "Orçamento", resposta: "1000" },
      { pergunta: "Prazo", resposta: "Já" },
    ],
    [
      { pergunta: "Prazo", resposta: "Já" },
      { pergunta: "Orçamento", resposta: "2000" },
    ],
  );
  assert.deepEqual(r, [
    { pergunta: "Orçamento", resposta: "1000" },
    { pergunta: "Prazo", resposta: "Já" },
    { pergunta: "Orçamento", resposta: "2000" },
  ]);
  assert.deepEqual(juntarRespostas(null, [{ pergunta: "P", resposta: "R" }]), [{ pergunta: "P", resposta: "R" }]);
  assert.equal(juntarRespostas(null, undefined), null);
  assert.equal(juntarRespostas([], []), null);
});

test("juntarCampos: os do lead que fica ganham; os que faltam vêm do outro", () => {
  assert.deepEqual(juntarCampos({ a: 1, b: 2 }, { b: 9, c: 3 }), { a: 1, b: 2, c: 3 });
  assert.deepEqual(juntarCampos(null, { c: 3 }), { c: 3 });
  assert.deepEqual(juntarCampos([], null), {});
});

test("mesmoValor: compara os valores guardados, a origem com o canal e a fase com o motivo", () => {
  assert.equal(mesmoValor({ origem: "formulario", canal: "instagram" }, { origem: "formulario", canal: null }, "origem"), false);
  assert.equal(mesmoValor({ origem: "formulario", canal: "x" }, { origem: "formulario", canal: "x" }, "origem"), true);
  assert.equal(mesmoValor({ estado: "perdido", motivo_perda: "preco" }, { estado: "perdido", motivo_perda: "outro" }, "estado"), false);
  assert.equal(mesmoValor({ cidade: "" }, { cidade: null }, "cidade"), true);
  assert.equal(mesmoValor({ valor_previsto: 100 }, { valor_previsto: "100" }, "valor_previsto"), true);
  assert.equal(mesmoValor({ nome: "Ana" }, { nome: "Ana " }, "nome"), false);
});
