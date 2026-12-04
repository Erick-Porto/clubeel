"use client";

import style from "../../../styles/social.module.css";
import type { SocialLimits } from "../../../services/social-api";

/**
 * Limites do sócio no grupo (`social/limits`). É só aviso: com `remaining = 0`
 * fica em destaque, mas o formulário continua — quem decide é o POST. Usado
 * nos dois caminhos da pré-reserva (pelo espaço e pela data).
 */
export default function SocialLimitsPanel({ limits }: { limits: SocialLimits | null }) {
    if (!limits || (!limits.active && !limits.window)) return null;
    const activeLimitReached = limits.active ? limits.active.remaining <= 0 : false;

    return (
        <div className={style.panel}>
            <h2 className={style.panelTitle}>Seus limites neste grupo</h2>
            {limits.active && (
                <p className={activeLimitReached ? style.limitWarning : style.limitNote}>
                    {activeLimitReached ? (
                        <>
                            Você já tem {limits.active.used} reserva{limits.active.used === 1 ? "" : "s"}{" "}
                            ativa{limits.active.used === 1 ? "" : "s"} neste grupo — o limite é{" "}
                            {limits.active.limit}. Uma nova pré-reserva provavelmente será recusada.
                        </>
                    ) : (
                        <>
                            Você ainda pode ter <strong>{limits.active.remaining}</strong> reserva
                            {limits.active.remaining === 1 ? "" : "s"} ativa
                            {limits.active.remaining === 1 ? "" : "s"} neste grupo (limite de{" "}
                            {limits.active.limit}).
                        </>
                    )}
                </p>
            )}
            {limits.window && (
                <p className={style.limitNote}>
                    No máximo <strong>{limits.window.limit}</strong> reserva
                    {limits.window.limit === 1 ? "" : "s"} a cada {limits.window.days} dias.
                </p>
            )}
        </div>
    );
}
