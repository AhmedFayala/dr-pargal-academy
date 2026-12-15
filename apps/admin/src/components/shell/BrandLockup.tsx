import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";

/**
 * BrandLockup (#4): the arch mark and the short Arabic brand form
 * `د. برجل اكاديمي` (owner ruling 10). Mark-only is the same drawing at a smaller
 * size without the wordmark; it is not a second logo.
 */
export function BrandMark({ size = 28 }: { size?: number }): ReactNode {
  return (
    <svg
      className="brand__mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6 27V14a10 10 0 0 1 20 0v13"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <path
        d="M12 27v-9a4 4 0 0 1 8 0v9"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.55}
      />
    </svg>
  );
}

export function BrandLockup({
  variant = "full",
  size = "md",
}: {
  variant?: "full" | "mark";
  size?: "sm" | "md";
}): ReactNode {
  const { t } = useLocale();
  const classes = ["brand", `brand--${size}`].join(" ");
  return (
    <span className={classes}>
      <BrandMark size={size === "sm" ? 22 : 28} />
      {variant === "full" ? <span className="brand__wordmark">{t("brand.short")}</span> : null}
    </span>
  );
}
