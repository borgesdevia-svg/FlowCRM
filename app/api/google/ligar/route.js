import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { COOKIE_ESTADO, criarEstado, googleConfigurado, novoNonce, urlAutorizacao, urlRetorno } from "@/lib/google/calendario";

// ROUTE HANDLER: GET /api/google/ligar
// Início da ligação ao Google Calendar (cartão "Google Calendar" em A minha conta › Perfil).
// Só com sessão iniciada. Cria um "state" assinado (pessoa + nonce + hora) e guarda o nonce num
// cookie httpOnly; depois manda o browser para o ecrã de autorização da Google.
// Sem GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET responde 404 (a integração está escondida).

export async function GET(request) {
  if (!googleConfigurado()) return new Response("Não encontrado.", { status: 404 });

  const supabase = await criarClienteServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  const perfilId = sessao?.claims?.sub;
  if (!perfilId) return NextResponse.redirect(new URL("/login", request.url));

  const nonce = novoNonce();
  const estado = criarEstado({ perfilId, nonce, segredo: process.env.GOOGLE_CLIENT_SECRET });
  const destino = urlAutorizacao({
    clientId: process.env.GOOGLE_CLIENT_ID,
    redirectUri: urlRetorno(),
    estado,
    email: sessao.claims.email,
  });

  const resposta = NextResponse.redirect(destino);
  resposta.cookies.set(COOKIE_ESTADO, nonce, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax", // o regresso da Google é uma navegação normal (GET): o cookie vai junto
    path: "/api/google",
    maxAge: 600,
  });
  return resposta;
}
