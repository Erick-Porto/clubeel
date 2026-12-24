/**
 * Peças de servidor do Termo de Menores: cookies, quem usa (IP/navegador),
 * recusas da Lara e repasse das respostas.
 *
 * Duas áreas usam isto:
 *  - /termo-menores/{codigo} (link fixo do evento, para o pai ou a mãe) →
 *    rotas em /termo-menores/api/eventos/{codigo}/*;
 *  - /termo-menores/entrada (aparelho da equipe na porta) → rotas em
 *    /termo-menores/entrada/api/*.
 *
 * As rotas ficam sob /termo-menores porque os cookies desta área têm path
 * próprio: fora dele o navegador não os manda.
 *
 * O front não decide nada: idade, quem pode assinar, prazo do código,
 * tentativas, situação do termo — tudo vem da Lara. Aqui só se guarda segredo em
 * cookie httpOnly, se repassa o que a Lara respondeu e se garante que nada com
 * dado pessoal fique em cache, em log ou na URL.
 *
 * Mesmo desenho da área /assinar (app/(assinatura)/assinar/servidor.ts), de onde
 * vêm os headers sem cache, a leitura do IP atrás do nginx e o cookie do link
 * de assinatura (o termo gerado leva a pessoa direto para lá).
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  chamarLaraTermo,
  ConfiguracaoAusenteError,
  FalhaDeRede,
  rotuloDoCaminho,
  type ChamadaTermo,
  type QuemUsa,
} from '../../services/termo-menores-api';
import { comBase } from '../../utils/base-path';
import {
  aplicarHeaders,
  apagarSessao as apagarSessaoDaAssinatura,
  gravarAviso,
  gravarLink,
  ipDeQuemAssina,
  json,
  type AvisoDaAssinatura,
} from '../(assinatura)/assinar/servidor';

export { aplicarHeaders, json };

/* -------------------------------------------------------------------------- */
/* Formatos (higiene do caminho, não regra de negócio)                        */
/* -------------------------------------------------------------------------- */

/** Código do link fixo do evento: 4 a 16 letras/números (contrato da Lara). */
export const FORMATO_CODIGO_EVENTO = /^[A-Za-z0-9]{4,16}$/;
/**
 * Código do comprovante (`receipt_code`, ex.: K7M2XQ9P). Só impede que o texto
 * vire outro caminho na URL da Lara; quem diz se existe é ela.
 */
export const FORMATO_CODIGO_TERMO = /^[A-Za-z0-9-]{4,32}$/;
/** Id de anexo: mesma ideia. */
export const FORMATO_ID_ANEXO = /^[A-Za-z0-9-]{1,64}$/;
/** Token de assinatura que a Lara devolve (64 caracteres, como no link do e-mail). */
const FORMATO_SIGN_TOKEN = /^[A-Za-z0-9]{64}$/;

/* -------------------------------------------------------------------------- */
/* Cookies                                                                    */
/* -------------------------------------------------------------------------- */

/** `verification` do caminho declarado (sem login), amarrado ao código do evento. */
export const COOKIE_VERIFICACAO = 'termo_menores_verificacao';
/** Segredo do aparelho da entrada (`device_token`). */
export const COOKIE_APARELHO = 'termo_menores_aparelho';
/** Termo para reabrir ao voltar da assinatura do acompanhante. */
export const COOKIE_RETORNO = 'termo_menores_retorno';

export const PATH_AREA = comBase('/termo-menores');
export const PATH_ENTRADA = comBase('/termo-menores/entrada');

/** O `verification` vale 1 hora depois de conferido (contrato da Lara). */
const UMA_HORA_S = 60 * 60;
/** Tempo para a equipe voltar da assinatura do acompanhante ao cartão. */
const RETORNO_S = 30 * 60;

/**
 * `SameSite=Strict`: estes cookies só servem a chamadas feitas pelas próprias
 * páginas do site. `secure` só em produção (mesmo critério da /assinar e da
 * aprovação): em http://localhost o navegador descartaria o cookie.
 */
function opcoes(path: string) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path,
  };
}

export interface Verificacao {
  codigo: string;
  verification: string;
  /** Já houve um termo gerado com ela (daí em diante, `code: null`). */
  conferida: boolean;
}

export function lerVerificacao(request: NextRequest, codigo: string): Verificacao | null {
  const bruto = request.cookies.get(COOKIE_VERIFICACAO)?.value ?? '';
  const [cod, conferida, ...resto] = bruto.split('|');
  const verification = resto.join('|');
  if (!verification || cod !== codigo) return null;
  return { codigo: cod, verification, conferida: conferida === '1' };
}

