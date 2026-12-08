import { after } from "next/server";
import { MAX_CORPO_WEBHOOK, assinaturaValida, lerCorpoLimitado, lerLeadgens, metaConfigurada, respostaVerificacao } from "@/lib/meta";
import { registarLeadgens, tratarLista } from "@/lib/metaLeads";
import { avisarLeadAnuncio, dependenciasMeta, siteMeta } from "@/lib/metaServidor";

// ROUTE HANDLER: /api/meta/webhook (público: quem chama é a Meta)
// Configurar na app da Meta: Webhooks -> objeto "Page" -> campo "leadgen", com este endereço
// e o META_VERIFY_TOKEN (ver GUIA-META-LEADS.md).
//  - GET: a Meta confirma que o endereço é nosso (hub.verify_token) e nós devolvemos o hub.challenge.
//  - POST: um ou mais leads novos. Confirma a assinatura (X-Hub-Signature-256, com o App Secret,
//    sobre o corpo EM BRUTO), regista os leadgen_id e responde 200 logo; o resto (ir buscar o lead
//    à Graph API e criá-lo na Entrada) corre depois da resposta, com after().
// Sem as variáveis META_* responde 404, como se não existisse.

export const maxDuration = 60;

export async function GET(request) {
  if (!metaConfigurada()) return new Response("Not found", { status: 404 });
  const desafio = respostaVerificacao(request.nextUrl.searchParams, process.env.META_VERIFY_TOKEN);
  if (desafio === null) return new Response("Forbidden", { status: 403 });
  return new Response(desafio, { status: 200, headers: { "Content-Type": "text/plain" } });
}

export async function POST(request) {
  if (!metaConfigurada()) return new Response("Not found", { status: 404 });

  // avisos grandes demais nem se leem (os da Meta têm poucos KB)
  const tamanho = Number(request.headers.get("content-length"));
  if (Number.isFinite(tamanho) && tamanho > MAX_CORPO_WEBHOOK) return new Response("Demasiado grande", { status: 413 });
  const corpo = await lerCorpoLimitado(request.body, MAX_CORPO_WEBHOOK); // a assinatura é sobre o texto exato, sem converter
  if (corpo === null) return new Response("Demasiado grande", { status: 413 });
  if (!assinaturaValida(corpo, request.headers.get("x-hub-signature-256"), process.env.META_APP_SECRET)) {
    return new Response("Assinatura inválida", { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(corpo);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  const leadgens = lerLeadgens(payload);
  if (!leadgens.length) return Response.json({ recebido: true });

  let novos;
  const deps = dependenciasMeta();
  try {
    // só se registam os avisos de páginas ligadas a alguma empresa (os outros ignoram-se)
    novos = await registarLeadgens(deps.repo, leadgens);
  } catch (e) {
    // sem registo não há como tentar de novo: 500 = a Meta volta a enviar mais tarde
    console.error("Meta webhook: não registou", e?.message ?? e);
    return new Response("Erro", { status: 500 });
  }

  const origem = siteMeta();
  after(async () => {
    try {
      await tratarLista(novos, deps, { aoCriar: avisarLeadAnuncio(origem), ate: Date.now() + 45000 });
    } catch (e) {
      console.error("Meta webhook: falhou ao tratar", e?.message ?? e); // o cron tenta de novo
    }
  });

  return Response.json({ recebido: true });
}
