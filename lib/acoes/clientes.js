"use server";
// Server Actions dos clientes: criar, editar e apagar.
// Usam o cliente Supabase NORMAL (com a sessão do utilizador), por isso o RLS
// aplica-se: mesmo que alguém manipule o formulário, a base de dados só deixa
// mexer em clientes da sua empresa (e, se for comercial, só nos seus).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { eEmail, eTelefone, eUuid } from "@/lib/validacao";
import { lerEuros } from "@/lib/dinheiro";
import { procurarDuplicado } from "@/lib/procurarDuplicado";
import { ESTADOS } from "@/lib/estados";
import { validarMotivo } from "@/lib/motivosPerda";
import { juntarValores, nomeInput, validarValores } from "@/lib/camposLeads";
import { lerCamposLeads } from "@/lib/lerCamposLeads";


function campo(formData, nome) {
  return String(formData.get(nome) ?? "").trim();
}

// "assinatura" do contacto que já foi avisado como duplicado: se a pessoa carregar em
// "Guardar mesmo assim" sem mudar o email nem o telefone, não voltamos a avisar.
const assinaturaContacto = (email, telefone) => `${email}|${telefone}`;

// ---------- criar ou editar (se vier um id, é edição) ----------
export async function guardarCliente(estadoAnterior, formData) {
  const { supabase, perfil, eAdmin } = await obterSessao();

  const id = campo(formData, "id");
  const valores = {
    nome: campo(formData, "nome"),
    email: campo(formData, "email").toLowerCase(),
    telefone: campo(formData, "telefone"),
    estado: campo(formData, "estado"),
    valor_previsto: campo(formData, "valor_previsto"), // "1200,50", "12.000" ou "12 000 €" (lib/dinheiro.js)
    responsavel_id: campo(formData, "responsavel_id"),
  };

  // validação no servidor
  const erros = {};
  if (valores.nome.length < 1 || valores.nome.length > 150) erros.nome = "Escreve o nome do lead.";
  if (valores.email && !eEmail(valores.email)) erros.email = "Email inválido.";
  // o telefone é obrigatório (também ao editar um cliente antigo que ainda não o tenha)
  if (!valores.telefone) erros.telefone = "Escreve o telefone do lead.";
  else if (!eTelefone(valores.telefone)) erros.telefone = "Telefone inválido.";
  if (!ESTADOS.some((e) => e.chave === valores.estado)) erros.estado = "Escolhe um estado.";
  const valor = valores.valor_previsto === "" ? null : lerEuros(valores.valor_previsto);
  // até 9 999 999 999,99 € (o máximo da coluna na base de dados)
  if (valor !== null && (Number.isNaN(valor) || valor < 0 || valor >= 1e10)) {
    erros.valor_previsto = "Escreve um valor positivo (ex.: 1500 ou 12 000).";
  }

  // passar a Perdido pede sempre o motivo (migração 49); um lead que já estava perdido guarda o que tinha
  let motivo = null;
  if (valores.estado === "perdido" && !erros.estado) {
    const pedido = campo(formData, "motivo_perda");
    let jaPerdido = false;
    if (!pedido && id && eUuid(id)) {
      const { data: antes } = await supabase.from("clientes").select("estado").eq("id", id).maybeSingle();
      jaPerdido = antes?.estado === "perdido";
    }
    if (!jaPerdido) {
      motivo = validarMotivo(pedido, campo(formData, "motivo_perda_texto"));
      if (motivo.erro) erros.estado = motivo.erro;
    }
  }

  // campos próprios da empresa (migração 51). Na edição, os valores que o lead já tinha
  // contam: os dos campos apagados (escondidos) guardam-se, e uma opção que saiu da lista é aceite.
  const definicoes = await lerCamposLeads(supabase);
  let camposAntes = {};
  if (definicoes.length && id && eUuid(id)) {
    const { data: antes } = await supabase.from("clientes").select("campos").eq("id", id).maybeSingle();
    camposAntes = antes?.campos ?? {};
  }
  const camposLidos = validarValores(definicoes, (nome) => formData.get(nome) ?? "", camposAntes);
  // o que a pessoa escreveu, para voltar a aparecer no formulário se houver um erro
  valores.camposTexto = Object.fromEntries(definicoes.map((c) => [c.id, campo(formData, nomeInput(c.id))]));
  if (Object.keys(camposLidos.erros).length > 0) erros.campos = camposLidos.erros;

  if (Object.keys(erros).length > 0) return { erros, valores };
  // id (edição) e responsável vêm de campos escondidos/listas: confirmar que são ids a sério
  if ((id && !eUuid(id)) || (valores.responsavel_id && !eUuid(valores.responsavel_id))) {
    return { mensagem: "Não foi possível guardar. Recarrega a página e tenta outra vez.", valores };
  }

  const dados = {
    nome: valores.nome,
    email: valores.email || null,
    telefone: valores.telefone || null,
    estado: valores.estado,
    valor_previsto: valor,
    // o admin escolhe o responsável; o comercial fica sempre responsável pelos seus
    responsavel_id: eAdmin ? valores.responsavel_id || null : perfil.id,
    // só quando a pessoa escolheu um motivo agora; a base de dados apaga-o se o lead sair de Perdido
    ...(motivo && !motivo.erro ? { motivo_perda: motivo.motivo, motivo_perda_texto: motivo.texto } : {}),
    // sem campos próprios definidos, a coluna fica como estava
    ...(definicoes.length ? { campos: juntarValores(camposAntes, camposLidos.valores, definicoes) } : {}),
  };

  // Aviso de lead duplicado: não bloqueia, só pede confirmação uma vez.
  const jaAvisado = campo(formData, "confirmar_duplicado") === assinaturaContacto(dados.email ?? "", dados.telefone ?? "");
  if (!jaAvisado) {
    const duplicado = await procurarDuplicado(supabase, dados, id);
    if (duplicado) {
      return {
        duplicado: { ...duplicado, assinatura: assinaturaContacto(dados.email ?? "", dados.telefone ?? "") },
        valores,
      };
    }
  }

  if (id) {
    // .select() devolve as linhas alteradas: se vier vazio, o RLS não deixou.
    // Se a fase mudou, a base de dados regista-o sozinha no histórico (migração 21).
    const { data, error } = await supabase.from("clientes").update(dados).eq("id", id).select("id");
    if (error || data.length === 0) {
      return { mensagem: "Não foi possível guardar. Confirma que tens acesso a este lead.", valores };
    }
  } else {
    const { error } = await supabase
      .from("clientes")
      .insert({ ...dados, empresa_id: perfil.empresa_id, origem: "manual" });
    if (error) return { mensagem: "Não foi possível adicionar o lead. Tenta outra vez.", valores };
  }

  // atualiza a lista e volta para ela com uma mensagem de confirmação
  revalidatePath("/painel/clientes");
  redirect(`/painel/clientes?aviso=${id ? "guardado" : "adicionado"}`);
}

