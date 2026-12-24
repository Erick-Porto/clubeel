import type { NextApiRequest, NextApiResponse } from 'next';
import crypto from 'crypto';
import http from 'http';
import https from 'https';
import { rateLimit, getClientIp } from '../../../utils/rate-limit';

/**
 * Webhook da WhatsApp Cloud API (Meta) → HAL.
 *
 * O HAL (plataforma interna de atendimento) não é exposto à internet, e a Meta
 * só entrega webhook em HTTPS público. Esta rota é só a ponte: recebe da Meta
 * e repassa ao HAL SEM ALTERAR NADA. Não confundir com ./webhook.ts (Poli
 * Digital → Lara), que segue em uso.
 *
 * Por que é um repasse "burro":
 * - Quem valida a assinatura (X-Hub-Signature-256, HMAC do corpo cru) e o
 *   verify token é o HAL. O app secret e o verify token nunca existem na DMZ;
 *   esta rota não valida nada disso.
 * - Por isso o corpo é lido em bytes e reenviado igual: parsear e reserializar
 *   o JSON mudaria os bytes e invalidaria a assinatura.
 * - O destino é fixo (HAL_WEBHOOK_UPSTREAM). Nada do caminho vindo do cliente
 *   é repassado — só a query string, e só no GET (verificação da Meta) — para
 *   que nenhum outro caminho do HAL fique alcançável por aqui.
 * - Se o HAL não responder, devolvemos 502/503 e a Meta reenvia (o HAL é
 *   idempotente pelo id da mensagem). Nunca devolvemos 200 por conta própria.
 *
 * Logs: só método, status, latência, tamanho e um id de correlação. Nunca o
 * corpo (mensagens e telefones são dado pessoal) nem a query string (carrega o
 * verify token).
 *
 * URL cadastrada na Meta: SEM barra final. Com barra, o Next responde 308
 * antes de chegar aqui e a Meta não segue redirecionamento.
 */

// Corpo cru: precisamos dos bytes exatos (ver acima).
export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_BODY_BYTES = 1_000_000; // 1 MB vindo da Meta
const MAX_UPSTREAM_BYTES = 64_000; // resposta do HAL é curta (challenge ou vazio)
const UPSTREAM_TIMEOUT_MS = 10_000; // sem retentativa: quem reenvia é a Meta

// Limite por IP, folgado para não barrar a Meta em pico de mensagens; serve
// só para conter inundação contra o HAL. Em memória (instância única).
const RATE_LIMIT = 300;
const RATE_WINDOW_MS = 60_000;

const LOG = '[whatsapp/meta]';

class FalhaRepasse extends Error {
  constructor(public readonly motivo: string) {
    super(motivo);
  }
}

function readRawBody(req: NextApiRequest, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Payload excede o tamanho máximo.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function cabecalho(req: NextApiRequest, nome: string): string | undefined {
  const valor = req.headers[nome];
  if (Array.isArray(valor)) return valor[0];
  return typeof valor === 'string' && valor.length ? valor : undefined;
}

/** Destino lido a cada requisição: trocar o .env e reiniciar basta. */
function lerDestino(): { url: URL; host: string } | null {
  const bruto = process.env.HAL_WEBHOOK_UPSTREAM?.trim();
  if (!bruto) return null;
  let url: URL;
  try {
    url = new URL(bruto);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  // Host enviado ao HAL: ele só aceita hosts conhecidos. Padrão = o do destino.
  const host = process.env.HAL_WEBHOOK_HOST?.trim() || url.host;
  return { url, host };
}

interface RespostaHal {
  status: number;
  contentType?: string;
  corpo: Buffer;
}

function repassar(
  destino: { url: URL; host: string },
  metodo: 'GET' | 'POST',
  query: string,
  headers: Record<string, string>,
  corpo: Buffer | null
): Promise<RespostaHal> {
  return new Promise((resolve, reject) => {
    const cliente = destino.url.protocol === 'https:' ? https : http;
    // node:http e não fetch: aqui o Host é exatamente o que mandamos e nenhum
    // redirecionamento é seguido.
    const pedido = cliente.request(
      {
        protocol: destino.url.protocol,
        hostname: destino.url.hostname,
        port: destino.url.port || undefined,
        // Caminho fixo do .env (com a barra final que o HAL exige) + query só no GET.
        path: destino.url.pathname + (query ? `?${query}` : ''),
        method: metodo,
        headers: { ...headers, host: destino.host },
      },
      (resposta) => {
        const chunks: Buffer[] = [];
        let total = 0;
        resposta.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_UPSTREAM_BYTES) {
            pedido.destroy(new FalhaRepasse('resposta-grande'));
            return;
          }
          chunks.push(chunk);
        });
        resposta.on('end', () => {
          clearTimeout(relogio);
          resolve({
            status: resposta.statusCode ?? 502,
            contentType: resposta.headers['content-type'],
            corpo: Buffer.concat(chunks),
          });
        });
        resposta.on('error', (erro) => {
          clearTimeout(relogio);
          reject(erro);
        });
      }
    );

    // Tempo total (conexão + resposta), não só ociosidade do socket.
    const relogio = setTimeout(() => pedido.destroy(new FalhaRepasse('timeout')), UPSTREAM_TIMEOUT_MS);

    pedido.on('error', (erro) => {
      clearTimeout(relogio);
      reject(erro);
    });

    if (corpo) pedido.write(corpo);
    pedido.end();
  });
}

