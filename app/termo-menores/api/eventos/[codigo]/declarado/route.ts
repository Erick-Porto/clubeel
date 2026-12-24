/**
 * POST /termo-menores/api/eventos/{codigo}/declarado → Lara `POST eventos/{codigo}/declarado`.
 *
 * Caminho sem login: o pai ou a mãe declara os dados e confirma o código do
 * e-mail. A `verification` sai do cookie httpOnly (nunca do navegador).
 *
 *  - 201: termo gerado. A `verification` passa a valer como conferida por mais
 *    1 hora (outro filho vai com `code: null`) e a pessoa segue para /assinar.
 *  - 429 (5 códigos errados): o cookie sai e a tela volta ao passo do e-mail.
 *  - 409: o código venceu OU o menor já está autorizado — a Lara diz qual no
 *    `error`; o cookie fica (pedir outro código o substitui).
 *  - 422: código errado ou dado recusado; a tela mantém o formulário.
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  apagarVerificacao,
  erroDeFormato,
  FORMATO_CODIGO_EVENTO,
  gravarVerificacao,
  json,
  lerJson,
  lerVerificacao,
  MENSAGENS,
  objetoDeTexto,
  repassar,
  texto,
} from '../../../../servidor';
import { concluirTermo } from '../../../termo-gerado';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, context: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await context.params;
  if (!FORMATO_CODIGO_EVENTO.test(codigo ?? '')) return erroDeFormato();

  const v = lerVerificacao(request, codigo);
  if (!v) return json(409, { error: MENSAGENS.semVerificacao, reason: 'conflict', step: 'email' });

  const enviado = await lerJson(request);
  const kind = texto(enviado.kind, 20);
  const corpo = {
    verification: v.verification,
    code: texto(enviado.code, 12),
    kind,
    responsible: objetoDeTexto(enviado.responsible, ['name', 'cpf', 'rg', 'address', 'relationship']),
    minor: objetoDeTexto(enviado.minor, ['name', 'birth_date', 'cpf', 'rg']),
    companion: kind === 'acompanhante' ? objetoDeTexto(enviado.companion, ['name', 'cpf']) : null,
  };

  const res = await repassar(
    request,
    `eventos/${codigo}/declarado`,
    { method: 'POST', json: corpo },
    {
      ajustar: (resposta, r) => {
        // O termo foi gerado: o código está conferido, mesmo que a ida à
        // assinatura falhe aqui (o link também foi por e-mail).
        const pronto = concluirTermo(resposta, r);
        gravarVerificacao(pronto instanceof NextResponse ? pronto : r, { ...v, conferida: true });
        return pronto;
      },
    }
  );

  if (res.status === 429) apagarVerificacao(res);
  return res;
}
