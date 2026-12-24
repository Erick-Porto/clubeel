"use client";

/**
 * Um pedido de ingressos, igual para o sócio e para o não sócio (muda só por
 * onde a tela lê e desiste — `onReload`/`onWithdraw` — e o modo do pagamento).
 *
 * O que aparece sai do `status` do pedido, como a Lara mandou:
 * - `pending_payment`: valor, contador até `hold_until`, Pagar e Desistir;
 * - `paid`: ingressos com QR Code, código e o PDF;
 * - `expired`: "o prazo acabou" e comprar de novo (novo pedido);
 * - `withdrawn`: desistência; `cancelled`: cancelado pela organização (+ estorno).
 *
 * Depois de pagar ou desistir a tela relê o pedido; nunca deduz a situação.
 *
 * [lugares] O ingresso de lugar marcado (`kind: "seat"`) aparece com o lugar
 * em destaque e "Não é entrada": o QR dele serve para a recepção conferir o
 * responsável, não para entrar.
 *
 * [v10] Pago pela tela, ela desce até os ingressos: o pedido pago já traz o
 * `code` e o `qr_code` de cada um (além do e-mail e do PDF).
 *
 * [sessões] A diária de sessão mostra data e horário ("Sessão · Sáb 21/11 ·
 * 09:00–10:30"): o `label` do dia já vem com o horário da Lara.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faBan,
    faCalendarDays,
    faChair,
    faCircleCheck,
    faCreditCard,
    faFilePdf,
    faLocationDot,
    faTicket,
    faWater,
} from "@fortawesome/free-solid-svg-icons";
import ui from "../../../styles/ui.module.css";
import style from "../../../styles/ticket.module.css";
import { Media, Note, Pill } from "../UI/ui";
import SocialFlashBox from "../Social/SocialFlashBox";
import CheckoutPayment, { type SocialPaymentOutcome } from "../Checkout/CheckoutPayment";
import HoldCountdown from "./HoldCountdown";
import {
    downloadOrderPdf,
    type OrderTicket,
    type TicketOrder,
    type TicketResult,
} from "../../../services/ticket-api";
import {
    areasReentryText,
    areasValidText,
    sortSeatTickets,
    buyHref,
    entryTexts,
    eventIsOver,
    formatBRL,
    formatInstant,
    formatWhen,
    orderTone,
    orderValueText,
    passportStillValid,
    placesText,
    refusalFlash,
    seatName,
    splitTicketCode,
    ticketStatusText,
    ticketTone,
    validityText,
    type BuyerKind,
    type TicketFlash,
} from "../../../utils/ticket";

interface TicketOrderViewProps {
    order: TicketOrder;
    kind: BuyerKind;
    onReload: () => Promise<void>;
    onWithdraw: () => Promise<TicketResult<TicketOrder>>;
}

function PriceText({ ticket, courtesy }: { ticket: OrderTicket; courtesy: boolean }) {
    if (courtesy) return <span>Cortesia</span>;
    if (ticket.discount_amount > 0) {
        return (
            <span>
                <span className={style.strike}>{formatBRL(ticket.list_price)}</span>
                {formatBRL(ticket.amount)}
            </span>
        );
    }
    return <span>{formatBRL(ticket.amount)}</span>;
}

/**
 * Código do ingresso, grande e monoespaçado, abaixo do QR, com um respiro entre
 * as letras e os números ("CT-  48291"). Mostrado como a Lara manda — sem
 * conferir formato (os antigos `ING-…` continuam valendo). A dica dos números só
 * aparece no código novo (iniciais + 5 números): é o que a portaria aceita.
 */
function TicketCode({ code, label }: { code: string; label: string }) {
    const { prefix, rest, digits } = splitTicketCode(code);
    return (
        <>
            <span className={style.code} aria-label={`${label}: ${code}`}>
                {prefix && <span className={style.codePrefix}>{prefix}</span>}
                {rest}
            </span>
            {digits === 5 && (
                <span className={style.codeHint}>
                    Na portaria, informe o código ou só os {digits} números.
                </span>
            )}
        </>
    );
}

