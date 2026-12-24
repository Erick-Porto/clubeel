/**
 * Cliente da API do Termo de Menores (Lara): /api/termo-menores/*.
 *
 * Única porta de saída para a Lara nas áreas /termo-menores/{codigo} (link fixo
 * do evento, para o pai ou a mãe) e /termo-menores/entrada (aparelho da equipe
 * na porta do evento). Roda SÓ no servidor: a Lara fica na rede interna e o
 * navegador fala apenas com as rotas do Next em /termo-menores/api/* e
 * /termo-menores/entrada/api/*.
 *
 * Credencial própria: `LARA_MINOR_TERMS_API_TOKEN`, token de escopo
 * `termo-menores` gerado pela TI em Administração › Integrações do Lara. NÃO é o
 * `INTERNAL_LARA_API_TOKEN` (escopo `site`) nem o `LARA_SIGNATURE_API_TOKEN`
 * (escopo `assinatura-remota`, que continua sendo o da área /assinar, para onde
 * o termo gerado leva a pessoa).
 *
 * Toda chamada leva o IP e o navegador de quem usa (`X-Signer-Ip`,
 * `X-Signer-User-Agent`): os limites de tentativa da Lara (código do e-mail,
 * pareamento) contam por esse IP. Sem eles, todos os pais do evento dividiriam
 * o limite do IP deste servidor.
 *
 * Logs: só método, caminho (com o código do evento e o do termo trocados por
 * marcadores) e status. Nunca token, CPF, nome, `verification`, `sign_token`,
 * `device_token`, foto ou anexo.
 */

if (typeof window !== 'undefined') {
  throw new Error('services/termo-menores-api só pode ser importado no servidor (Route Handler).');
}

/** Erro de configuração de ambiente. Falha alto de propósito. */
export class ConfiguracaoAusenteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfiguracaoAusenteError';
  }
}

/** A Lara não respondeu (fora do ar, rede). */
export class FalhaDeRede extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FalhaDeRede';
  }
}

function baseUrl(): string {
  const raw = process.env.INTERNAL_LARA_API_URL;
  if (!raw || !raw.trim()) {
    throw new ConfiguracaoAusenteError('INTERNAL_LARA_API_URL não está definida.');
  }
  return raw.trim().replace(/\/+$/, '');
}

function tokenDaApi(): string {
  const raw = process.env.LARA_MINOR_TERMS_API_TOKEN;
  if (!raw || !raw.trim()) {
    throw new ConfiguracaoAusenteError('LARA_MINOR_TERMS_API_TOKEN não está definida.');
  }
  return raw.trim();
}

/** Quem está usando, do ponto de vista da rede. */
export interface QuemUsa {
  ip: string | null;
  userAgent: string | null;
}

export interface ChamadaTermo {
  method: 'GET' | 'POST';
  quem: QuemUsa;
  /** JWT da Lara do sócio logado (header `Session`), no caminho do sócio. */
  sessaoSocio?: string;
  /** Segredo do aparelho da entrada (header `X-Entry-Device`). */
  aparelho?: string;
  /** Corpo JSON. */
  json?: unknown;
  /** Parâmetros de busca (ex.: `q` da busca da entrada). */
  query?: Record<string, string>;
}

/**
 * Caminho para log: troca o código do evento e o do termo por marcadores. Não
 * são dados pessoais, mas não há por que espalhá-los nos logs.
 */
export function rotuloDoCaminho(method: string, caminho: string): string {
  const limpo = caminho
    .replace(/^eventos\/[^/]+/, 'eventos/{codigo}')
    .replace(/^entrada\/termos\/[^/]+/, 'entrada/termos/{termo}')
    .replace(/\/anexos\/[^/]+$/, '/anexos/{id}');
  return `${method} ${limpo}`;
}

/**
 * Faz a chamada e devolve a `Response` crua da Lara: quem chama decide se lê
 * JSON ou repassa bytes (foto, anexo). Falha de rede vira `FalhaDeRede`.
 */
export async function chamarLaraTermo(caminho: string, chamada: ChamadaTermo): Promise<Response> {
  // Fora do try: ausência de configuração deve estourar, não virar "sem rede".
  const url = new URL(`${baseUrl()}/api/termo-menores/${caminho}`);
  for (const [nome, valor] of Object.entries(chamada.query ?? {})) url.searchParams.set(nome, valor);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${tokenDaApi()}`,
  };
  if (chamada.quem.ip) headers['X-Signer-Ip'] = chamada.quem.ip;
  if (chamada.quem.userAgent) headers['X-Signer-User-Agent'] = chamada.quem.userAgent;
  if (chamada.sessaoSocio) headers['Session'] = chamada.sessaoSocio;
  if (chamada.aparelho) headers['X-Entry-Device'] = chamada.aparelho;

  const init: RequestInit = {
    method: chamada.method,
    headers,
    cache: 'no-store',
    redirect: 'manual',
  };
  if (chamada.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(chamada.json);
  }

  try {
    return await fetch(url.toString(), init);
  } catch (erro) {
    console.error(
      `[termo-menores-api] falha de rede em ${rotuloDoCaminho(chamada.method, caminho)}:`,
      erro instanceof Error ? erro.message : 'erro desconhecido'
    );
    throw new FalhaDeRede('Lara inalcançável.');
  }
}
