'use client';

/** Campo de formulário com rótulo e o erro que a Lara mandou para ele. */

import type { InputHTMLAttributes } from 'react';
import styles from '../../../styles/termo-menores.module.css';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  erro?: string | null;
  cheio?: boolean;
  apoio?: string;
}

export default function Campo({ id, rotulo, valor, aoMudar, erro, cheio, apoio, className, ...resto }: Props) {
  return (
    <div className={`${cheio ? styles.campoCheio : styles.campo} ${erro ? styles.campoInvalido : ''}`}>
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        className={className}
        {...resto}
      />
      {apoio && !erro && <span className={styles.apoio}>{apoio}</span>}
      {erro && (
        <span id={`${id}-erro`} className={styles.erroCampo}>
          {erro}
        </span>
      )}
    </div>
  );
}
