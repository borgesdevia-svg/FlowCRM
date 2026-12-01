import BarraTopo from "@/components/BarraTopo";
import Rodape from "@/components/Rodape";
import Destaque from "@/components/landing/Destaque";
import Tour from "@/components/landing/Tour";
import Funcionalidades from "@/components/landing/Funcionalidades";
import Vantagens from "@/components/landing/Vantagens";
import ComoFunciona from "@/components/landing/ComoFunciona";
import Precos from "@/components/landing/Precos";
import Perguntas from "@/components/landing/Perguntas";
import ChamadaFinal from "@/components/landing/ChamadaFinal";

// Landing page (rota "/"): a primeira página que um visitante vê.
// É um componente de servidor: o HTML é gerado no servidor e chega pronto ao browser.
// A ordem das secções responde, por ordem, às perguntas de quem chega:
// o que é e como é por dentro? -> quanto custa? -> o que faz? -> como começo? -> porquê usar? -> dúvidas -> chamada final
// Toda a página tem o mesmo fundo; o verde fica só para botões e pequenos realces.
// Espaço entre secções: 112px em cima (80px no telemóvel), sempre igual.
export default function Inicio() {
  return (
    <>
      <BarraTopo />
      <main>
        <Destaque />
        <Tour />
        <Precos />
        <Funcionalidades />
        <ComoFunciona />
        <Vantagens />
        <Perguntas />
        <ChamadaFinal />
      </main>
      <Rodape />
    </>
  );
}
