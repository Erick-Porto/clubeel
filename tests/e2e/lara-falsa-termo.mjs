/**
 * Lara falsa — Termo de Menores (/api/termo-menores/*), para os testes de ponta
 * a ponta. Montada pelo lara-falsa.mjs (mesmo servidor, mesma porta).
 *
 * Só o mínimo de regra para as telas andarem: código do e-mail certo/errado,
 * 5 erros → 429, menor já autorizado → 409, pareamento por payload ou código,
 * operador, busca, cartão, conferir e a assinatura do acompanhante (que marca
 * o termo como autorizado quando a /assinar falsa registra a assinatura).
 *
 * Cenário (`POST /__cenario` com `termo: {...}`):
 *   fechado: true       → link aberto = false (opens_on no passado)
 *   naoAbriu: true      → link aberto = false (opens_on no futuro)
 *   semAcompanhante     → companion_available = false
 *   socioProibido       → GET/POST do sócio = 403 forbidden
 *   semEvento           → estado da entrada sem evento
 *
 * NUNCA aponte o site real para isto.
 */

export const TOKEN_TERMO = 'token-termo-teste';
export const CODIGO_EVENTO = 'k7m2xq9pab';
export const CODIGO_EMAIL = '123456';
export const CODIGO_PAREAMENTO = 'AB12CD34';
export const PAYLOAD_PAREAMENTO = 'LARA-PAIR:v1:segredo-de-teste';
export const JWT_SOCIO = 'jwt-socio-teste';

const PREFIXO = '/api/termo-menores/';
const SERVER_TIME = '2026-07-10T14:30:00-03:00';
const ANEXOS = [
  { key: 'documento_responsavel', label: 'Documento do pai ou da mãe (com foto)' },
  { key: 'documento_menor', label: 'Documento do menor (com a filiação)' },
];

let t;

export function reiniciarTermo(cenario = {}) {
  t = {
    cenario,
    verificacoes: new Map(), // verification → { conferida, erros }
    autorizados: new Set(cenario.autorizados ?? []), // nomes de menores
    aparelho: null,
    operador: null,
    proximo: 1,
    /** Termo que espera a assinatura do acompanhante (na /assinar falsa). */
    aguardandoAcompanhante: null,
    termos: new Map(
      Object.entries({
        K7M2XQ9P: cartaoBase('K7M2XQ9P', {
          minor_name: 'Theo Andrade Lima',
          kind: 'acompanhante',
          companion: pessoa('Joana Vizinha', false, false),
          authorized: false,
          situation: 'Aguardando a assinatura do acompanhante (na entrada)',
          can_collect_companion: true,
          can_check: false,
        }),
        AUT00001: cartaoBase('AUT00001', {
          minor_name: 'Bia Mendes Rocha',
          authorized: true,
          situation: 'Autorizado',
          can_check: true,
        }),
        CONF0001: cartaoBase('CONF0001', {
          minor_name: 'Lucas Mendes Rocha',
          authorized: true,
          situation: 'Autorizado',
          can_check: false,
          check: { at: '2026-07-10T14:05:00-03:00', by: 'Paula Portaria' },
        }),
      })
    ),
    registro: [],
  };
}
reiniciarTermo();

export function registroTermo() {
  return t.registro;
}

/** Chamado pela /assinar falsa quando uma assinatura é registrada. */
export function aoAssinar() {
  const codigo = t.aguardandoAcompanhante;
  if (!codigo) return;
  const c = t.termos.get(codigo);
  if (c) {
    c.companion = { ...c.companion, signed: true, signed_at: '2026-07-10T14:31:00-03:00', has_photo: true };
    c.authorized = true;
    c.situation = 'Autorizado';
    c.can_collect_companion = false;
    c.can_check = true;
  }
  t.aguardandoAcompanhante = null;
}

function pessoa(nome, assinou = true, temFoto = true, relationship = null) {
  return {
    name: nome,
    relationship,
    cpf_masked: '***.982.247-**',
    signed: assinou,
    signed_at: assinou ? '2026-07-08T19:10:00-03:00' : null,
    has_photo: temFoto,
  };
}

