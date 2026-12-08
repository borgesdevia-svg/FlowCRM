import { cronAutorizado } from "@/lib/cronAutorizado";
import { correrAutomatismos } from "@/lib/automatismos";

// ROUTE HANDLER: POST /api/automacoes/correr
// Chamado de hora a hora pelo pg_cron do Supabase (migração 50, job "automacoes-seguimento"),
// com o cabeçalho "Authorization: Bearer <EMAIL_CRON_SEGREDO>" (o mesmo de /api/emails/receber).
// Envia os lembretes das marcações e cria os seguimentos dos leads sem contacto (lib/automatismos.js).
// Sem o segredo certo responde 401 e não faz nada.
//
// Modo de ensaio: POST /api/automacoes/correr?ensaio=1 (ou a variável AUTOMACOES_ENSAIO=1)
// devolve o que seria feito, sem enviar e-mails nem escrever na base de dados.

export const maxDuration = 60; // segundos (as automações param sozinhas aos ~50 s)

export async function POST(request) {
  if (!cronAutorizado(request.headers.get("authorization"))) {
    return new Response("Não autorizado.", { status: 401 });
  }
  const ensaio = request.nextUrl.searchParams.get("ensaio") === "1" || process.env.AUTOMACOES_ENSAIO === "1";
  try {
    return Response.json(await correrAutomatismos({ ensaio }));
  } catch (e) {
    console.error("Automações (cron): falhou", e?.message ?? e);
    return Response.json({ erro: "Falharam as automações." }, { status: 500 });
  }
}
