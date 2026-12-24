'use client';

/**
 * /termo-menores/{codigo} — link fixo do evento, divulgado pelo clube.
 *
 * Mostra o evento e, se o termo está aberto, explica que só o pai ou a mãe
 * preenche e oferece os dois caminhos: com o login de sócio
 * (/termo-menores/{codigo}/socio, protegido pelo middleware) ou sem login
 * (/termo-menores/{codigo}/formulario). Com `companion_available`, pergunta
 * antes com quem o menor vai; a escolha segue na URL (`?com=`), que não leva
 * dado pessoal.
 *
 * Tudo o que aparece vem da Lara (`GET eventos/{codigo}`): aberto ou não, data
 * de abertura, acompanhante, anexos.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  faCircleInfo,
  faClock,
  faIdCard,
  faLinkSlash,
  faRightToBracket,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import ui from '../../../styles/ui.module.css';
import styles from '../../../styles/termo-menores.module.css';
import { Loading } from '../../components/Common/loading';
import { Note } from '../../components/UI/ui';
import CascaEvento from '../componentes/casca-evento';
import EscolhaTipo from '../componentes/escolha-tipo';
import { chamar, dataDoDia } from '../cliente';
import type { EventoTermo, Recusa, Tipo } from '../tipos';

export default function LinkDoEventoPage() {
  const params = useParams<{ codigo: string }>();
  const codigo = String(params?.codigo ?? '');

  const [evento, setEvento] = useState<EventoTermo | null>(null);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [tipo, setTipo] = useState<Tipo | null>(null);

  const carregar = useCallback(async () => {
    setRecusa(null);
    const r = await chamar<EventoTermo>(`/termo-menores/api/eventos/${encodeURIComponent(codigo)}`);
    if (r.ok) setEvento(r.data);
    else setRecusa(r.recusa);
  }, [codigo]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (recusa) {
    const naoEncontrado = recusa.reason === 'not_found';
    return (
      <CascaEvento titulo={naoEncontrado ? 'Link não encontrado' : 'Não foi possível abrir'}>
        <div className={styles.coluna}>
          <Note tone={naoEncontrado ? 'info' : 'danger'} icon={naoEncontrado ? faLinkSlash : faTriangleExclamation}>
            {recusa.error}
          </Note>
          {!naoEncontrado && (
            <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={() => void carregar()}>
              Tentar de novo
            </button>
          )}
        </div>
      </CascaEvento>
    );
  }

  if (!evento) return <Loading />;

  const periodo = evento.event.period_label ?? null;

  if (!evento.open) {
    // "Ainda não abriu" × "já fechou": comparação de datas AAAA-MM-DD com a
    // hora do servidor (nunca o relógio do aparelho).
    const hoje = (evento.server_time ?? '').slice(0, 10);
    const aindaVaiAbrir = Boolean(evento.opens_on && hoje && evento.opens_on > hoje);
    return (
      <CascaEvento titulo={evento.event.name} lead={periodo}>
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
  const query = tipoFinal ? `?com=${tipoFinal}` : '';
  const base = `/termo-menores/${encodeURIComponent(codigo)}`;

  return (
    <CascaEvento titulo={evento.event.name} lead={periodo}>
      <div className={styles.coluna}>
        <section className={`${ui.panel} ${styles.explica}`}>
          <p>
            Este termo autoriza um menor de idade a entrar no evento. <strong>Só o pai ou a mãe</strong> preenche e
            assina.
          </p>
          <p>
            Depois você assina pelo celular e recebe por e-mail o comprovante com o QR Code para a entrada.
          </p>
        </section>

        {evento.companion_available && <EscolhaTipo valor={tipo} aoMudar={setTipo} />}

        {evento.companion_available && !tipo && (
          <Note tone="info" icon={faCircleInfo}>
            Escolha com quem o menor vai para continuar.
          </Note>
        )}

        <div className={styles.caminhos}>
          {tipoFinal ? (
            <>
              <Link href={`${base}/socio${query}`} className={`${ui.btn} ${ui.btnPrimary}`} data-testid="caminho-socio">
                <FontAwesomeIcon icon={faRightToBracket} /> Sou sócio — entrar com meu login
              </Link>
              <Link
                href={`${base}/formulario${query}`}
                className={`${ui.btn} ${ui.btnSecondary}`}
                data-testid="caminho-declarado"
              >
                <FontAwesomeIcon icon={faIdCard} /> Não sou sócio / não tenho login
              </Link>
            </>
          ) : (
            <>
              <button type="button" className={`${ui.btn} ${ui.btnPrimary}`} disabled>
                <FontAwesomeIcon icon={faRightToBracket} /> Sou sócio — entrar com meu login
              </button>
              <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} disabled>
                <FontAwesomeIcon icon={faIdCard} /> Não sou sócio / não tenho login
              </button>
            </>
          )}
        </div>
      </div>
    </CascaEvento>
  );
}