export function gravarVerificacao(res: NextResponse, v: Verificacao): void {
  res.cookies.set(COOKIE_VERIFICACAO, `${v.codigo}|${v.conferida ? '1' : '0'}|${v.verification}`, {
    ...opcoes(PATH_AREA),
    maxAge: UMA_HORA_S,
  });
}

export function apagarVerificacao(res: NextResponse): void {
  res.cookies.set(COOKIE_VERIFICACAO, '', { ...opcoes(PATH_AREA), maxAge: 0 });
}

export function lerAparelho(request: NextRequest): string | null {
  const valor = request.cookies.get(COOKIE_APARELHO)?.value ?? '';
  return valor ? valor : null;
}

/** Pelo tempo de `device.expires_at`; sem data legível, morre ao fechar o navegador. */
export function gravarAparelho(res: NextResponse, token: string, expiraEm: unknown): void {
  const data = typeof expiraEm === 'string' ? new Date(expiraEm) : null;
  const valida = data && !Number.isNaN(data.getTime()) && data.getTime() > Date.now();
  res.cookies.set(COOKIE_APARELHO, token, {
    ...opcoes(PATH_ENTRADA),
    ...(valida ? { expires: data } : {}),
  });
}

export function apagarAparelho(res: NextResponse): void {
  res.cookies.set(COOKIE_APARELHO, '', { ...opcoes(PATH_ENTRADA), maxAge: 0 });
  apagarRetorno(res);
}

export function lerRetorno(request: NextRequest): string | null {
  const valor = request.cookies.get(COOKIE_RETORNO)?.value ?? '';
  return FORMATO_CODIGO_TERMO.test(valor) ? valor : null;
}

export function gravarRetorno(res: NextResponse, codigoTermo: string): void {
  res.cookies.set(COOKIE_RETORNO, codigoTermo, { ...opcoes(PATH_ENTRADA), maxAge: RETORNO_S });
}

export function apagarRetorno(res: NextResponse): void {
  res.cookies.set(COOKIE_RETORNO, '', { ...opcoes(PATH_ENTRADA), maxAge: 0 });
}

/**
 * Leva a pessoa à assinatura sem o `sign_token` passar pelo navegador: grava o
 * cookie do link da área /assinar (o mesmo que /assinar/{token} gravaria),
 * derruba a sessão de assinatura anterior e marca o aviso da tela final. O
 * navegador só recebe "pode ir" e abre /assinar.
 */
export function prepararAssinatura(res: NextResponse, signToken: unknown, aviso: AvisoDaAssinatura): boolean {
  if (typeof signToken !== 'string' || !FORMATO_SIGN_TOKEN.test(signToken)) return false;
  gravarLink(res, signToken);
  apagarSessaoDaAssinatura(res);
  gravarAviso(res, aviso);
  return true;
}

/* -------------------------------------------------------------------------- */
/* Quem usa                                                                   */
/* -------------------------------------------------------------------------- */

export function quemUsa(request: NextRequest): QuemUsa {
  const ip = ipDeQuemAssina(request.headers);
  if (!ip) {
    console.warn('[termo-menores] requisição sem X-Real-IP/X-Forwarded-For: confira o nginx.');
  }
  const userAgent = request.headers.get('user-agent')?.slice(0, 1000) ?? null;
  return { ip, userAgent };
}

/* -------------------------------------------------------------------------- */
/* Recusas                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Textos só para quando a Lara não respondeu nada legível. Quando ela
 * responde, o `error` dela passa como veio.
 */
export const MENSAGENS = {
  indisponivel: 'Não foi possível falar com o clube agora. Tente de novo em instantes.',
  configuracao: 'O site não conseguiu se comunicar com o clube. Avise o clube e tente mais tarde.',
  limite: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
  servidor: 'O clube não conseguiu atender agora. Tente de novo em instantes.',
  naoEncontrado: 'Link não encontrado. Confira o endereço que o clube divulgou.',
  login: 'Seu login venceu. Entre de novo para continuar.',
  semAparelho: 'Este aparelho não está pareado. Gere um QR de pareamento no Lara.',
  semVerificacao: 'Peça o código no seu e-mail para continuar.',
} as const;

type Corpo = Record<string, unknown>;

export function lerCorpo(texto: string): Corpo | null {
  if (!texto) return null;
  try {
    const dado = JSON.parse(texto);
    return dado && typeof dado === 'object' && !Array.isArray(dado) ? (dado as Corpo) : null;
  } catch {
    return null;
  }
}

