/**
 * GET /termo-menores/entrada/api/termos/{termo}/foto/{responsavel|acompanhante}
 * → Lara `GET entrada/termos/{termo}/foto/{quem}`.
 *
 * A foto de quem assinou NUNCA vira arquivo público: os bytes passam da Lara ao
 * navegador nesta mesma requisição, sem disco e sem cache (`no-store`).
 */

import { NextRequest } from 'next/server';
import {
  erroDeFormato,
  FORMATO_CODIGO_TERMO,
  lerAparelho,
  repassarBytes,
  semAparelho,
} from '../../../../../../servidor';

export const dynamic = 'force-dynamic';

const QUEM = new Set(['responsavel', 'acompanhante']);

export async function GET(request: NextRequest, context: { params: Promise<{ termo: string; quem: string }> }) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const { termo, quem } = await context.params;
  if (!FORMATO_CODIGO_TERMO.test(termo ?? '') || !QUEM.has(quem)) return erroDeFormato('Foto não encontrada.');
  return repassarBytes(request, `entrada/termos/${termo}/foto/${quem}`, aparelho);
}
