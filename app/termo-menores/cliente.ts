/**
 * Chamadas do navegador para as rotas do site do Termo de Menores
 * (/termo-menores/api/* e /termo-menores/entrada/api/*).
 *
 * O navegador nunca fala com a Lara. Os segredos ficam em cookies httpOnly, que
 * o navegador manda sozinho; nada aqui lê, guarda ou loga dado pessoal.
 * `cache: 'no-store'` em tudo.
 */

import { comBase } from '../../utils/base-path';
import type { Recusa, Resposta } from './tipos';

export const SEM_CONEXAO: Recusa = {
  error: 'Sem conexão com a internet. Confira a sua conexão e tente de novo.',
  reason: 'network',
};

function comoRecusa(corpo: unknown, status: number): Recusa {
  const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>;
  return {
    ...(obj as object),
    error: typeof obj.error === 'string' && obj.error ? obj.error : 'Algo deu errado. Tente de novo em instantes.',
    reason: typeof obj.reason === 'string' ? obj.reason : status === 0 ? 'network' : 'unknown',
  } as Recusa;
}

/** `caminho` relativo ao site, sem o basePath (ex.: `/termo-menores/api/eventos/abc`). */
export async function chamar<T>(
  caminho: string,
  init: { method?: 'GET' | 'POST'; json?: unknown } = {}
): Promise<Resposta<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: string | undefined;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  }

  let resposta: Response;
  try {
    resposta = await fetch(comBase(caminho), {
      method: init.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      cache: 'no-store',
      credentials: 'same-origin',
    });
  } catch {
    return { ok: false, status: 0, recusa: SEM_CONEXAO };
  }

  let corpo: unknown = null;
  try {
    corpo = await resposta.json();
  } catch {
    // corpo vazio ou não-JSON
  }

  if (!resposta.ok) return { ok: false, status: resposta.status, recusa: comoRecusa(corpo, resposta.status) };
  return { ok: true, status: resposta.status, data: (corpo ?? {}) as T };
}

/** Bytes de foto/anexo, só na memória da aba. */
export async function baixar(caminho: string): Promise<Resposta<Blob>> {
  let resposta: Response;
  try {
    resposta = await fetch(comBase(caminho), { cache: 'no-store', credentials: 'same-origin' });
  } catch {
    return { ok: false, status: 0, recusa: SEM_CONEXAO };
  }
  if (!resposta.ok) {
    let corpo: unknown = null;
    try {
      corpo = await resposta.json();
    } catch {
      // sem corpo
    }
    return { ok: false, status: resposta.status, recusa: comoRecusa(corpo, resposta.status) };
  }
  try {
    return { ok: true, status: resposta.status, data: await resposta.blob() };
  } catch {
    return { ok: false, status: 0, recusa: SEM_CONEXAO };
  }
}

/**
 * `errors` do Laravel em `{ campo: "mensagem" }`. A chave fica como veio
 * (`responsible.cpf`, `minor.birth_date`, `companion.name`, `email`…).
 */
export function errosPorCampo(recusa: Recusa): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(recusa.errors ?? {})) {
    const texto = Array.isArray(valor) ? valor.find((v) => typeof v === 'string') : valor;
    if (typeof texto === 'string' && texto) saida[chave] = texto;
  }
  return saida;
}

/** Datas `AAAA-MM-DD` da Lara em `dd/mm/aaaa`, sem passar por fuso. */
export function dataDoDia(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso ?? '';
}

/** Hora `hh:mm` de um instante, no fuso do clube. */
export function horaDe(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(d);
}
