"use server";
// Campos próprios dos leads (migração 51): o admin/dono cria, muda, ordena e apaga os da empresa
// (em Configurações). Apagar é esconder (apagado_em): os valores que os leads tinham ficam guardados.
// O RLS e as permissões por coluna confirmam tudo na base de dados; aqui valida-se antes,
// com mensagens simples (lib/camposLeads.js). Devolvem { ok, campo? } ou { erro }.

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { eUuid } from "@/lib/validacao";
import { MAX_CAMPOS, limparDefinicao, validarDefinicao } from "@/lib/camposLeads";

const ERRO = "Não foi possível guardar. Recarrega a página e tenta outra vez.";
const SO_ADMIN = "Só um administrador pode mudar os campos dos leads.";
const REPETIDO = "Já existe um campo com esse nome.";
const COLUNAS = "id, nome, tipo, opcoes, ordem, obrigatorio";

// os campos aparecem nas Configurações, no formulário e na ficha de cada lead, na lista e na exportação
function atualizar() {
  revalidatePath("/painel/configuracoes");
  revalidatePath("/painel/clientes", "layout");
}

async function visiveis(supabase) {
  const { data, error } = await supabase
    .from("campos_leads")
    .select(COLUNAS)
    .is("apagado_em", null)
    .order("ordem")
    .order("criado_em")
    .limit(100);
  return error ? null : (data ?? []).map(limparDefinicao);
}

export async function criarCampo(dados) {
  const { supabase, perfil, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };
  const atuais = await visiveis(supabase);
  if (!atuais) return { erro: ERRO };
  if (atuais.length >= MAX_CAMPOS) return { erro: `Já tens ${MAX_CAMPOS} campos. Apaga algum antes de criar outro.` };

  const r = validarDefinicao(dados, atuais.map((c) => c.nome));
  if (r.erro) return { erro: r.erro };

  const ordem = Math.min(1000, atuais.reduce((m, c) => Math.max(m, c.ordem), -1) + 1);
  const { data, error } = await supabase
    .from("campos_leads")
    .insert({ empresa_id: perfil.empresa_id, ...r.campo, ordem })
    .select(COLUNAS)
    .single();
  if (error) return { erro: error.code === "23505" ? REPETIDO : error.code === "23514" ? `Já tens ${MAX_CAMPOS} campos.` : ERRO };

  atualizar();
  return { ok: true, campo: limparDefinicao(data) };
}

// O tipo não muda depois de criado (os valores já guardados deixavam de fazer sentido).
export async function editarCampo(id, dados) {
  if (!eUuid(id)) return { erro: ERRO };
  const { supabase, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };
  const atuais = await visiveis(supabase);
  const campo = atuais?.find((c) => c.id === id);
  if (!campo) return { erro: ERRO };

  const r = validarDefinicao({ ...dados, tipo: campo.tipo }, atuais.filter((c) => c.id !== id).map((c) => c.nome));
  if (r.erro) return { erro: r.erro };

  const { nome, opcoes, obrigatorio } = r.campo;
  const { data, error } = await supabase
    .from("campos_leads")
    .update({ nome, opcoes, obrigatorio })
    .eq("id", id)
    .select(COLUNAS);
  if (error) return { erro: error.code === "23505" ? REPETIDO : ERRO };
  if (!data?.length) return { erro: ERRO };

  atualizar();
  return { ok: true, campo: limparDefinicao(data[0]) };
}

// Esconde o campo: deixa de aparecer, mas os valores ficam nos leads (não se apagam dados).
export async function apagarCampo(id) {
  if (!eUuid(id)) return { erro: ERRO };
  const { supabase, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };

  const { data, error } = await supabase
    .from("campos_leads")
    .update({ apagado_em: new Date().toISOString() })
    .eq("id", id)
    .is("apagado_em", null)
    .select("id");
  if (error || !data?.length) return { erro: ERRO };

  atualizar();
  return { ok: true };
}

// Sobe (-1) ou desce (+1) um lugar: troca a ordem com o vizinho e renumera todos (0, 1, 2…).
export async function moverCampo(id, direcao) {
  if (!eUuid(id) || (direcao !== -1 && direcao !== 1)) return { erro: ERRO };
  const { supabase, eAdmin } = await obterSessao();
  if (!eAdmin) return { erro: SO_ADMIN };
  const atuais = await visiveis(supabase);
  if (!atuais) return { erro: ERRO };

  const i = atuais.findIndex((c) => c.id === id);
  const j = i + direcao;
  if (i < 0 || j < 0 || j >= atuais.length) return { ok: true };
  const lista = [...atuais];
  [lista[i], lista[j]] = [lista[j], lista[i]];

  const mudancas = lista.map((c, ordem) => ({ id: c.id, ordem })).filter((m, k) => lista[k].ordem !== m.ordem);
  const resultados = await Promise.all(
    mudancas.map((m) => supabase.from("campos_leads").update({ ordem: m.ordem }).eq("id", m.id).select("id")),
  );
  if (resultados.some((r) => r.error || !r.data?.length)) return { erro: ERRO };

  atualizar();
  return { ok: true };
}
