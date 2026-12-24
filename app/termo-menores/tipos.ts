/**
 * Contratos da API do Termo de Menores (Lara), como o navegador os recebe das
 * rotas do site. Os segredos (`verification`, `sign_token`, `device_token`)
 * nunca aparecem aqui: ficam em cookie httpOnly no servidor.
 */

export interface Recusa {
  error: string;
  /** `not_found`, `conflict`, `invalid`, `forbidden`, `too_many_attempts`,
   *  `unavailable`, `no_session`, `device_unpaired`, `operator_required`,
   *  `no_event`; e os do site: `login_required`, `network`, `unauthorized`,
   *  `server_error`. */
  reason: string;
  errors?: Record<string, string[] | string>;
}

export type Resposta<T> = { ok: true; status: number; data: T } | { ok: false; status: number; recusa: Recusa };

/* ------------------------------------------------------ Link fixo do evento */

export interface EventoResumo {
  name: string;
  starts_on?: string | null;
  ends_on?: string | null;
  period_label?: string | null;
}

export interface AnexoDeclarado {
  key: string;
  label: string;
}

export interface EventoTermo {
  event: EventoResumo;
  open: boolean;
  opens_on: string | null;
  companion_available: boolean;
  declared_attachments: AnexoDeclarado[];
  adult_age: number;
  server_time: string;
}

export type Parentesco = 'pai' | 'mae';
export type Tipo = 'responsavel' | 'acompanhante';

export interface MenorDoSocio {
  id: number;
  name: string;
  age: number;
  authorized: boolean;
  missing: string[];
}

export interface DadosDoSocio {
  event: EventoResumo;
  companion_available: boolean;
  responsible: { name: string; relationship: Parentesco | null; email: string | null; missing: string[] };
  minors: MenorDoSocio[];
}

export interface EstadoVerificacao {
  active: boolean;
  confirmed: boolean;
}

export interface CodigoEnviado {
  expires_in: number | null;
  email: string | null;
}

export interface TermoGerado {
  receipt_code: string | null;
  kind: Tipo | null;
  minor_name: string | null;
  attachments_required: string[];
  companion_signs_at_entry: boolean;
}

/* ------------------------------------------------------- Entrada do evento */

export interface Aparelho {
  name: string;
  expires_at: string | null;
}

export interface EstadoEntrada {
  device: Aparelho;
  operator: { name: string } | null;
  event: EventoResumo | null;
  server_time: string;
}

export interface ResultadoBusca {
  receipt_code: string;
  minor_name: string;
  minor_age: number | null;
  responsible_name: string;
  relationship: string;
  kind: Tipo;
  companion_name: string | null;
  authorized: boolean;
  situation: string;
  checked: boolean;
}

export interface Busca {
  event: string | null;
  results: ResultadoBusca[];
}

export interface PessoaDoTermo {
  name: string;
  relationship?: string | null;
  cpf_masked: string | null;
  signed: boolean;
  signed_at: string | null;
  has_photo: boolean;
}

export interface AnexoDoTermo {
  id: number | string;
  label: string;
  type?: string | null;
}

export interface CartaoTermo {
  receipt_code: string;
  minor_name: string;
  minor_age: number | null;
  minor_birth_date: string | null;
  responsible: PessoaDoTermo;
  companion: PessoaDoTermo | null;
  origin_label: string | null;
  kind_label: string | null;
  situation: string;
  authorized: boolean;
  attachments: AnexoDoTermo[];
  check: { at: string; by: string } | null;
  can_check: boolean;
  can_collect_companion: boolean;
  companion_block_reason: string | null;
}
