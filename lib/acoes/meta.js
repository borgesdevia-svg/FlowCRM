"use server";
// Server Actions do cartão «Anúncios do Facebook e Instagram» (Configurações, migração 55).
// Só admin/dono. Os tokens das páginas ficam cifrados (AES-256-GCM, lib/email/cifra.js) e
// nunca voltam ao browser. Usa a chave secreta (as tabelas da Meta não aceitam escritas pelo
// browser), por isso confirma SEMPRE primeiro que quem pede é admin e filtra pela empresa dele.

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { cifrar, decifrar } from "@/lib/email/cifra";
import { eUuid } from "@/lib/validacao";
import { metaConfigurada, textoErroGraph } from "@/lib/meta";
import { dependenciasMeta, tokenDaLigacao } from "@/lib/metaServidor";

async function adminComMeta() {
  const sessao = await obterSessao();
  if (!sessao.eAdmin) return { erro: "Só os administradores podem ligar páginas do Facebook." };
  if (!metaConfigurada()) return { erro: "A ligação aos anúncios da Meta não está disponível." };
  return { sessao, ...dependenciasMeta() };
}

// ---------- ligar as páginas escolhidas ----------
export async function ligarPaginas(ids) {
  const c = await adminComMeta();
  if (c.erro) return c;
  const { sessao, admin, graph } = c;
  const perfil = sessao.perfil;

  const escolhidas = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((id) => /^[0-9]{1,30}$/.test(id)).slice(0, 25);
  if (!escolhidas.length) return { erro: "Escolhe pelo menos uma página." };

  const token = await tokenDaLigacao(admin, perfil);
  if (!token) return { erro: "Passou demasiado tempo. Carrega outra vez em «Ligar página do Facebook»." };

  let paginas;
  try {
    paginas = await graph.listarPaginas(token);
  } catch (e) {
    return { erro: `A Meta não deixou ver as páginas: ${textoErroGraph(e)}` };
  }

  const falhas = [];
  let ligadas = 0;
  for (const id of escolhidas) {
    const pagina = paginas.find((p) => p.id === id);
    if (!pagina) {
      falhas.push(`Não tens acesso à página ${id}.`);
      continue;
    }
    const { data: existente } = await admin.from("meta_paginas").select("empresa_id").eq("page_id", id).maybeSingle();
    if (existente && existente.empresa_id !== perfil.empresa_id) {
      falhas.push(`«${pagina.nome}» já está ligada a outra conta do FlowCRM.`);
      continue;
    }
    try {
      await graph.subscrever(id, pagina.token);
    } catch (e) {
      falhas.push(`«${pagina.nome}»: ${textoErroGraph(e)}`);
      continue;
    }
    const dados = { nome: pagina.nome, token_cifrado: cifrar(pagina.token), ligada_por: perfil.id, ligada_em: new Date().toISOString(), erro: null, erro_em: null };
    const { error } = existente
      ? await admin.from("meta_paginas").update(dados).eq("page_id", id).eq("empresa_id", perfil.empresa_id)
      : await admin.from("meta_paginas").insert({ ...dados, empresa_id: perfil.empresa_id, page_id: id });
    if (error) falhas.push(`«${pagina.nome}»: não foi possível guardar.`);
    else ligadas++;
  }

  // a escolha acabou: o token da pessoa já não faz falta
  await admin.from("meta_ligacoes").delete().eq("perfil_id", perfil.id);
  revalidatePath("/painel/configuracoes");
  return falhas.length ? { erro: falhas.join(" "), ligadas } : { sucesso: true, ligadas };
}

// ---------- desistir da escolha ----------
export async function cancelarLigacao() {
  const c = await adminComMeta();
  if (c.erro) return c;
  await c.admin.from("meta_ligacoes").delete().eq("perfil_id", c.sessao.perfil.id);
  revalidatePath("/painel/configuracoes");
  return { sucesso: true };
}

// ---------- desligar uma página: anula a subscrição e apaga o token ----------
export async function desligarPagina(id) {
  const c = await adminComMeta();
  if (c.erro) return c;
  const { sessao, admin, graph } = c;
  if (!eUuid(String(id ?? ""))) return { erro: "Página não encontrada." };

  const { data: pagina } = await admin
    .from("meta_paginas")
    .select("id, page_id, token_cifrado")
    .eq("id", id)
    .eq("empresa_id", sessao.perfil.empresa_id)
    .maybeSingle();
  if (!pagina) return { erro: "Página não encontrada." };

  // se a Meta falhar (ex.: token já inválido), desliga na mesma do nosso lado
  try {
    await graph.anularSubscricao(pagina.page_id, decifrar(pagina.token_cifrado));
  } catch (e) {
    console.error("Meta (desligar): a subscrição ficou na Meta", e?.error?.code ?? "");
  }
  const { error } = await admin.from("meta_paginas").delete().eq("id", pagina.id).eq("empresa_id", sessao.perfil.empresa_id);
  if (error) return { erro: "Não foi possível desligar. Tenta outra vez." };
  revalidatePath("/painel/configuracoes");
  return { sucesso: true };
}
