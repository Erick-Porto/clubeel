/**
 * GET /termo-menores/entrada/api/termos/{termo}/anexos/{id}
 * → Lara `GET entrada/termos/{termo}/anexos/{id}`.
 *
 * Mesmo cuidado da foto: bytes repassados na mesma requisição, com o
 * `Content-Type` que a Lara mandou (imagem ou PDF), sem disco e sem cache.
 */

import { NextRequest } from 'next/server';
import {
  erroDeFormato,
  FORMATO_CODIGO_TERMO,
  FORMATO_ID_ANEXO,
  lerAparelho,
  repassarBytes,
  semAparelho,
} from '../../../../../../servidor';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ termo: string; id: string }> }) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const { termo, id } = await context.params;
  if (!FORMATO_CODIGO_TERMO.test(termo ?? '') || !FORMATO_ID_ANEXO.test(id ?? '')) {
    return erroDeFormato('Anexo não encontrado.');
  }
  return repassarBytes(request, `entrada/termos/${termo}/anexos/${id}`, aparelho);
}