function motivoDoErro(erro: unknown): string {
  if (erro instanceof FalhaRepasse) return erro.motivo;
  const codigo = (erro as { code?: unknown })?.code;
  return typeof codigo === 'string' ? codigo : 'erro';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = crypto.randomUUID();
  const inicio = Date.now();
  res.setHeader('Cache-Control', 'no-store');

  const registrar = (status: number, extra: string) =>
    console.info(`${LOG} id=${id} metodo=${req.method} status=${status} ms=${Date.now() - inicio} ${extra}`);

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    registrar(405, '');
    return res.status(405).send('Method Not Allowed');
  }
  const metodo = req.method;

  const destino = lerDestino();
  if (!destino) {
    console.error(`${LOG} id=${id} HAL_WEBHOOK_UPSTREAM ausente ou inválido.`);
    return res.status(503).send('Service Unavailable');
  }

  const rl = rateLimit(`whatsapp-meta:${getClientIp(req)}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    registrar(429, '');
    return res.status(429).send('Too Many Requests');
  }

  let corpo: Buffer | null = null;
  if (metodo === 'POST') {
    const declarado = Number(cabecalho(req, 'content-length') ?? 0);
    if (declarado > MAX_BODY_BYTES) {
      registrar(413, `bytes=${declarado}`);
      return res.status(413).send('Payload Too Large');
    }
    try {
      corpo = await readRawBody(req, MAX_BODY_BYTES);
    } catch (erro: unknown) {
      const status = (erro as { statusCode?: number })?.statusCode ?? 400;
      registrar(status, '');
      return res.status(status).send(status === 413 ? 'Payload Too Large' : 'Bad Request');
    }
  }

  // Query string crua, sem reordenar nem decodificar (só no GET).
  const url = req.url ?? '';
  const interrogacao = url.indexOf('?');
  const query = metodo === 'GET' && interrogacao >= 0 ? url.slice(interrogacao + 1) : '';

  // Só estes cabeçalhos seguem para o HAL. Cookies e Authorization ficam aqui.
  const headers: Record<string, string> = {};
  const contentType = cabecalho(req, 'content-type');
  const assinatura = cabecalho(req, 'x-hub-signature-256');
  const userAgent = cabecalho(req, 'user-agent');
  if (contentType && corpo) headers['content-type'] = contentType;
  if (assinatura) headers['x-hub-signature-256'] = assinatura;
  if (userAgent) headers['user-agent'] = userAgent;
  if (corpo) headers['content-length'] = String(corpo.length);

  let hal: RespostaHal;
  try {
    hal = await repassar(destino, metodo, query, headers, corpo);
  } catch (erro: unknown) {
    registrar(502, `bytes=${corpo?.length ?? 0} hal=falha motivo=${motivoDoErro(erro)}`);
    return res.status(502).send('Bad Gateway');
  }

  // Redirecionamento do HAL = destino mal configurado (ex.: sem a barra
  // final). Não seguimos nem repassamos o Location para a Meta.
  if (hal.status >= 300 && hal.status < 400) {
    registrar(502, `bytes=${corpo?.length ?? 0} hal=${hal.status} motivo=redirecionamento`);
    return res.status(502).send('Bad Gateway');
  }

  registrar(hal.status, `bytes=${corpo?.length ?? 0} hal=${hal.status} resposta=${hal.corpo.length}`);
  // Status e corpo do HAL como vieram (no GET de verificação, o challenge em
  // text/plain, sem envelope JSON).
  res.setHeader('Content-Type', hal.contentType || 'text/plain; charset=utf-8');
  return res.status(hal.status).send(hal.corpo);
}
