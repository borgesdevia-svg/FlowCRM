import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import AvisoPro from "@/components/painel/AvisoPro";
import { tempoRelativo } from "@/lib/datas";
import FormAutomacoes from "@/components/automacoes/FormAutomacoes";
import styles from "./automacoes.module.css";

// Rota /painel/automacoes — só administradores.
// Em cima: os interruptores de cada automação (o que o CRM faz sozinho).
// Em baixo: o Registo, com as últimas coisas que as automações fizeram.
// As automações correm na base de dados (migração 16); esta página só as configura e mostra.
export const metadata = { title: "Automações · FlowCRM" };

const MOSTRAR_REGISTO = 30;

// frase de cada linha do registo, a partir do tipo
function frase(linha) {
  const cliente = linha.clientes?.nome ?? "um lead apagado";
  const pessoa = linha.perfis?.nome;
  switch (linha.tipo) {
    case "tarefa_novo_cliente":
      return { titulo: `Tarefa “Contactar ${cliente}”`, detalhe: pessoa ? `para ${pessoa}` : null };
    case "distribuir":
      return { titulo: `Lead ${cliente} entregue`, detalhe: pessoa ? `a ${pessoa}` : null };
    case "cliente_parado":
      return { titulo: `${cliente} estava parado`, detalhe: pessoa ? `tarefa para ${pessoa}` : null };
    case "lembrete_marcacao":
      if (linha.estado === "enviado") return { titulo: `Lembrete da marcação enviado a ${cliente}`, detalhe: pessoa ? `pelo e-mail de ${pessoa}` : null };
      return {
        titulo: linha.estado === "erro" ? `O lembrete a ${cliente} não saiu` : `Lembrete da marcação de ${cliente}`,
        detalhe: pessoa ? `tarefa para ${pessoa}` : null,
      };
    case "seguimento":
      return {
        titulo: `Seguimento de ${cliente}`,
        detalhe: pessoa ? `tarefa ${linha.estado === "enviado" ? "e e-mail " : ""}para ${pessoa}` : null,
      };
    default:
      return null;
  }
}

export default async function PaginaAutomacoes() {
  const { supabase, perfil, eAdmin, plano } = await obterSessao();
  if (!eAdmin) redirect("/painel");

  const [{ data: config }, { data: roda }, { data: equipa }, { data: registo }, { data: modelos }] = await Promise.all([
    supabase.from("automacoes").select("*").eq("empresa_id", perfil.empresa_id).maybeSingle(),
    supabase.from("automacoes_distribuicao").select("perfil_id"),
    supabase.from("perfis").select("id, nome, papel").order("nome"),
    // o email de boas-vindas ainda não existe: as linhas "boas_vindas" ficam de fora
    supabase
      .from("automacoes_log")
      .select("id, tipo, estado, criado_em, cliente_id, clientes(nome), perfis(nome)")
      .neq("tipo", "boas_vindas")
      .order("criado_em", { ascending: false })
      .limit(MOSTRAR_REGISTO),
    // modelos de e-mail desta pessoa, para o e-mail do seguimento (o RLS só devolve os seus)
    supabase.from("email_modelos").select("id, nome").order("nome"),
  ]);

  // empresa sem linha de configuração (não devia acontecer): valores por defeito
  const valores = {
    tarefa_ligada: true,
    distribuir_ligada: false,
    parado_ligado: false,
    parado_dias: 7,
    lembrete_ligado: false,
    seguimento_ligado: false,
    seguimento_dias: 3,
    seguimento_email: false,
    seguimento_modelo_id: null,
    ...config,
  };
  // o modelo escolhido pode ser de outro administrador (não aparece na lista desta pessoa)
  const listaModelos = (modelos ?? []).map((m) => ({ id: m.id, nome: m.nome }));
  if (valores.seguimento_modelo_id && !listaModelos.some((m) => m.id === valores.seguimento_modelo_id)) {
    listaModelos.unshift({ id: valores.seguimento_modelo_id, nome: "Modelo escolhido por outro administrador" });
  }
  const linhas = (registo ?? []).map((l) => ({ ...l, texto: frase(l) })).filter((l) => l.texto);

  return (
    <div className={`entrar ${styles.pagina}`}>
      <header className={styles.cabecalho}>
        <h1>Automações</h1>
        <p className={styles.resumo}>Trabalho que o CRM faz sozinho, para nenhum lead ficar esquecido.</p>
      </header>

      {/* no Essencial as automações não correm (a base de dados confirma o plano: migração 24);
          a configuração fica visível e guardada, para quando a empresa passar para o Pro */}
      {!plano.pro && (
        <AvisoPro
          compacto
          plano={plano}
          titulo="Três destas automações são do CRM Pro"
          texto="A tarefa para cada lead novo, a distribuição e o aviso de lead parado só trabalham com o CRM Pro. O lembrete das marcações e o seguimento sem resposta já funcionam no teu plano."
        />
      )}

      {/* ecrã largo: definições à esquerda, registo à direita (com scroll por dentro) */}
      <div className={styles.colunas}>
        <FormAutomacoes
          inicial={{
            tarefa_ligada: valores.tarefa_ligada,
            distribuir_ligada: valores.distribuir_ligada,
            parado_ligado: valores.parado_ligado,
            parado_dias: valores.parado_dias,
            lembrete_ligado: valores.lembrete_ligado,
            seguimento_ligado: valores.seguimento_ligado,
            seguimento_dias: valores.seguimento_dias,
            seguimento_email: valores.seguimento_email,
            seguimento_modelo_id: valores.seguimento_modelo_id ?? "",
            roda: (roda ?? []).map((r) => r.perfil_id),
          }}
          equipa={(equipa ?? []).map((p) => ({ id: p.id, nome: p.nome, admin: p.papel === "admin" }))}
          modelos={listaModelos}
        />

        <div className={styles.colunaRegisto}>
          <section className={styles.registo} aria-labelledby="titulo-registo">
            <h2 id="titulo-registo">Registo</h2>
            <p className={styles.explicacao}>O que as automações fizeram, das mais recentes para as mais antigas.</p>

            {linhas.length === 0 ? (
              <p className={styles.vazio}>Ainda nada. Quando uma automação fizer alguma coisa, aparece aqui.</p>
            ) : (
              <ul className={styles.lista}>
                {linhas.map((l) => (
                  <li key={l.id} className={styles.linha}>
                    <i className={styles[`ponto_${l.tipo}`]} aria-hidden="true"></i>
                    <span className={styles.textoLinha}>
                      {l.cliente_id ? (
                        <Link href={`/painel/clientes/${l.cliente_id}`}>{l.texto.titulo}</Link>
                      ) : (
                        <strong>{l.texto.titulo}</strong>
                      )}
                      {l.texto.detalhe && <small>{l.texto.detalhe}</small>}
                    </span>
                    <time dateTime={l.criado_em} className={styles.quando}>
                      {tempoRelativo(l.criado_em)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
