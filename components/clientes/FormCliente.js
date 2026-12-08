"use client";
// Formulário de cliente, usado para CRIAR e para EDITAR.
// Props:
//  - cliente: dados atuais (só na edição; na criação vem vazio)
//  - membros: lista da equipa para escolher o responsável (só o admin recebe)
//  - campos: os campos próprios da empresa (migração 51, lib/camposLeads.js); os valores do lead
//    vêm em cliente.campos
//  - comPrevia: mostra ao lado uma pré-visualização do cartão (página "Novo cliente")
//  - children: conteúdo extra por baixo da pré-visualização (ex.: uma dica)

import { lerEuros } from "@/lib/dinheiro";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { guardarCliente } from "@/lib/acoes/clientes";
import { ESTADOS, obterEstado, formatarEuros } from "@/lib/estados";
import Icone from "@/components/Icone";
import JanelaMotivoPerda from "./JanelaMotivoPerda";
import { textoMotivo } from "@/lib/motivosPerda";
import { MAX_TEXTO_CAMPO, nomeInput, opcoesDe, valorParaInput } from "@/lib/camposLeads";
import styles from "./FormCliente.module.css";

export default function FormCliente({ cliente = {}, membros = null, campos: camposProprios = [], comPrevia = false, children }) {
  const [estado, accao, pendente] = useActionState(guardarCliente, {});
  const erros = estado.erros ?? {};
  // depois de um erro mostramos o que a pessoa escreveu; senão, os dados do cliente
  const v = estado.valores ?? cliente;
  const aEditar = Boolean(cliente.id);

  // Pré-visualização: os campos NÃO são controlados pelo React (usam defaultValue).
  // Sempre que algo muda, lemos o formulário inteiro com FormData e guardamos uma cópia.
  const [previa, setPrevia] = useState(v);
  function atualizarPrevia(e) {
    setPrevia(Object.fromEntries(new FormData(e.currentTarget)));
  }

  // Motivo de perda: escolher «Perdido» abre a janela do motivo (só quando o lead ainda não
  // estava perdido). Cancelar volta a escolher a fase de antes. O motivo segue com o formulário.
  const jaPerdido = aEditar && cliente.estado === "perdido";
  const [motivo, setMotivo] = useState(null); // { motivo, texto } ou null
  const [pedirMotivo, setPedirMotivo] = useState(false);
  const faseAntes = useRef(v.estado ?? "novo");
  const grupoFases = useRef(null);

  function mudarFase(chave) {
    if (chave === "perdido" && !jaPerdido && !motivo) {
      setPedirMotivo(true);
      return;
    }
    faseAntes.current = chave;
    if (chave !== "perdido") setMotivo(null); // saiu de Perdido: o motivo já não conta
  }

  function cancelarMotivo() {
    setPedirMotivo(false);
    const anterior = grupoFases.current?.querySelector(`input[name="estado"][value="${faseAntes.current}"]`);
    if (anterior) {
      anterior.checked = true;
      setPrevia((p) => ({ ...p, estado: faseAntes.current }));
    }
  }

  const campos = (
    <>
      {estado.mensagem && <p className="alerta alerta-erro" role="alert">{estado.mensagem}</p>}

      {/* já existe um lead com o mesmo email ou telefone: avisa, mas deixa guardar na mesma */}
      {estado.duplicado && (
        <div className={`alerta ${styles.duplicado}`} role="alert">
          <p>
            Já existe{" "}
            <Link href={`/painel/clientes/${estado.duplicado.id}`} target="_blank">
              {estado.duplicado.nome}
            </Link>{" "}
            com {estado.duplicado.campo === "email" ? "este email" : "este telefone"}. Confirma que não é a mesma pessoa.
          </p>
          <input type="hidden" name="confirmar_duplicado" value={estado.duplicado.assinatura} />
        </div>
      )}

      {/* ---------- Contacto ---------- */}
      <fieldset className={styles.grupo}>
        <legend className={styles.tituloGrupo}>
          Contacto
        </legend>

        <div className="campo">
          <label htmlFor="nome">Nome</label>
          {/* caixa com um ícone dentro, à esquerda */}
          <div className="com-icone">
            <Icone nome="utilizador" tamanho={17} className="icone-campo" />
            <input
              id="nome"
              name="nome"
              placeholder="Nome da pessoa ou empresa"
              defaultValue={v.nome ?? ""}
              aria-invalid={!!erros.nome}
              autoFocus={!aEditar} // num cliente novo, o cursor começa logo aqui
            />
          </div>
          {erros.nome && <p className="erro-campo">{erros.nome}</p>}
        </div>

        <div className={styles.duasColunas}>
          <div className="campo">
            <label htmlFor="email">
              Email <span className={styles.opcional}>opcional</span>
            </label>
            <div className="com-icone">
              <Icone nome="email" tamanho={17} className="icone-campo" />
              <input id="email" name="email" type="email" placeholder="nome@exemplo.pt" defaultValue={v.email ?? ""} aria-invalid={!!erros.email} />
            </div>
            {erros.email && <p className="erro-campo">{erros.email}</p>}
          </div>
          <div className="campo">
            <label htmlFor="telefone">
              Telefone
            </label>
            <div className="com-icone">
              <Icone nome="telemovel" tamanho={17} className="icone-campo" />
              <input id="telefone" name="telefone" type="tel" required placeholder="912 345 678" defaultValue={v.telefone ?? ""} aria-invalid={!!erros.telefone} />
            </div>
            {erros.telefone && <p className="erro-campo">{erros.telefone}</p>}
          </div>
        </div>
      </fieldset>

      {/* ---------- Negócio ---------- */}
      <fieldset className={styles.grupo}>
        <legend className={styles.tituloGrupo}>
          Negócio
        </legend>

        {/* Fase: botões de opção (radio). Só um pode estar escolhido.
            Cada opção tem a cor do estado; o CSS realça a escolhida. */}
        <div className={styles.estados} role="radiogroup" aria-labelledby="titulo-fase" ref={grupoFases}>
          <p id="titulo-fase" className={styles.rotulo}>Fase</p>
          <div className={styles.opcoes}>
            {ESTADOS.map((e) => (
              <label key={e.chave} className={styles.opcao} style={{ "--cor": e.cor }}>
                <input
                  type="radio"
                  name="estado"
                  value={e.chave}
                  defaultChecked={(v.estado ?? "novo") === e.chave}
                  onChange={() => mudarFase(e.chave)}
                />
                <span>{e.texto}</span>
              </label>
            ))}
          </div>
          {motivo && (
            <p className={styles.motivo}>
              Motivo da perda: <strong>{textoMotivo(motivo.motivo, motivo.texto)}</strong>{" "}
              <button type="button" className={styles.mudarMotivo} onClick={() => setPedirMotivo(true)}>
                Mudar
              </button>
              <input type="hidden" name="motivo_perda" value={motivo.motivo} />
              <input type="hidden" name="motivo_perda_texto" value={motivo.texto} />
            </p>
          )}
          {erros.estado && <p className="erro-campo">{erros.estado}</p>}
          {pedirMotivo && (
            <JanelaMotivoPerda
              nome={(v.nome ?? "").trim()}
              aoCancelar={motivo ? () => setPedirMotivo(false) : cancelarMotivo}
              aoEscolher={(escolha) => {
                setMotivo(escolha);
                setPedirMotivo(false);
                faseAntes.current = "perdido";
              }}
            />
          )}
        </div>

        <div className={styles.duasColunas}>
          <div className="campo">
            <label htmlFor="valor_previsto">
              Valor previsto <span className={styles.opcional}>opcional</span>
            </label>
            {/* o símbolo € fica dentro da caixa, à esquerda */}
            <div className="com-icone">
              <span className={`icone-campo ${styles.euro}`} aria-hidden="true">€</span>
              <input id="valor_previsto" name="valor_previsto" inputMode="decimal" placeholder="1500"
                defaultValue={v.valor_previsto ?? ""} aria-invalid={!!erros.valor_previsto} />
            </div>
            {erros.valor_previsto && <p className="erro-campo">{erros.valor_previsto}</p>}
          </div>

          {/* só o admin escolhe o responsável; o comercial fica sempre com os seus */}
          {membros && (
            <div className="campo">
              <label htmlFor="responsavel_id">Responsável</label>
              <select id="responsavel_id" name="responsavel_id" defaultValue={v.responsavel_id ?? ""}>
                <option value="">Por atribuir</option>
                {membros.map((m) => (
                  <option key={m.id} value={m.id}>{m.nome}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </fieldset>

      {/* ---------- campos próprios da empresa (Configurações › Campos dos leads) ---------- */}
      {camposProprios.length > 0 && (
        <fieldset className={styles.grupo}>
          <legend className={styles.tituloGrupo}>Mais dados</legend>
          <div className={styles.duasColunas}>
            {camposProprios.map((c) => (
              <CampoProprio
                key={c.id}
                campo={c}
                // depois de um erro, o que a pessoa escreveu; senão, o valor guardado no lead
                valor={estado.valores ? (estado.valores.camposTexto?.[c.id] ?? "") : valorParaInput(c, cliente.campos?.[c.id])}
                guardado={cliente.campos?.[c.id]}
                erro={erros.campos?.[c.id]}
              />
            ))}
          </div>
        </fieldset>
      )}

      <div className={styles.acoes}>
        <button type="submit" className="botao" disabled={pendente}>
          {pendente ? "A guardar..." : estado.duplicado ? "Guardar mesmo assim" : aEditar ? "Guardar alterações" : (
            <>
              <Icone nome="mais" tamanho={16} /> Adicionar lead
            </>
          )}
        </button>
        <Link href="/painel/clientes" className="botao botao-secundario">
          Cancelar
        </Link>
      </div>
    </>
  );

  // na ficha (edição): só os campos, sem pré-visualização
  if (!comPrevia) {
    return (
      <form action={accao} className={styles.formulario} noValidate>
        {aEditar && <input type="hidden" name="id" value={cliente.id} />}
        {campos}
      </form>
    );
  }

  // ---------- página "Novo cliente": formulário + pré-visualização ao lado ----------
  const fase = obterEstado(previa.estado ?? "novo");
  const nome = (previa.nome ?? "").trim();
  const valor = lerEuros(previa.valor_previsto ?? ""); // as mesmas regras do servidor ("12.000" = 12 000 €)
  const responsavel = membros?.find((m) => m.id === previa.responsavel_id)?.nome;

  return (
    <form action={accao} onChange={atualizarPrevia} className={styles.comPrevia} noValidate>
      <div className={styles.cartaoForm}>
        <div className={styles.formulario}>{campos}</div>
      </div>

      <aside className={styles.lado}>
        <p className={styles.rotuloPrevia}>Pré-visualização</p>

        {/* cartão igual aos do pipeline; a cor da fase vem em --cor */}
        <div className={styles.previa} style={{ "--cor": fase.cor }}>
          <div className={styles.topoPrevia}>
            <div className={styles.nomePrevia}>
              <strong className={nome ? "" : styles.vazio}>{nome || "Nome do lead"}</strong>
              <small>{previa.email || "sem email"}</small>
            </div>
          </div>

          <dl className={styles.dadosPrevia}>
            <div>
              <dt>Valor</dt>
              <dd>{valor > 0 ? formatarEuros(valor) : "—"}</dd>
            </div>
            <div>
              <dt>Telefone</dt>
              <dd>{previa.telefone || "—"}</dd>
            </div>
            {membros && (
              <div>
                <dt>Responsável</dt>
                <dd>{responsavel ?? "Por atribuir"}</dd>
              </div>
            )}
          </dl>

          <span className={styles.fase}>{fase.texto}</span>
        </div>

        <p className={styles.notaPrevia}>
          Vai aparecer na coluna <strong style={{ color: fase.cor }}>{fase.texto}</strong> do pipeline.
        </p>

        {children}
      </aside>
    </form>
  );
}

// ---------- um campo próprio, conforme o tipo ----------
function CampoProprio({ campo, valor, guardado, erro }) {
  const id = nomeInput(campo.id);
  const comum = { id, name: id, defaultValue: valor, "aria-invalid": !!erro, required: campo.obrigatorio };
  // numa escolha, uma opção que saiu da lista continua a aparecer se for a do lead
  const opcoes = opcoesDe(campo);
  const opcaoAntiga = campo.tipo === "escolha" && typeof guardado === "string" && !opcoes.includes(guardado) ? guardado : null;

  return (
    <div className="campo">
      <label htmlFor={id}>
        {campo.nome} {!campo.obrigatorio && <span className={styles.opcional}>opcional</span>}
      </label>
      {campo.tipo === "texto" && <input {...comum} maxLength={MAX_TEXTO_CAMPO} />}
      {campo.tipo === "numero" && <input {...comum} inputMode="decimal" placeholder="0" />}
      {campo.tipo === "data" && <input {...comum} type="date" />}
      {campo.tipo === "escolha" && (
        <select {...comum}>
          <option value="">—</option>
          {opcaoAntiga && <option value={opcaoAntiga}>{opcaoAntiga} (já não está na lista)</option>}
          {opcoes.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
      {campo.tipo === "sim_nao" && (
        <select {...comum}>
          <option value="">—</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </select>
      )}
      {erro && <p className="erro-campo">{erro}</p>}
    </div>
  );
}