// ---------- apagar ----------
export async function apagarCliente(formData) {
  const { supabase } = await obterSessao();
  const id = campo(formData, "id");
  if (!eUuid(id)) return;

  // ficheiros dos Documentos deste lead: as linhas desaparecem sozinhas com o lead (cascade),
  // mas os ficheiros no Storage não, por isso guardam-se os caminhos antes de apagar
  const { data: documentos } = await supabase.from("documentos").select("caminho").eq("cliente_id", id).limit(10000);

  // o RLS só deixa apagar clientes a que o utilizador tem acesso; .select() diz se apagou mesmo
  const { data: apagados } = await supabase.from("clientes").delete().eq("id", id).select("id");

  if (apagados?.length && documentos?.length) {
    const { error } = await criarClienteAdmin()
      .storage.from("documentos")
      .remove(documentos.map((d) => d.caminho));
    if (error) console.error("Apagar lead: os ficheiros dos documentos ficaram no Storage", error);
  }

  revalidatePath("/painel/clientes");
  redirect("/painel/clientes?aviso=apagado");
}

// ---------- mudar só o estado (usado nos botões do pipeline) ----------
export async function mudarEstado(formData) {
  const { supabase } = await obterSessao();
  const id = campo(formData, "id");
  const estado = campo(formData, "estado");

  // só aceita um dos 4 estados conhecidos (nunca confiar no que vem do browser).
  // Perdido não passa por aqui: pede o motivo e vai por marcarPerdidos.
  if (!eUuid(id) || !ESTADOS.some((e) => e.chave === estado) || estado === "perdido") return;

  // o RLS garante que só se muda o estado de clientes a que a pessoa tem acesso.
  // .neq("estado", estado) = só muda se for diferente.
  // Se mudou mesmo, a base de dados regista-o no histórico (migração 21).
  await supabase.from("clientes").update({ estado }).eq("id", id).neq("estado", estado);

  // o estado aparece no pipeline, na lista de clientes, na ficha e nos números do painel
  revalidatePath("/painel/pipeline");
  revalidatePath("/painel/clientes");
  revalidatePath(`/painel/clientes/${id}`);
  revalidatePath("/painel");
}

