'use client';

/**
 * /termo-menores/entrada — aparelho da equipe na porta do evento.
 *
 * Fluxo: estado do aparelho → quem opera (nome e CPF) → busca (QR do
 * comprovante ou código/nome/CPF digitado) → cartão do termo → "Conferido" ou
 * "Colher assinatura do acompanhante" (que abre a /assinar neste aparelho e volta
 * ao cartão ao terminar).
 *
 * Toda chamada leva o segredo do aparelho (cookie httpOnly, posto pelo
 * servidor do site em `X-Entry-Device`). Recusas que mudam de tela:
 *  - `device_unpaired` (401): o servidor já apagou o cookie → pareamento;
 *  - `operator_required` (409): volta à tela de quem opera;
 *  - `no_event`: "não há evento com Termo de Menores hoje".
 *
 * Privacidade da fila: nada dos cartões fica guardado além da tela atual (só
 * estado de React); voltar à busca descarta tudo, e 2 minutos sem toque num
 * cartão voltam à busca sozinhos. A busca vai no corpo de um POST, nunca na URL.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCalendarXmark,
  faMagnifyingGlass,
  faQrcode,
  faRotateRight,
  faSpinner,
  faTriangleExclamation,
  faUserCheck,
} from '@fortawesome/free-solid-svg-icons';
import styles from '../../../styles/termo-menores.module.css';
import { Note } from '../../components/UI/ui';
import { comBase } from '../../../utils/base-path';
import { maskCpf } from '../../../utils/social';
import CascaEntrada from './componentes/casca-entrada';
import CartaoTermoView from './componentes/cartao-termo';
import LeitorQr from './componentes/leitor-qr';
import { chamar } from '../cliente';
import type { Busca, CartaoTermo, EstadoEntrada, Recusa } from '../tipos';

const API = '/termo-menores/entrada/api';
/** Sem toque num cartão por 2 minutos: volta à busca (o próximo da fila não vê o anterior). */
const OCIOSO_MS = 2 * 60 * 1000;

type Fase = 'carregando' | 'operador' | 'principal' | 'erro';

