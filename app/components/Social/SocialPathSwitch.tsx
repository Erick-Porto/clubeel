"use client";

import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarDays, faChampagneGlasses } from "@fortawesome/free-solid-svg-icons";
import style from "../../../styles/social.module.css";
import { areaStyle } from "../UI/ui";

/**
 * Os dois jeitos de começar uma pré-reserva: pelo espaço (vitrine › calendário
 * do espaço) ou pela data (calendário com os livres por dia › espaços do dia).
 * Os dois terminam no mesmo formulário e no mesmo `POST social/bookings`.
 */
export default function SocialPathSwitch({ active }: { active: "espaco" | "data" }) {
    const options = [
        { key: "espaco", label: "Escolher pelo espaço", href: "/espacos-sociais", icon: faChampagneGlasses },
        { key: "data", label: "Escolher pela data", href: "/espacos-sociais/por-data", icon: faCalendarDays },
    ] as const;

    return (
        <nav className={style.pathSwitch} style={areaStyle("social")} aria-label="Como escolher">
            {options.map((option) => (
                <Link
                    key={option.key}
                    href={option.href}
                    className={`${style.pathOption} ${active === option.key ? style.pathOptionActive : ""}`}
                    aria-current={active === option.key ? "page" : undefined}
                >
                    <FontAwesomeIcon icon={option.icon} />
                    <span>{option.label}</span>
                </Link>
            ))}
        </nav>
    );
}
