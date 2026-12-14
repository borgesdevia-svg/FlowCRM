"use client";
// Número que conta até ao valor. Quando a página fica visível (viva) conta de 0 até ao valor;
// depois, de cada vez que o valor muda, desliza do número que mostrava para o novo.
// Começa já no valor final (servidor e browser desenham o mesmo; sem JS fica certo).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const milhares = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// "menos movimento" ligado no sistema (e atualiza se mudar). No servidor: false.
function subscreverMenosMovimento(aviso) {
  const consulta = window.matchMedia("(prefers-reduced-motion: reduce)");
  consulta.addEventListener("change", aviso);
  return () => consulta.removeEventListener("change", aviso);
}
function useMenosMovimento() {
  return useSyncExternalStore(
    subscreverMenosMovimento,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

export default function Conta({ valor, viva, euro = false }) {
  const semMovimento = useMenosMovimento();
  const anima = viva && !semMovimento; // com "menos movimento" mostra logo o valor
  const [atual, setAtual] = useState(valor);
  const mostrado = useRef(valor); // o que está no ecrã neste momento
  const deFora = useRef(true); // a página estava escondida: a próxima vez conta desde 0
  // a página acabou de ficar visível: o número parte do 0 (acerto durante o render,
  // como recomenda o React, em vez de um setState dentro do efeito)
  const [animava, setAnimava] = useState(false);
  if (anima !== animava) {
    setAnimava(anima);
    if (anima) setAtual(0);
  }

  useEffect(() => {
    if (!anima) {
      // escondida (ou sem movimento): o render mostra o valor final diretamente
      if (!viva) deFora.current = true;
      mostrado.current = valor;
      return;
    }
    const de = deFora.current ? 0 : mostrado.current;
    const espera = deFora.current ? 300 : 0;
    const duracao = deFora.current ? 1300 : 900;
    deFora.current = false;
    mostrado.current = de;
    let pedido;
    let inicio;
    function passo(agora) {
      inicio ??= agora;
      const p = Math.min(1, Math.max(0, (agora - inicio) / duracao));
      const suave = 1 - Math.pow(1 - p, 3);
      const n = Math.round(de + (valor - de) * suave);
      mostrado.current = n;
      setAtual(n);
      if (p < 1) pedido = requestAnimationFrame(passo);
    }
    const timer = setTimeout(() => {
      pedido = requestAnimationFrame(passo);
    }, espera);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(pedido);
    };
  }, [valor, viva, anima]);

  const n = anima ? atual : valor;
  return <strong>{euro ? `${milhares(n)} €` : n}</strong>;
}
