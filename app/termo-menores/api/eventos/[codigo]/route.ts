/**
 * GET /termo-menores/api/eventos/{codigo} → Lara `GET eventos/{codigo}`.
 *
 * Página de entrada do link fixo do evento: nome, período, se está aberto,
 * se há acompanhante, anexos que o caminho declarado vai pedir. Repassa como
 * veio (o front só mostra). Código fora do formato do contrato nem chega à Lara.
 */

import { NextRequest } from 'next/server';
import { erroDeFormato, FORMATO_CODIGO_EVENTO, repassar } from '../../../servidor';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await context.params;
  if (!FORMATO_CODIGO_EVENTO.test(codigo ?? '')) return erroDeFormato();
  return repassar(request, `eventos/${codigo}`, { method: 'GET' });
}
