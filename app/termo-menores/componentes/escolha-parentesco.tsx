'use client';

/** "Sou o pai / Sou a mãe" — obrigatório nos dois caminhos. */

import styles from '../../../styles/termo-menores.module.css';
import type { Parentesco } from '../tipos';

interface Props {
  valor: Parentesco | null;
  aoMudar: (valor: Parentesco) => void;
  titulo?: string;
  erro?: string | null;
}

export default function EscolhaParentesco({ valor, aoMudar, titulo = 'Você é o pai ou a mãe?', erro }: Props) {
  return (
    <fieldset className={styles.grupo}>
      <legend>{titulo}</legend>
      <div className={styles.opcoes}>
        <label className={styles.opcao}>
          <input type="radio" name="parentesco" checked={valor === 'pai'} onChange={() => aoMudar('pai')} />
          <span className={styles.opcaoTexto}>
            <strong>Sou o pai</strong>
          </span>
        </label>
        <label className={styles.opcao}>
          <input type="radio" name="parentesco" checked={valor === 'mae'} onChange={() => aoMudar('mae')} />
          <span className={styles.opcaoTexto}>
            <strong>Sou a mãe</strong>
          </span>
        </label>
      </div>
      {erro && <span className={styles.erroCampo}>{erro}</span>}
    </fieldset>
  );
}
