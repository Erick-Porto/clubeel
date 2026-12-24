'use client';

/**
 * Anexos do termo, em páginas: "Anexo 1 de N", anterior/próximo e deslizar.
 *
 * Cada anexo é buscado pelo servidor do site (que o repassa da Lara, sem disco
 * e sem cache) e fica SÓ na memória da aba enquanto está na tela: imagem vira
 * object URL (revogado ao trocar/sair); PDF vai para o PDF.js (destruído ao
 * trocar/sair). Não há botão de baixar.
 *
 *  - Imagem: ajustada à tela, zoom por pinça (react-zoom-pan-pinch).
 *  - PDF: uma página por vez, "página x de y", com o mesmo zoom.
 *  - Deslizar para o lado troca de anexo (só sem zoom, para não brigar com o
 *    arrasto da imagem ampliada).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight, faSpinner } from '@fortawesome/free-solid-svg-icons';
import styles from '../../../../styles/termo-menores.module.css';
import { carregarPdfJs } from '../../../(assinatura)/assinar/pdf';
import { baixar } from '../../cliente';
import type { AnexoDoTermo, Recusa } from '../../tipos';

type PdfDoc = Awaited<ReturnType<Awaited<ReturnType<typeof carregarPdfJs>>['getDocument']>['promise']>;

type Conteudo =
  | { tipo: 'carregando' }
  | { tipo: 'imagem'; url: string }
  | { tipo: 'pdf'; doc: PdfDoc; paginas: number }
  | { tipo: 'erro'; mensagem: string };

interface Props {
  codigoTermo: string;
  anexos: AnexoDoTermo[];
  tratar: (recusa: Recusa) => boolean;
}

/** Teto de pixels do canvas de uma página (memória do celular). */
const MAX_PIXELS = 4_000_000;

