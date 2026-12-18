import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatCountdown } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { useSession } from "../../providers/SessionProvider";
import { Icon } from "../icons";
import { IconButton } from "../ui/Button";
import { AvatarButton } from "../ui/Avatar";
import { BrandLockup } from "./BrandLockup";
import { GlobalSearch } from "./GlobalSearch";
import { LanguageToggle } from "./LanguageToggle";
import { ThemeToggle } from "./ThemeToggle";

/**
 * TopBar (#5): one of the two glass surfaces of the desktop shell and the only
 * blurred surface on a phone (D1 §5.1, §5.3). It carries the navigation trigger below
 * 1024 px, search, the session countdown for the last five minutes, the theme and
 * language controls and the account control.
 */
export function TopBar({ onOpenNav }: { onOpenNav(): void }): ReactNode {
  const { t, locale } = useLocale();
  const { admin, remainingMs, signOut } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent): void => {
      if (menuRef.current === null) return;
      if (event.target instanceof Node && menuRef.current.contains(event.target)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      <div className="topbar__start">
        <span className="topbar__menu">
          <IconButton
            icon="menu"
            label={t("shell.openNavigation")}
            tone="quiet"
            onClick={onOpenNav}
          />
        </span>
        <span className="topbar__brand">
          <BrandLockup size="sm" />
        </span>
      </div>

      <GlobalSearch />

      <div className="topbar__end">
        {remainingMs > 0 ? (
          <p className="topbar__countdown">
            <Icon name="lock" size={14} />
            <span>
              {t("shell.session.countdown", { time: formatCountdown(locale, remainingMs) })}
            </span>
          </p>
        ) : null}
        <ThemeToggle />
        <LanguageToggle />
        <div className="topbar__account" ref={menuRef}>
          <AvatarButton
            name={admin?.name ?? ""}
            email={admin?.email ?? ""}
            label={t("shell.account")}
            onClick={() => setMenuOpen((open) => !open)}
          />
          {menuOpen ? (
            <div className="menu" role="menu" aria-label={t("shell.account")}>
              <p className="menu__meta">{admin?.email ?? null}</p>
              <button
                type="button"
                role="menuitem"
                className="menu__item"
                onClick={() => {
                  setMenuOpen(false);
                  signOut();
                }}
              >
                <Icon name="lock" size={16} />
                <span>{t("shell.signOut")}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
