/**
 * Caminho do sócio (login do site): só o titular ou o cônjuge do título, que
 * são o pai ou a mãe. Quem decide é a Lara, pelo `Session`.
 *
 *  GET  → Lara `GET eventos/{codigo}/socio` (responsável sugerido, filhos menores);
 *  POST → Lara `POST eventos/{codigo}/socio` (gera o termo; ver termo-gerado.ts).
 *
 * Sem login no site, nem chama a Lara: 401 `login_required`, e a tela manda
 * entrar de novo. 400/401 da Lara também viram `login_required` (o JWT venceu).
 */

import { NextRequest } from 'next/server';
import {
  erroDeFormato,
  FORMATO_CODIGO_EVENTO,
  json,
  lerJson,
  MENSAGENS,
  objetoDeTexto,
  repassar,
  texto,
} from '../../../../servidor';
import { sessaoDoSocio } from '../../../../sessao-socio';
import { concluirTermo } from '../../../termo-gerado';

export const dynamic = 'force-dynamic';

type Contexto = { params: Promise<{ codigo: string }> };

function semLogin() {
  return json(401, { error: MENSAGENS.login, reason: 'login_required' });
}

export async function GET(request: NextRequest, context: Contexto) {
  const { codigo } = await context.params;
  if (!FORMATO_CODIGO_EVENTO.test(codigo ?? '')) return erroDeFormato();
  const sessao = await sessaoDoSocio();
  if (!sessao) return semLogin();
  return repassar(request, `eventos/${codigo}/socio`, { method: 'GET', sessaoSocio: sessao }, { socio: true });
}

export async function POST(request: NextRequest, context: Contexto) {
  const { codigo } = await context.params;
  if (!FORMATO_CODIGO_EVENTO.test(codigo ?? '')) return erroDeFormato();
  const sessao = await sessaoDoSocio();
  if (!sessao) return semLogin();

  const enviado = await lerJson(request);
  const kind = texto(enviado.kind, 20);
  // Só os campos do contrato seguem; a validação (inclusive de quem é o menor
  // e se o titular pode autorizá-lo) é da Lara.
  const corpo = {
    minor_id: typeof enviado.minor_id === 'number' ? enviado.minor_id : null,
    relationship: texto(enviado.relationship, 10),
    kind,
    email: texto(enviado.email),
    rg: texto(enviado.rg, 30),
    minor_cpf: texto(enviado.minor_cpf, 20),
    minor_rg: texto(enviado.minor_rg, 30),
    companion: kind === 'acompanhante' ? objetoDeTexto(enviado.companion, ['name', 'cpf']) : null,
  };

  return repassar(
    request,
    `eventos/${codigo}/socio`,
    { method: 'POST', sessaoSocio: sessao, json: corpo },
    { socio: true, ajustar: concluirTermo }
  );
}
