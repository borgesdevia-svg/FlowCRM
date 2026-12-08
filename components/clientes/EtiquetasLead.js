"use client";
// Etiquetas na ficha do lead: as pastilhas e um botão que abre a lista para pôr ou tirar.
// Cada toque guarda logo (Server Action definirEtiquetasLead); se falhar, volta ao que estava.
// Qualquer pessoa que vê o lead pode mudar as suas etiquetas; criá-las é só para o admin
// (na lista de leads, «Filtros» › «Gerir etiquetas»).

import { useEffect, useRef, useState, useTransition } from "react";
import Pastilhas from "@/components/clientes/Pastilhas";
import Icone from "@/components/Icone";
import { corEtiqueta } from "@/lib/etiquetas";
import { definirEtiquetasLead } from "@/lib/acoes/etiquetas";
import styles from "./EtiquetasLead.module.css";

export default function EtiquetasLead({ clienteId, etiquetas, escolhidas }) {
  const [ids, setIds] = useState(escolhidas);
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const caixa = useRef(null);

  // quando o servidor manda outra lista (ex.: depois de guardar), acompanha
  const chave = escolhidas.join(",");
  const [vista, setVista] = useState(chave);
  if (vista !== chave) {
    setVista(chave);
    setIds(escolhidas);
  }

  // fechar ao carregar fora ou com Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => caixa.current && !caixa.current.contains(e.target) && setAberto(false);
    const tecla = (e) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  if (etiquetas.length === 0) return null;

  function alternar(id) {
    const antes = ids;
    const novas = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    setIds(novas);
    setErro("");
    iniciar(async () => {
      const r = await definirEtiquetasLead(clienteId, novas);
      if (r?.erro) {
        setIds(antes);
        setErro(r.erro);
      }
    });
  }

  return (
    <div className={styles.etiquetas} ref={caixa}>
      <Pastilhas etiquetas={etiquetas} ids={ids} />
      <button
        type="button"
        className={styles.botao}
        aria-expanded={aberto}
        aria-haspopup="true"
        onClick={() => setAberto((a) => !a)}
      >
        <Icone nome="etiqueta" tamanho={13} />
        {ids.length ? "Mudar" : "Etiquetas"}
      </button>

      {aberto && (
        <div className={styles.menu} role="group" aria-label="Etiquetas deste lead">
          {etiquetas.map((e) => {
            const tem = ids.includes(e.id);
            return (
              <label key={e.id} className={styles.opcao}>
                <input type="checkbox" checked={tem} onChange={() => alternar(e.id)} />
                <span className={styles.bolinha} style={{ "--cor-etiqueta": corEtiqueta(e.cor) }} aria-hidden="true" />
                <span className={styles.nome}>{e.nome}</span>
              </label>
            );
          })}
          <p className={styles.estado} aria-live="polite">
            {pendente ? "A guardar…" : erro ? "" : "Fica guardado logo."}
          </p>
        </div>
      )}
      {erro && (
        <span className={styles.erro} role="alert">
          {erro}
        </span>
      )}
    </div>
  );
}