/** Primeira mensagem de um `errors` do Laravel (`{ campo: ["..."] }`). */
function primeiroErro(errors: unknown): string | null {
  if (!errors || typeof errors !== 'object') return null;
  for (const valor of Object.values(errors as Corpo)) {
    const lista = Array.isArray(valor) ? valor : [valor];
    const texto = lista.find((item) => typeof item === 'string' && item.trim());
    if (typeof texto === 'string') return texto.trim();
  }
  return null;
}

export interface OpcoesRecusa {
  /**
   * Chamada com o `Session` do sócio: 400/401 da Lara querem dizer que o login
   * do sócio venceu (contrato), e não que o token do site está errado.
   */
  socio?: boolean;
}

/**
 * Normaliza uma recusa da Lara no formato único `{ error, reason }` (mais o que
 * ela mandar junto, como `errors`). Não reescreve mensagem que veio.
 */
export function normalizarRecusa(
  status: number,
  corpo: Corpo | null,
  rotulo: string,
  op: OpcoesRecusa = {}
): { status: number; corpo: Corpo } {
  const reason = typeof corpo?.reason === 'string' ? corpo.reason : null;
  const error = typeof corpo?.error === 'string' && corpo.error.trim() ? corpo.error.trim() : null;

  if (op.socio && (status === 400 || status === 401) && reason !== 'unauthorized') {
    console.warn(`[termo-menores] ${rotulo} -> ${status} reason=${reason ?? '(sem reason)'}: login do sócio recusado.`);
    return { status: 401, corpo: { error: error ?? MENSAGENS.login, reason: 'login_required' } };
  }

  // O aparelho perdeu o pareamento: a rota apaga o cookie e a tela volta ao pareamento.
  if (status === 401 && reason === 'device_unpaired') {
    return { status, corpo: { ...(corpo ?? {}), error: error ?? MENSAGENS.semAparelho, reason } };
  }

  // Token da API errado/sem escopo, ou este servidor fora da lista de IPs. É
  // configuração: log para a TI (status e reason, nunca o token), mensagem
  // genérica para quem usa. 403 COM reason (ex.: `forbidden`) é recusa de
  // negócio e passa como veio.
  if (reason === 'unauthorized' || status === 401 || (status === 403 && !reason)) {
    const causa =
      status === 401
        ? 'LARA_MINOR_TERMS_API_TOKEN ausente, errado, vencido ou revogado'
        : status === 403
          ? 'token sem o escopo termo-menores ou IP deste servidor fora da lista'
          : 'token ou IP';
    console.error(`[termo-menores] ${rotulo} -> ${status} reason=${reason ?? '(sem reason)'}: a Lara recusou o site (${causa}).`);
    return { status: 502, corpo: { error: MENSAGENS.configuracao, reason: 'unauthorized' } };
  }

  if (status === 429 && !reason) {
    return { status, corpo: { error: error ?? MENSAGENS.limite, reason: 'too_many_attempts' } };
  }

  if (!corpo) {
    console.error(`[termo-menores] ${rotulo} -> ${status} sem corpo JSON.`);
    return { status: status >= 500 ? status : 502, corpo: { error: MENSAGENS.servidor, reason: 'server_error' } };
  }

  // 422 do Laravel: { message, errors }. A mensagem útil está nos campos.
  const mensagem =
    error ??
    primeiroErro(corpo.errors) ??
    (typeof corpo.message === 'string' && corpo.message.trim() ? corpo.message.trim() : null);

  if (status >= 500) console.error(`[termo-menores] ${rotulo} -> ${status}`);

  return {
    status,
    corpo: {
      ...corpo,
      error: mensagem ?? MENSAGENS.servidor,
      reason: reason ?? (status === 422 ? 'invalid' : status === 404 ? 'not_found' : status >= 500 ? 'server_error' : 'unknown'),
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Chamada e repasse                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Chama a Lara com o IP/navegador de quem usa. Devolve a resposta crua dela, ou
 * uma resposta pronta para o navegador quando nem deu para chamar.
 */
export async function chamar(
  request: NextRequest,
  caminho: string,
  chamada: Omit<ChamadaTermo, 'quem'>
): Promise<{ lara: Response } | { pronta: NextResponse }> {
  try {
    const lara = await chamarLaraTermo(caminho, { ...chamada, quem: quemUsa(request) });
    return { lara };
  } catch (erro) {
    if (erro instanceof ConfiguracaoAusenteError) {
      console.error(`[termo-menores] ${rotuloDoCaminho(chamada.method, caminho)}: ${erro.message}`);
      return { pronta: json(500, { error: MENSAGENS.configuracao, reason: 'unauthorized' }) };
    }
    if (erro instanceof FalhaDeRede) {
      return { pronta: json(503, { error: MENSAGENS.indisponivel, reason: 'unavailable' }) };
    }
    throw erro;
  }
}

/** Resposta de recusa ao navegador (`device_unpaired` apaga o cookie do aparelho). */
export async function responderRecusa(
  lara: Response,
  rotulo: string,
  op: OpcoesRecusa = {}
): Promise<NextResponse> {
  const { status, corpo } = normalizarRecusa(lara.status, lerCorpo(await lara.text()), rotulo, op);
  const res = json(status, corpo);
  if (corpo.reason === 'device_unpaired') apagarAparelho(res);
  return res;
}

/**
 * Chama e devolve o JSON de sucesso como veio, ou a recusa normalizada.
 * `ajustar` recebe o corpo de sucesso e pode tirar segredos dele e gravar
 * cookies na resposta (devolve o corpo que segue ao navegador).
 */
export async function repassar(
  request: NextRequest,
  caminho: string,
  chamada: Omit<ChamadaTermo, 'quem'>,
  op: OpcoesRecusa & { ajustar?: (corpo: Corpo, res: NextResponse) => Corpo | NextResponse } = {}
): Promise<NextResponse> {
  const resultado = await chamar(request, caminho, chamada);
  if ('pronta' in resultado) return resultado.pronta;
  const { lara } = resultado;
  const rotulo = rotuloDoCaminho(chamada.method, caminho);

  if (!lara.ok) return responderRecusa(lara, rotulo, op);

  const corpo = lerCorpo(await lara.text()) ?? {};
  if (!op.ajustar) return json(lara.status, corpo);

  const res = json(lara.status, {});
  const ajustado = op.ajustar(corpo, res);
  if (ajustado instanceof NextResponse) return ajustado;
  // Recria a resposta com o corpo ajustado, mantendo os cookies gravados.
  const final = json(lara.status, ajustado);
  for (const cookie of res.cookies.getAll()) final.cookies.set(cookie);
  return final;
}

/**
 * Repassa bytes (foto, anexo) na mesma requisição: sem gravar em disco, sem
 * cache, com o `Content-Type` que a Lara mandou. Recusa vira JSON normal.
 */
export async function repassarBytes(
  request: NextRequest,
  caminho: string,
  aparelho: string
): Promise<NextResponse | Response> {
  const resultado = await chamar(request, caminho, { method: 'GET', aparelho });
  if ('pronta' in resultado) return resultado.pronta;
  const { lara } = resultado;
  if (!lara.ok) return responderRecusa(lara, rotuloDoCaminho('GET', caminho));

  const headers = new Headers();
  headers.set('Content-Type', lara.headers.get('content-type') ?? 'application/octet-stream');
  const tamanho = lara.headers.get('content-length');
  if (tamanho) headers.set('Content-Length', tamanho);
  // Mostrar na tela, nunca baixar como arquivo.
  headers.set('Content-Disposition', 'inline');
  headers.set('X-Content-Type-Options', 'nosniff');
  return aplicarHeaders(new Response(lara.body, { status: 200, headers }));
}

/** Rota da entrada sem o cookie do aparelho: nem chama a Lara. */
export function semAparelho(): NextResponse {
  const res = json(401, { error: MENSAGENS.semAparelho, reason: 'device_unpaired' });
  apagarAparelho(res);
  return res;
}

/* -------------------------------------------------------------------------- */
/* Corpo vindo do navegador                                                   */
/* -------------------------------------------------------------------------- */

export async function lerJson(request: NextRequest): Promise<Corpo> {
  try {
    const dado = await request.json();
    return dado && typeof dado === 'object' && !Array.isArray(dado) ? (dado as Corpo) : {};
  } catch {
    return {};
  }
}

/** Texto do navegador: string aparada, ou `null` se vazia/ausente. */
export function texto(valor: unknown, max = 200): string | null {
  if (typeof valor !== 'string') return null;
  const limpo = valor.trim().slice(0, max);
  return limpo ? limpo : null;
}

/** Só os campos de texto conhecidos seguem adiante (o resto vira `null`). */
export function objetoDeTexto(origem: unknown, campos: readonly string[]): Record<string, string | null> {
  const obj = origem && typeof origem === 'object' && !Array.isArray(origem) ? (origem as Corpo) : {};
  const saida: Record<string, string | null> = {};
  for (const campo of campos) saida[campo] = texto(obj[campo]);
  return saida;
}

export function erroDeFormato(mensagem: string = MENSAGENS.naoEncontrado): NextResponse {
  return json(404, { error: mensagem, reason: 'not_found' });
}