function cartaoBase(codigo, extra) {
  const comAcompanhante = extra.kind === 'acompanhante';
  return {
    receipt_code: codigo,
    minor_name: 'Menor',
    minor_age: 13,
    minor_birth_date: '2013-05-20',
    responsible: pessoa('Carla Mendes Rocha', true, true, 'mae'),
    companion: null,
    origin_label: 'Site',
    kind_label: comAcompanhante ? 'Com acompanhante' : 'Com o pai ou a mãe',
    situation: 'Autorizado',
    authorized: true,
    attachments: [
      { id: 501, label: 'Documento do pai ou da mãe (com foto)', type: 'image' },
      { id: 502, label: 'Documento do menor (com a filiação)', type: 'pdf' },
    ],
    check: null,
    can_check: true,
    can_collect_companion: false,
    companion_block_reason: null,
    ...extra,
  };
}

function resultado(c) {
  return {
    receipt_code: c.receipt_code,
    minor_name: c.minor_name,
    minor_age: c.minor_age,
    responsible_name: c.responsible.name,
    relationship: 'Mãe',
    kind: c.kind ?? 'responsavel',
    companion_name: c.companion?.name ?? null,
    authorized: c.authorized,
    situation: c.situation,
    checked: Boolean(c.check),
  };
}

/* ------------------------------------------------------------------ http */

function responder(res, status, corpo) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(corpo));
}

function recusa(res, status, reason, error, extra = {}) {
  responder(res, status, { error, reason, ...extra });
}

/** PNG 1×1 (foto e anexo de imagem). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64'
);

function termoGerado(res, kind, nomeMenor, signToken) {
  const codigo = `T${String(t.proximo++).padStart(7, '0')}`;
  t.autorizados.add(nomeMenor);
  return responder(res, 201, {
    receipt_code: codigo,
    kind,
    minor_name: nomeMenor,
    sign_token: signToken,
    sign_url: `https://site/assinar/${signToken}`,
    attachments_required: ANEXOS.map((a) => a.label),
    companion_signs_at_entry: kind === 'acompanhante',
  });
}

/**
 * Trata a requisição se for do Termo de Menores. Devolve true se respondeu.
 * `ctx.pdf(paginas, rotulo)` e `ctx.tokenLink` vêm do servidor principal.
 */
