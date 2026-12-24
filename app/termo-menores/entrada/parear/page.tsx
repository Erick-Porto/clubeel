'use client';

/**
 * /termo-menores/entrada/parear — pareia este celular/tablet com o Lara.
 *
 * O QR gerado no Lara abre esta página com o segredo depois do `#`
 * (…/parear#LARA-PAIR:v1:…). O `#` não vai a servidor nenhum: a página o lê
 * aqui, manda ao servidor do site no CORPO de um POST e o apaga da barra de
 * endereço (`history.replaceState`), para não ficar no histórico.
 *
 * Sem câmera / sem `#`: campo "Código de pareamento" (8 letras/números).
 * O `device_token` que volta fica só no cookie httpOnly do aparelho.
 */

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLink, faSpinner, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import styles from '../../../../styles/termo-menores.module.css';
import { Note } from '../../../components/UI/ui';
import CascaEntrada from '../componentes/casca-entrada';
import { chamar } from '../../cliente';
import type { Aparelho } from '../../tipos';

const API = '/termo-menores/entrada/api/parear';

export default function ParearPage() {
  const router = useRouter();
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const lido = useRef(false);

  async function parear(corpo: { payload: string } | { code: string }) {
    setOcupado(true);
    setErro(null);
    const r = await chamar<{ device: Aparelho }>(API, { method: 'POST', json: corpo });
    if (r.ok) {
      router.replace('/termo-menores/entrada');
      return;
    }
    setOcupado(false);
    setErro(
      r.status === 422 ? `${r.recusa.error} Gere outro no Lara.` : r.recusa.error
    );
  }

  useEffect(() => {
    if (lido.current) return;
    lido.current = true;
    const bruto = window.location.hash.slice(1);
    if (!bruto) return;
    // Primeiro some da barra e do histórico; depois vai ao servidor.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    let payload = bruto;
    try {
      payload = decodeURIComponent(bruto);
    } catch {
      // fica como veio
    }
    void parear({ payload });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <CascaEntrada subtitulo="Parear este aparelho">
      <section className={styles.painel}>
        <h1 className={styles.tituloEntrada}>Parear este aparelho</h1>
        <p className={styles.textoEntrada}>
          No Lara, gere o QR de pareamento da entrada e leia com a câmera deste aparelho. Sem câmera, digite o código
          de pareamento que aparece junto do QR.
        </p>
        {ocupado ? (
          <p className={styles.textoEntrada} role="status">
            <FontAwesomeIcon icon={faSpinner} spin /> Pareando…
          </p>
        ) : (
          <form
            className={styles.formEntrada}
            onSubmit={(e) => {
              e.preventDefault();
              if (codigo.trim()) void parear({ code: codigo.trim() });
            }}
          >
            <label htmlFor="codigo-pareamento" className={styles.grupoTitulo}>
              Código de pareamento
            </label>
            <input
              id="codigo-pareamento"
              className={styles.mono}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={8}
              placeholder="8 letras/números"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 8))}
            />
            <button type="submit" className={styles.botaoGrande} disabled={!codigo.trim()}>
              <FontAwesomeIcon icon={faLink} /> Parear
            </button>
          </form>
        )}
        {erro && (
          <div role="alert">
            <Note tone="danger" icon={faTriangleExclamation}>
              {erro}
            </Note>
          </div>
        )}
      </section>
    </CascaEntrada>
  );
}
