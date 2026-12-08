import { obterSessao } from "@/lib/sessao";
import { obterEstado } from "@/lib/estados";
import { termoPesquisa } from "@/lib/texto";
import { obterOrdem } from "@/lib/ordemLeads";
import { argumentosRpc, lerFiltros, lerIds } from "@/lib/filtrosLeads";
import { dataLisboaCsv, gerarCsv, numeroCsv } from "@/lib/csv";
import { hojeEmPortugal } from "@/lib/datas";

// ROUTE HANDLER: em vez de uma página, este ficheiro devolve um ficheiro CSV para descarregar.
// Rota: GET /painel/clientes/exportar?<os mesmos filtros da lista>[&ids=<uuid>,<uuid>]
// Exporta os mesmos leads que a lista mostra (pesquisa, fase, responsável, etiquetas, origem,
// datas e ordem), ou só os selecionados se vier "ids".
// O RLS aplica-se (função leads_filtrados, migração 48): o admin exporta os da empresa,
// o comercial só os seus.

export async function GET(request) {
  const { supabase, eAdmin } = await obterSessao(); // sem sessão, manda para o login

  const parametros = request.nextUrl.searchParams;
  const filtros = lerFiltros(parametros, { eAdmin });
  const ordem = obterOrdem(filtros.ordem);
  // só os selecionados (até 500); "ids" presente mas sem nenhum válido não exporta nada
  const pedidosIds = parametros.has("ids") ? lerIds(parametros.get("ids")) : null;

  // ESCALA: o Supabase devolve no máximo 1000 linhas por pedido. Para exportar TODOS
  // os leads, pedimos em blocos de BLOCO (0-999, 1000-1999, ...) até vir um bloco incompleto.
  // A ordem tem desempate pelo id, para nenhum lead saltar ou repetir entre blocos.
  const BLOCO = 1000;
  // os selecionados exportam-se sejam de que fase ou filtro forem
  const args = pedidosIds ? argumentosRpc(lerFiltros({}), "") : argumentosRpc(filtros, termoPesquisa(filtros.q));
  const data = [];
  if (!pedidosIds || pedidosIds.length) {
    for (let inicio = 0; ; inicio += BLOCO) {
      let consulta = supabase
        .rpc("leads_filtrados", args)
        .select(
          "id, nome, email, telefone, estado, valor_previsto, origem, criado_em, perfis(nome), clientes_etiquetas(etiquetas(nome))"
        )
        .order(ordem.coluna, { ascending: ordem.ascendente, nullsFirst: false })
        .order("id", { ascending: true });
      if (pedidosIds) consulta = consulta.in("id", pedidosIds);

      const { data: bloco, error } = await consulta.range(inicio, inicio + BLOCO - 1);
      if (error) return new Response("Não foi possível exportar os leads.", { status: 500 });
      data.push(...bloco);
      if (bloco.length < BLOCO) break;
    }
  }

  const titulos = ["Nome", "Email", "Telefone", "Fase", "Valor previsto (€)", "Responsável", "Origem", "Etiquetas", "Criado em"];
  const linhas = data.map((c) => [
    c.nome,
    c.email,
    c.telefone,
    obterEstado(c.estado).texto,
    numeroCsv(c.valor_previsto),
    c.perfis?.nome ?? "Por atribuir",
    c.origem === "formulario" ? "Formulário" : "Manual",
    (c.clientes_etiquetas ?? [])
      .map((ce) => ce.etiquetas?.nome)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "pt"))
      .join(", "),
    dataLisboaCsv(c.criado_em), // só a data (AAAA-MM-DD), no dia de Portugal
  ]);

  // a coluna Telefone aceita o "+" dos números internacionais (lib/csv.js)
  const tipos = titulos.map((t) => (t === "Telefone" ? "telefone" : null));
  const csv = gerarCsv(titulos, linhas, tipos);
  const hoje = hojeEmPortugal();
  const nome = pedidosIds ? `leads-selecionados-${hoje}.csv` : `leads-${hoje}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      // "attachment" = o browser descarrega o ficheiro em vez de o mostrar
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store", // dados privados: não guardar em cache
    },
  });
}
