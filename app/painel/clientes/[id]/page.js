import Link from "next/link";
import { notFound } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { obterEstado, formatarData, formatarEuros } from "@/lib/estados";
import FormCliente from "@/components/clientes/FormCliente";
import BotaoApagarCliente from "@/components/clientes/BotaoApagarCliente";
import BotaoJuntar from "@/components/clientes/BotaoJuntar";
import { lerCamposLeads } from "@/lib/lerCamposLeads";
import BotoesFase from "@/components/clientes/BotoesFase";
import EtiquetasLead from "@/components/clientes/EtiquetasLead";
import { MAX_ETIQUETAS } from "@/lib/etiquetas";
import Historico from "@/components/clientes/Historico";
import FormTarefa from "@/components/tarefas/FormTarefa";
import ListaTarefas from "@/components/tarefas/ListaTarefas";
import Icone from "@/components/Icone";
import BotaoWhatsapp from "@/components/clientes/BotaoWhatsapp";
import EmailsLead from "@/components/clientes/EmailsLead";
import { Separadores, LinkSeparador, Painel } from "@/components/Separadores";
import ListaPropostas from "@/components/propostas/ListaPropostas";
import Documentos from "@/components/clientes/Documentos";
import { EtiquetaPro } from "@/components/painel/AvisoPro";
import { formatarTelefone, linkTelefone } from "@/lib/texto";
import { textoMotivo } from "@/lib/motivosPerda";
import { tempoRelativo } from "@/lib/datas";
import { eEmail, eUuid } from "@/lib/validacao";
import { nomeCanal } from "@/lib/canais";
import { procurarDuplicado } from "@/lib/procurarDuplicado";
import { configDaEquipa, diasComHorarios, textoMarcacao } from "@/lib/marcacoes";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import FormMarcarReuniao from "@/components/marcacoes/FormMarcarReuniao";
import BotaoCancelarMarcacao from "@/components/marcacoes/BotaoCancelarMarcacao";
import styles from "../ficha.module.css";

// Rota DINÂMICA /painel/clientes/[id] — a pasta [id] apanha qualquer valor no URL.
// Ex.: /painel/clientes/3f2a...  ->  params.id = "3f2a..."
export const metadata = { title: "Lead · FlowCRM" };

// ESCALA: um cliente antigo pode ter centenas de registos e tarefas.
// O histórico mostra HISTORICO registos de cada vez ("Ver mais antigos" pede mais, pelo URL ?historico=60);
// das tarefas vêm as por fazer (até MAX_POR_FAZER) e só as FEITAS_RECENTES feitas mais recentes.
const HISTORICO = 30;
const MAX_HISTORICO = 1000;
const MAX_POR_FAZER = 50;
const FEITAS_RECENTES = 10;

// Horas livres para a equipa marcar uma reunião (Marcações, migração 36): o horário da empresa
// sem antecedência mínima. As horas ocupadas são as de TODA a empresa (o comercial não vê as
// marcações dos outros pelo RLS), por isso leem-se com a chave secreta; só as horas, nada mais.
async function horasLivresDaEquipa(supabase, empresaId) {
  const { data: bruto, error } = await supabase.from("marcacoes_config").select("*").eq("empresa_id", empresaId).maybeSingle();
  if (error) return [];
  const config = configDaEquipa(bruto);
  const agora = Date.now();
  const { data: ocupados } = await criarClienteAdmin()
    .from("marcacoes")
    .select("inicio, fim")
    .eq("empresa_id", empresaId)
    .eq("estado", "marcada")
    .gte("fim", new Date(agora).toISOString())
    .lte("inicio", new Date(agora + (config.dias_frente + 2) * 86400000).toISOString())
    .limit(5000);
  return diasComHorarios({ config, ocupados: ocupados ?? [], agora });
}

