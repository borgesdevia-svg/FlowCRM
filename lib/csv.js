// CSV para abrir bem no Excel português: UTF-8 com BOM, colunas separadas por ";"
// e linhas por "\r\n". Funções puras, testadas com npm test.

// Telefone internacional: "+" seguido só de algarismos e espaços (ex.: "+351 912 345 678").
// Não tem nada que o Excel possa executar, por isso não leva o apóstrofo.
const TELEFONE_INTERNACIONAL = /^\+[\d ]+$/;

// Prepara um valor para uma célula do CSV.
// tipo "telefone": aceita o "+" no início de um número; tudo o resto continua protegido.
export function celulaCsv(valor, tipo) {
  let texto = valor === null || valor === undefined ? "" : String(valor);
  const telefoneLimpo = tipo === "telefone" && TELEFONE_INTERNACIONAL.test(texto);

  // Segurança ("CSV injection"): no Excel, uma célula que começa por = + - @ é uma FÓRMULA.
  // Como os nomes podem vir do formulário público (qualquer pessoa escreve lá),
  // pomos um apóstrofo antes, para o Excel mostrar o texto em vez de o executar.
  if (!telefoneLimpo && /^[=+\-@\t\r]/.test(texto)) texto = "'" + texto;

  // aspas, ponto e vírgula ou mudanças de linha obrigam a pôr o texto entre aspas
  // (e as aspas de dentro escrevem-se a dobrar)
  if (/[";\n\r]/.test(texto)) texto = `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

// Ficheiro inteiro: títulos + linhas (listas de valores).
// tipos: opcional, o tipo de cada coluna (ex.: [null, null, "telefone"]); os títulos não usam tipo.
// "﻿" (BOM) no início diz ao Excel que o ficheiro é UTF-8: assim os acentos aparecem bem.
export function gerarCsv(titulos, linhas, tipos = []) {
  const texto = [
    titulos.map((t) => celulaCsv(t)).join(";"),
    ...linhas.map((linha) => linha.map((v, i) => celulaCsv(v, tipos[i])).join(";")),
  ];
  return "﻿" + texto.join("\r\n");
}

// Instante guardado em UTC -> o dia em Portugal, "AAAA-MM-DD" ("en-CA" escreve assim).
// Ex.: "2026-12-07T23:30:00Z" é 7 de dezembro em Lisboa; "2026-07-31T23:30:00Z" já é 1 de agosto (hora de verão).
export function dataLisboaCsv(instante) {
  if (!instante) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date(instante));
}

// 1200.5 -> "1200,5" (vírgula decimal, como o Excel português espera); null -> ""
export function numeroCsv(valor) {
  if (valor === null || valor === undefined || valor === "") return "";
  return String(valor).replace(".", ",");
}
