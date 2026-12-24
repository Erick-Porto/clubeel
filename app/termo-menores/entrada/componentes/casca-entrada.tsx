'use client';

/**
 * Casca do aparelho da equipe na entrada do evento: faixa na cor de Eventos com
 * logo, título, linha de apoio e o relógio do SERVIDOR (nunca o do aparelho).
 * Sem cabeçalho, menu nem barra inferior do site, e sem provedores de sócio
 * (app/components/casca-do-site.tsx).
 */

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import headerStyle from '../../../../styles/header.module.css';
import styles from '../../../../styles/termo-menores.module.css';
import { areaStyle } from '../../../components/UI/ui';
import { comBase } from '../../../../utils/base-path';
import { horaDe } from '../../cliente';

interface Props {
  subtitulo?: string | null;
  /** `server_time` da última resposta da Lara. */
  horaDoServidor?: string | null;
  children: ReactNode;
}

/** Hora do servidor andando pelo relógio monotônico da aba. */
function useRelogio(horaDoServidor: string | null | undefined): string {
  const [agora, setAgora] = useState('');
  useEffect(() => {
    const base = horaDoServidor ? Date.parse(horaDoServidor) : NaN;
    if (Number.isNaN(base)) {
      setAgora('');
      return;
    }
    const t0 = performance.now();
    const tique = () => setAgora(horaDe(new Date(base + (performance.now() - t0)).toISOString()));
    tique();
    const id = window.setInterval(tique, 10_000);
    return () => window.clearInterval(id);
  }, [horaDoServidor]);
  return agora;
}

export default function CascaEntrada({ subtitulo, horaDoServidor, children }: Props) {
  const relogio = useRelogio(horaDoServidor);
  return (
    <div className={styles.entrada}>
      <header className={styles.entradaTopo} style={areaStyle('ingressos')}>
        <div className={styles.entradaTopoInterno}>
          <Image
            src={comBase('/images/logo-cfcsn-horiz.png')}
            alt="Clube dos Funcionários CSN"
            width={90}
            height={36}
            className={headerStyle.logoLight}
          />
          <Image
            src={comBase('/images/logo-cfcsn-w-horiz.png')}
            alt=""
            width={90}
            height={36}
            className={headerStyle.logoDark}
          />
          <div className={styles.entradaTitulo}>
            <strong>Termo de Menores · Entrada</strong>
            {subtitulo && <span>{subtitulo}</span>}
          </div>
          {relogio && (
            <span className={styles.relogio} aria-label={`Hora do clube: ${relogio}`}>
              {relogio}
            </span>
          )}
        </div>
      </header>
      <main className={styles.entradaMiolo}>{children}</main>
    </div>
  );
}
