/**
 * Rotas de servidor do Termo de Menores (/termo-menores/api/* e
 * /termo-menores/entrada/api/*), com a Lara mockada (fetch global substituído).
 *
 * Conferem: token próprio (`LARA_MINOR_TERMS_API_TOKEN`), IP e navegador de
 * quem usa, `Session` do sócio só no caminho do sócio, `X-Entry-Device` na
 * entrada, segredos (`verification`, `sign_token`, `device_token`) só em cookie
 * httpOnly e nunca no corpo, recusas repassadas como vieram, bytes de
 * foto/anexo sem cache e nenhum dado pessoal nos logs.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const sessaoDoSocio = vi.fn<() => Promise<string | null>>();
vi.mock('../../app/termo-menores/sessao-socio', () => ({ sessaoDoSocio: () => sessaoDoSocio() }));

import { GET as evento } from '../../app/termo-menores/api/eventos/[codigo]/route';
import { GET as socioGet, POST as socioPost } from '../../app/termo-menores/api/eventos/[codigo]/socio/route';
import { GET as codigoGet, POST as codigoPost } from '../../app/termo-menores/api/eventos/[codigo]/codigo/route';
import { POST as declarado } from '../../app/termo-menores/api/eventos/[codigo]/declarado/route';
import { POST as parear } from '../../app/termo-menores/entrada/api/parear/route';
import { GET as estado } from '../../app/termo-menores/entrada/api/estado/route';
import { POST as operador } from '../../app/termo-menores/entrada/api/operador/route';
import { POST as buscar } from '../../app/termo-menores/entrada/api/buscar/route';
import { GET as retorno } from '../../app/termo-menores/entrada/api/retorno/route';
import { GET as termo } from '../../app/termo-menores/entrada/api/termos/[termo]/route';
import { GET as foto } from '../../app/termo-menores/entrada/api/termos/[termo]/foto/[quem]/route';
import { GET as anexo } from '../../app/termo-menores/entrada/api/termos/[termo]/anexos/[id]/route';
import { POST as conferir } from '../../app/termo-menores/entrada/api/termos/[termo]/conferir/route';
import { POST as acompanhante } from '../../app/termo-menores/entrada/api/termos/[termo]/acompanhante/route';
import { GET as entrarPeloLink } from '../../app/(assinatura)/assinar/[token]/route';

const CODIGO = 'k7m2xq9pab';
const TERMO = 'K7M2XQ9P';
const SIGN = 'Sg' + 'a1B2c3D4'.repeat(7) + 'zz0099'; // 64 caracteres
const VERIF = 'v'.repeat(40);
const APARELHO = 'aparelho-secreto-123';
const JWT_SOCIO = 'jwt-da-lara-do-socio';
const CPF = '529.982.247-25';
const UA = 'Mozilla/5.0 (Linux; Android 14) Teste';

let chamadas: { url: string; init: RequestInit }[] = [];
let respostaLara: () => Response | Promise<Response>;
let logs: string[] = [];

function jsonLara(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  vi.stubEnv('INTERNAL_LARA_API_URL', 'http://lara.interna/');
  vi.stubEnv('LARA_MINOR_TERMS_API_TOKEN', 'token-do-termo');
  vi.stubEnv('LARA_SIGNATURE_API_TOKEN', 'token-da-assinatura');
  vi.stubEnv('INTERNAL_LARA_API_TOKEN', 'token-das-reservas');
  chamadas = [];
  logs = [];
  respostaLara = () => jsonLara(200, { ok: true });
  sessaoDoSocio.mockReset();
  sessaoDoSocio.mockResolvedValue(null);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      return respostaLara();
    })
  );
  const guardar = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };
  vi.spyOn(console, 'error').mockImplementation(guardar);
  vi.spyOn(console, 'warn').mockImplementation(guardar);
  vi.spyOn(console, 'log').mockImplementation(guardar);
});

afterEach(() => {
  // Nenhum segredo nem dado pessoal pode ir para log, em teste nenhum.
  for (const linha of logs) {
    for (const proibido of [VERIF, SIGN, APARELHO, JWT_SOCIO, CPF, '52998224725', 'token-do-termo', 'Carla']) {
      expect(linha).not.toContain(proibido);
    }
  }
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function pedido(
  caminho: string,
  opcoes: { method?: string; json?: unknown; cookies?: Record<string, string> } = {}
): NextRequest {
  const cookies = Object.entries(opcoes.cookies ?? {}).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  const headers: Record<string, string> = { 'user-agent': UA, 'x-real-ip': '203.0.113.7' };
  if (cookies.length) headers.cookie = cookies.join('; ');
  let body: string | undefined;
  if (opcoes.json !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opcoes.json);
  }
  return new NextRequest(`http://localhost:3000${caminho}`, { method: opcoes.method ?? 'GET', headers, body });
}

const ctxEvento = (codigo = CODIGO) => ({ params: Promise.resolve({ codigo }) });
const ctxTermo = (t = TERMO) => ({ params: Promise.resolve({ termo: t }) });

function cabecalhos(i = 0): Record<string, string> {
  return chamadas[i].init.headers as Record<string, string>;
}

function corpoEnviado(i = 0): Record<string, unknown> {
  return JSON.parse(String(chamadas[i].init.body));
}

function cookieGravado(res: Response, nome: string): string | undefined {
  return res.headers.getSetCookie().find((c) => c.startsWith(`${nome}=`));
}

function apagado(res: Response, nome: string): boolean {
  const c = cookieGravado(res, nome);
  return Boolean(c && /Max-Age=0/i.test(c));
}

function semCache(res: Response) {
  expect(res.headers.get('cache-control')).toContain('no-store');
  expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
}

/* -------------------------------------------------------------------------- */

