"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faChevronLeft, faChevronRight, faCircleCheck, faMinus } from "@fortawesome/free-solid-svg-icons";
import style from "../../../styles/social.module.css";
import { Loading } from "../Common/loading";
import { Pill } from "../UI/ui";
import type { SocialMonthCounts } from "../../../services/social-api";
import { firstWeekday, formatDayLong, formatMonth } from "../../../utils/social";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

interface SocialCountCalendarProps {
    month: string;
    counts: SocialMonthCounts | null;
    loading: boolean;
    selectedDate: string | null;
    onSelect: (date: string) => void;
    onPrev: () => void;
    onNext: () => void;
    canPrev: boolean;
    canNext: boolean;
}

/**
 * Calendário do caminho "pela data": cada dia mostra quantos espaços estão
 * livres (`social/calendar`). Dia com `available: 0` fica desabilitado — o
 * motivo (passado, fora da janela, tudo reservado) é da Lara e não aparece.
 * Mesma grade e mesmas setas do calendário de um espaço (`SocialCalendar`).
 */
export default function SocialCountCalendar({
    month,
    counts,
    loading,
    selectedDate,
    onSelect,
    onPrev,
    onNext,
    canPrev,
    canNext,
}: SocialCountCalendarProps) {
    // Só usa a resposta se ela for do mês na tela (evita piscar o mês anterior).
    const days = counts && counts.month === month ? counts.days : [];
    const leading = firstWeekday(month);

    return (
        <div className={style.panel}>
            <div className={style.calendarNav}>
                <button
                    type="button"
                    className={style.calendarArrow}
                    onClick={onPrev}
                    disabled={!canPrev || loading}
                    aria-label="Mês anterior"
                >
                    <FontAwesomeIcon icon={faChevronLeft} />
                </button>
                <span className={style.calendarMonth}>{formatMonth(month)}</span>
                <button
                    type="button"
                    className={style.calendarArrow}
                    onClick={onNext}
                    disabled={!canNext || loading}
                    aria-label="Próximo mês"
                >
                    <FontAwesomeIcon icon={faChevronRight} />
                </button>
            </div>

            {loading || days.length === 0 ? (
                <div className={style.calendarLoading}>
                    {loading ? <Loading /> : <p className={style.hint}>Não foi possível carregar este mês.</p>}
                </div>
            ) : (
                <div className={style.calendarGrid}>
                    {WEEKDAYS.map((name) => (
                        <span key={name} className={style.weekday}>
                            {name}
                        </span>
                    ))}
                    {Array.from({ length: leading }, (_, i) => (
                        <span key={`blank-${i}`} />
                    ))}
                    {days.map((day) => {
                        const open = day.available > 0;
                        const selected = open && day.date === selectedDate;
                        const label = open
                            ? `${formatDayLong(day.date)}: ${day.available} de ${day.total} espaço${day.total === 1 ? "" : "s"} livre${day.available === 1 ? "" : "s"}`
                            : `${formatDayLong(day.date)}: indisponível`;
                        return (
                            <button
                                key={day.date}
                                type="button"
                                className={`${style.day} ${style.dayCount} ${open ? style.dayAvailable : style.dayOut} ${selected ? style.daySelected : ""}`}
                                disabled={!open}
                                onClick={() => onSelect(day.date)}
                                aria-label={label}
                                aria-pressed={selected}
                                title={label}
                            >
                                <span>{Number(day.date.slice(8, 10))}</span>
                                {open && (
                                    <span className={style.dayFree}>
                                        {day.available}
                                        <span className={style.dayFreeWord}> livre{day.available === 1 ? "" : "s"}</span>
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className={style.legend}>
                <Pill kind="ok" icon={faCheck}>Espaços livres</Pill>
                <Pill kind="off" icon={faMinus}>Indisponível</Pill>
                <Pill kind="info" icon={faCircleCheck}>Escolhida</Pill>
            </div>
        </div>
    );
}
