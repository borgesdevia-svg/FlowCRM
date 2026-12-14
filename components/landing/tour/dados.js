// Os dados inventados da visita guiada (não são clientes reais) e batem certo entre páginas.
// Valores fixos: o servidor e o browser desenham exatamente o mesmo (sem erro de hidratação).

// As páginas da visita, por ordem (o separador, o endereço na barra e a legenda).
export const ECRAS = [
  {
    separador: "Visão geral",
    url: "flowcrm.app/painel",
    titulo: "O que importa, num relance",
    texto: "Os teus leads, os negócios e o que há para hoje.",
  },
  {
    separador: "Leads",
    url: "flowcrm.app/painel/clientes",
    titulo: "Todos os leads numa lista",
    texto: "Quem são, de onde vieram, em que fase estão e quanto valem.",
  },
  {
    separador: "Ficha",
    url: "flowcrm.app/painel/clientes/marta-silva",
    titulo: "A história de cada lead",
    texto: "Chamadas, reuniões e notas, tudo guardado.",
  },
  {
    separador: "Pipeline",
    url: "flowcrm.app/painel/pipeline",
    titulo: "Cada negócio na sua fase",
    texto: "Arrasta o lead e ele avança de fase.",
  },
  {
    separador: "Tarefas",
    url: "flowcrm.app/painel/tarefas",
    titulo: "Nada fica esquecido",
    texto: "Lembretes com hora. Riscas quando está feito.",
  },
  {
    separador: "Formulário",
    url: "flowcrm.app/painel/formulario",
    titulo: "Quem preenche, entra como lead",
    texto: "Um formulário para o teu site, ligado ao CRM.",
  },
  {
    separador: "Configurações",
    url: "flowcrm.app/painel/configuracoes",
    titulo: "O CRM à maneira da tua empresa",
    texto: "Experimenta: muda o tema, o gráfico e a cor.",
  },
];

// índice da página das Configurações (a última; tem controlos a sério)
export const ECRA_CONFIG = ECRAS.length - 1;

// Menu lateral da app. "ecras" diz que páginas da visita pertencem a cada item.
export const MENU = [
  {
    nome: "Visão geral",
    ecras: [0],
    d: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
  },
  {
    nome: "Leads",
    ecras: [1, 2],
    d: "M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1 M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7 M20 20v-1a4 4 0 0 0-3-3.9",
  },
  {
    nome: "Pipeline",
    ecras: [3],
    d: "M4 5h4v14H4z M10 5h4v9h-4z M16 5h4v6h-4z",
  },
  {
    nome: "Tarefas",
    ecras: [4],
    d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M8 12l3 3 5-6",
  },
  { nome: "Formulário", ecras: [5], d: "M5 4h14v16H5z M9 9h6 M9 13h6 M9 17h3" },
  {
    nome: "Configurações",
    ecras: [6],
    d: "M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4",
  },
];

// Contactos do site por dia nos últimos 30 dias (o último é hoje, 4 dez).
export const CONTACTOS = [
  2, 3, 2, 4, 3, 3, 5, 4, 3, 5, 4, 6, 4, 5, 3, 4, 3, 4, 3, 6, 5, 7, 6, 8, 7, 9,
  8, 11, 10, 12,
];
export const INICIO = { 7: "28 nov", 14: "21 nov", 30: "5 nov" }; // primeiro dia de cada período

// opções dos controlos da página de Configurações
export const TEMAS = [
  { valor: "escuro", nome: "Escuro" },
  { valor: "claro", nome: "Claro" },
];
export const TIPOS = [
  { valor: "linha", nome: "Linha" },
  { valor: "barras", nome: "Barras" },
];
export const PERIODOS = [
  { valor: 7, nome: "7 d", rotulo: "7 dias" },
  { valor: 14, nome: "14 d", rotulo: "14 dias" },
  { valor: 30, nome: "30 d", rotulo: "30 dias" },
];
export const CORES = [
  { valor: "verde", nome: "Verde" },
  { valor: "azul", nome: "Azul" },
  { valor: "violeta", nome: "Violeta" },
];
// o aspeto com que a janela começa (antes de mexer nas Configurações)
export const ASPETO_INICIAL = {
  tema: "escuro",
  cor: "verde",
  tipo: "linha",
  dias: 14,
};

