'use client';

/**
 * Cartão de um termo na entrada: faixa da situação, dados do menor e de quem
 * assinou, fotos, anexos em páginas e as ações que a Lara liberar
 * (`can_check`, `can_collect_companion`). Nenhuma decisão aqui: a faixa, a
 * situação e os botões saem do que a Lara respondeu.
 */

import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft,
  faCircleCheck,
  faCircleInfo,
  faPenNib,
  faSpinner,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import styles from '../../../../styles/termo-menores.module.css';
import { Note } from '../../../components/UI/ui';
import { comBase } from '../../../../utils/base-path';
import { dataDoDia, horaDe } from '../../cliente';
import type { CartaoTermo, PessoaDoTermo, Recusa } from '../../tipos';
import VisualizadorAnexos from './visualizador-anexos';

interface Props {
  cartao: CartaoTermo;
  ocupado: boolean;
  erro: string | null;
  aoConferir: () => void;
  aoColherAcompanhante: () => void;
  aoVoltar: () => void;
  tratar: (recusa: Recusa) => boolean;
}

/** A Lara pode mandar o código (`pai`/`mae`) ou o rótulo pronto ("Mãe"). */
function parentesco(valor: string | null | undefined): string {
  if (valor === 'pai') return 'Pai';
  if (valor === 'mae') return 'Mãe';
  return valor || 'Pai/mãe';
}

function assinatura(p: PessoaDoTermo): string {
  if (!p.signed) return 'Ainda não assinou';
  const hora = horaDe(p.signed_at);
  return hora ? `Assinou às ${hora}` : 'Assinou';
}

export default function CartaoTermoView({
  cartao,
  ocupado,
  erro,
  aoConferir,
  aoColherAcompanhante,
  aoVoltar,
  tratar,
}: Props) {
  const [confirmando, setConfirmando] = useState(false);
  const codigo = encodeURIComponent(cartao.receipt_code);
  const foto = (quem: 'responsavel' | 'acompanhante') =>
    comBase(`/termo-menores/entrada/api/termos/${codigo}/foto/${quem}`);

  return (
    <div className={styles.entradaMiolo} style={{ padding: 0 }} data-testid="cartao-termo">
      <button type="button" className={styles.botaoTexto} onClick={aoVoltar}>
        <FontAwesomeIcon icon={faArrowLeft} /> Voltar à busca
      </button>

      <div
        className={`${styles.faixa} ${cartao.authorized ? styles.faixaOk : styles.faixaAguardando}`}
        role="status"
        data-testid="faixa"
      >
        <span>{cartao.authorized ? 'AUTORIZADO' : cartao.situation}</span>
        {cartao.check && (
          <span className={styles.faixaConferido} data-testid="conferido">
            Conferido por {cartao.check.by} às {horaDe(cartao.check.at)}
          </span>
        )}
      </div>

      <section className={styles.painel}>
        <dl className={styles.dados}>
          <dt>Menor</dt>
          <dd>
            <strong>{cartao.minor_name}</strong>
            {cartao.minor_age != null && ` · ${cartao.minor_age} anos`}
            {cartao.minor_birth_date && ` · nasceu em ${dataDoDia(cartao.minor_birth_date)}`}
          </dd>
          <dt>{parentesco(cartao.responsible.relationship)}</dt>
          <dd>
            {cartao.responsible.name}
            {cartao.responsible.cpf_masked && (
              <>
                {' · '}
                <span className={styles.mono}>{cartao.responsible.cpf_masked}</span>
              </>
            )}
            <br />
            <span className={styles.apoio}>{assinatura(cartao.responsible)}</span>
          </dd>
          {cartao.companion && (
            <>
              <dt>Acompanhante</dt>
              <dd>
                {cartao.companion.name}
                {cartao.companion.cpf_masked && (
                  <>
                    {' · '}
                    <span className={styles.mono}>{cartao.companion.cpf_masked}</span>
                  </>
                )}
                <br />
                <span className={styles.apoio}>{assinatura(cartao.companion)}</span>
              </dd>
            </>
          )}
          {cartao.kind_label && (
            <>
              <dt>Tipo</dt>
              <dd>{cartao.kind_label}</dd>
            </>
          )}
          {cartao.origin_label && (
            <>
              <dt>Origem</dt>
              <dd>{cartao.origin_label}</dd>
            </>
          )}
          <dt>Código</dt>
          <dd className={styles.mono}>{cartao.receipt_code}</dd>
        </dl>
      </section>

      {(cartao.responsible.has_photo || cartao.companion?.has_photo) && (
        <section className={styles.painel} aria-label="Fotos de quem assinou">
          <div className={styles.fotos}>
            {cartao.responsible.has_photo && (
              <figure className={styles.foto} style={{ margin: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- bytes repassados sem cache, sem otimização do Next */}
                <img src={foto('responsavel')} alt={`Foto de ${cartao.responsible.name}`} data-testid="foto-responsavel" />
                <figcaption>{parentesco(cartao.responsible.relationship)}</figcaption>
              </figure>
            )}
            {cartao.companion?.has_photo && (
              <figure className={styles.foto} style={{ margin: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
                <img src={foto('acompanhante')} alt={`Foto de ${cartao.companion.name}`} data-testid="foto-acompanhante" />
                <figcaption>Acompanhante</figcaption>
              </figure>
            )}
          </div>
        </section>
      )}

      <section className={styles.painel}>
        <VisualizadorAnexos codigoTermo={cartao.receipt_code} anexos={cartao.attachments ?? []} tratar={tratar} />
      </section>

      {erro && (
        <div role="alert">
          <Note tone="danger" icon={faTriangleExclamation}>
            {erro}
          </Note>
        </div>
      )}

      <div className={styles.acoes}>
        {cartao.can_collect_companion && (
          <button
            type="button"
            className={styles.botaoGrande}
            onClick={aoColherAcompanhante}
            disabled={ocupado}
            data-testid="colher-acompanhante"
          >
            <FontAwesomeIcon icon={ocupado ? faSpinner : faPenNib} spin={ocupado} /> Colher assinatura do acompanhante
          </button>
        )}
        {cartao.companion && !cartao.can_collect_companion && cartao.companion_block_reason && (
          <Note tone="info" icon={faCircleInfo}>
            {cartao.companion_block_reason}
          </Note>
        )}
        {cartao.can_check && (
          <button
            type="button"
            className={`${styles.botaoGrande} ${styles.botaoGrandeOk}`}
            onClick={() => setConfirmando(true)}
            disabled={ocupado}
            data-testid="conferir"
          >
            <FontAwesomeIcon icon={faCircleCheck} /> Conferido
          </button>
        )}
      </div>

      {confirmando && (
        <div className={styles.confirmar} role="dialog" aria-modal="true" aria-labelledby="titulo-conferir">
          <div className={styles.confirmarCaixa}>
            <h2 id="titulo-conferir">Conferi a foto e os documentos</h2>
            <p className={styles.textoEntrada}>
              Confirme que a foto de quem assinou e os documentos anexados conferem com quem está na entrada.
            </p>
            <button
              type="button"
              className={`${styles.botaoGrande} ${styles.botaoGrandeOk}`}
              onClick={() => {
                setConfirmando(false);
                aoConferir();
              }}
              data-testid="confirmar-conferido"
            >
              <FontAwesomeIcon icon={faCircleCheck} /> Conferi
            </button>
            <button
              type="button"
              className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
              onClick={() => setConfirmando(false)}
            >
              Voltar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
