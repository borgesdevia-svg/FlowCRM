"use server";
// Server Action do Google Calendar (A minha conta › Perfil): desligar a conta Google.
// Antes de revogar, tira do calendário os eventos FUTUROS que o CRM lá pôs (os passados ficam,
// como registo). Depois revoga o token na Google e apaga-o da base de dados.
// Cada pessoa só desliga a SUA conta (o perfil vem da sessão, nunca do browser).

import { revalidatePath } from "next/cache";
import { obterSessao } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { decifrar } from "@/lib/email/cifra";
import { apagarEvento, googleConfigurado, renovarToken, revogarToken } from "@/lib/google/calendario";

const MAX_EVENTOS_A_TIRAR = 100;

export async function desligarGoogle() {
  const { perfil } = await obterSessao();
  if (!googleConfigurado()) return { erro: "A ligação ao Google Calendar não está disponível." };

  const admin = criarClienteAdmin();
  const { data: conta } = await admin.from("google_contas").select("perfil_id, refresh_token_cifrado").eq("perfil_id", perfil.id).maybeSingle();
  if (!conta) {
    revalidatePath("/painel/conta");
    return { sucesso: "A conta Google já estava desligada." };
  }

  let refreshToken = null;
  try {
    refreshToken = decifrar(conta.refresh_token_cifrado);
  } catch {
    refreshToken = null; // a chave mudou: já não dá para falar com a Google com este token
  }

  // 1) tirar do calendário os eventos futuros (o melhor possível: uma falha não impede desligar)
  const agora = new Date().toISOString();
  const { data: comEvento } = await admin
    .from("marcacoes")
    .select("id, google_evento_id")
    .eq("google_perfil_id", perfil.id)
    .not("google_evento_id", "is", null)
    .gt("fim", agora)
    .limit(MAX_EVENTOS_A_TIRAR);
  let ficaram = 0;
  if (refreshToken && comEvento?.length) {
    try {
      const token = await renovarToken({ refreshToken, clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET });
      for (const m of comEvento) {
        try {
          await apagarEvento({ token, eventoId: m.google_evento_id });
        } catch {
          ficaram++;
        }
      }
    } catch {
      ficaram = comEvento.length;
    }
  } else if (comEvento?.length) {
    ficaram = comEvento.length;
  }

  // 2) revogar o token na Google
  let revogado = !refreshToken;
  if (refreshToken) {
    try {
      revogado = await revogarToken({ token: refreshToken });
    } catch {
      revogado = false;
    }
  }

  // 3) apagar da base de dados: a conta, a ligação das marcações a este calendário e a fila
  await admin
    .from("marcacoes")
    .update({ google_evento_id: null, google_perfil_id: null, google_inicio: null, google_fim: null })
    .eq("google_perfil_id", perfil.id);
  await admin.from("google_falhas").delete().eq("perfil_id", perfil.id);
  const { error } = await admin.from("google_contas").delete().eq("perfil_id", perfil.id);
  if (error) return { erro: "Não foi possível desligar. Tenta outra vez." };

  revalidatePath("/painel/conta");
  const avisos = [];
  if (!revogado) avisos.push("A Google não respondeu: para tirar o acesso de vez, abre myaccount.google.com/permissions e remove o FlowCRM.");
  if (ficaram) avisos.push(`${ficaram === 1 ? "Ficou 1 reunião" : `Ficaram ${ficaram} reuniões`} no teu calendário: podes apagá-las à mão.`);
  return { sucesso: ["Conta Google desligada.", ...avisos].join(" ") };
}