export default async function PaginaCliente({ params, searchParams }) {
  const { id } = await params;
  const { historico = "", proposta = "", sec = "", juntou = "" } = await searchParams;
  // quantos registos mostrar: número do URL, entre HISTORICO e MAX_HISTORICO
  const nHistorico = Math.min(MAX_HISTORICO, Math.max(HISTORICO, Number.parseInt(historico, 10) || HISTORICO));
  if (!eUuid(id)) notFound();

  const { supabase, perfil, empresa, eAdmin, plano } = await obterSessao();

  // se o cliente não existir OU for de outra empresa/de outro comercial,
  // o RLS não o devolve e mostramos a página "não encontrado".
  // perfis(nome) junta o nome do responsável.
  const { data: cliente } = await supabase
    .from("clientes")
    .select("id, nome, email, telefone, estado, valor_previsto, responsavel_id, origem, respostas, criado_em, motivo_perda, motivo_perda_texto, campos, perfis(nome)")
    .eq("id", id)
    .maybeSingle();

  if (!cliente) notFound();

  // campos próprios da empresa (migração 51): pedido já, em paralelo com os de baixo
  const pedidoCampos = lerCamposLeads(supabase);

  // As consultas seguintes não dependem umas das outras: fazemo-las ao mesmo tempo.
  //  - membros da equipa (só o admin precisa, para escolher o responsável)
  //  - interações (histórico), da mais recente para a mais antiga, com o nome do autor, + o total
  //  - tarefas por fazer (por data limite) + o total
  //  - as últimas tarefas feitas + o total
  const tarefasDoCliente = (concluida) =>
    supabase
      .from("tarefas")
      .select("id, cliente_id, responsavel_id, titulo, data_limite, concluida", { count: "exact" })
      .eq("cliente_id", id)
      .eq("concluida", concluida);
  const [membrosRes, { data: interacoes, count: totalHistorico }, porFazerRes, feitasRes, propostasRes, canalRes, marcacoesRes, documentosRes, espacoRes, emailsRes, contaRes, modelosRes, sincRes, etiquetasRes, etiquetasLeadRes] = await Promise.all([
    eAdmin ? supabase.from("perfis").select("id, nome").order("nome") : Promise.resolve({ data: null }),
    supabase
      .from("interacoes")
      .select("id, tipo, nota, criado_em, autor_id, perfis(nome)", { count: "exact" })
      .eq("cliente_id", id)
      .order("criado_em", { ascending: false })
      .limit(nHistorico),
    tarefasDoCliente(false).order("data_limite", { ascending: true, nullsFirst: false }).limit(MAX_POR_FAZER),
    tarefasDoCliente(true).order("concluida_em", { ascending: false, nullsFirst: false }).limit(FEITAS_RECENTES),
    // propostas deste lead (CRM Pro), da mais recente para a mais antiga
    supabase
      .from("propostas")
      .select("id, token, titulo, total, estado, validade, criado_em, respondida_em, aceite_por, autor_id")
      .eq("cliente_id", id)
      .order("criado_em", { ascending: false })
      .limit(20),
    // de onde veio (?de=instagram, migração 35). Pedido à parte: antes da migração a coluna
    // não existe, vem um erro e a ficha mostra-se na mesma, só sem o sítio.
    cliente.origem === "formulario" || cliente.origem === "anuncio"
      ? supabase.from("clientes").select("canal").eq("id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    // próximas reuniões marcadas online (/m/<slug>, migração 36)
    supabase
      .from("marcacoes")
      .select("id, inicio, nota")
      .eq("cliente_id", id)
      .eq("estado", "marcada")
      .gte("fim", new Date().toISOString())
      .order("inicio")
      .limit(10),
    // documentos do lead (migração 39), do mais recente para o mais antigo, com quem carregou
    supabase
      .from("documentos")
      .select("id, nome, categoria, tamanho, tipo_mime, criado_em, autor_id, perfis(nome)")
      .eq("cliente_id", id)
      .order("criado_em", { ascending: false })
      .limit(200),
    // espaço usado por TODA a empresa ("X de 200 MB"): o comercial só vê os documentos dos seus
    // leads pelo RLS, por isso soma-se com a chave secreta (só os tamanhos, nada mais)
    criarClienteAdmin().from("documentos").select("tamanho").eq("empresa_id", perfil.empresa_id).limit(100000),
    // e-mails trocados com o lead (enviados pelo CRM; recebidos na Fase 3), do mais recente para o mais antigo
    supabase
      .from("emails")
      .select("id, direcao, de, assunto, corpo, anexos, message_id, enviado_em, perfis(nome)")
      .eq("cliente_id", id)
      .order("enviado_em", { ascending: false })
      .limit(50),
    // a conta de e-mail ligada da própria pessoa (sem a password; a tabela não é visível ao browser)
    criarClienteAdmin()
      .from("contas_email")
      .select("email, nome_remetente, assinatura")
      .eq("perfil_id", perfil.id)
      .maybeSingle(),
    // os modelos de e-mail da pessoa (página E-mails, migração 43), para "Usar um modelo"
    supabase.from("email_modelos").select("id, nome, assunto, corpo").eq("perfil_id", perfil.id).order("nome").limit(100),
    // quando a caixa de e-mail foi vista pela última vez (migração 42). Pedido à parte: se as colunas
    // não existirem, vem um erro e a ficha mostra-se na mesma, só sem esta linha.
    criarClienteAdmin()
      .from("contas_email")
      .select("sincronizada_em, erro_sincronizacao")
      .eq("perfil_id", perfil.id)
      .maybeSingle(),
    // etiquetas da empresa e as deste lead (migração 48)
    supabase.from("etiquetas").select("id, nome, cor").order("nome").limit(MAX_ETIQUETAS),
    supabase.from("clientes_etiquetas").select("etiqueta_id").eq("cliente_id", id),
  ]);
  const camposEmpresa = await pedidoCampos;
  const modelosEmail = modelosRes.data ?? [];
  const sincronizacao = sincRes.data
    ? { em: sincRes.data.sincronizada_em, erro: sincRes.data.erro_sincronizacao }
    : null;
  const emails = emailsRes.data ?? [];
  const contaEmail = contaRes.data ?? null;
  const documentos = documentosRes.data ?? [];
  const espacoUsado = (espacoRes.data ?? []).reduce((soma, d) => soma + d.tamanho, 0);
  const marcacoes = marcacoesRes.data ?? [];
  const diasLivres = await horasLivresDaEquipa(supabase, perfil.empresa_id);
  const canal = nomeCanal(canalRes.data?.canal);
  // outro lead com o mesmo email ou telefone (ex.: a pessoa preencheu o formulário duas vezes)
  const duplicado = await procurarDuplicado(supabase, { email: cliente.email ?? "", telefone: cliente.telefone ?? "" }, cliente.id);
  const propostas = propostasRes.data ?? [];
  // a própria pessoa aparece como "(eu)" na escolha do responsável
  const membros = eAdmin
    ? (membrosRes.data ?? []).map((m) => (m.id === perfil.id ? { ...m, nome: `${m.nome} (eu)` } : m))
    : null;
  const listaTarefas = [...(porFazerRes.data ?? []), ...(feitasRes.data ?? [])];
  const porFazer = porFazerRes.count ?? 0;
  // tarefas que não aparecem aqui (por fazer além das 50, feitas mais antigas)
  const tarefasEscondidas = porFazer + (feitasRes.count ?? 0) - listaTarefas.length;

  // o histórico vem do mais recente para o mais antigo: o primeiro que não é automático
  const ultimoContacto = (interacoes ?? []).find((i) => i.tipo !== "sistema");
  const est = obterEstado(cliente.estado);

  const responsavel = cliente.perfis?.nome;

  // separadores da ficha (o 1.º é o de entrada). O número ao lado diz quantos há.
  const seccoes = [
    { chave: "atividade", texto: "Atividade", numero: porFazer + marcacoes.length },
    { chave: "emails", texto: "E-mails", numero: emails.length },
    { chave: "documentos", texto: "Documentos e propostas", numero: documentos.length + propostas.length },
    { chave: "dados", texto: "Dados" },
  ];
  // separador de entrada (depois quem escolhe é o browser, sem voltar ao servidor: components/Separadores.js).
  // ?proposta=nova vem de criar uma proposta: abre logo o separador das propostas
  const ativa = seccoes.some((s) => s.chave === sec) ? sec : proposta ? "documentos" : "atividade";

  return (
    <div className={styles.pagina}>
      <Link href="/painel/clientes" className={styles.voltar}>
        Leads
      </Link>

      {juntou && (
        <p className="alerta alerta-sucesso" role="status">
          Leads juntos. O histórico, as tarefas, os e-mails e os documentos estão todos aqui.
        </p>
      )}

      {duplicado && (
        <div className={`alerta ${styles.avisoDuplicado}`} role="status">
          <p>
            Parece repetido: <Link href={`/painel/clientes/${duplicado.id}`}>{duplicado.nome}</Link> tem o mesmo{" "}
            {duplicado.campo === "email" ? "email" : "telefone"}.
            {/* os leads da Entrada (sem responsável) não se juntam: atribui-se primeiro */}
            {cliente.responsavel_id ? " Se for a mesma pessoa, junta os dois." : " Atribui este lead para os poderes juntar."}
          </p>
          {cliente.responsavel_id && <BotaoJuntar id={cliente.id} outroId={duplicado.id} />}
        </div>
      )}

      {/* ---------- cabeçalho grande do cliente ---------- */}
      <header className={`entrar ${styles.cabecalhoFicha}`} style={{ "--cor": est.cor }}>
        <div className={styles.identidade}>
          <div className={styles.nomeMeta}>
            <div className={styles.linhaNome}>
              <h1>{cliente.nome}</h1>
              <span className={styles.etiquetaEstado}>{est.texto}</span>
            </div>
            {/* porque se perdeu (migração 49); os perdidos antigos não têm motivo */}
            {cliente.estado === "perdido" && (
              <p className={styles.motivoPerda}>
                Motivo da perda: <strong>{textoMotivo(cliente.motivo_perda, cliente.motivo_perda_texto)}</strong>
              </p>
            )}
            <p className={styles.meta}>
              {cliente.origem === "anuncio"
                ? `Chegou por um anúncio${canal ? ` do ${canal}` : ""}`
                : cliente.origem !== "formulario"
                ? "Adicionado à mão"
                : canalRes.data?.canal === "marcacoes"
                  ? "Chegou pelas marcações online"
                  : `Chegou pelo formulário público${canal ? ` (${canal})` : ""}`}{" "}
              em{" "}
              {formatarData(cliente.criado_em)}
              {/* último contacto registado (nota, chamada, email, reunião ou WhatsApp; os automáticos não contam) */}
              {" · "}
              {ultimoContacto ? `Último contacto ${tempoRelativo(ultimoContacto.criado_em)}` : "Ainda sem contactos registados"}
            </p>

            {/* etiquetas do lead: pastilhas + botão para as mudar (components/clientes/EtiquetasLead.js) */}
            <EtiquetasLead
              clienteId={cliente.id}
              etiquetas={etiquetasRes.data ?? []}
              escolhidas={(etiquetasLeadRes.data ?? []).map((e) => e.etiqueta_id)}
            />

            {/* contactos clicáveis: mailto abre o email, tel liga (no telemóvel) */}
            <div className={styles.contactos}>
              {/* email: abre o separador E-mails, para escrever pelo CRM */}
              {cliente.email && (
                <LinkSeparador chave="emails" className={styles.contacto}>
                  <Icone nome="email" tamanho={15} />
                  {cliente.email}
                </LinkSeparador>
              )}
              {cliente.telefone && (
                <a href={linkTelefone(cliente.telefone)} className={styles.contacto}>
                  <Icone nome="telemovel" tamanho={15} />
                  {formatarTelefone(cliente.telefone)}
                </a>
              )}
              {cliente.telefone && (
                <BotaoWhatsapp
                  clienteId={cliente.id}
                  nome={cliente.nome}
                  telefone={cliente.telefone}
                  empresa={empresa.nome}
                  eu={perfil.nome}
                  className={`${styles.contacto} ${styles.contactoWhatsapp}`}
                />
              )}
              {!cliente.email && !cliente.telefone && (
                <span className={styles.semContactos}>Sem contactos registados</span>
              )}
            </div>
          </div>
        </div>

        {/* à direita: valor previsto, responsável e botões para mudar de fase */}
        <div className={styles.resumoCliente}>
          <div className={styles.numerosCliente}>
            <div>
              <small>Valor previsto</small>
              <strong>{cliente.valor_previsto !== null ? formatarEuros(cliente.valor_previsto) : "—"}</strong>
            </div>
            <div>
              <small>Responsável</small>
              <span className={styles.responsavel}>
                {responsavel ? (
                  responsavel
                ) : (
                  <em>Por atribuir</em>
                )}
              </span>
            </div>
          </div>
          <BotoesFase cliente={{ id: cliente.id, estado: cliente.estado, nome: cliente.nome }} grande className={styles.fases} />
        </div>
      </header>

      {/* ---------- separadores: só a secção escolhida aparece (antes era tudo numa página enorme) ---------- */}
      <Separadores seccoes={seccoes} inicial={ativa} rotulo="Secções do lead">
      <div className={styles.conteudoSeccao}>
        {/* Atividade: tarefas e reuniões à esquerda, histórico à direita */}
        <Painel chave="atividade">
          <div className={styles.colunas}>
            <div className={styles.coluna}>
              <section className={`entrar ${styles.cartao}`}>
                <header className={styles.topoCartao}>
                  <h2>
                    Tarefas <span>{porFazer} por fazer</span>
                  </h2>
                </header>
                <FormTarefa clienteId={cliente.id} />
                <ListaTarefas
                  tarefas={listaTarefas}
                  mensagemVazia="Sem tarefas para este lead."
                  membros={membros}
                  perfilId={perfil.id}
                />
                {tarefasEscondidas > 0 && (
                  <p className={styles.notaTarefas}>
                    {tarefasEscondidas === 1 ? "Há mais 1 tarefa" : `Há mais ${tarefasEscondidas} tarefas`} deste lead
                    (as feitas mais antigas) que não aparecem aqui.
                  </p>
                )}
              </section>
              <section className={`entrar ${styles.cartao}`}>
                <header className={styles.topoCartao}>
                  <h2>
                    Reuniões {marcacoes.length > 0 && <span>{marcacoes.length}</span>}
                  </h2>
                </header>
                {marcacoes.length > 0 ? (
                  <ul className={styles.marcacoes}>
                    {marcacoes.map((m) => (
                      <li key={m.id}>
                        <div>
                          <strong>{textoMarcacao(m.inicio)}</strong>
                          {m.nota && <p>{m.nota}</p>}
                        </div>
                        <BotaoCancelarMarcacao id={m.id} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.notaTarefas}>Não há reuniões marcadas com este lead.</p>
                )}
                <details className={styles.marcarReuniao} open={marcacoes.length === 0}>
                  <summary>Marcar reunião</summary>
                  <FormMarcarReuniao clienteId={cliente.id} dias={diasLivres} />
                </details>
              </section>
            </div>
          <div className={`entrar ${styles.cartao}`}>
            <Historico
              clienteId={cliente.id}
              interacoes={interacoes ?? []}
              total={totalHistorico ?? 0}
              linkMais={`/painel/clientes/${cliente.id}?historico=${nHistorico + HISTORICO}`}
              perfilId={perfil.id}
              eAdmin={eAdmin}
            />
          </div>
          </div>
        </Painel>

        {/* E-mails: escrever à esquerda, a conversa à direita */}
        <Painel chave="emails">
          <EmailsLead
            clienteId={cliente.id}
            para={cliente.email}
            nome={cliente.nome}
            empresa={empresa.nome}
            eu={perfil.nome}
            inicio={perfil.email_modelo}
            conta={contaEmail}
            documentos={documentos.map(({ id, nome, tamanho }) => ({ id, nome, tamanho }))}
            modelos={modelosEmail}
            emails={emails}
            sincronizacao={sincronizacao}
            alternativa={
              !cliente.email ? (
                <p className={styles.notaTarefas}>
                  Este lead não tem e-mail. Acrescenta-o no separador <LinkSeparador chave="dados">Dados</LinkSeparador>.
                </p>
              ) : (
                <div className={styles.semConta}>
                  <p>
                    Para enviar e-mails pelo CRM, liga primeiro a tua conta de e-mail (Gmail ou o e-mail da empresa). Os
                    e-mails saem em teu nome e ficam guardados aqui.
                  </p>
                  <Link href="/painel/conta?sec=email" className="botao">
                    Ligar a minha conta
                  </Link>
                </div>
              )
            }
          />
        </Painel>

        {/* Documentos: ficheiros do lead e propostas lado a lado */}
        <Painel chave="documentos">
          <div className={styles.colunas}>
          <section id="documentos" className={`entrar ${styles.cartao}`}>
            <Documentos
              clienteId={cliente.id}
              documentos={documentos}
              pro={plano.pro}
              perfilId={perfil.id}
              eAdmin={eAdmin}
              usado={espacoUsado}
            />
          </section>
          <section id="propostas" className={`entrar ${styles.cartao}`}>
            <header className={`${styles.topoCartao} ${styles.topoComBotao}`}>
              <h2>
                Propostas {propostas.length > 0 && <span>{propostas.length}</span>}
              </h2>
              {plano.pro ? (
                <Link href={`/painel/clientes/${cliente.id}/proposta`} className="botao botao-secundario">
                  <Icone nome="documento" tamanho={15} />
                  Nova proposta
                </Link>
              ) : (
                <EtiquetaPro />
              )}
            </header>
            {plano.pro || propostas.length > 0 ? (
              <ListaPropostas
                propostas={propostas}
                clienteId={cliente.id}
                nomeCliente={cliente.nome}
                telefone={cliente.telefone}
                perfilId={perfil.id}
                eAdmin={eAdmin}
                destacarNova={proposta === "nova"}
              />
            ) : (
              <p className={styles.notaTarefas}>
                Com o CRM Pro crias orçamentos, envias o link e o cliente aceita online. O lead passa sozinho a Ativo.
              </p>
            )}
          </section>
          </div>
        </Painel>

        {/* Dados: o formulário do lead à esquerda; respostas, RGPD e apagar à direita */}
        <Painel chave="dados">
          <div className={styles.colunas}>
            <section className={`entrar ${styles.cartao}`}>
              <header className={styles.topoCartao}>
                <h2>Dados do lead</h2>
              </header>
              <FormCliente cliente={cliente} membros={membros} campos={camposEmpresa} />
            </section>
            <div className={styles.coluna}>
                {/* respostas às perguntas extra do formulário público (se o lead veio de lá) */}
                {cliente.respostas?.length > 0 && (
                  <section className={`entrar ${styles.cartao}`} style={{ "--atraso": "40ms" }}>
                    <header className={styles.topoCartao}>
                      <h2>Respostas do formulário</h2>
                    </header>
                    <dl className={styles.respostas}>
                      {cliente.respostas.map((r, i) => (
                        <div key={i}>
                          <dt>{r.pergunta}</dt>
                          <dd>
                            {/* sites e emails das perguntas "Site ou link" e "Email" abrem-se com um clique */}
                            {/^https?:\/\/\S+$/.test(r.resposta) ? (
                              <a href={r.resposta} target="_blank" rel="noopener noreferrer nofollow">
                                {r.resposta}
                              </a>
                            ) : eEmail(r.resposta) ? (
                              <a href={`mailto:${r.resposta}`}>{r.resposta}</a>
                            ) : (
                              r.resposta
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}

                {/* RGPD: o lead pode pedir uma cópia de tudo o que a empresa guarda sobre ele */}
                <section className={`entrar ${styles.zonaDados}`} style={{ "--atraso": "80ms" }}>
                  <div>
                    <strong>Dados pessoais</strong>
                    <p>Se este lead pedir os seus dados (RGPD), descarrega tudo o que o CRM guarda sobre ele.</p>
                  </div>
                  {/* <a> normal (não <Link>) porque descarrega um ficheiro */}
                  <a href={`/painel/clientes/${cliente.id}/dados`} className="botao botao-secundario" download>
                    <Icone nome="folha" tamanho={15} /> Descarregar
                  </a>
                </section>

                <section className={`entrar ${styles.zonaPerigo}`} style={{ "--atraso": "100ms" }}>
                  <div>
                    <strong>Apagar este lead</strong>
                    <p>Apaga também as notas, as tarefas e os documentos. Não dá para desfazer.</p>
                  </div>
                  <BotaoApagarCliente id={cliente.id} nome={cliente.nome} />
                </section>
          
            </div>
          </div>
        </Painel>
      </div>
      </Separadores>
    </div>
  );
}
