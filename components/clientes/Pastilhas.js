// Pastilhas das etiquetas de um lead (lista e ficha). Sem estado: serve no servidor e no browser.
//  - etiquetas: as da empresa [{ id, nome, cor }]
//  - ids: as que o lead tem
//  - max: quantas mostrar antes de "+N" (a lista mostra poucas para não alargar a linha)

import { corEtiqueta } from "@/lib/etiquetas";
import styles from "./Pastilhas.module.css";

export function Pastilha({ etiqueta, className = "" }) {
  return (
    <span className={`${styles.pastilha} ${className}`} style={{ "--cor-etiqueta": corEtiqueta(etiqueta.cor) }}>
      {etiqueta.nome}
    </span>
  );
}

export default function Pastilhas({ etiquetas, ids, max = Infinity, className = "" }) {
  const doLead = etiquetas.filter((e) => ids.includes(e.id));
  if (doLead.length === 0) return null;
  const visiveis = doLead.slice(0, max);
  const resto = doLead.length - visiveis.length;
  return (
    <span className={`${styles.pastilhas} ${className}`}>
      {visiveis.map((e) => (
        <Pastilha key={e.id} etiqueta={e} />
      ))}
      {resto > 0 && (
        <span className={styles.mais} title={doLead.slice(max).map((e) => e.nome).join(", ")}>
          +{resto}
        </span>
      )}
    </span>
  );
}
