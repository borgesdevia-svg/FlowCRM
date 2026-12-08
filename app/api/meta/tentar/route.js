import { cronAutorizado } from "@/lib/cronAutorizado";
import { metaConfigurada } from "@/lib/meta";
import { tratarLista } from "@/lib/metaLeads";
import { avisarLeadAnuncio, dependenciasMeta, siteMeta } from "@/lib/metaServidor";

// ROUTE HANDLER: POST /api/meta/tentar
// Chamado de hora a hora pelo pg_cron do Supabase (migração 55, job "meta-leads-tentar"),
// com "Authorization: Bearer <EMAIL_CRON_SEGREDO>". Volta a ir buscar à Graph API os leads
// dos anúncios que falharam (Meta em baixo, token a falhar…). Depois de 8 tentativas desiste.
// Sem as variáveis META_* responde 404; sem o segredo certo, 401.

export const maxDuration = 60;

export async function POST(request) {
  if (!metaConfigurada()) return new Response("Not found", { status: 404 });
  if (!cronAutorizado(request.headers.get("authorization"))) {
    return new Response("Não autorizado.", { status: 401 });
  }
  try {
    const deps = dependenciasMeta();
    // ligações a meio (escolha das páginas) que passaram os 15 minutos: o token já não serve
    const { error: erroLimpar } = await deps.admin.from("meta_ligacoes").delete().lt("expira_em", new Date().toISOString());
    if (erroLimpar) console.error("Meta (cron): não limpou as ligações expiradas", erroLimpar.message);
    const lista = await deps.repo.porTentar(50);
    const resumo = await tratarLista(lista, deps, {
      aoCriar: avisarLeadAnuncio(siteMeta()),
      ate: Date.now() + 45000,
    });
    return Response.json({ porTentar: lista.length, ...resumo });
  } catch (e) {
    console.error("Meta (cron): falhou", e?.message ?? e);
    return Response.json({ erro: "Falhou." }, { status: 500 });
  }
}
