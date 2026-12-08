"use client";
// Configurações › Campos dos leads: o admin/dono define até 15 campos extra para os leads
// (texto, número, data, escolha de uma lista ou sim/não), muda a ordem, edita e apaga.
// Apagar só esconde o campo: os valores guardados nos leads não se perdem.
// As Server Actions (lib/acoes/camposLeads.js) e o RLS confirmam que é admin.

import { useState, useTransition } from "react";
import { MAX_CAMPOS, MAX_NOME_CAMPO, MAX_OPCOES, TIPOS_CAMPO, opcoesDe, textoTipo } from "@/lib/camposLeads";
import { apagarCampo, criarCampo, editarCampo, moverCampo } from "@/lib/acoes/camposLeads";
import styles from "./GerirCampos.module.css";

// formulário de um campo (criar ou editar). Na edição o tipo não muda.
function FormCampo({ inicial = null, aoGuardar, aoCancelar, pendente, erro }) {
  const [tipo, setTipo] = useState(inicial?.tipo ?? "texto");
  const prefixo = inicial ? `campo-${inicial.id}` : "campo-novo";

  function enviar(evento) {
    evento.preventDefault();
    const f = new FormData(evento.currentTarget);
    aoGuardar({
      nome: f.get("nome"),
      tipo,
      opcoes: f.get("opcoes") ?? "",
      obrigatorio: f.get("obrigatorio") === "on",
    });
  }

  return (
    <form className={styles.form} onSubmit={enviar}>
      <div className={styles.linhaForm}>
        <div className="campo">
          <label htmlFor={`${prefixo}-nome`}>Nome do campo</label>
          <input
            id={`${prefixo}-nome`}
            name="nome"
            defaultValue={inicial?.nome ?? ""}
            maxLength={MAX_NOME_CAMPO}
            placeholder="Ex.: Tipo de casa"
            required
            autoFocus={Boolean(inicial)}
          />
        </div>
        <div className="campo">
          <label htmlFor={`${prefixo}-tipo`}>Tipo</label>
          {inicial ? (
            <input id={`${prefixo}-tipo`} value={textoTipo(tipo)} readOnly disabled />
          ) : (
            <select id={`${prefixo}-tipo`} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_CAMPO.map((t) => (
                <option key={t.chave} value={t.chave}>
                  {t.texto}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {tipo === "escolha" && (
        <div className="campo">
          <label htmlFor={`${prefixo}-opcoes`}>
            Opções <span className={styles.ajuda}>uma por linha, até {MAX_OPCOES}</span>
          </label>
          <textarea
            id={`${prefixo}-opcoes`}
            name="opcoes"
            rows={4}
            defaultValue={opcoesDe(inicial).join("\n")}
            placeholder={"T1\nT2\nT3"}
          />
        </div>
      )}

      <label className={styles.caixa}>
        <input type="checkbox" name="obrigatorio" defaultChecked={inicial?.obrigatorio ?? false} />
        Obrigatório ao criar ou editar um lead à mão
      </label>

      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}

      <div className={styles.botoes}>
        {aoCancelar && (
          <button type="button" className="botao botao-secundario" onClick={aoCancelar} disabled={pendente}>
            Cancelar
          </button>
        )}
        <button type="submit" className="botao" disabled={pendente}>
          {pendente ? "A guardar…" : inicial ? "Guardar" : "Adicionar campo"}
        </button>
      </div>
    </form>
  );
}

function LinhaCampo({ campo, primeiro, ultimo }) {
  const [aEditar, setAEditar] = useState(false);
  const [aApagar, setAApagar] = useState(false);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const correr = (acao, depois) => {
    setErro("");
    iniciar(async () => {
      const r = await acao();
      if (r?.erro) setErro(r.erro);
      else depois?.();
    });
  };

  if (aEditar) {
    return (
      <li className={styles.linhaAberta}>
        <FormCampo
          inicial={campo}
          pendente={pendente}
          erro={erro}
          aoCancelar={() => {
            setAEditar(false);
            setErro("");
          }}
          aoGuardar={(dados) => correr(() => editarCampo(campo.id, dados), () => setAEditar(false))}
        />
      </li>
    );
  }

  return (
    <li className={styles.linha}>
      <div className={styles.ordem}>
        <button
          type="button"
          className={styles.seta}
          onClick={() => correr(() => moverCampo(campo.id, -1))}
          disabled={primeiro || pendente}
          aria-label={`Subir ${campo.nome}`}
          title="Subir"
        >
          ↑
        </button>
        <button
          type="button"
          className={styles.seta}
          onClick={() => correr(() => moverCampo(campo.id, 1))}
          disabled={ultimo || pendente}
          aria-label={`Descer ${campo.nome}`}
          title="Descer"
        >
          ↓
        </button>
      </div>

      <div className={styles.info}>
        <strong>{campo.nome}</strong>
        <span className={styles.detalhes}>
          {textoTipo(campo.tipo)}
          {campo.tipo === "escolha" && ` · ${opcoesDe(campo).join(", ")}`}
          {campo.obrigatorio && <em className={styles.obrigatorio}>obrigatório</em>}
        </span>
        {erro && (
          <span className={styles.erro} role="alert">
            {erro}
          </span>
        )}
      </div>

      {aApagar ? (
        <span className={styles.confirmar} role="group" aria-label={`Apagar o campo ${campo.nome}?`}>
          <button
            type="button"
            className={styles.sim}
            onClick={() => correr(() => apagarCampo(campo.id))}
            disabled={pendente}
          >
            {pendente ? "A apagar…" : "Sim, apagar"}
          </button>
          <button type="button" className={styles.acao} onClick={() => setAApagar(false)} disabled={pendente}>
            Não
          </button>
        </span>
      ) : (
        <span className={styles.acoes}>
          <button type="button" className={styles.acao} onClick={() => setAEditar(true)} disabled={pendente}>
            Editar
          </button>
          <button type="button" className={styles.apagar} onClick={() => setAApagar(true)} disabled={pendente}>
            Apagar
          </button>
        </span>
      )}
    </li>
  );
}

export default function GerirCampos({ campos }) {
  const [novo, setNovo] = useState(false);
  const [chaveForm, setChaveForm] = useState(0); // muda depois de criar, para limpar o formulário
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const cheio = campos.length >= MAX_CAMPOS;

  function criar(dados) {
    setErro("");
    iniciar(async () => {
      const r = await criarCampo(dados);
      if (r?.erro) setErro(r.erro);
      else {
        setChaveForm((k) => k + 1);
        setNovo(false);
      }
    });
  }

  return (
    <section className={styles.cartao} aria-labelledby="t-campos">
      <header className={styles.topo}>
        <div>
          <h2 id="t-campos">Campos dos leads</h2>
          <p>
            Campos extra que a tua empresa precisa (ex.: NIF, tipo de casa, data da visita). Aparecem na ficha e no
            formulário de cada lead, entram na exportação e os de escolha servem de filtro na lista. Apagar um campo
            esconde-o, sem perder o que já estava preenchido.
          </p>
        </div>
        <span className={styles.contador}>
          {campos.length} de {MAX_CAMPOS}
        </span>
      </header>

      {campos.length > 0 ? (
        <ul className={styles.lista}>
          {campos.map((c, i) => (
            <LinhaCampo key={c.id} campo={c} primeiro={i === 0} ultimo={i === campos.length - 1} />
          ))}
        </ul>
      ) : (
        <p className={styles.vazio}>Ainda não há campos próprios.</p>
      )}

      {novo ? (
        <div className={styles.novo}>
          <FormCampo
            key={chaveForm}
            pendente={pendente}
            erro={erro}
            aoGuardar={criar}
            aoCancelar={() => {
              setNovo(false);
              setErro("");
            }}
          />
        </div>
      ) : cheio ? (
        <p className={styles.vazio}>Chegaste aos {MAX_CAMPOS} campos. Apaga algum para criar outro.</p>
      ) : (
        <button type="button" className="botao botao-secundario" onClick={() => setNovo(true)}>
          Novo campo
        </button>
      )}
    </section>
  );
}
