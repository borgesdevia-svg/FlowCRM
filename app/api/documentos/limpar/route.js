import { cronAutorizado } from "@/lib/cronAutorizado";
import { limparDocumentosEsquecidos } from "@/lib/limparDocumentos";

// ROUTE HANDLER: POST /api/documentos/limpar
// Chamado uma vez por dia pelo pg_cron do Supabase (migração 46, job "limpar-documentos"),
// com o cabeçalho "Authorization: Bearer <EMAIL_CRON_SEGREDO>". Apaga do Storage os ficheiros
// que ficaram sem documento (lib/limparDocumentos.js). Sem o segredo certo responde 401.

export const maxDuration = 60; // segundos

export async function POST(request) {
  if (!cronAutorizado(request.headers.get("authorization"))) {
    return new Response("Não autorizado.", { status: 401 });
  }
  try {
    return Response.json(await limparDocumentosEsquecidos());
  } catch (e) {
    console.error("Documentos (limpeza): falhou", e?.message ?? e);
    return Response.json({ erro: "Falhou a limpeza." }, { status: 500 });
  }
}
