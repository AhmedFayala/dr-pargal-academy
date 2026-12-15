import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";

/**
 * LanguageToggle (#7): a 48 px text button that names the language it switches to.
 * The direction change is a document property (`<html dir>`), so the mirror is
 * instant and no component re-lays out by hand (D1 §8 "language/direction").
 */
export function LanguageToggle(): ReactNode {
  const { locale, toggleLocale, t } = useLocale();
  const label = locale === "ar" ? t("shell.language.english") : t("shell.language.arabic");

  return (
    <button
      type="button"
      className="lang-toggle topbar__control"
      aria-label={t("shell.language")}
      onClick={toggleLocale}
    >
      <Icon name="globe" size={16} />
      <span className="lang-toggle__text">{label}</span>
    </button>
  );
}
