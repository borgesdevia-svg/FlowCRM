import { NextResponse, after } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { cifrar } from "@/lib/email/cifra";
import { COOKIE_ESTADO, ErroGoogle, googleConfigurado, trocarCodigo, urlRetorno, verificarEstado } from "@/lib/google/calendario";
import { sincronizarAgora } from "@/lib/google/sincronizar";

// ROUTE HANDLER: GET /api/google/callback
// Regresso do ecrã de autorização da Google. Só aceita se:
//  - há sessão iniciada; o "state" está bem assinado, é recente e é DESTA pessoa;
//  - o nonce do state é igual ao do cookie httpOnly deste browser (contra CSRF).
// Troca o "code" pelos tokens (no servidor), guarda o refresh token CIFRADO (AES-256-GCM, EMAIL_CHAVE)
// e volta para A minha conta. Nunca põe tokens no URL, em logs nem no browser.

export const maxDuration = 30;

const voltar = (request, parametros) => {
  const url = new URL("/painel/conta", request.url);
  for (const [k, v] of Object.entries(parametros)) url.searchParams.set(k, v);
  const resposta = NextResponse.redirect(url);
  resposta.cookies.set(COOKIE_ESTADO, "", { path: "/api/google", maxAge: 0 });
  return resposta;
};

export async function GET(request) {
  if (!googleConfigurado()) return new Response("Não encontrado.", { status: 404 });
  const p = request.nextUrl.searchParams;

  const supabase = await criarClienteServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  const perfilId = sessao?.claims?.sub;
  if (!perfilId) return NextResponse.redirect(new URL("/login", request.url));

  const verificacao = verificarEstado({
    estado: p.get("state"),
    perfilId,
    nonce: request.cookies.get(COOKIE_ESTADO)?.value,
    segredo: process.env.GOOGLE_CLIENT_SECRET,
  });
  if (!verificacao.ok) return voltar(request, { google: "erro", motivo: "estado" });

  // a pessoa carregou em "Cancelar" no ecrã da Google
  if (p.get("error")) return voltar(request, { google: "erro", motivo: p.get("error") === "access_denied" ? "cancelado" : "google" });
  const code = p.get("code");
  if (!code) return voltar(request, { google: "erro", motivo: "google" });

  const { data: perfil } = await supabase.from("perfis").select("id, empresa_id").eq("id", perfilId).maybeSingle();
  if (!perfil) return voltar(request, { google: "erro", motivo: "google" });

  let tokens;
  try {
    tokens = await trocarCodigo({
      code,
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      redirectUri: urlRetorno(),
    });
  } catch (e) {
    console.error("Google: a troca do código falhou", e instanceof ErroGoogle ? `${e.estado} ${e.tipo}` : "erro");
    return voltar(request, { google: "erro", motivo: e instanceof ErroGoogle && e.tipo === "scope" ? "scope" : "google" });
  }

  const admin = criarClienteAdmin();
  const agora = new Date().toISOString();
  const { error } = await admin.from("google_contas").upsert(
    {
      perfil_id: perfil.id,
      empresa_id: perfil.empresa_id,
      email: (tokens.email ?? "conta Google").slice(0, 320),
      refresh_token_cifrado: cifrar(tokens.refreshToken),
      scopes: tokens.scopes.join(" "),
      estado: "ligada",
      erro: null,
      ligada_em: agora,
      atualizado_em: agora,
    },
    { onConflict: "perfil_id" },
  );
  if (error) {
    console.error("Google: não foi possível guardar a conta", error.message);
    return voltar(request, { google: "erro", motivo: "guardar" });
  }

  // as marcações futuras dos leads desta pessoa passam a ir para o calendário dela
  const { data: minhas } = await admin
    .from("marcacoes")
    .select("id, clientes!inner(responsavel_id)")
    .eq("empresa_id", perfil.empresa_id)
    .eq("clientes.responsavel_id", perfil.id)
    .eq("estado", "marcada")
    .gt("fim", agora)
    .limit(500);
  const ids = (minhas ?? []).map((m) => m.id);
  if (ids.length) {
    await admin.from("marcacoes").update({ google_pendente: true }).in("id", ids);
    after(() => sincronizarAgora({ admin, empresaId: perfil.empresa_id }));
  }

  return voltar(request, { google: "ligada" });
}