// Os 5 leads (os mesmos em todas as páginas).
export const LEADS = [
  {
    nome: "Marta Silva",
    empresa: "Ótica Silva",
    cidade: "Braga",
    estado: "negociacao",
    origem: "Formulário do site",
    ultimo: "Hoje",
    valor: "2 400 €",
  },
  {
    nome: "Oficina Lopes",
    empresa: "Auto Lopes",
    cidade: "Porto",
    estado: "negociacao",
    origem: "Indicação",
    ultimo: "2 dez",
    valor: "3 500 €",
  },
  {
    nome: "Padaria Central",
    empresa: "Padaria Central",
    cidade: "Aveiro",
    estado: "novo",
    origem: "Formulário do site",
    ultimo: "Hoje",
    valor: "1 200 €",
  },
  {
    nome: "Studio Mar",
    empresa: "Studio Mar",
    cidade: "Lisboa",
    estado: "ativo",
    origem: "Instagram",
    ultimo: "29 nov",
    valor: "2 800 €",
  },
  {
    nome: "Café Ribeira",
    empresa: "Café Ribeira",
    cidade: "Porto",
    estado: "ativo",
    origem: "Indicação",
    ultimo: "27 nov",
    valor: "650 €",
  },
];
export const ESTADOS = { novo: "Novo", negociacao: "Em negociação", ativo: "Ativo" };

// ---------- Visão geral ----------

// os números com que a Visão geral começa (depois vão mudando enquanto se vê)
export const NUMEROS_INICIAIS = { leads: 5, negocios: 2, tarefas: 4, valor: 5900 };

// as tarefas de hoje (Visão geral e Tarefas)
export const TAREFAS_HOJE = [
  { titulo: "Ligar à Marta Silva", hora: "09:30", feita: true },
  { titulo: "Enviar proposta à Oficina Lopes", hora: "11:00", feita: true },
  { titulo: "Preparar contrato", hora: "16:00" },
  { titulo: "Reunião com a Padaria Central", hora: "17:30" },
];

// ---------- Leads ----------

export const FILTROS_LEADS = [
  { nome: "Todos", n: 5, ativo: true },
  { nome: "Novo", n: 1 },
  { nome: "Em negociação", n: 2 },
  { nome: "Ativo", n: 2 },
];

// ---------- Ficha (a Marta Silva) ----------

export const HISTORICO_MARTA = [
  {
    quando: "Hoje",
    texto: "Enviar contrato até sexta.",
    tipo: "Tarefa",
    nova: true,
  },
  {
    quando: "1 dez",
    texto: "Reunião: gostou do plano anual.",
    tipo: "Reunião",
  },
  {
    quando: "29 nov",
    texto: "Chamada: quer orçamento para as 3 lojas.",
    tipo: "Chamada",
  },
  {
    quando: "27 nov",
    texto: "Preencheu o formulário do site.",
    tipo: "Site",
  },
];
export const FASES = ["Novo", "Em negociação", "Ativo"];

// ---------- Pipeline ----------

// a Marta Silva (move: true) começa em "Novo" e desliza para "Em negociação"
export const COLUNAS_PIPELINE = [
  {
    nome: "Novo",
    cartoes: [
      {
        nome: "Padaria Central",
        empresa: "Aveiro",
        valor: "1 200 €",
        etiqueta: "Orçamento",
      },
      {
        nome: "Marta Silva",
        empresa: "Braga",
        valor: "2 400 €",
        etiqueta: "Contrato",
        move: true,
      },
    ],
  },
  {
    nome: "Em negociação",
    cartoes: [
      {
        nome: "Oficina Lopes",
        empresa: "Porto",
        valor: "3 500 €",
        etiqueta: "Proposta",
      },
    ],
  },
  {
    nome: "Ativo",
    cartoes: [
      {
        nome: "Studio Mar",
        empresa: "Lisboa",
        valor: "2 800 €",
        etiqueta: "Anual",
      },
      {
        nome: "Café Ribeira",
        empresa: "Porto",
        valor: "650 €",
        etiqueta: "Mensal",
      },
    ],
  },
];

// ---------- Tarefas ----------

export const TAREFAS_AMANHA = [
  { titulo: "Enviar contrato à Marta", hora: "10:00" },
  { titulo: "Pedir feedback ao Studio Mar", hora: "15:00" },
];
export const DIAS_SEMANA = [
  { d: "Seg", n: 1 },
  { d: "Ter", n: 2 },
  { d: "Qua", n: 3 },
  { d: "Qui", n: 4, hoje: true },
  { d: "Sex", n: 5 },
  { d: "Sáb", n: 6 },
  { d: "Dom", n: 7 },
];
export const CARGA_SEMANA = [2, 3, 1, 4, 2, 0, 0]; // tarefas por dia

// ---------- Formulário ----------

export const CAMPOS_FORMULARIO = [
  { rotulo: "Nome", valor: "Rui Costa" },
  { rotulo: "Email", valor: "rui@costa-design.pt" },
  { rotulo: "Telefone", valor: "912 345 678" },
];
export const PEDIDOS_RECEBIDOS = [
  { nome: "Rui Costa", quando: "Agora", novo: true },
  { nome: "Padaria Central", quando: "Hoje" },
  { nome: "Marta Silva", quando: "Hoje" },
];

// para onde aponta o "Copiar link" da página Formulário (a origem vem do browser)
export const CAMINHO_FORMULARIO = "/painel/formulario";