export function rotaTermo(req, res, url, json, ctx) {
  if (!url.pathname.startsWith(PREFIXO)) return false;
  const rota = url.pathname.slice(PREFIXO.length);
  const c = t.cenario;

  t.registro.push({
    metodo: req.method,
    rota: rota.replace(/^eventos\/[^/]+/, 'eventos/{codigo}').replace(/termos\/[^/]+/, 'termos/{termo}'),
    autorizacao: req.headers.authorization,
    ip: req.headers['x-signer-ip'] ?? null,
    navegador: Boolean(req.headers['x-signer-user-agent']),
    session: req.headers['session'] ?? null,
    aparelho: req.headers['x-entry-device'] ?? null,
    q: url.searchParams.get('q'),
    corpo: json,
  });

  if (req.headers.authorization !== `Bearer ${TOKEN_TERMO}`) {
    recusa(res, 401, 'unauthorized', 'Credencial inválida.');
    return true;
  }

  /* ------------------------------------------------------ link do evento */
  const ev = /^eventos\/([^/]+)(?:\/(socio|codigo|declarado))?$/.exec(rota);
  if (ev) {
    if (ev[1] !== CODIGO_EVENTO) {
      recusa(res, 404, 'not_found', 'Link não encontrado.');
      return true;
    }
    const acao = ev[2] ?? null;
    const aberto = !c.fechado && !c.naoAbriu;

    if (!acao) {
      responder(res, 200, {
        event: {
          name: 'OKTOBERPET 2026',
          starts_on: '2026-07-10',
          ends_on: '2026-07-12',
          period_label: '10/07/2026 a 12/07/2026',
        },
        open: aberto,
        opens_on: c.naoAbriu ? '2026-08-01' : '2026-07-01',
        companion_available: !c.semAcompanhante,
        declared_attachments: ANEXOS,
        adult_age: 18,
        server_time: SERVER_TIME,
      });
      return true;
    }

    if (acao === 'socio') {
      if (req.headers['session'] !== JWT_SOCIO) {
        recusa(res, 401, 'no_session', 'Sessão inválida.');
        return true;
      }
      if (c.socioProibido) {
        recusa(res, 403, 'forbidden', 'Pelo login, só o titular ou o cônjuge do título (o pai ou a mãe) preenche o termo.');
        return true;
      }
      const menores = [
        { id: 11, name: 'Bia Mendes Rocha', age: 9, missing: ['cpf', 'rg'] },
        { id: 12, name: 'Lucas Mendes Rocha', age: 15, missing: [] },
      ].map((m) => ({ ...m, authorized: t.autorizados.has(m.name) }));
      if (req.method === 'GET') {
        responder(res, 200, {
          event: { name: 'OKTOBERPET 2026', period_label: '10/07/2026 a 12/07/2026' },
          companion_available: !c.semAcompanhante,
          responsible: { name: 'Carla Mendes Rocha', relationship: 'mae', email: null, missing: ['email', 'rg'] },
          minors: menores,
        });
        return true;
      }
      const menor = menores.find((m) => m.id === json.minor_id);
      if (!menor) {
        recusa(res, 422, 'invalid', 'Escolha o filho.', { errors: { minor_id: ['Escolha o filho.'] } });
        return true;
      }
      if (menor.authorized) {
        recusa(res, 409, 'conflict', 'Este menor já está autorizado no evento.');
        return true;
      }
      if (!json.email) {
        recusa(res, 422, 'invalid', 'Informe o e-mail.', { errors: { email: ['Informe o e-mail.'] } });
        return true;
      }
      termoGerado(res, json.kind, menor.name, ctx.tokenLink);
      return true;
    }

    if (acao === 'codigo') {
      const verification = `ver${String(t.proximo++).padStart(37, '0')}`;
      t.verificacoes.set(verification, { conferida: false, erros: 0 });
      responder(res, 200, { verification, expires_in: 900, email: 'm***e@example.com' });
      return true;
    }

    // declarado
    const v = t.verificacoes.get(json.verification);
    if (!v || c.codigoVencido) {
      recusa(res, 409, 'conflict', 'O código venceu. Peça outro.');
      return true;
    }
    if (!v.conferida) {
      if (json.code !== CODIGO_EMAIL) {
        v.erros += 1;
        if (v.erros >= 5) {
          t.verificacoes.delete(json.verification);
          recusa(res, 429, 'too_many_attempts', 'Código errado 5 vezes. Peça um novo código.');
          return true;
        }
        recusa(res, 422, 'invalid', `Código errado. Restam ${5 - v.erros} tentativas.`, {
          errors: { code: [`Código errado. Restam ${5 - v.erros} tentativas.`] },
        });
        return true;
      }
      v.conferida = true;
    } else if (json.code !== null && json.code !== undefined) {
      recusa(res, 422, 'invalid', 'Código não esperado.');
      return true;
    }
    const nome = String(json.minor?.name ?? '').trim();
    if (!nome) {
      recusa(res, 422, 'invalid', 'Informe o nome do menor.', { errors: { 'minor.name': ['Informe o nome do menor.'] } });
      return true;
    }
    if (t.autorizados.has(nome)) {
      recusa(res, 409, 'conflict', 'Este menor já está autorizado no evento.');
      return true;
    }
    termoGerado(res, json.kind, nome, ctx.tokenLink);
    return true;
  }

  /* ------------------------------------------------------ entrada */
  if (rota === 'entrada/parear' && req.method === 'POST') {
    if (json.payload === PAYLOAD_PAREAMENTO || json.code === CODIGO_PAREAMENTO) {
      t.aparelho = `aparelho-${t.proximo++}`;
      responder(res, 200, { device_token: t.aparelho, device: { name: 'Portão', expires_at: '2099-07-12T23:59:00-03:00' } });
      return true;
    }
    recusa(res, 422, 'invalid', 'Código de pareamento inválido ou vencido.');
    return true;
  }

  if (!rota.startsWith('entrada/')) {
    recusa(res, 404, 'not_found', 'Rota inexistente.');
    return true;
  }
  if (!t.aparelho || req.headers['x-entry-device'] !== t.aparelho) {
    recusa(res, 401, 'device_unpaired', 'Este aparelho não está pareado.');
    return true;
  }

  const evento = c.semEvento ? null : { name: 'OKTOBERPET 2026', period_label: '10/07/2026 a 12/07/2026' };

  if (rota === 'entrada/estado') {
    responder(res, 200, {
      device: { name: 'Portão', expires_at: '2099-07-12T23:59:00-03:00' },
      operator: t.operador,
      event: evento,
      server_time: SERVER_TIME,
    });
    return true;
  }
  if (rota === 'entrada/operador') {
    if (!String(json.name ?? '').trim() || String(json.cpf ?? '').replace(/\D/g, '').length !== 11) {
      recusa(res, 422, 'invalid', 'Informe nome e CPF.');
      return true;
    }
    t.operador = { name: String(json.name).trim() };
    responder(res, 200, { operator: t.operador });
    return true;
  }
  if (!t.operador) {
    recusa(res, 409, 'operator_required', 'Informe quem está conferindo.');
    return true;
  }
  if (!evento) {
    recusa(res, 409, 'no_event', 'Não há evento hoje.');
    return true;
  }

  if (rota === 'entrada/buscar') {
    const q = (url.searchParams.get('q') ?? '').trim();
    const codigo = q.replace(/^LARA-TM:/, '').toUpperCase();
    let lista = [...t.termos.values()];
    if (t.termos.has(codigo)) lista = [t.termos.get(codigo)];
    else lista = lista.filter((x) => `${x.minor_name} ${x.responsible.name}`.toLowerCase().includes(q.toLowerCase()));
    responder(res, 200, { event: evento.name, results: q ? lista.map(resultado) : [] });
    return true;
  }

  const m = /^entrada\/termos\/([^/]+)(?:\/(foto\/(responsavel|acompanhante)|anexos\/(\d+)|conferir|acompanhante))?$/.exec(rota);
  const cartao = m ? t.termos.get(m[1]) : null;
  if (!m || !cartao) {
    recusa(res, 404, 'not_found', 'Termo não encontrado.');
    return true;
  }
  const sub = m[2] ?? null;
  if (!sub) {
    responder(res, 200, cartao);
    return true;
  }
  if (sub.startsWith('foto/')) {
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(PNG);
    return true;
  }
  if (sub.startsWith('anexos/')) {
    if (m[4] === '501') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(PNG);
    } else {
      res.writeHead(200, { 'Content-Type': 'application/pdf' });
      res.end(ctx.pdf(3, 'Certidao'));
    }
    return true;
  }
  if (sub === 'conferir') {
    if (!cartao.can_check) {
      recusa(res, 409, 'conflict', 'Este termo não pode ser conferido agora.');
      return true;
    }
    cartao.check = { at: SERVER_TIME, by: t.operador.name };
    cartao.can_check = false;
    responder(res, 200, cartao);
    return true;
  }
  // acompanhante
  if (!cartao.can_collect_companion) {
    recusa(res, 409, 'conflict', 'Não há assinatura de acompanhante a colher.');
    return true;
  }
  t.aguardandoAcompanhante = cartao.receipt_code;
  responder(res, 201, { sign_token: ctx.tokenLink, sign_url: `https://site/assinar/${ctx.tokenLink}` });
  return true;
}