describe('link fixo do evento', () => {
  it('GET evento: token do termo, IP e navegador repassados, sem cache', async () => {
    respostaLara = () => jsonLara(200, { event: { name: 'OKTOBERPET 2026' }, open: true });
    const res = await evento(pedido(`/termo-menores/api/eventos/${CODIGO}`), ctxEvento());
    expect(res.status).toBe(200);
    expect(chamadas[0].url).toBe(`http://lara.interna/api/termo-menores/eventos/${CODIGO}`);
    expect(chamadas[0].init.method).toBe('GET');
    const h = cabecalhos();
    expect(h.Authorization).toBe('Bearer token-do-termo');
    expect(h['X-Signer-Ip']).toBe('203.0.113.7');
    expect(h['X-Signer-User-Agent']).toBe(UA);
    expect(h.Session).toBeUndefined();
    semCache(res);
    expect((await res.json()).event.name).toBe('OKTOBERPET 2026');
  });

  it('código fora do formato nem chega à Lara', async () => {
    const res = await evento(pedido('/termo-menores/api/eventos/x'), ctxEvento('a/../b'));
    expect(res.status).toBe(404);
    expect((await res.json()).reason).toBe('not_found');
    expect(chamadas).toHaveLength(0);
  });

  it('404 not_found da Lara passa com o error dela', async () => {
    respostaLara = () => jsonLara(404, { error: 'Link não encontrado.', reason: 'not_found' });
    const res = await evento(pedido(`/termo-menores/api/eventos/${CODIGO}`), ctxEvento());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Link não encontrado.', reason: 'not_found' });
  });

  it('403 sem reason é configuração: 502 genérico e log sem o token', async () => {
    respostaLara = () => jsonLara(403, { message: 'Forbidden' });
    const res = await evento(pedido(`/termo-menores/api/eventos/${CODIGO}`), ctxEvento());
    expect(res.status).toBe(502);
    expect((await res.json()).reason).toBe('unauthorized');
    expect(logs.join('\n')).toContain('termo-menores');
  });

  it('Lara fora do ar → 503 unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('ECONNREFUSED'))));
    const res = await evento(pedido(`/termo-menores/api/eventos/${CODIGO}`), ctxEvento());
    expect(res.status).toBe(503);
    expect((await res.json()).reason).toBe('unavailable');
  });
});

