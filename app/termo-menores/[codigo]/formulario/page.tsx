'use client';

/**
 * /termo-menores/{codigo}/formulario — caminho declarado (sem login).
 *
 *  1. E-mail: a Lara manda um código de 6 números. A `verification` fica só no
 *     cookie httpOnly do servidor; esta tela recebe o e-mail mascarado.
 *  2. Formulário: pai ou mãe, menor, acompanhante (se houver) e o código.
 *  3. Gerado o termo, o servidor grava o cookie da assinatura e a página abre
 *     /assinar, onde vêm os anexos, a foto e a assinatura.
 *
 * Outro filho depois: o cookie guarda que o código já foi conferido (vale 1
 * hora) e o formulário vai sem código (`code: null`). Os dados da pessoa não
 * ficam guardados no navegador: são digitados de novo.
 *
 * Recusas (contrato): 422 mantém o formulário preenchido; 429 volta ao e-mail;
 * 409 é código vencido OU menor já autorizado — a mensagem da Lara diz qual, e a
 * tela oferece pedir outro código.
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  faCircleInfo,
  faClock,
  faEnvelopeCircleCheck,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import ui from '../../../../styles/ui.module.css';
import styles from '../../../../styles/termo-menores.module.css';
import { Loading } from '../../../components/Common/loading';
import { Note } from '../../../components/UI/ui';
import { comBase } from '../../../../utils/base-path';
import { maskCpf } from '../../../../utils/social';
import CascaEvento from '../../componentes/casca-evento';
import Campo from '../../componentes/campo';
import EscolhaParentesco from '../../componentes/escolha-parentesco';
import EscolhaTipo, { tipoDaUrl } from '../../componentes/escolha-tipo';
import { chamar, dataDoDia, errosPorCampo } from '../../cliente';
import type { CodigoEnviado, EstadoVerificacao, EventoTermo, Parentesco, Recusa, TermoGerado, Tipo } from '../../tipos';

export default function FormularioPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CaminhoDeclarado />
    </Suspense>
  );
}

type Passo = 'carregando' | 'email' | 'formulario';

function CaminhoDeclarado() {
  const params = useParams<{ codigo: string }>();
  const codigo = String(params?.codigo ?? '');
  const busca = useSearchParams();
  const base = `/termo-menores/${encodeURIComponent(codigo)}`;
  const api = `/termo-menores/api/eventos/${encodeURIComponent(codigo)}`;

  const [evento, setEvento] = useState<EventoTermo | null>(null);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [passo, setPasso] = useState<Passo>('carregando');
  /** O código do e-mail já foi conferido (outro filho vai sem código). */
  const [conferido, setConferido] = useState(false);
  const [emailMascarado, setEmailMascarado] = useState<string | null>(null);

  const [tipo, setTipo] = useState<Tipo | null>(tipoDaUrl(busca?.get('com') ?? null));
  const [email, setEmail] = useState('');
  const [resp, setResp] = useState({ name: '', cpf: '', rg: '', address: '' });
  const [parentesco, setParentesco] = useState<Parentesco | null>(null);
  const [menor, setMenor] = useState({ name: '', birth_date: '', cpf: '', rg: '' });
  const [acomp, setAcomp] = useState({ name: '', cpf: '' });
  const [codigoEmail, setCodigoEmail] = useState('');

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /** 409: pode ser código vencido; oferece pedir outro. */
  const [oferecerNovoCodigo, setOferecerNovoCodigo] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    setRecusa(null);
    const [ev, ver] = await Promise.all([
      chamar<EventoTermo>(api),
      chamar<EstadoVerificacao>(`${api}/codigo`),
    ]);
    if (!ev.ok) {
      setRecusa(ev.recusa);
      return;
    }
    setEvento(ev.data);
    if (!ev.data.companion_available) setTipo('responsavel');
    if (ver.ok && ver.data.active) {
      setConferido(ver.data.confirmed);
      setPasso('formulario');
    } else {
      setPasso('email');
    }
  }, [api]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function limparAvisos() {
    setErro(null);
    setErros({});
    setOferecerNovoCodigo(false);
  }

  function voltarAoEmail(mensagem: string | null) {
    setConferido(false);
    setCodigoEmail('');
    setPasso('email');
    setErros({});
    setOferecerNovoCodigo(false);
    setErro(mensagem);
  }

  async function pedirCodigo(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    limparAvisos();
    const r = await chamar<CodigoEnviado>(`${api}/codigo`, { method: 'POST', json: { email } });
    setEnviando(false);
    if (r.ok) {
      setEmailMascarado(r.data.email);
      setConferido(false);
      setCodigoEmail('');
      setPasso('formulario');
      return;
    }
    setErro(r.recusa.error);
    setErros(errosPorCampo(r.recusa));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !tipoFinal || !parentesco) return;
    setEnviando(true);
    limparAvisos();

    const r = await chamar<TermoGerado>(`${api}/declarado`, {
      method: 'POST',
      json: {
        code: conferido ? null : codigoEmail,
        kind: tipoFinal,
        responsible: { ...resp, relationship: parentesco },
        minor: menor,
        companion: tipoFinal === 'acompanhante' ? acomp : null,
      },
    });

    if (r.ok) {
      window.location.assign(comBase('/assinar'));
      return;
    }
    setEnviando(false);
    const { reason, error } = r.recusa;
    if (reason === 'too_many_attempts') {
      voltarAoEmail(error);
      return;
    }
    if (reason === 'conflict' && (r.recusa as { step?: string }).step === 'email') {
      voltarAoEmail(error);
      return;
    }
    setErro(error);
    setErros(errosPorCampo(r.recusa));
    if (reason === 'conflict') setOferecerNovoCodigo(true);
  }

  if (recusa) {
    return (
      <CascaEvento titulo={recusa.reason === 'not_found' ? 'Link não encontrado' : 'Não foi possível abrir'} voltar={base}>
        <div className={styles.coluna}>
          <Note tone={recusa.reason === 'not_found' ? 'info' : 'danger'} icon={faTriangleExclamation}>
            {recusa.error}
          </Note>
          {recusa.reason !== 'not_found' && (
            <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={() => void carregar()}>
              Tentar de novo
            </button>
          )}
        </div>
      </CascaEvento>
    );
  }

  if (!evento || passo === 'carregando') return <Loading />;

  if (!evento.open) {
    const hoje = (evento.server_time ?? '').slice(0, 10);
    const aindaVaiAbrir = Boolean(evento.opens_on && hoje && evento.opens_on > hoje);
    return (
      <CascaEvento titulo={evento.event.name} lead={evento.event.period_label} voltar={base}>
        <div className={styles.coluna}>
          <Note tone="info" icon={faClock}>
            {aindaVaiAbrir
              ? `O Termo de Menores deste evento abre no site em ${dataDoDia(evento.opens_on)}.`
              : 'O Termo de Menores deste evento não está mais aberto no site.'}
          </Note>
        </div>
      </CascaEvento>
    );
  }

  const tipoFinal: Tipo | null = evento.companion_available ? tipo : 'responsavel';

  if (passo === 'email') {
    return (
      <CascaEvento titulo={evento.event.name} lead={evento.event.period_label} voltar={base}>
        <form className={`${ui.panel} ${styles.coluna}`} onSubmit={pedirCodigo} noValidate>
          <p className={styles.explica}>
            Para começar, informe o seu e-mail. Enviaremos um código de 6 números para confirmar, e é para lá que vai o
            comprovante.
          </p>
          <Campo
            id="decl-email"
            rotulo="Seu e-mail"
            type="email"
            autoComplete="email"
            inputMode="email"
            cheio
            valor={email}
            aoMudar={(v) => {
              setEmail(v);
              setErro(null);
            }}
            erro={erros.email}
          />
          {erro && !erros.email && (
            <div role="alert">
              <Note tone="danger" icon={faTriangleExclamation}>
                {erro}
              </Note>
            </div>
          )}
          <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={enviando || !email.trim()}>
            {enviando ? 'Enviando…' : 'Receber o código'}
          </button>
        </form>
      </CascaEvento>
    );
  }

  return (
    <CascaEvento titulo={evento.event.name} lead={evento.event.period_label} voltar={base}>
      <form className={styles.coluna} onSubmit={enviar} noValidate>
        {conferido ? (
          <Note tone="ok" icon={faEnvelopeCircleCheck}>
            Seu e-mail já foi confirmado. Para autorizar outro filho, preencha de novo; não precisa de outro código.
          </Note>
        ) : emailMascarado ? (
          <Note tone="info" icon={faEnvelopeCircleCheck}>
            Enviamos um código de 6 números para <strong>{emailMascarado}</strong>. Confira também a caixa de spam.
          </Note>
        ) : null}
        <div className={styles.resumoLinha}>
          <span>{conferido ? 'Quer usar outro e-mail?' : 'Não recebeu ou errou o e-mail?'}</span>
          <button type="button" className={styles.botaoTexto} onClick={() => voltarAoEmail(null)}>
            Pedir outro código
          </button>
        </div>

        {evento.companion_available && <EscolhaTipo valor={tipo} aoMudar={setTipo} />}

        <fieldset className={styles.grupo}>
          <legend>Pai ou mãe (quem preenche)</legend>
          <div className={styles.camposGrade}>
            <Campo
              id="resp-nome"
              rotulo="Nome completo"
              autoComplete="name"
              cheio
              valor={resp.name}
              aoMudar={(v) => setResp({ ...resp, name: v })}
              erro={erros['responsible.name']}
            />
            <Campo
              id="resp-cpf"
              rotulo="CPF"
              inputMode="numeric"
              className={styles.mono}
              placeholder="000.000.000-00"
              valor={resp.cpf}
              aoMudar={(v) => setResp({ ...resp, cpf: maskCpf(v) })}
              erro={erros['responsible.cpf']}
            />
            <Campo
              id="resp-rg"
              rotulo="RG (opcional)"
              valor={resp.rg}
              aoMudar={(v) => setResp({ ...resp, rg: v })}
              erro={erros['responsible.rg']}
            />
            <Campo
              id="resp-endereco"
              rotulo="Endereço (opcional)"
              autoComplete="street-address"
              cheio
              valor={resp.address}
              aoMudar={(v) => setResp({ ...resp, address: v })}
              erro={erros['responsible.address']}
            />
          </div>
        </fieldset>

        <EscolhaParentesco
          valor={parentesco}
          aoMudar={setParentesco}
          erro={erros['responsible.relationship']}
        />

        <fieldset className={styles.grupo}>
          <legend>Menor</legend>
          <div className={styles.camposGrade}>
            <Campo
              id="menor-nome"
              rotulo="Nome completo do menor"
              autoComplete="off"
              cheio
              valor={menor.name}
              aoMudar={(v) => setMenor({ ...menor, name: v })}
              erro={erros['minor.name']}
            />
            <Campo
              id="menor-nascimento"
              rotulo="Data de nascimento"
              type="date"
              valor={menor.birth_date}
              aoMudar={(v) => setMenor({ ...menor, birth_date: v })}
              erro={erros['minor.birth_date']}
            />
            <Campo
              id="menor-cpf"
              rotulo="CPF do menor (opcional)"
              inputMode="numeric"
              className={styles.mono}
              placeholder="000.000.000-00"
              valor={menor.cpf}
              aoMudar={(v) => setMenor({ ...menor, cpf: maskCpf(v) })}
              erro={erros['minor.cpf']}
            />
            <Campo
              id="menor-rg"
              rotulo="RG do menor (opcional)"
              valor={menor.rg}
              aoMudar={(v) => setMenor({ ...menor, rg: v })}
              erro={erros['minor.rg']}
            />
          </div>
        </fieldset>

        {tipoFinal === 'acompanhante' && (
          <fieldset className={styles.grupo}>
            <legend>Acompanhante</legend>
            <p className={styles.apoio}>Ele assina na entrada do evento, com um documento com foto.</p>
            <div className={styles.camposGrade}>
              <Campo
                id="acomp-nome"
                rotulo="Nome completo do acompanhante"
                autoComplete="off"
                cheio
                valor={acomp.name}
                aoMudar={(v) => setAcomp({ ...acomp, name: v })}
                erro={erros['companion.name']}
              />
              <Campo
                id="acomp-cpf"
                rotulo="CPF do acompanhante"
                inputMode="numeric"
                className={styles.mono}
                placeholder="000.000.000-00"
                valor={acomp.cpf}
                aoMudar={(v) => setAcomp({ ...acomp, cpf: maskCpf(v) })}
                erro={erros['companion.cpf']}
              />
            </div>
          </fieldset>
        )}

        {!conferido && (
          <Campo
            id="codigo-email"
            rotulo="Código do e-mail (6 números)"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className={styles.codigo6}
            valor={codigoEmail}
            aoMudar={(v) => setCodigoEmail(v.replace(/\D/g, '').slice(0, 6))}
            erro={erros.code}
          />
        )}

        <Note tone="info" icon={faCircleInfo}>
          Depois, você vai <strong>anexar o seu documento com foto e o documento do menor (certidão ou RG, com a
          filiação)</strong>, tirar uma foto sua e assinar.
        </Note>

        {erro && (
          <div role="alert">
            <Note tone="danger" icon={faTriangleExclamation}>
              {erro}
            </Note>
          </div>
        )}
        {oferecerNovoCodigo && (
          <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={() => voltarAoEmail(null)}>
            Receber um novo código
          </button>
        )}

        <button
          type="submit"
          className={`${ui.btn} ${ui.btnPrimary}`}
          disabled={enviando || !tipoFinal || !parentesco}
          data-testid="enviar-declarado"
        >
          {enviando ? 'Gerando o termo…' : 'Gerar o termo e assinar'}
        </button>
      </form>
    </CascaEvento>
  );
}