/** [lugares] O lugar marcado pago: o lugar em destaque, o responsável e "Não é entrada". */
function SeatTicketCard({ ticket }: { ticket: OrderTicket }) {
    const validity = validityText(ticket);
    const seat = ticket.seat;
    return (
        <article className={style.ticket}>
            <div className={style.rowBetween}>
                <span className={style.seatTicketName}>
                    <FontAwesomeIcon icon={faChair} /> {seatName(ticket.type.name, seat?.label ?? "")}
                </span>
                <Pill kind={ticketTone(ticket.status)}>{ticketStatusText(ticket)}</Pill>
            </div>
            <span className={style.hint}>
                {[seat ? placesText(seat.places) : null, seat?.map?.name, validity].filter(Boolean).join(" · ")}
            </span>
            <Pill kind="warn">Não é entrada</Pill>
            <span className={style.hint}>
                Responsável: <strong>{ticket.holder_name}</strong>
                {ticket.holder_cpf && (
                    <>
                        {" "}
                        · CPF <span className={style.mono}>{ticket.holder_cpf}</span>
                    </>
                )}
            </span>
            {ticket.qr_code && (
                <div className={style.qr}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- SVG em data URI da Lara */}
                    <img src={ticket.qr_code} alt={`QR Code do lugar ${seat?.label ?? ""} (responsável ${ticket.holder_name})`} />
                </div>
            )}
            {ticket.code && <TicketCode code={ticket.code} label="Código do lugar" />}
            {ticket.qr_code && (
                <span className={style.hint}>
                    Este QR serve para a recepção conferir o responsável pelo lugar. Para entrar, cada pessoa usa a própria entrada.
                </span>
            )}
        </article>
    );
}

/** Um ingresso pago: titular, situação, QR, código e as entradas. Também na lista do "Meus ingressos" do não sócio. */
export function TicketCard({ ticket, order }: { ticket: OrderTicket; order: TicketOrder }) {
    if (ticket.kind === "seat") return <SeatTicketCard ticket={ticket} />;
    const validity = validityText(ticket);
    const entries = entryTexts(ticket, order.event.days);
    const over = eventIsOver(order.event);
    // [v4] Passaporte "used" entrou num dia e segue valendo nos outros.
    const stillValid = passportStillValid(ticket, over);
    // [locais] "Vale para: Clube + Parque Aquático" e a regra do entra e sai (com só o Clube, nada).
    const areasText = areasValidText(ticket.areas);
    const reentryText = areasReentryText(ticket.areas);
    return (
        <article className={style.ticket}>
            <div className={style.rowBetween}>
                <span className={style.ticketHolder}>{ticket.holder_name}</span>
                {stillValid ? (
                    <Pill kind="ok">Válido nos outros dias</Pill>
                ) : (
                    <Pill kind={ticketTone(ticket.status)}>{ticketStatusText(ticket)}</Pill>
                )}
            </div>
            <span className={style.hint}>
                {ticket.type.name}
                {validity && ` · ${validity}`}
                {ticket.holder_cpf && (
                    <>
                        {" "}
                        · CPF <span className={style.mono}>{ticket.holder_cpf}</span>
                    </>
                )}
            </span>
            {ticket.qr_code && (
                <div className={style.qr}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- SVG em data URI da Lara */}
                    <img src={ticket.qr_code} alt={`QR Code do ingresso de ${ticket.holder_name}`} />
                </div>
            )}
            {ticket.code && <TicketCode code={ticket.code} label="Código do ingresso" />}
            {areasText && (
                <span className={style.hint}>
                    <FontAwesomeIcon icon={faWater} /> <strong>{areasText}</strong>
                    {reentryText && (
                        <>
                            <br />
                            {reentryText}
                        </>
                    )}
                </span>
            )}

            {entries.length > 0 ? (
                <ul className={style.entries}>
                    {entries.map((text) => (
                        <li key={text}>{text}</li>
                    ))}
                </ul>
            ) : (
                ticket.checked_in_at && <span className={style.hint}>Entrada em {formatInstant(ticket.checked_in_at)}</span>
            )}
            {ticket.validity === "passport" && (ticket.status === "valid" || stillValid) && entries.length > 0 && !over && (
                <span className={style.hint}>O passaporte continua valendo nos outros dias, com o mesmo QR Code.</span>
            )}
        </article>
    );
}