describe('caminho do sócio', () => {
  it('sem login no site: 401 login_required sem chamar a Lara', async () => {
    const res = await socioGet(pedido(`/termo-menores/api/eventos/${CODIGO}/socio`), ctxEvento());
    expect(res.status).toBe(401);
    expect((await res.json()).reason).toBe('login_required');
    expect(chamadas).toHaveLength(0);
  });

  it('com login: manda o JWT do sócio no Session', async () => {
    sessaoDoSocio.mockResolvedValue(JWT_SOCIO);
    respostaLara = () => jsonLara(200, { minors: [] });
    const res = await socioGet(pedido(`/termo-menores/api/eventos/${CODIGO}/socio`), ctxEvento());
    expect(res.status).toBe(200);
    expect(cabecalhos().Session).toBe(JWT_SOCIO);
    expect(cabecalhos().Authorization).toBe('Bearer token-do-termo');
  });

  it('401 da Lara no caminho do sócio = login vencido', async () => {
    sessaoDoSocio.mockResolvedValue(JWT_SOCIO);
    respostaLara = () => jsonLara(401, { error: 'Sessão expirada.' });
    const res = await socioGet(pedido(`/termo-menores/api/eventos/${CODIGO}/socio`), ctxEvento());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Sessão expirada.', reason: 'login_required' });
  });

  it('403 forbidden (não é titular nem cônjuge) passa como veio', async () => {
    sessaoDoSocio.mockResolvedValue(JWT_SOCIO);
    respostaLara = () => jsonLara(403, { error: 'Só o titular ou o cônjuge.', reason: 'forbidden' });
    const res = await socioGet(pedido(`/termo-menores/api/eventos/${CODIGO}/socio`), ctxEvento());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Só o titular ou o cônjuge.', reason: 'forbidden' });
  });

  it('POST 201: sign_token vira cookie da /assinar e não chega ao navegador', async () => {
    sessaoDoSocio.mockResolvedValue(JWT_SOCIO);
    respostaLara = () =>
      jsonLara(201, {
        receipt_code: TERMO,
        kind: 'acompanhante',
        minor_name: 'Bia',
        sign_token: SIGN,
        sign_url: `https://site/assinar/${SIGN}`,
        attachments_required: [],
        companion_signs_at_entry: true,
      });
    const res = await socioPost(
      pedido(`/termo-menores/api/eventos/${CODIGO}/socio`, {
        method: 'POST',
        json: {
          minor_id: 11,
          relationship: 'mae',
          kind: 'acompanhante',
          email: null,
          rg: '',
          minor_cpf: CPF,
          minor_rg: null,
          companion: { name: 'Ana', cpf: CPF, extra: 'x' },
          member_id: 999,
        },
      }),
      ctxEvento()
    );
    expect(res.status).toBe(201);
    const texto = await res.text();
    expect(texto).not.toContain(SIGN);
    expect(JSON.parse(texto)).toMatchObject({ receipt_code: TERMO, companion_signs_at_entry: true });

    // Só os campos do contrato seguem (nada de member_id; companion só com name/cpf).
    expect(corpoEnviado()).toEqual({
      minor_id: 11,
      relationship: 'mae',
      kind: 'acompanhante',
      email: null,
      rg: null,
      minor_cpf: CPF,
      minor_rg: null,
      companion: { name: 'Ana', cpf: CPF },
    });

    const link = cookieGravado(res, 'assinatura_link')!;
    expect(link).toContain(SIGN);
    expect(link).toMatch(/Path=\/assinar/i);
    expect(link).toMatch(/HttpOnly/i);
    expect(apagado(res, 'assinatura_sessao')).toBe(true);
    expect(cookieGravado(res, 'assinatura_aviso')).toContain('termo_acompanhante');
    semCache(res);
  });

  it('POST com kind responsavel não manda companion', async () => {
    sessaoDoSocio.mockResolvedValue(JWT_SOCIO);
    respostaLara = () => jsonLara(201, { sign_token: SIGN, kind: 'responsavel', companion_signs_at_entry: false });
    const res = await socioPost(
      pedido(`/termo-menores/api/eventos/${CODIGO}/socio`, {
        method: 'POST',
        json: { minor_id: 11, relationship: 'pai', kind: 'responsavel', companion: { name: 'X', cpf: CPF } },
      }),
      ctxEvento()
    );
    expect(res.status).toBe(201);
    expect(corpoEnviado().companion).toBeNull();
    expect(cookieGravado(res, 'assinatura_aviso')).toMatch(/assinatura_aviso=termo;/);
  });

  it('201 sem sign_token válido: avisa que o link foi por e-mail, sem gravar cookie', async () => {
    sessaoDoSocio.mockResolvedValue(JWT_SOCIO);
    respostaLara = () => jsonLara(201, { receipt_code: TERMO, sign_token: 'curto' });
    const res = await socioPost(
      pedido(`/termo-menores/api/eventos/${CODIGO}/socio`, { method: 'POST', json: { minor_id: 1 } }),
      ctxEvento()
    );
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain('e-mail');
    expect(cookieGravado(res, 'assinatura_link')).toBeUndefined();
  });
});