export default function VisualizadorAnexos({ codigoTermo, anexos, tratar }: Props) {
  const [indice, setIndice] = useState(0);
  const [conteudo, setConteudo] = useState<Conteudo>({ tipo: 'carregando' });
  const [pagina, setPagina] = useState(1);
  const [escala, setEscala] = useState(1);
  const palcoRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const tratarRef = useRef(tratar);
  tratarRef.current = tratar;

  const total = anexos.length;
  const anexo = anexos[indice] ?? null;
  // Pelo id, e não pelo objeto: o cartão recarregado (ex.: depois de "Conferido")
  // traz uma lista nova com os mesmos anexos, e não há por que baixá-los de novo.
  const idAnexo = anexo ? String(anexo.id) : null;

  const ir = useCallback(
    (passo: number) => {
      setIndice((i) => Math.min(total - 1, Math.max(0, i + passo)));
    },
    [total]
  );

  // Busca o anexo da vez; limpa o anterior da memória.
  useEffect(() => {
    if (!idAnexo) return;
    let cancelado = false;
    let url: string | null = null;
    let doc: PdfDoc | null = null;
    setConteudo({ tipo: 'carregando' });
    setPagina(1);
    setEscala(1);

    (async () => {
      const r = await baixar(
        `/termo-menores/entrada/api/termos/${encodeURIComponent(codigoTermo)}/anexos/${encodeURIComponent(idAnexo)}`
      );
      if (cancelado) return;
      if (!r.ok) {
        if (!tratarRef.current(r.recusa)) setConteudo({ tipo: 'erro', mensagem: r.recusa.error });
        return;
      }
      const blob = r.data;
      if (blob.type.startsWith('image/')) {
        url = URL.createObjectURL(blob);
        setConteudo({ tipo: 'imagem', url });
        return;
      }
      if (blob.type === 'application/pdf') {
        try {
          const pdfjs = await carregarPdfJs();
          const dados = new Uint8Array(await blob.arrayBuffer());
          const carregado = await pdfjs.getDocument({ data: dados }).promise;
          if (cancelado) {
            void carregado.destroy();
            return;
          }
          doc = carregado;
          setConteudo({ tipo: 'pdf', doc: carregado, paginas: carregado.numPages });
        } catch {
          if (!cancelado) setConteudo({ tipo: 'erro', mensagem: 'Não foi possível abrir este PDF.' });
        }
        return;
      }
      setConteudo({ tipo: 'erro', mensagem: 'Este anexo não é uma imagem nem um PDF.' });
    })();

    return () => {
      cancelado = true;
      if (url) URL.revokeObjectURL(url);
      if (doc) void doc.destroy();
    };
  }, [idAnexo, codigoTermo]);

  // Desenha a página do PDF ajustada ao palco.
  useEffect(() => {
    if (conteudo.tipo !== 'pdf') return;
    let cancelado = false;
    let tarefa: { cancel: () => void } | null = null;
    (async () => {
      try {
        const pag = await conteudo.doc.getPage(pagina);
        if (cancelado) return;
        const canvas = canvasRef.current;
        const palco = palcoRef.current;
        if (!canvas || !palco) return;
        const base = pag.getViewport({ scale: 1 });
        const caber = Math.min(palco.clientWidth / base.width, palco.clientHeight / base.height);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        let escalaDesenho = caber * dpr * 2; // folga para o zoom
        const pixels = base.width * base.height * escalaDesenho * escalaDesenho;
        if (pixels > MAX_PIXELS) escalaDesenho *= Math.sqrt(MAX_PIXELS / pixels);
        const vp = pag.getViewport({ scale: escalaDesenho });
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        canvas.style.width = `${Math.floor(base.width * caber)}px`;
        canvas.style.height = `${Math.floor(base.height * caber)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const render = pag.render({ canvasContext: ctx, viewport: vp });
        tarefa = render;
        await render.promise;
      } catch {
        // cancelado ao trocar de página/anexo
      }
    })();
    return () => {
      cancelado = true;
      tarefa?.cancel();
    };
  }, [conteudo, pagina]);

  if (total === 0) {
    return <p className={styles.textoEntrada}>Este termo não tem anexos.</p>;
  }

  function aoTocar(e: React.TouchEvent) {
    toque.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }

  function aoSoltar(e: React.TouchEvent) {
    const inicio = toque.current;
    toque.current = null;
    if (!inicio || escala > 1.01 || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - inicio.x;
    const dy = e.changedTouches[0].clientY - inicio.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(dx < 0 ? 1 : -1);
  }

  return (
    <section className={styles.visualizador} aria-label="Anexos do termo" data-testid="visualizador-anexos">
      <div className={styles.visualizadorTopo}>
        <div className={styles.visualizadorTitulo}>
          <strong>{anexo?.label}</strong>
          <span data-testid="anexo-posicao">
            Anexo {indice + 1} de {total}
          </span>
        </div>
      </div>

      <div className={styles.palco} ref={palcoRef} onTouchStart={aoTocar} onTouchEnd={aoSoltar}>
        {conteudo.tipo === 'carregando' && (
          <p className={styles.palcoMensagem} role="status">
            <FontAwesomeIcon icon={faSpinner} spin /> Carregando o anexo…
          </p>
        )}
        {conteudo.tipo === 'erro' && <p className={styles.palcoMensagem}>{conteudo.mensagem}</p>}
        {(conteudo.tipo === 'imagem' || conteudo.tipo === 'pdf') && (
          <TransformWrapper
            key={`${indice}-${pagina}`}
            minScale={1}
            maxScale={6}
            initialScale={1}
            centerOnInit
            limitToBounds
            panning={{ disabled: escala <= 1.01 }}
            doubleClick={{ mode: 'toggle', step: 1.5 }}
            onTransformed={(_ref, estado) => setEscala(estado.scale)}
          >
            <TransformComponent
              wrapperStyle={{ width: '100%', height: '100%' }}
              contentStyle={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              {conteudo.tipo === 'imagem' ? (
                // eslint-disable-next-line @next/next/no-img-element -- object URL em memória, sem otimização do Next
                <img src={conteudo.url} alt={anexo?.label ?? 'Anexo'} draggable={false} data-testid="anexo-imagem" />
              ) : (
                <canvas ref={canvasRef} aria-label={`${anexo?.label ?? 'Anexo'}, página ${pagina}`} data-testid="anexo-pdf" />
              )}
            </TransformComponent>
          </TransformWrapper>
        )}
      </div>

      {conteudo.tipo === 'pdf' && conteudo.paginas > 1 && (
        <div className={styles.navegacao}>
          <button
            type="button"
            className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
            onClick={() => setPagina((p) => Math.max(1, p - 1))}
            disabled={pagina <= 1}
            aria-label="Página anterior do PDF"
          >
            <FontAwesomeIcon icon={faChevronLeft} />
          </button>
          <span className={styles.paginaPdf} data-testid="pdf-pagina">
            Página {pagina} de {conteudo.paginas}
          </span>
          <button
            type="button"
            className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
            onClick={() => setPagina((p) => Math.min(conteudo.paginas, p + 1))}
            disabled={pagina >= conteudo.paginas}
            aria-label="Próxima página do PDF"
          >
            <FontAwesomeIcon icon={faChevronRight} />
          </button>
        </div>
      )}

      {total > 1 && (
        <div className={styles.navegacao}>
          <button
            type="button"
            className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
            onClick={() => ir(-1)}
            disabled={indice === 0}
          >
            <FontAwesomeIcon icon={faChevronLeft} /> Anterior
          </button>
          <button
            type="button"
            className={`${styles.botaoGrande} ${styles.botaoGrandeSec}`}
            onClick={() => ir(1)}
            disabled={indice >= total - 1}
          >
            Próximo <FontAwesomeIcon icon={faChevronRight} />
          </button>
        </div>
      )}
    </section>
  );
}
