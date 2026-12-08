import { NextResponse } from "next/server";
import { obterSessao } from "@/lib/sessao";
import { cifrar } from "@/lib/email/cifra";
import { lerState, metaConfigurada } from "@/lib/meta";
import { criarGraph } from "@/lib/metaGraph";
import { dependenciasMeta, redirectUri } from "@/lib/metaServidor";

// ROUTE HANDLER: GET /api/meta/callback  (o Facebook volta aqui depois do login)
// Confirma o state assinado e o cookie, troca o "code" por um token de longa duração (no
// servidor, com o App Secret) e guarda-o cifrado durante 15 minutos (tabela meta_ligacoes, que
// o browser não lê), só para a pessoa escolher as páginas em Configurações.
// O token nunca vai para o browser.

const COOKIE_NONCE = "flowcrm_meta_nonce"; // o mesmo de /api/meta/ligar

function voltar(request, motivo) {
  const url = new URL("/painel/configuracoes", request.url);
  url.searchParams.set("meta", motivo);
  url.hash = "anuncios-meta";
  const resposta = NextResponse.redirect(url);
  resposta.cookies.delete({ name: COOKIE_NONCE, path: "/api/meta" });
  return resposta;
}

export async function GET(request) {
  if (!metaConfigurada()) return new Response("Not found", { status: 404 });
  const { perfil, eAdmin } = await obterSessao();
  if (!eAdmin) return NextResponse.redirect(new URL("/painel", request.url));

  const p = request.nextUrl.searchParams;
  if (p.get("error")) return voltar(request, "cancelado"); // a pessoa carregou em "Cancelar"

  const state = lerState(p.get("state"), process.env.META_APP_SECRET);
  const nonce = request.cookies.get(COOKIE_NONCE)?.value;
  if (!state || !nonce || state.nonce !== nonce || state.perfilId !== perfil.id || state.empresaId !== perfil.empresa_id) {
    return voltar(request, "expirou");
  }
  const code = p.get("code");
  if (!code || code.length > 2000) return voltar(request, "erro");

  try {
    const token = await criarGraph().tokenDoCodigo({ code, redirectUri: redirectUri() });
    const { admin } = dependenciasMeta();
    const { error } = await admin.from("meta_ligacoes").upsert({
      perfil_id: perfil.id,
      empresa_id: perfil.empresa_id,
      token_cifrado: cifrar(token),
      expira_em: new Date(Date.now() + 15 * 60000).toISOString(),
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("Meta (ligar): falhou", e?.error?.code ?? "", e?.message ?? e);
    return voltar(request, "erro");
  }
  return voltar(request, "escolher");
}
