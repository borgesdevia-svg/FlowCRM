// Lê os campos próprios VISÍVEIS da empresa (migração 51), pela ordem escolhida.
// Fica fora de lib/acoes/ de propósito: lá, cada função exportada passava a poder ser
// chamada pelo browser. Usa o cliente com sessão (o RLS só mostra os da empresa).
// Se a pesquisa falhar (ex.: antes da migração 51), devolve [] e o resto da página funciona.
import { MAX_CAMPOS, limparDefinicao } from "@/lib/camposLeads";

export async function lerCamposLeads(supabase) {
  const { data, error } = await supabase
    .from("campos_leads")
    .select("id, nome, tipo, opcoes, ordem, obrigatorio")
    .is("apagado_em", null)
    .order("ordem")
    .order("criado_em")
    .limit(MAX_CAMPOS);
  if (error) return [];
  // as opções só em texto (nunca "[object Object]" no ecrã)
  return (data ?? []).map(limparDefinicao);
}
