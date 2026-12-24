/**
 * POST /termo-menores/entrada/api/termos/{termo}/acompanhante → Lara
 * `POST entrada/termos/{termo}/acompanhante` (`201 { sign_token, sign_url }`).
 *
 * O acompanhante assina NESTE aparelho, na área /assinar (o mesmo fluxo da
 * assinatura remota: CPF, documento com foto, leitura, assinatura, selfie). O
 * `sign_token` não passa pelo navegador: vira o cookie do link da /assinar, e
 * o termo fica num cookie de retorno para a entrada reabrir o cartão depois.
 */

import { NextRequest } from 'next/server';
import {
  erroDeFormato,
  FORMATO_CODIGO_TERMO,
  gravarRetorno,
  json,
  lerAparelho,
  prepararAssinatura,
  repassar,
  semAparelho,
} from '../../../../../servidor';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, context: { params: Promise<{ termo: string }> }) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const { termo } = await context.params;
  if (!FORMATO_CODIGO_TERMO.test(termo ?? '')) return erroDeFormato('Termo não encontrado.');

  return repassar(request, `entrada/termos/${termo}/acompanhante`, { method: 'POST', aparelho, json: {} }, {
    ajustar: (corpo, res) => {
      if (!prepararAssinatura(res, corpo.sign_token, 'entrada')) {
        console.error('[termo-menores] assinatura do acompanhante sem sign_token no formato esperado.');
        return json(502, {
          error: 'Não foi possível abrir a assinatura do acompanhante. Tente de novo.',
          reason: 'server_error',
        });
      }
      gravarRetorno(res, termo);
      return { ready: true };
    },
  });
}