describe('caminho declarado (sem login)', () => {
  it('código por e-mail: verification só no cookie httpOnly Strict de 1 hora', async () => {
    respostaLara = () => jsonLara(200, { verification: VERIF, expires_in: 900, email: 'm***e@example.com' });
    const res = await codigoPost(
      pedido(`/termo-menores/api/eventos/${CODIGO}/codigo`, { method: 'POST', json: { email: 'mae@example.com' } }),
      ctxEvento()
    );
    expect(res.status).toBe(200);
    const texto = await res.text();
    expect(texto).not.toContain(VERIF);
    expect(JSON.parse(texto)).toEqual({ expires_in: 900, email: 'm***e@example.com' });
    expect(corpoEnviado()).toEqual({ email: 'mae@example.com' });

    const c = cookieGravado(res, 'termo_menores_verificacao')!;
    expect(decodeURIComponent(c)).toContain(`${CODIGO}|0|${VERIF}`);
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=strict/i);
    expect(c).toMatch(/Path=\/termo-menores/i);
    expect(c).toMatch(/Max-Age=3600/i);
  });

  it('429 do código por e-mail passa (pedir para esperar)', async () => {
    respostaLara = () => jsonLara(429, { error: 'Aguarde 5 minutos.', reason: 'too_many_attempts' });
    const res = await codigoPost(
      pedido(`/termo-menores/api/eventos/${CODIGO}/codigo`, { method: 'POST', json: { email: 'a@b.c' } }),
      ctxEvento()
    );
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Aguarde 5 minutos.', reason: 'too_many_attempts' });
  });

  it('GET do estado do código: só diz se há e se foi conferido', async () => {
    const res = await codigoGet(
      pedido(`/termo-menores/api/eventos/${CODIGO}/codigo`, {
        cookies: { termo_menores_verificacao: `${CODIGO}|1|${VERIF}` },
      }),
      ctxEvento()
    );
    const texto = await res.text();
    expect(texto).not.toContain(VERIF);
    expect(JSON.parse(texto)).toEqual({ active: true, confirmed: true });
    expect(chamadas).toHaveLength(0);
  });

  it('verification de outro evento não vale aqui', async () => {
    const res = await codigoGet(
      pedido(`/termo-menores/api/eventos/${CODIGO}/codigo`, {
        cookies: { termo_menores_verificacao: `outroevento|1|${VERIF}` },
      }),
      ctxEvento()
    );
    expect(await res.json()).toEqual({ active: false, confirmed: false });
  });

  it('declarado sem cookie: 409 de volta ao e-mail, sem chamar a Lara', async () => {
    const res = await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, { method: 'POST', json: { code: '123456' } }),
      ctxEvento()
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ reason: 'conflict', step: 'email' });
    expect(chamadas).toHaveLength(0);
  });

  it('declarado: verification sai do cookie; 201 marca o código como conferido', async () => {
    respostaLara = () => jsonLara(201, { receipt_code: TERMO, sign_token: SIGN, companion_signs_at_entry: false });
    const res = await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, {
        method: 'POST',
        cookies: { termo_menores_verificacao: `${CODIGO}|0|${VERIF}` },
        json: {
          verification: 'forjada-pelo-navegador',
          code: '123456',
          kind: 'responsavel',
          responsible: { name: 'Carla', cpf: CPF, rg: '', address: null, relationship: 'mae', outro: 1 },
          minor: { name: 'Theo', birth_date: '2013-05-20', cpf: null, rg: null },
          companion: { name: 'Não vai', cpf: CPF },
        },
      }),
      ctxEvento()
    );
    expect(res.status).toBe(201);
    expect(corpoEnviado()).toEqual({
      verification: VERIF,
      code: '123456',
      kind: 'responsavel',
      responsible: { name: 'Carla', cpf: CPF, rg: null, address: null, relationship: 'mae' },
      minor: { name: 'Theo', birth_date: '2013-05-20', cpf: null, rg: null },
      companion: null,
    });
    expect(decodeURIComponent(cookieGravado(res, 'termo_menores_verificacao')!)).toContain(`${CODIGO}|1|${VERIF}`);
    expect(cookieGravado(res, 'assinatura_link')).toContain(SIGN);
    expect(await res.text()).not.toContain(SIGN);
  });

  it('outro filho: code null segue como null', async () => {
    respostaLara = () => jsonLara(201, { sign_token: SIGN });
    await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, {
        method: 'POST',
        cookies: { termo_menores_verificacao: `${CODIGO}|1|${VERIF}` },
        json: { code: null, kind: 'responsavel', responsible: {}, minor: {} },
      }),
      ctxEvento()
    );
    expect(corpoEnviado().code).toBeNull();
  });

  it('422 (código errado) passa com errors; o cookie fica', async () => {
    respostaLara = () =>
      jsonLara(422, {
        error: 'Código errado. Restam 3 tentativas.',
        reason: 'invalid',
        errors: { code: ['Código errado. Restam 3 tentativas.'] },
      });
    const res = await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, {
        method: 'POST',
        cookies: { termo_menores_verificacao: `${CODIGO}|0|${VERIF}` },
        json: { code: '000000' },
      }),
      ctxEvento()
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ reason: 'invalid', errors: { code: ['Código errado. Restam 3 tentativas.'] } });
    expect(cookieGravado(res, 'termo_menores_verificacao')).toBeUndefined();
  });

  it('422 do Laravel sem reason: error = primeira mensagem de campo', async () => {
    respostaLara = () =>
      jsonLara(422, { message: 'The given data was invalid.', errors: { 'responsible.cpf': ['CPF inválido.'] } });
    const res = await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, {
        method: 'POST',
        cookies: { termo_menores_verificacao: `${CODIGO}|0|${VERIF}` },
        json: {},
      }),
      ctxEvento()
    );
    expect(await res.json()).toMatchObject({ error: 'CPF inválido.', reason: 'invalid' });
  });

  it('429 (5 códigos errados): apaga o cookie para voltar ao e-mail', async () => {
    respostaLara = () => jsonLara(429, { error: 'Código errado 5 vezes.', reason: 'too_many_attempts' });
    const res = await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, {
        method: 'POST',
        cookies: { termo_menores_verificacao: `${CODIGO}|0|${VERIF}` },
        json: {},
      }),
      ctxEvento()
    );
    expect(res.status).toBe(429);
    expect(apagado(res, 'termo_menores_verificacao')).toBe(true);
  });

  it('409 (vencido ou já autorizado) passa com o error da Lara', async () => {
    respostaLara = () => jsonLara(409, { error: 'Este menor já está autorizado no evento.', reason: 'conflict' });
    const res = await declarado(
      pedido(`/termo-menores/api/eventos/${CODIGO}/declarado`, {
        method: 'POST',
        cookies: { termo_menores_verificacao: `${CODIGO}|1|${VERIF}` },
        json: {},
      }),
      ctxEvento()
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Este menor já está autorizado no evento.', reason: 'conflict' });
  });
});

