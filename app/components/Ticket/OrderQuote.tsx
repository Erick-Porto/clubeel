"use client";

/**
 * [v10] O total do pedido ANTES de criar o pedido (`quote`/`guest-quote`).
 *
 * A Lara calcula pela mesma régua do pedido (lote vigente, cupom, lugar,
 * lotação, "um por CPF") sem gravar nada e sem prender lugar nem estoque. O
 * checkout chama com debounce (400 ms depois da última mudança; a Lara aceita
 * 30 por minuto) e:
 * - mostra as linhas por tipo e lote, o desconto do cupom e o total; o
 *   desconto é POR LINHA ("de R$ 80,00 por R$ 40,00"): com o limite de
 *   ingressos com desconto por compra, alguns itens vêm com
 *   `discount_amount: 0` e aparecem "sem desconto";
 * - marca a recusa no lugar certo (a pessoa, o ingresso, o lugar, o cupom),
 *   com o mesmo `reason`/`context` do pedido;
 * - só libera "Reservar e pagar" com o `quote` sem recusa.
 *
 * Quem prende o lugar continua sendo o pedido, que pode recusar se alguém
 * comprou no meio-tempo. Se o `quote` não responder (rede, limite, rota que
 * ainda não existe na Lara), o checkout não trava: segue com a prévia e o
 * pedido confere tudo — só uma RECUSA de regra ou de validação segura o botão.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleExclamation, faRotateRight } from "@fortawesome/free-solid-svg-icons";
import ui from "../../../styles/ui.module.css";
import style from "../../../styles/ticket.module.css";
import { Note } from "../UI/ui";
import type { OrderQuote, TicketEvent, TicketFailure, TicketResult } from "../../../services/ticket-api";
import { formatBRL, refusalFlash, seatName, typeLabel, type TicketFlash } from "../../../utils/ticket";

export type QuoteState =
    | { status: "idle"; last: OrderQuote | null }
    | { status: "loading"; key: string; last: OrderQuote | null }
    | { status: "ok"; key: string; quote: OrderQuote; last: OrderQuote }
    | { status: "error"; key: string; failure: TicketFailure; last: OrderQuote | null };

const DEBOUNCE_MS = 400;

/**
 * Chama o `quote` quando a `key` muda (e para de chamar com `key` nula: pedido
 * vazio ou incompleto). A `key` é o que muda o preço; o corpo inteiro sai do
 * `fetcher`, lido na hora da chamada. Resposta de uma `key` antiga é descartada.
 */
export function useOrderQuote(key: string | null, fetcher: () => Promise<TicketResult<OrderQuote>>) {
    const [state, setState] = useState<QuoteState>({ status: "idle", last: null });
    const [nonce, setNonce] = useState(0);
    const fetcherRef = useRef(fetcher);
    useEffect(() => {
        fetcherRef.current = fetcher;
    });

    useEffect(() => {
        if (key === null) {
            setState((current) => (current.status === "idle" ? current : { status: "idle", last: current.last }));
            return;
        }
        let alive = true;
        setState((current) => ({ status: "loading", key, last: current.last }));
        const timer = setTimeout(async () => {
            const result = await fetcherRef.current();
            if (!alive) return;
            setState((current) =>
                result.ok
                    ? { status: "ok", key, quote: result.data, last: result.data }
                    : { status: "error", key, failure: result, last: current.last }
            );
        }, DEBOUNCE_MS);
        return () => {
            alive = false;
            clearTimeout(timer);
        };
    }, [key, nonce]);

    const retry = useCallback(() => setNonce((n) => n + 1), []);
    return { state, retry };
}

/** A recusa do `quote` da `key` atual (regra ou validação) — o que marca a tela e segura o botão. */
export function quoteRefusal(state: QuoteState, key: string | null): TicketFailure | null {
    if (state.status !== "error" || state.key !== key) return null;
    const { kind } = state.failure;
    return kind === "rule" || kind === "validation" ? state.failure : null;
}

/**
 * Pode criar o pedido? Com o `quote` da `key` atual sem recusa. Falha que não
 * é recusa (rede, limite, rota ausente) não trava: o pedido confere tudo.
 */
export function quoteAllowsSubmit(state: QuoteState, key: string | null): boolean {
    if (key === null) return false;
    if (state.status === "ok") return state.key === key;
    if (state.status === "error") return state.key === key && quoteRefusal(state, key) === null;
    return false;
}

/** O total que vale na tela: o do `quote` atual; senão, a prévia. */
export function quoteTotal(state: QuoteState, key: string | null, preview: number): number {
    return state.status === "ok" && state.key === key ? state.quote.total : preview;
}

/** Uma linha da prévia (antes do `quote` responder). */
export interface PreviewLine {
    key: string;
    label: string;
    price: number;
    discount: number;
}

interface QuoteLine {
    key: string;
    label: string;
    count: number;
    list: number;
    amount: number;
}

