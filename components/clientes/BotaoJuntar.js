"use client";
// Botão "Juntar" do aviso "Parece repetido" na ficha do lead: abre a janela que junta os dois
// (components/clientes/JanelaJuntar.js). O lead aberto fica por defeito.

import { useState } from "react";
import JanelaJuntar from "./JanelaJuntar";

export default function BotaoJuntar({ id, outroId, className = "botao botao-secundario" }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setAberta(true)}>
        Juntar
      </button>
      {aberta && <JanelaJuntar ids={[id, outroId]} aoFechar={() => setAberta(false)} />}
    </>
  );
}