describe('entrada do evento', () => {
  const comAparelho = { termo_menores_aparelho: APARELHO };

  it('pareamento por hash: device_token só no cookie Strict de /termo-menores/entrada', async () => {
    respostaLara = () =>
      jsonLara(200, { device_token: APARELHO, device: { name: 'Portão', expires_at: '2099-07-12T23:59:00-03:00' } });
    const res = await parear(
      pedido('/termo-menores/entrada/api/parear', { method: 'POST', json: { payload: 'LARA-PAIR:v1:abc' } })
    );
    expect(res.status).toBe(200);
    expect(corpoEnviado()).toEqual({ payload: 'LARA-PAIR:v1:abc' });
    expect(cabecalhos()['X-Entry-Device']).toBeUndefined();
    const texto = await res.text();
    expect(texto).not.toContain(APARELHO);
    expect(JSON.parse(texto).device.name).toBe('Portão');
    const c = cookieGravado(res, 'termo_menores_aparelho')!;
    expect(c).toContain(APARELHO);
    expect(c).toMatch(/Path=\/termo-menores\/entrada/i);
    expect(c).toMatch(/SameSite=strict/i);
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/Expires=/i);
  });

  it('pareamento por código', async () => {
    respostaLara = () => jsonLara(200, { device_token: APARELHO, device: { name: 'Portão' } });
    await parear(pedido('/termo-menores/entrada/api/parear', { method: 'POST', json: { code: 'AB12CD34' } }));
    expect(corpoEnviado()).toEqual({ code: 'AB12CD34' });
  });

  it('pareamento 422 passa como veio', async () => {
    respostaLara = () => jsonLara(422, { error: 'Código inválido ou vencido.', reason: 'invalid' });
    const res = await parear(pedido('/termo-menores/entrada/api/parear', { method: 'POST', json: { code: 'X' } }));
    expect(res.status).toBe(422);
    expect(cookieGravado(res, 'termo_menores_aparelho')).toBeUndefined();
  });

  it('sem cookie do aparelho: 401 device_unpaired sem chamar a Lara', async () => {
    const res = await estado(pedido('/termo-menores/entrada/api/estado'));
    expect(res.status).toBe(401);
    expect((await res.json()).reason).toBe('device_unpaired');
    expect(apagado(res, 'termo_menores_aparelho')).toBe(true);
    expect(chamadas).toHaveLength(0);
  });

  it('estado leva o segredo do aparelho em X-Entry-Device', async () => {
    respostaLara = () => jsonLara(200, { device: {}, operator: null, event: null, server_time: 'x' });
    const res = await estado(pedido('/termo-menores/entrada/api/estado', { cookies: comAparelho }));
    expect(res.status).toBe(200);
    expect(cabecalhos()['X-Entry-Device']).toBe(APARELHO);
    expect(cabecalhos().Authorization).toBe('Bearer token-do-termo');
    expect(chamadas[0].url).toBe('http://lara.interna/api/termo-menores/entrada/estado');
  });

  it('401 device_unpaired da Lara apaga o cookie (em qualquer rota)', async () => {
    respostaLara = () => jsonLara(401, { error: 'Aparelho não pareado.', reason: 'device_unpaired' });
    for (const res of [
      await estado(pedido('/termo-menores/entrada/api/estado', { cookies: comAparelho })),
      await termo(pedido(`/termo-menores/entrada/api/termos/${TERMO}`, { cookies: comAparelho }), ctxTermo()),
      await foto(pedido('/x', { cookies: comAparelho }), {
        params: Promise.resolve({ termo: TERMO, quem: 'responsavel' }),
      }),
    ]) {
      expect(res.status).toBe(401);
      expect((await res.json()).reason).toBe('device_unpaired');
      expect(apagado(res, 'termo_menores_aparelho')).toBe(true);
    }
  });

  it('operador: nome e CPF no corpo; 409 operator_required passa', async () => {
    respostaLara = () => jsonLara(200, { operator: { name: 'Fulano' } });
    await operador(
      pedido('/termo-menores/entrada/api/operador', {
        method: 'POST',
        cookies: comAparelho,
        json: { name: 'Fulano', cpf: CPF, extra: 1 },
      })
    );
    expect(corpoEnviado()).toEqual({ name: 'Fulano', cpf: CPF });

    respostaLara = () => jsonLara(409, { error: 'Informe quem opera.', reason: 'operator_required' });
    const res = await termo(pedido(`/termo-menores/entrada/api/termos/${TERMO}`, { cookies: comAparelho }), ctxTermo());
    expect(res.status).toBe(409);
    expect((await res.json()).reason).toBe('operator_required');
  });

  it('busca: navegador manda no corpo; o servidor chama GET ?q= na Lara', async () => {
    respostaLara = () => jsonLara(200, { event: 'OKTOBERPET', results: [] });
    const res = await buscar(
      pedido('/termo-menores/entrada/api/buscar', { method: 'POST', cookies: comAparelho, json: { q: 'LARA-TM:K7M2XQ9P' } })
    );
    expect(res.status).toBe(200);
    expect(chamadas[0].init.method).toBe('GET');
    expect(chamadas[0].init.body).toBeUndefined();
    const url = new URL(chamadas[0].url);
    expect(url.pathname).toBe('/api/termo-menores/entrada/buscar');
    expect(url.searchParams.get('q')).toBe('LARA-TM:K7M2XQ9P');
  });

  it('foto: bytes repassados com o Content-Type da Lara e sem cache', async () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    respostaLara = () => new Response(bytes, { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    const res = await foto(pedido('/x', { cookies: comAparelho }), {
      params: Promise.resolve({ termo: TERMO, quem: 'acompanhante' }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('content-disposition')).toBe('inline');
    semCache(res);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
    expect(chamadas[0].url).toBe(`http://lara.interna/api/termo-menores/entrada/termos/${TERMO}/foto/acompanhante`);
  });

  it('foto de quem não existe no contrato: 404 sem chamar a Lara', async () => {
    const res = await foto(pedido('/x', { cookies: comAparelho }), {
      params: Promise.resolve({ termo: TERMO, quem: 'outro' }),
    });
    expect(res.status).toBe(404);
    expect(chamadas).toHaveLength(0);
  });

  it('anexo PDF: Content-Type repassado, sem cache', async () => {
    respostaLara = () => new Response('%PDF-1.7', { status: 200, headers: { 'Content-Type': 'application/pdf' } });
    const res = await anexo(pedido('/x', { cookies: comAparelho }), {
      params: Promise.resolve({ termo: TERMO, id: '42' }),
    });
    expect(res.headers.get('content-type')).toBe('application/pdf');
    semCache(res);
    expect(chamadas[0].url).toBe(`http://lara.interna/api/termo-menores/entrada/termos/${TERMO}/anexos/42`);
  });

  it('conferir: POST e devolve o cartão atualizado', async () => {
    respostaLara = () => jsonLara(200, { receipt_code: TERMO, check: { at: 'x', by: 'Fulano' } });
    const res = await conferir(
      pedido(`/termo-menores/entrada/api/termos/${TERMO}/conferir`, { method: 'POST', cookies: comAparelho }),
      ctxTermo()
    );
    expect(chamadas[0].init.method).toBe('POST');
    expect((await res.json()).check.by).toBe('Fulano');
  });

  it('acompanhante: sign_token vira cookie da /assinar, aviso "entrada" e retorno ao cartão', async () => {
    respostaLara = () => jsonLara(201, { sign_token: SIGN, sign_url: `https://site/assinar/${SIGN}` });
    const res = await acompanhante(
      pedido(`/termo-menores/entrada/api/termos/${TERMO}/acompanhante`, { method: 'POST', cookies: comAparelho }),
      ctxTermo()
    );
    expect(res.status).toBe(201);
    expect(await res.text()).not.toContain(SIGN);
    expect(cookieGravado(res, 'assinatura_link')).toContain(SIGN);
    expect(cookieGravado(res, 'assinatura_aviso')).toContain('entrada');
    const ret = cookieGravado(res, 'termo_menores_retorno')!;
    expect(ret).toContain(TERMO);
    expect(ret).toMatch(/Path=\/termo-menores\/entrada/i);
  });

  it('retorno: lido uma vez só', async () => {
    const res = await retorno(
      pedido('/termo-menores/entrada/api/retorno', { cookies: { ...comAparelho, termo_menores_retorno: TERMO } })
    );
    expect(await res.json()).toEqual({ receipt_code: TERMO });
    expect(apagado(res, 'termo_menores_retorno')).toBe(true);
    expect(chamadas).toHaveLength(0);
  });
});

describe('área /assinar', () => {
  it('abrir um link do e-mail apaga o aviso do Termo de Menores', async () => {
    const res = await entrarPeloLink(new NextRequest(`http://localhost/assinar/${SIGN}`), {
      params: Promise.resolve({ token: SIGN }),
    });
    expect(apagado(res, 'assinatura_aviso')).toBe(true);
  });
});
