// Apaga do Storage os ficheiros "esquecidos": enviados pelo browser mas sem documento guardado
// (a pessoa fechou a página a meio do carregamento). Só SERVIDOR.
// Corre uma vez por dia (pg_cron -> /api/documentos/limpar, migração 46).
// A função documentos_esquecidos só devolve ficheiros com mais de 1 dia, por isso um
// carregamento que ainda está a decorrer nunca é apagado.

import { criarClienteAdmin } from "@/lib/supabase/admin";

const POR_VEZ = 500; // ficheiros por ronda
const MAX_RONDAS = 10; // no máximo 5000 por dia; o que sobrar fica para o dia seguinte

export async function limparDocumentosEsquecidos() {
  const admin = criarClienteAdmin();
  let apagados = 0;

  for (let ronda = 0; ronda < MAX_RONDAS; ronda++) {
    const { data, error } = await admin.rpc("documentos_esquecidos", { p_limite: POR_VEZ });
    if (error) throw error;
    const caminhos = (data ?? []).map((d) => d.caminho);
    if (!caminhos.length) break;

    const { data: removidos, error: erroRemover } = await admin.storage.from("documentos").remove(caminhos);
    if (erroRemover) throw erroRemover;
    apagados += removidos?.length ?? 0;

    // se nada saiu, não vale a pena pedir outra vez a mesma lista
    if (!removidos?.length || caminhos.length < POR_VEZ) break;
  }

  return { apagados };
}
