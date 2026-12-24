/**
 * Resposta `201` de um termo gerado (sócio ou declarado).
 *
 * A Lara devolve `sign_token`/`sign_url` para levar a pessoa direto à
 * assinatura. O token NÃO segue ao navegador: o servidor grava o cookie do link
 * da área /assinar (o mesmo que /assinar/{token} gravaria) e devolve só o que a
 * tela precisa; o navegador então abre /assinar. Se algo der errado aqui, o link
 * também foi por e-mail (a Lara mandou), e a mensagem diz isso.
 */

import type { NextResponse } from 'next/server';
import { json, prepararAssinatura } from '../servidor';

type Corpo = Record<string, unknown>;

const SEM_ASSINATURA =
  'O termo foi gerado, mas não conseguimos abrir a assinatura agora. Use o link que enviamos para o seu e-mail.';

export function concluirTermo(corpo: Corpo, res: NextResponse): Corpo | NextResponse {
  const comAcompanhante = corpo.companion_signs_at_entry === true;
  const ok = prepararAssinatura(res, corpo.sign_token, comAcompanhante ? 'termo_acompanhante' : 'termo');
  if (!ok) {
    console.error('[termo-menores] termo gerado sem sign_token no formato esperado.');
    return json(502, { error: SEM_ASSINATURA, reason: 'server_error' });
  }
  return {
    receipt_code: corpo.receipt_code ?? null,
    kind: corpo.kind ?? null,
    minor_name: corpo.minor_name ?? null,
    attachments_required: Array.isArray(corpo.attachments_required) ? corpo.attachments_required : [],
    companion_signs_at_entry: comAcompanhante,
  };
}
