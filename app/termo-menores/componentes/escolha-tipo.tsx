'use client';

/**
 * "O menor vai com quem?" — só quando a Lara diz `companion_available`. Sem
 * isso, o `kind` é sempre `responsavel` e a pergunta não aparece.
 */

import styles from '../../../styles/termo-menores.module.css';
import type { Tipo } from '../tipos';

interface Props {
  valor: Tipo | null;
  aoMudar: (tipo: Tipo) => void;
  nome?: string;
}

export default function EscolhaTipo({ valor, aoMudar, nome = 'tipo' }: Props) {
  return (
    <fieldset className={styles.grupo}>
      <legend>O menor vai com quem?</legend>
      <div className={styles.opcoesLista}>
        <label className={styles.opcao}>
          <input type="radio" name={nome} checked={valor === 'responsavel'} onChange={() => aoMudar('responsavel')} />
          <span className={styles.opcaoTexto}>
            <strong>Com o pai ou a mãe</strong>
          </span>
        </label>
        <label className={styles.opcao}>
          <input type="radio" name={nome} checked={valor === 'acompanhante'} onChange={() => aoMudar('acompanhante')} />
          <span className={styles.opcaoTexto}>
            <strong>Com outro adulto (acompanhante)</strong>
            <span className={styles.opcaoApoio}>
              O pai ou a mãe autoriza um adulto (um vizinho, uma amiga…), e ele assina na entrada do evento, com um
              documento com foto.
            </span>
          </span>
        </label>
      </div>
    </fieldset>
  );
}

/** `?com=acompanhante` vindo da página de entrada do link. */
export function tipoDaUrl(valor: string | null): Tipo | null {
  return valor === 'acompanhante' ? 'acompanhante' : valor === 'responsavel' ? 'responsavel' : null;
}