// ---------- marcar um ou vários leads como perdidos, com o motivo ----------
// Usada pela janela do motivo (components/clientes/JanelaMotivoPerda.js) no pipeline,
// nos botões de fase e na ficha, e pelas ações em massa da lista de leads.
//  - ids: lista de ids de leads (até MAX_PERDIDOS de cada vez)
//  - motivo: chave de MOTIVOS_PERDA (lib/motivosPerda.js); texto: só para «Outro», opcional
// Devolve { ok: true, alterados } (quantos mudaram mesmo) ou { erro }.
// O RLS garante que só muda leads a que a pessoa tem acesso (o comercial, só os seus);
// os que já estavam perdidos ficam como estavam. A base de dados regista no histórico
// "Passou para Perdido: <motivo>" (migração 49).
const MAX_PERDIDOS = 500;

export async function marcarPerdidos(ids, motivo, texto = "") {
  const lista = [...new Set(Array.isArray(ids) ? ids.map((i) => String(i)) : [])];
  if (lista.length === 0 || lista.length > MAX_PERDIDOS || !lista.every(eUuid)) {
    return { erro: "Não foi possível marcar como perdido. Recarrega a página e tenta outra vez." };
  }
  const escolha = validarMotivo(motivo, texto);
  if (escolha.erro) return { erro: escolha.erro };

  const { supabase } = await obterSessao();
  const { data, error } = await supabase
    .from("clientes")
    .update({ estado: "perdido", motivo_perda: escolha.motivo, motivo_perda_texto: escolha.texto })
    .in("id", lista)
    .not("responsavel_id", "is", null) // os da Entrada (sem responsável) ficam de fora
    .neq("estado", "perdido")
    .select("id");
  if (error) return { erro: "Não foi possível marcar como perdido. Tenta outra vez." };

  // nada mudou: se for por estarem na Entrada, diz-se (a ficha de um lead da Entrada também
  // mostra os botões de fase; sem isto, carregar em Perdido não faria nada nem diria nada)
  if (!data?.length) {
    const { data: naEntrada } = await supabase
      .from("clientes")
      .select("id")
      .in("id", lista)
      .is("responsavel_id", null)
      .limit(1);
    if (naEntrada?.length) {
      return { erro: lista.length === 1 ? "Este lead ainda está na Entrada: atribui-o primeiro." : "Estes leads ainda estão na Entrada: atribui-os primeiro." };
    }
  }

  revalidatePath("/painel/pipeline");
  revalidatePath("/painel/clientes");
  for (const { id } of data ?? []) revalidatePath(`/painel/clientes/${id}`);
  revalidatePath("/painel");
  revalidatePath("/painel/relatorios");
  return { ok: true, alterados: data?.length ?? 0 };
}
