import type { ReactNode } from "react";
import { formatCount } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { EyebrowRule } from "./EyebrowRule";

/**
 * SignInCard (D1 §12.2, R-4): one centered card, 480 px maximum, `glass-panel`, 28
 * radius. Composition and order are fixed: eyebrow with the bronze rule, title,
 * subline, stepper, fields, phone note, primary action, session footnote, legal
 * footer. There is no owner name, no sample address, no masked phone and no
 * remember-device control.
 *
 * The privacy link of §12.2 waits for its legal route: the dashboard prints the legal
 * brand and the copyright, and does not invent a URL (D1 §11.2).
 */
export function SignInCard({
  step,
  notice,
  children,
}: {
  step: 1 | 2;
  notice?: ReactNode;
  children: ReactNode;
}): ReactNode {
  const { t, locale } = useLocale();
  const year = formatCount(locale, new Date().getFullYear(), { useGrouping: false });
  const brand = t("app.name");

  const steps: { id: 1 | 2; label: string }[] = [
    { id: 1, label: t("auth.step.account") },
    { id: 2, label: t("auth.step.confirm") },
  ];

  return (
    <section className="signin-card" aria-labelledby="signin-title">
      <EyebrowRule>{t("auth.eyebrow")}</EyebrowRule>
      <h1 className="signin-card__title" id="signin-title">
        {t("auth.title")}
      </h1>
      <p className="signin-card__sub">{t("auth.sub")}</p>

      <ol className="stepper">
        {steps.map((item) => (
          <li
            key={item.id}
            className={[
              "stepper__step",
              item.id === step ? "stepper__step--current" : null,
              item.id < step ? "stepper__step--done" : null,
            ]
              .filter(Boolean)
              .join(" ")}
            aria-current={item.id === step ? "step" : undefined}
          >
            <span className="stepper__dot" aria-hidden="true">
              {item.id < step ? <SignInStepCheck /> : formatCount(locale, item.id)}
            </span>
            <span className="stepper__label">{item.label}</span>
          </li>
        ))}
      </ol>

      {notice === undefined ? null : <div className="signin-card__notice">{notice}</div>}

      {children}

      <p className="signin-card__footnote">{t("auth.session.footnote")}</p>
      <p className="signin-card__legal">{t("auth.legal", { year, brand })}</p>
    </section>
  );
}

function SignInStepCheck(): ReactNode {
  return (
    <svg aria-hidden="true" focusable="false" width={12} height={12} viewBox="0 0 24 24">
      <path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" strokeWidth={2.6} />
    </svg>
  );
}
