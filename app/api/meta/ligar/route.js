import { NextResponse } from "next/server";
import { obterSessao } from "@/lib/sessao";
import { criarState, metaConfigurada } from "@/lib/meta";
import { criarGraph } from "@/lib/metaGraph";
import { redirectUri } from "@/lib/metaServidor";

// ROUTE HANDLER: GET /api/meta/ligar  (botão «Ligar página do Facebook» em Configurações)
// Só admin/dono. Manda a pessoa para o Facebook Login com um "state" assinado (quem é, de que
// empresa, válido 10 min) e guarda um número ao acaso num cookie: no regresso
// (/api/meta/callback) os dois têm de bater certo, para ninguém conseguir colar uma ligação alheia.

const COOKIE_NONCE = "flowcrm_meta_nonce"; // o mesmo de /api/meta/callback

export async function GET(request) {
  if (!metaConfigurada()) return new Response("Not found", { status: 404 });
  const { perfil, eAdmin } = await obterSessao();
  if (!eAdmin) return NextResponse.redirect(new URL("/painel", request.url));

  const { state, nonce } = criarState({ perfilId: perfil.id, empresaId: perfil.empresa_id }, process.env.META_APP_SECRET);
  const resposta = NextResponse.redirect(criarGraph().enderecoLogin({ redirectUri: redirectUri(), state }));
  resposta.cookies.set(COOKIE_NONCE, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/meta",
    maxAge: 600,
  });
  return resposta;
}
