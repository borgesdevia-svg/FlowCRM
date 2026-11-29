// Confirma que um pedido vem do pg_cron do Supabase (migrações 42 e 46).
// O cron envia "Authorization: Bearer <EMAIL_CRON_SEGREDO>"; sem o segredo certo, nada corre.
import { timingSafeEqual } from "node:crypto";

export function cronAutorizado(cabecalho) {
  const segredo = process.env.EMAIL_CRON_SEGREDO;
  if (!segredo) return false;
  const esperado = Buffer.from(`Bearer ${segredo}`);
  const recebido = Buffer.from(String(cabecalho ?? ""));
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}
