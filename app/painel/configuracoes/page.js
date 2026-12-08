import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { obterSessao, obterAparencia } from "@/lib/sessao";
import EditorAparencia from "@/components/configuracoes/EditorAparencia";
import FormLogo from "@/components/personalizar/FormLogo";
import GerirCampos from "@/components/configuracoes/GerirCampos";
import { lerCamposLeads } from "@/lib/lerCamposLeads";
import AnunciosMeta from "@/components/configuracoes/AnunciosMeta";
import { metaConfigurada } from "@/lib/meta";
import { paginasPorEscolher } from "@/lib/metaServidor";
import { COOKIE_MODO, comModoPessoal } from "@/lib/aparencia";
import styles from "../formulario/personalizar.module.css";

// Rota /painel/configuracoes — o administrador escolhe o aspeto do CRM para toda a empresa:
// logótipo (menu e formulário), claro ou escuro, gráfico do Início, nome/ordem dos itens do menu
// e os campos próprios dos leads (migração 51).
// Com a app da Meta configurada (variáveis META_*), também as páginas do Facebook ligadas
// para os leads dos anúncios (migração 55, GUIA-META-LEADS.md); sem elas o cartão aparece com «Ainda não funcional».
export const metadata = { title: "Configurações · FlowCRM" };

// cartão dos anúncios da Meta: páginas ligadas (o RLS só deixa ler as colunas sem o token),
// leads à espera de nova tentativa e, depois do Facebook Login, as páginas para escolher
async function dadosMeta(supabase, perfil, aviso) {
  const [{ data: paginas }, { count: aEspera }] = await Promise.all([
    supabase.from("meta_paginas").select("id, nome, ultimo_lead_em, erro").order("ligada_em"),
    supabase.from("meta_leadgens").select("id", { count: "exact", head: true }).eq("estado", "falhou"),
  ]);
  let porEscolher = null;
  if (aviso === "escolher") {
    try {
      porEscolher = await paginasPorEscolher(perfil); // null = já não há ligação a meio
    } catch {
      porEscolher = false;
    }
  }
  return { paginas: paginas ?? [], aEspera: aEspera ?? 0, porEscolher };
}

export default async function PaginaConfiguracoes({ searchParams }) {
  const { supabase, eAdmin, plano, empresa, perfil } = await obterSessao();
  if (!eAdmin) redirect("/painel");
  const campos = await lerCamposLeads(supabase);
  const avisoMeta = String((await searchParams)?.meta ?? "");
  const meta = metaConfigurada() ? await dadosMeta(supabase, perfil, avisoMeta) : null;

  // mostra o modo que esta pessoa está a ver (o botão sol/lua passa à frente do da empresa)
  const aparencia = comModoPessoal(await obterAparencia(), (await cookies()).get(COOKIE_MODO)?.value);

  return (
    <div className={`entrar ${styles.pagina}`}>
      <header className={styles.cabecalho}>
        <div>
          <h1>Configurações</h1>
          <p className={styles.resumo}>O aspeto do CRM para toda a equipa (logótipo, claro ou escuro, gráfico do Início e menu) e os campos dos leads.</p>
        </div>
      </header>

      {/* ---------- logótipo: aparece no menu do CRM e no formulário público ---------- */}
      <section className={styles.cartaoLogo} aria-labelledby="t-logo">
        <div className={styles.textoLogo}>
          <h2 id="t-logo">Logótipo</h2>
          <p>
            No menu do CRM e no formulário público{plano.pro ? "" : " (no formulário, só com o CRM Pro)"}. PNG, JPG ou
            WebP, até 1 MB. Guarda-se logo que o escolhes.
          </p>
        </div>
        <FormLogo logoAtual={empresa.logo_url} nomeEmpresa={empresa.nome} />
      </section>

      <EditorAparencia inicial={aparencia} />

      {/* ---------- campos próprios dos leads ---------- */}
      <GerirCampos campos={campos} />

      {/* ---------- leads dos anúncios do Facebook e Instagram (sem a app da Meta: «Ainda não funcional») ---------- */}
      {meta ? <AnunciosMeta {...meta} aviso={avisoMeta} /> : <AnunciosMeta indisponivel />}
    </div>
  );
}
