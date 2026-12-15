import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { useTheme, type ThemePreference } from "../../providers/ThemeProvider";
import { Icon, type IconName } from "../icons";
import { Tooltip } from "../ui/Feedback";

/**
 * ThemeToggle (#8): one 48 px icon button that cycles light → dark → system. It never
 * branches on the theme itself — it shows the icon of the preference it is about to
 * apply, and its accessible name states the same preference.
 */
const ORDER: ThemePreference[] = ["light", "dark", "system"];

const ICONS: Record<ThemePreference, IconName> = {
  light: "sun",
  dark: "moon",
  system: "monitor",
};

const LABEL_KEYS = {
  light: "shell.theme.light",
  dark: "shell.theme.dark",
  system: "shell.theme.system",
} as const;

export function ThemeToggle(): ReactNode {
  const { t } = useLocale();
  const { preference, setPreference } = useTheme();
  const index = ORDER.indexOf(preference);
  const next = ORDER[(index + 1) % ORDER.length] ?? "system";
  const currentLabel = t(LABEL_KEYS[preference]);

  return (
    <Tooltip text={currentLabel}>
      <button
        type="button"
        className="icon-btn icon-btn--quiet topbar__control"
        aria-label={`${t("shell.theme")} — ${currentLabel}`}
        onClick={() => setPreference(next)}
      >
        <Icon name={ICONS[preference]} size={20} />
      </button>
    </Tooltip>
  );
}
