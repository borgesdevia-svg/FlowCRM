// Horas ocupadas no Google Calendar do dono da empresa, com cache (página pública /m/<slug> e
// validação de marcar). Só SERVIDOR.
//
// Porquê unstable_cache e não "use cache": este projeto não liga o cacheComponents (preciso para
// "use cache"), e a documentação do Next 16 (node_modules/next/dist/docs/.../unstable_cache.md)
// mantém o unstable_cache para dados que não vêm de fetch() do Next.
//
// O que fica na cache é SÓ a lista de horas ocupadas ([{ inicio, fim }]) de cada empresa, durante
// 90 s. O access token nunca entra na cache nem é devolvido: fica na memória do servidor
// (lib/google/sincronizar.js, ~50 min). Se a Google falhar devolve [] (e isso também fica 90 s).

import { unstable_cache } from "next/cache";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { googleConfigurado } from "@/lib/google/calendario";
import { ocupadosNaGoogle } from "@/lib/google/sincronizar";

const DIA = 86400000;
const CACHE_SEGUNDOS = 90;

// de ontem até 93 dias à frente (o máximo de "dias à frente" das marcações é 90, mais folga)
const lerOcupados = unstable_cache(
  async (empresaId) => {
    const agora = Date.now();
    return ocupadosNaGoogle({ admin: criarClienteAdmin(), empresaId, de: agora - DIA, ate: agora + 93 * DIA });
  },
  ["google-ocupados-empresa"],
  { revalidate: CACHE_SEGUNDOS },
);

// Recebe só o id da empresa; devolve só as horas ocupadas.
export async function ocupadosDaEmpresa(empresaId) {
  if (!googleConfigurado() || !empresaId) return [];
  try {
    return await lerOcupados(String(empresaId));
  } catch (e) {
    console.error("Google: horas ocupadas indisponíveis", e?.message ?? e);
    return [];
  }
}