export default function EntradaPage() {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>('carregando');
  const [estado, setEstado] = useState<EstadoEntrada | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  // Quem opera
  const [opNome, setOpNome] = useState('');
  const [opCpf, setOpCpf] = useState('');
  const [opErro, setOpErro] = useState<string | null>(null);
  const [opEnviando, setOpEnviando] = useState(false);

  // Busca
  const [q, setQ] = useState('');
  const [lendoQr, setLendoQr] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [busca, setBusca] = useState<Busca | null>(null);
  const [erroBusca, setErroBusca] = useState<string | null>(null);

  // Cartão
  const [cartao, setCartao] = useState<CartaoTermo | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erroCartao, setErroCartao] = useState<string | null>(null);

  /** Descarta tudo o que é de um termo (volta à busca limpa). */
  const descartar = useCallback(() => {
    setCartao(null);
    setBusca(null);
    setQ('');
    setErroBusca(null);
    setErroCartao(null);
    setOcupado(false);
  }, []);

  const tratar = useCallback(
    (recusa: Recusa): boolean => {
      if (recusa.reason === 'device_unpaired') {
        descartar();
        router.replace('/termo-menores/entrada/parear');
        return true;
      }
      if (recusa.reason === 'operator_required') {
        descartar();
        setOpErro(recusa.error);
        setFase('operador');
        return true;
      }
      if (recusa.reason === 'no_event') {
        descartar();
        setEstado((e) => (e ? { ...e, event: null } : e));
        return true;
      }
      return false;
    },
    [descartar, router]
  );
  const tratarRef = useRef(tratar);
  tratarRef.current = tratar;

  const abrirCartao = useCallback(async (codigo: string) => {
    setAbrindo(true);
    setErroBusca(null);
    setErroCartao(null);
    const r = await chamar<CartaoTermo>(`${API}/termos/${encodeURIComponent(codigo)}`);
    setAbrindo(false);
    if (r.ok) {
      setCartao(r.data);
      return;
    }
    if (!tratarRef.current(r.recusa)) setErroBusca(r.recusa.error);
  }, []);

  const carregarEstado = useCallback(async () => {
    setErroGeral(null);
    const r = await chamar<EstadoEntrada>(`${API}/estado`);
    if (!r.ok) {
      if (!tratarRef.current(r.recusa)) {
        setErroGeral(r.recusa.error);
        setFase('erro');
      }
      return;
    }
    setEstado(r.data);
    if (!r.data.operator) {
      setFase('operador');
      return;
    }
    setFase('principal');
    // Voltando da assinatura do acompanhante: reabre o cartão daquele termo.
    if (r.data.event) {
      const ret = await chamar<{ receipt_code: string | null }>(`${API}/retorno`);
      if (ret.ok && ret.data.receipt_code) void abrirCartao(ret.data.receipt_code);
    }
  }, [abrirCartao]);

  useEffect(() => {
    void carregarEstado();
  }, [carregarEstado]);

  // 2 minutos sem toque com um cartão aberto: volta à busca.
  useEffect(() => {
    if (!cartao) return;
    let timer = window.setTimeout(descartar, OCIOSO_MS);
    const mexeu = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(descartar, OCIOSO_MS);
    };
    const eventos = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const;
    eventos.forEach((ev) => window.addEventListener(ev, mexeu, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      eventos.forEach((ev) => window.removeEventListener(ev, mexeu));
    };
  }, [cartao, descartar]);

  async function salvarOperador(e: React.FormEvent) {
    e.preventDefault();
    if (opEnviando) return;
    setOpEnviando(true);
    setOpErro(null);
    const r = await chamar<unknown>(`${API}/operador`, { method: 'POST', json: { name: opNome, cpf: opCpf } });
    setOpEnviando(false);
    if (r.ok) {
      setOpNome('');
      setOpCpf('');
      await carregarEstado();
      return;
    }
    if (r.recusa.reason === 'device_unpaired') {
      tratar(r.recusa);
      return;
    }
    setOpErro(r.recusa.error);
  }

  async function buscar(texto: string) {
    const termo = texto.trim();
    if (!termo || buscando) return;
    setBuscando(true);
    setErroBusca(null);
    setBusca(null);
    const r = await chamar<Busca>(`${API}/buscar`, { method: 'POST', json: { q: termo } });
    setBuscando(false);
    if (!r.ok) {
      if (!tratar(r.recusa)) setErroBusca(r.recusa.error);
      return;
    }
    const resultados = r.data.results ?? [];
    if (resultados.length === 1) {
      setQ('');
      await abrirCartao(resultados[0].receipt_code);
      return;
    }
    setBusca(r.data);
  }

  async function conferir() {
    if (!cartao || ocupado) return;
    setOcupado(true);
    setErroCartao(null);
    const r = await chamar<CartaoTermo>(`${API}/termos/${encodeURIComponent(cartao.receipt_code)}/conferir`, {
      method: 'POST',
      json: {},
    });
    setOcupado(false);
    if (r.ok) setCartao(r.data);
    else if (!tratar(r.recusa)) setErroCartao(r.recusa.error);
  }

  async function colherAcompanhante() {
    if (!cartao || ocupado) return;
    setOcupado(true);
    setErroCartao(null);
    const r = await chamar<{ ready: boolean }>(
      `${API}/termos/${encodeURIComponent(cartao.receipt_code)}/acompanhante`,
      { method: 'POST', json: {} }
    );
    if (r.ok) {
      // O servidor gravou o cookie da assinatura e o de retorno: a /assinar
      // abre neste aparelho e, no fim, o botão "Voltar ao cartão" traz para cá.
      window.location.assign(comBase('/assinar'));
      return;
    }
    setOcupado(false);
    if (!tratar(r.recusa)) setErroCartao(r.recusa.error);
  }

  /* ------------------------------------------------------------------ telas */

  const subtitulo = estado?.event ? estado.event.name : estado?.device?.name ?? null;

  if (fase === 'carregando') {
    return (
      <CascaEntrada>
        <p className={styles.textoEntrada} role="status">
          <FontAwesomeIcon icon={faSpinner} spin /> Carregando…
        </p>
      </CascaEntrada>
    );
  }

  if (fase === 'erro') {
    return (
      <CascaEntrada>
        <Note tone="danger" icon={faTriangleExclamation}>
          {erroGeral}
        </Note>
        <button type="button" className={styles.botaoGrande} onClick={() => void carregarEstado()}>
          <FontAwesomeIcon icon={faRotateRight} /> Tentar de novo
        </button>
      </CascaEntrada>
    );
  }

  if (fase === 'operador') {
    return (
      <CascaEntrada subtitulo={subtitulo} horaDoServidor={estado?.server_time}>
        <form className={`${styles.painel} ${styles.formEntrada}`} onSubmit={salvarOperador} noValidate>
          <h1 className={styles.tituloEntrada}>Quem vai conferir?</h1>
          <p className={styles.textoEntrada}>Informe o seu nome completo e o seu CPF antes de começar.</p>
          <label htmlFor="op-nome" className={styles.grupoTitulo}>
            Nome completo
          </label>
          <input id="op-nome" autoComplete="off" value={opNome} onChange={(e) => setOpNome(e.target.value)} />
          <label htmlFor="op-cpf" className={styles.grupoTitulo}>
            CPF
          </label>
          <input
            id="op-cpf"
            className={styles.mono}
            inputMode="numeric"
            autoComplete="off"
            placeholder="000.000.000-00"
            value={opCpf}
            onChange={(e) => setOpCpf(maskCpf(e.target.value))}
          />
          {opErro && (
            <div role="alert">
              <Note tone="danger" icon={faTriangleExclamation}>
                {opErro}
              </Note>
            </div>
          )}
          <button
            type="submit"
            className={styles.botaoGrande}
            disabled={opEnviando || !opNome.trim() || !opCpf.trim()}
          >
            <FontAwesomeIcon icon={opEnviando ? faSpinner : faUserCheck} spin={opEnviando} /> Começar
          </button>
          {estado?.operator && (
            <button
              type="button"
              className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
              onClick={() => {
                setOpErro(null);
                setFase('principal');
              }}
            >
              Cancelar
            </button>
          )}
        </form>
      </CascaEntrada>
    );
  }

  const barraOperador = (
    <div className={styles.operador}>
      <span>
        Conferindo: <strong data-testid="operador">{estado?.operator?.name}</strong>
      </span>
      <button
        type="button"
        className={styles.botaoTexto}
        onClick={() => {
          descartar();
          setOpErro(null);
          setFase('operador');
        }}
      >
        Trocar
      </button>
    </div>
  );

  if (!estado?.event) {
    return (
      <CascaEntrada subtitulo={subtitulo} horaDoServidor={estado?.server_time}>
        {barraOperador}
        <Note tone="info" icon={faCalendarXmark}>
          Não há evento com Termo de Menores hoje.
        </Note>
        <button
          type="button"
          className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
          onClick={() => void carregarEstado()}
        >
          <FontAwesomeIcon icon={faRotateRight} /> Atualizar
        </button>
      </CascaEntrada>
    );
  }

  if (cartao) {
    return (
      <CascaEntrada subtitulo={subtitulo} horaDoServidor={estado.server_time}>
        {barraOperador}
        <CartaoTermoView
          cartao={cartao}
          ocupado={ocupado}
          erro={erroCartao}
          aoConferir={() => void conferir()}
          aoColherAcompanhante={() => void colherAcompanhante()}
          aoVoltar={descartar}
          tratar={tratar}
        />
      </CascaEntrada>
    );
  }

  const resultados = busca?.results ?? [];

  return (
    <CascaEntrada subtitulo={subtitulo} horaDoServidor={estado.server_time}>
      {barraOperador}

      <button
        type="button"
        className={styles.botaoGrande}
        onClick={() => setLendoQr(true)}
        disabled={buscando || abrindo}
        data-testid="ler-qr"
      >
        <FontAwesomeIcon icon={faQrcode} /> Ler QR do comprovante
      </button>

      <form
        className={styles.busca}
        onSubmit={(e) => {
          e.preventDefault();
          void buscar(q);
        }}
        role="search"
      >
        <input
          id="busca-termo"
          aria-label="Código, nome ou CPF"
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Código, nome ou CPF"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="submit"
          className={styles.botaoGrande}
          disabled={buscando || abrindo || !q.trim()}
          aria-label="Buscar"
        >
          <FontAwesomeIcon icon={buscando || abrindo ? faSpinner : faMagnifyingGlass} spin={buscando || abrindo} />
        </button>
      </form>

      {erroBusca && (
        <div role="alert">
          <Note tone="danger" icon={faTriangleExclamation}>
            {erroBusca}
          </Note>
        </div>
      )}

      {busca && resultados.length === 0 && (
        <Note tone="info" icon={faMagnifyingGlass}>
          Nenhum termo encontrado hoje.
        </Note>
      )}

      {resultados.length > 1 && (
        <ul className={styles.lista} data-testid="resultados">
          {resultados.map((r) => (
            <li key={r.receipt_code}>
              <button
                type="button"
                className={`${styles.item} ${r.authorized ? styles.itemOk : styles.itemAguardando}`}
                onClick={() => void abrirCartao(r.receipt_code)}
                disabled={abrindo}
              >
                <span className={styles.itemNome}>
                  {r.minor_name}
                  {r.minor_age != null && `, ${r.minor_age} anos`}
                </span>
                <span>
                  {r.relationship}: {r.responsible_name}
                  {r.companion_name && ` · Acompanhante: ${r.companion_name}`}
                </span>
                <span className={styles.itemSituacao}>
                  {r.situation}
                  {r.checked && ' · Conferido'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {lendoQr && (
        <LeitorQr
          aoFechar={() => setLendoQr(false)}
          aoLer={(texto) => {
            setLendoQr(false);
            void buscar(texto);
          }}
        />
      )}
    </CascaEntrada>
  );
}
