'use client';

/**
 * Leitor do QR do comprovante (conteúdo `LARA-TM:XXXXXXXX`), em tela cheia, com
 * a câmera traseira.
 *
 * Usa o `BarcodeDetector` do navegador quando existe (Chrome no Android) e o
 * jsQR como reserva (Safari no iPhone não tem o detector). O texto lido segue
 * como está para a busca: quem interpreta é a Lara.
 *
 * A imagem da câmera não sai do aparelho nem fica guardada: cada quadro é lido
 * num canvas em memória, e a câmera é desligada ao ler ou fechar.
 */

import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTriangleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons';
import styles from '../../../../styles/termo-menores.module.css';
import { Note } from '../../../components/UI/ui';

interface Props {
  aoLer: (texto: string) => void;
  aoFechar: () => void;
}

interface Detector {
  detect: (fonte: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}

type ComDetector = typeof window & {
  BarcodeDetector?: new (opcoes: { formats: string[] }) => Detector;
};

/** Lado maior do quadro analisado: QR de comprovante lê bem e o celular não sofre. */
const LADO_MAX = 720;

export default function LeitorQr({ aoLer, aoFechar }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const aoLerRef = useRef(aoLer);
  aoLerRef.current = aoLer;

  useEffect(() => {
    let parado = false;
    let fluxo: MediaStream | null = null;
    let espera = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    function parar() {
      parado = true;
      window.clearTimeout(espera);
      fluxo?.getTracks().forEach((t) => t.stop());
      fluxo = null;
    }

    async function iniciar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErro('Este navegador não dá acesso à câmera. Digite o código do comprovante.');
        return;
      }
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch {
        setErro('Não foi possível usar a câmera. Confira a permissão do navegador ou digite o código do comprovante.');
        return;
      }
      if (parado) {
        fluxo.getTracks().forEach((t) => t.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = fluxo;
      try {
        await video.play();
      } catch {
        // alguns navegadores tocam sozinhos com `autoPlay`
      }

      const Classe = (window as ComDetector).BarcodeDetector;
      let detector: Detector | null = null;
      if (Classe) {
        try {
          detector = new Classe({ formats: ['qr_code'] });
        } catch {
          detector = null;
        }
      }
      const jsQR = detector ? null : (await import('jsqr')).default;

      const ler = async () => {
        if (parado || !ctx) return;
        const v = videoRef.current;
        if (v && v.readyState >= 2 && v.videoWidth > 0) {
          const escala = Math.min(1, LADO_MAX / Math.max(v.videoWidth, v.videoHeight));
          canvas.width = Math.round(v.videoWidth * escala);
          canvas.height = Math.round(v.videoHeight * escala);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          let texto: string | null = null;
          try {
            if (detector) {
              const achados = await detector.detect(canvas);
              texto = achados[0]?.rawValue ?? null;
            } else if (jsQR) {
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              texto = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
            }
          } catch {
            texto = null;
          }
          if (texto && !parado) {
            parar();
            aoLerRef.current(texto.trim());
            return;
          }
        }
        espera = window.setTimeout(() => void ler(), 150);
      };
      void ler();
    }

    void iniciar();
    return parar;
  }, []);

  return (
    <div className={styles.leitor} role="dialog" aria-modal="true" aria-label="Ler QR do comprovante">
      <video ref={videoRef} playsInline muted autoPlay />
      {!erro && <div className={styles.leitorMira} aria-hidden="true" />}
      <div className={styles.leitorRodape}>
        {erro ? (
          <Note tone="warn" icon={faTriangleExclamation}>
            {erro}
          </Note>
        ) : (
          <p className={styles.textoEntrada}>Aponte para o QR Code do comprovante.</p>
        )}
        <button type="button" className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`} onClick={aoFechar}>
          <FontAwesomeIcon icon={faXmark} /> Fechar
        </button>
      </div>
    </div>
  );
}