/** As linhas do `quote` agrupadas por tipo e lote (o lugar marcado, um por linha). */
function quoteLines(quote: OrderQuote, event: TicketEvent): QuoteLine[] {
    const lines: QuoteLine[] = [];
    for (const item of quote.items) {
        const type = event.types.find((candidate) => candidate.id === item.type_id);
        const name = type ? typeLabel(type, event.days) : item.type;
        const label = item.seat ? seatName(item.type, item.seat) : [name, item.lot].filter(Boolean).join(" · ");
        const key = item.seat_id !== null ? `seat-${item.seat_id}` : `${item.type_id}|${item.lot}|${item.list_price}|${item.amount}`;
        const found = item.seat_id === null ? lines.find((line) => line.key === key) : undefined;
        if (found) {
            found.count += 1;
            found.list += item.list_price;
            found.amount += item.amount;
        } else {
            lines.push({ key, label, count: 1, list: item.list_price, amount: item.amount });
        }
    }
    return lines;
}

interface QuoteSummaryProps {
    event: TicketEvent;
    state: QuoteState;
    /** A `key` do pedido como está agora (`null` = vazio ou incompleto). */
    quoteKey: string | null;
    preview: PreviewLine[];
    /** Texto quando ainda não há o que calcular. */
    emptyHint: string;
    /** Texto quando há itens, mas faltam dados para o `quote`. */
    incompleteHint?: string;
    onRetry: () => void;
}

/** O resumo com o total ao vivo: linhas do `quote`, desconto e total; ou a prévia, enquanto ele não vem. */
export function QuoteSummary({ event, state, quoteKey, preview, emptyHint, incompleteHint, onRetry }: QuoteSummaryProps) {
    const current = state.status === "ok" && state.key === quoteKey ? state.quote : null;
    const loading = quoteKey !== null && (state.status === "loading" || (state.status !== "idle" && state.key !== quoteKey));
    const refusal = quoteRefusal(state, quoteKey);
    const unreachable = quoteKey !== null && state.status === "error" && state.key === quoteKey && !refusal;
    // Enquanto recalcula, mostra o último `quote` (esmaecido) para a tela não piscar.
    const shown = current ?? (loading ? state.last : null);

    if (!shown && preview.length === 0) return <p className={style.hint}>{emptyHint}</p>;

    let flash: TicketFlash | null = null;
    if (refusal) flash = refusalFlash(refusal, "Não foi possível calcular o pedido", event.days);

    const previewTotal = preview.reduce((sum, line) => sum + line.price - line.discount, 0);

    return (
        <div className={`${style.quote} ${loading ? style.quoteLoading : ""}`} aria-busy={loading}>
            {shown ? (
                <>
                    <ul className={style.summary}>
                        {quoteLines(shown, event).map((line) => (
                            <li key={line.key} className={style.summaryLine}>
                                <span>
                                    {line.count > 1 && <strong>{line.count}× </strong>}
                                    {line.label}
                                    {/* [cupom] Com o limite por compra, o ingresso a mais sai pelo preço cheio. */}
                                    {shown.discount_total > 0 && line.list <= line.amount && (
                                        <span className={style.hint}> · sem desconto</span>
                                    )}
                                </span>
                                {line.list > line.amount ? (
                                    <span>
                                        <span className={style.hint}>de </span>
                                        <span className={style.strike}>{formatBRL(line.list)}</span>
                                        <span className={style.hint}>por </span>
                                        {formatBRL(line.amount)}
                                    </span>
                                ) : (
                                    <span>{formatBRL(line.amount)}</span>
                                )}
                            </li>
                        ))}
                        {shown.discount_total > 0 && (
                            <li className={`${style.summaryLine} ${style.discount}`}>
                                <span>Você economiza{shown.coupon_code ? ` (cupom ${shown.coupon_code})` : ""}</span>
                                <span>{formatBRL(shown.discount_total)}</span>
                            </li>
                        )}
                    </ul>
                    <div className={style.summaryTotal}>
                        <span>Total</span>
                        <span>{formatBRL(shown.total)}</span>
                    </div>
                </>
            ) : (
                <>
                    <ul className={style.summary}>
                        {preview.map((line) => (
                            <li key={line.key} className={style.summaryLine}>
                                <span>{line.label}</span>
                                <span>
                                    {line.discount > 0 && <span className={style.strike}>{formatBRL(line.price)}</span>}
                                    {formatBRL(line.price - line.discount)}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <div className={style.summaryTotal}>
                        <span>Total (prévia)</span>
                        <span>{formatBRL(previewTotal)}</span>
                    </div>
                </>
            )}

            <div aria-live="polite">
                {loading && <span className={style.hint}>Calculando o total...</span>}
                {quoteKey === null && preview.length > 0 && incompleteHint && <span className={style.hint}>{incompleteHint}</span>}
                {flash && (
                    <Note tone="warn" icon={faCircleExclamation}>
                        <strong>{flash.title}</strong>
                        {flash.text && (
                            <>
                                <br />
                                {flash.text}
                            </>
                        )}
                    </Note>
                )}
                {unreachable && (
                    <span className={style.hint}>
                        Não conseguimos calcular o total agora; ele é conferido quando você reservar.{" "}
                        <button type="button" className={ui.linkButton} onClick={onRetry}>
                            <FontAwesomeIcon icon={faRotateRight} /> Calcular de novo
                        </button>
                    </span>
                )}
            </div>
        </div>
    );
}
