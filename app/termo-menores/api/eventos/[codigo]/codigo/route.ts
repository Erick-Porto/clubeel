/**
 * Código por e-mail do caminho declarado (sem login).
 *
 *  POST → Lara `POST eventos/{codigo}/codigo` `{ email }`. A `verification` que
 *         ela devolve fica SÓ no cookie httpOnly (1 hora, SameSite=Strict, amarrado
 *         a este evento); o navegador recebe só o e-mail mascarado e o prazo.
 *  GET  → se este navegador tem uma `verification` deste evento e se ela já foi
 *         conferida (para autorizar outro filho sem novo código). Não chama a Lara.
 */

import { NextRequest } from 'next/server';
import {
  erroDeFormato,
  FORMATO_CODIGO_EVENTO,
  gravarVerificacao,
  json,
  lerJson,
  lerVerificacao,
  repassar,
  texto,
} from '../../../../servidor';

export const dynamic = 'force-dynamic';

type Contexto = { params: Promise<{ codigo: string }> };

export async function GET(request: NextRequest, context: Contexto) {
  const { codigo } = await context.params;
  if (!FORMATO_CODIGO_EVENTO.test(codigo ?? '')) return erroDeFormato();
  const v = lerVerificacao(request, codigo);
  return json(200, { active: Boolean(v), confirmed: Boolean(v?.conferida) });
}

export async function POST(request: NextRequest, context: Contexto) {
  const { codigo } = await context.params;
  if (!FORMATO_CODIGO_EVENTO.test(codigo ?? '')) return erroDeFormato();
  const enviado = await lerJson(request);

  return repassar(
    request,
    `eventos/${codigo}/codigo`,
    { method: 'POST', json: { email: texto(enviado.email, 254) } },
    {
      ajustar: (corpo, res) => {
        if (typeof corpo.verification === 'string' && corpo.verification) {
          gravarVerificacao(res, { codigo, verification: corpo.verification, conferida: false });
        }
        return { expires_in: corpo.expires_in ?? null, email: corpo.email ?? null };
      },
    }
  );
}
