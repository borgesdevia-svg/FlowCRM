import { obterSessao } from "@/lib/sessao";
import { eUuid } from "@/lib/validacao";
import { obterEstado } from "@/lib/estados";
import { textoValor } from "@/lib/camposLeads";

// ROUTE HANDLER: GET /painel/clientes/<id>/dados
// Descarrega num ficheiro JSON tudo o que o CRM guarda sobre UM lead (direito de acesso do RGPD:
// a pessoa pode pedir à empresa uma cópia dos seus dados). Inclui os dados do lead, as respostas
// ao formulário, o histórico, as tarefas e as propostas.
// O RLS aplica-se: só descarrega quem pode ver o lead (admin da empresa ou o comercial responsável).

const semIds = ({ id, cliente_id, empresa_id, autor_id, responsavel_id, token, ...resto }) => resto; // tira os ids internos (não dizem nada à pessoa)

export async function GET(request, { params }) {
  const { supabase } = await obterSessao(); // sem sessão, manda para o login
  const { id } = await params;
  if (!eUuid(id)) return new Response("Lead não encontrado.", { status: 404 });

  const { data: lead } = await supabase
    .from("clientes")
    .select("id, nome, email, telefone, estado, valor_previsto, origem, respostas, campos, criado_em, perfis(nome)")
    .eq("id", id)
    .maybeSingle();
  if (!lead) return new Response("Lead não encontrado.", { status: 404 });

  const [{ data: historico }, { data: tarefas }, { data: propostas }, { data: documentos }, { data: definicoes }] = await Promise.all([
    supabase.from("interacoes").select("tipo, nota, criado_em").eq("cliente_id", id).order("criado_em").limit(5000),
    supabase.from("tarefas").select("titulo, data_limite, concluida, criado_em").eq("cliente_id", id).order("criado_em").limit(5000),
    supabase
      .from("propostas")
      .select("titulo, total, estado, validade, criado_em, respondida_em, aceite_por")
      .eq("cliente_id", id)
      .order("criado_em")
      .limit(500),
    // só a lista (nome, categoria, data); os ficheiros abrem-se na ficha do lead
    supabase.from("documentos").select("nome, categoria, tamanho, criado_em").eq("cliente_id", id).order("criado_em").limit(5000),
    // todos os campos próprios da empresa, também os apagados (o lead pode ter valores guardados neles)
    supabase.from("campos_leads").select("id, nome, tipo").order("ordem").limit(200),
  ]);
  // campos próprios (migração 51): { "Nome do campo": "valor" }
  const camposProprios = {};
  for (const d of definicoes ?? []) {
    const texto = textoValor(d, lead.campos?.[d.id]);
    if (texto) camposProprios[d.nome in camposProprios ? `${d.nome} (antigo)` : d.nome] = texto;
  }

  const dados = {
    exportado_em: new Date().toISOString(),
    lead: {
      nome: lead.nome,
      email: lead.email,
      telefone: lead.telefone,
      estado: obterEstado(lead.estado).texto,
      valor_previsto: lead.valor_previsto,
      origem: lead.origem === "formulario" ? "Formulário público" : lead.origem === "anuncio" ? "Anúncio (Facebook/Instagram)" : "Adicionado à mão",
      responsavel: lead.perfis?.nome ?? null,
      criado_em: lead.criado_em,
    },
    respostas_formulario: lead.respostas ?? [],
    campos_proprios: camposProprios,
    historico: (historico ?? []).map(semIds),
    tarefas: (tarefas ?? []).map(semIds),
    propostas: (propostas ?? []).map(semIds),
    documentos: documentos ?? [],
  };

  // nome do ficheiro: "dados-marta-silva.json" (só letras simples, números e traços)
  const nomeFicheiro = `dados-${lead.nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "lead"}.json`;

  return new Response(JSON.stringify(dados, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomeFicheiro}"`,
      "Cache-Control": "no-store",
    },
  });
}