/** Baixa o PDF do pedido (o servidor escolhe a rota: cookie do pedido ou sessão do sócio). */
export async function saveOrderPdf(orderId: number): Promise<TicketResult<null>> {
    const result = await downloadOrderPdf(orderId);
    if (!result.ok) return result;
    const url = URL.createObjectURL(result.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ingressos-pedido-${orderId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return { ok: true, status: result.status, data: null };
}

export default function TicketOrderView({ order, kind, onReload, onWithdraw }: TicketOrderViewProps) {
    const [flash, setFlash] = useState<TicketFlash | null>(null);
    const [paying, setPaying] = useState(false);
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);
    const [busy, setBusy] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const flashRef = useRef<HTMLDivElement>(null);
    const ticketsRef = useRef<HTMLElement>(null);
    /** Acabou de pagar nesta tela: ao chegar o pedido pago, mostra os QR Codes. */
    const [justPaid, setJustPaid] = useState(false);

    useEffect(() => {
        if (!justPaid || order.status !== "paid") return;
        setJustPaid(false);
        requestAnimationFrame(() => ticketsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }, [justPaid, order.status]);

    const showFlash = (next: TicketFlash) => {
        setFlash(next);
        requestAnimationFrame(() => flashRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    };

    const onPaymentResult = async (outcome: SocialPaymentOutcome) => {
        if (outcome.type === "success") {
            toast.success("Pagamento confirmado! Os ingressos também vão por e-mail.");
            setPaying(false);
            setFlash(null);
            setJustPaid(true);
        } else if (outcome.type === "refused") {
            setPaying(false);
            showFlash(
                refusalFlash(
                    {
                        ok: false,
                        status: 409,
                        kind: outcome.reason ? "rule" : "server",
                        reason: outcome.reason,
                        error: outcome.reason === "already_paid" ? "" : outcome.message,
                        context: {},
                        fieldErrors: {},
                    },
                    "Pagamento não confirmado"
                )
            );
        }
        // Em qualquer desfecho relê: a situação só vem da Lara.
        await onReload();
    };

    const withdraw = async () => {
        if (busy) return;
        setBusy(true);
        const result = await onWithdraw();
        setBusy(false);
        setConfirmWithdraw(false);
        if (result.ok) {
            toast.info("Você desistiu do pedido. Os lugares foram liberados.");
        } else if (result.kind !== "unauthorized") {
            showFlash(refusalFlash(result, "Não foi possível desistir"));
        }
        await onReload();
    };

    const downloadPdf = async () => {
        if (downloading) return;
        setDownloading(true);
        const result = await saveOrderPdf(order.id);
        setDownloading(false);
        if (!result.ok) {
            showFlash(refusalFlash(result, "Não foi possível baixar o PDF"));
            if (result.reason === "invalid_status") await onReload();
        }
    };

    const pending = order.status === "pending_payment";
    const paid = order.status === "paid";

    return (
        <div className={style.stack}>
            <div className={style.orderHead}>
                <div className={style.orderMedia}>
                    <Media src={order.event.image_url} alt={`Imagem de ${order.event.title}`} area="ingressos" icon={faTicket} ratio="video" />
                </div>
                <div className={style.stack}>
                    <div className={style.row}>
                        <Pill kind={orderTone(order.status)}>{order.status_label}</Pill>
                        <span className={`${style.hint} ${style.mono}`}>Pedido nº {order.id}</span>
                        {order.origin === "secretaria" && <span className={style.moduleTag}>Emitido pela secretaria</span>}
                    </div>
                    <h1 className={style.orderTitle}>{order.event.title}</h1>
                    <div className={style.hint}>
                        {order.event.starts_at && (
                            <div>
                                <FontAwesomeIcon icon={faCalendarDays} />{" "}
                                <span className={style.mono}>{formatWhen(order.event.starts_at, order.event.ends_at, order.event.days)}</span>
                            </div>
                        )}
                        {order.event.venue && (
                            <div>
                                <FontAwesomeIcon icon={faLocationDot} /> {order.event.venue}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div ref={flashRef}>{flash && <SocialFlashBox flash={flash} onClose={() => setFlash(null)} />}</div>

            {order.status === "expired" && (
                <Note tone="warn" icon={faBan}>
                    <strong>O prazo para pagar acabou.</strong> Os lugares foram liberados.{" "}
                    <Link href={buyHref(order.event, kind === "guest")} className={ui.linkButton}>
                        Comprar de novo
                    </Link>
                </Note>
            )}
            {order.status === "withdrawn" && (
                <Note tone="info" icon={faBan}>
                    Você desistiu deste pedido.
                </Note>
            )}
            {order.status === "cancelled" && (
                <Note tone="danger" icon={faBan}>
                    <strong>Pedido cancelado pela organização.</strong>
                    {order.payment?.refunded_amount ? (
                        <> Valor estornado: {formatBRL(order.payment.refunded_amount)}.</>
                    ) : null}
                </Note>
            )}
            {paid && (
                <Note tone="ok" icon={faCircleCheck}>
                    <strong>Pedido pago.</strong> Mostre o QR Code (ou o código) na portaria. Os ingressos também foram
                    enviados por e-mail.
                    {order.tickets.some((ticket) => ticket.kind === "seat") &&
                        " O lugar marcado não é entrada: cada pessoa entra com a própria entrada."}
                </Note>
            )}

            {pending && order.hold_until && <HoldCountdown until={order.hold_until} onExpire={onReload} />}

            <section className={ui.panel} aria-labelledby="resumo-pedido">
                <h2 className={ui.sectionTitle} id="resumo-pedido">
                    Resumo
                </h2>
                <ul className={style.summary}>
                    {sortSeatTickets(order.tickets).map((ticket) => {
                        const validity = validityText(ticket);
                        const seat = ticket.kind === "seat" ? ticket.seat : null;
                        return (
                            <li key={ticket.id} className={style.summaryLine}>
                                <span>
                                    {seat ? (
                                        <>
                                            <strong>
                                                <FontAwesomeIcon icon={faChair} /> {seatName(ticket.type.name, seat.label)}
                                            </strong>{" "}
                                            <span className={ui.muted}>
                                                · {placesText(seat.places)}
                                                {validity && ` · ${validity}`} · responsável {ticket.holder_name} · não é entrada
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            {ticket.holder_name}
                                            <span className={ui.muted}>
                                                {" "}
                                                · {ticket.type.name}
                                                {validity && ` · ${validity}`}
                                                {ticket.lot?.name && ` · ${ticket.lot.name}`}
                                            </span>
                                        </>
                                    )}
                                </span>
                                <PriceText ticket={ticket} courtesy={order.courtesy} />
                            </li>
                        );
                    })}
                    {order.discount_total > 0 && !order.courtesy && (
                        <li className={`${style.summaryLine} ${style.discount}`}>
                            <span>Desconto{order.coupon_code ? ` (cupom ${order.coupon_code})` : ""}</span>
                            <span>− {formatBRL(order.discount_total)}</span>
                        </li>
                    )}
                </ul>
                <div className={style.summaryTotal}>
                    <span>Total</span>
                    <span>{orderValueText(order)}</span>
                </div>
                {order.paid_at && <span className={style.hint}>Pago em {formatInstant(order.paid_at)}</span>}
            </section>

            {pending && (
                <section className={ui.panel} aria-labelledby="pagamento">
                    <h2 className={ui.sectionTitle} id="pagamento">
                        Pagamento
                    </h2>
                    {paying ? (
                        <>
                            <CheckoutPayment ticketOrderId={order.id} ticketGuest={kind === "guest"} onTicketResult={onPaymentResult} />
                            <button type="button" className={ui.linkButton} onClick={() => setPaying(false)}>
                                Voltar
                            </button>
                        </>
                    ) : confirmWithdraw ? (
                        <div className={style.confirmBox}>
                            <span>Desistir deste pedido? Os lugares serão liberados e não dá para desfazer.</span>
                            <div className={style.row}>
                                <button type="button" className={`${ui.btn} ${ui.btnSm} ${ui.btnDanger}`} onClick={withdraw} disabled={busy}>
                                    {busy ? "Desistindo..." : "Sim, desistir"}
                                </button>
                                <button
                                    type="button"
                                    className={`${ui.btn} ${ui.btnSm} ${ui.btnSecondary}`}
                                    onClick={() => setConfirmWithdraw(false)}
                                    disabled={busy}
                                >
                                    Manter
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className={style.row}>
                            <button type="button" className={`${ui.btn} ${ui.btnPrimary}`} onClick={() => setPaying(true)}>
                                <FontAwesomeIcon icon={faCreditCard} /> Pagar {formatBRL(order.total)}
                            </button>
                            <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={() => setConfirmWithdraw(true)}>
                                Desistir
                            </button>
                        </div>
                    )}
                </section>
            )}

            {paid && (
                <section ref={ticketsRef} className={ui.section} aria-labelledby="ingressos">
                    <div className={ui.sectionHead}>
                        <h2 className={ui.sectionTitle} id="ingressos">
                            Ingressos
                        </h2>
                        <button type="button" className={`${ui.btn} ${ui.btnSm} ${ui.btnSecondary}`} onClick={downloadPdf} disabled={downloading}>
                            <FontAwesomeIcon icon={faFilePdf} /> {downloading ? "Gerando..." : "Baixar PDF"}
                        </button>
                    </div>
                    <div className={style.ticketGrid}>
                        {sortSeatTickets(order.tickets).map((ticket) => (
                            <TicketCard key={ticket.id} ticket={ticket} order={order} />
                        ))}
                    </div>
                    <p className={style.hint}>Para desistir de um pedido pago, fale com a organização do evento.</p>
                </section>
            )}
        </div>
    );
}
