import type { ReactNode } from "react";

/**
 * Inline line icons (D1 §9.1: no bitmap brand assets, SVG icons inline, 1.7 px
 * stroke, currentColor). Directional icons take `mirrored` so they follow the page
 * direction with a transform, not a second glyph.
 */
export type IconName =
  | "overview"
  | "students"
  | "payments"
  | "courses"
  | "plans"
  | "reports"
  | "settings"
  | "more"
  | "menu"
  | "close"
  | "search"
  | "sun"
  | "moon"
  | "monitor"
  | "globe"
  | "chevron-start"
  | "chevron-end"
  | "chevron-down"
  | "chevron-up"
  | "plus"
  | "check"
  | "alert"
  | "info"
  | "clipboard"
  | "lock"
  | "phone"
  | "eye"
  | "eye-off"
  | "retry"
  | "export"
  | "clock"
  | "calendar"
  | "archive"
  | "empty";

const PATHS: Record<IconName, string> = {
  overview: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  students:
    "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M17 10.5a3 3 0 1 0 0-6M21 19v-1a3.5 3.5 0 0 0-2.6-3.4",
  payments: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  courses: "M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zM8 7h8M8 11h6",
  plans: "M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
  reports: "M4 20v-5M9 20V9M14 20v-8M19 20V4",
  settings:
    "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19.4 15A1.7 1.7 0 0 0 21 17.6a2 2 0 1 1-2.8 2.8 1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0A1.7 1.7 0 0 0 8.4 20.4a2 2 0 1 1-2.8-2.8A1.7 1.7 0 0 0 4.4 14.7a2 2 0 1 1 0-4A1.7 1.7 0 0 0 5.6 7.8a2 2 0 1 1 2.8-2.8A1.7 1.7 0 0 0 11.3 3.6a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.4 2 2 0 1 1 2.8 2.8 1.7 1.7 0 0 0 1.2 2.9 2 2 0 1 1 0 4z",
  more: "M6 11v2M12 11v2M18 11v2",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5",
  monitor: "M3 5h18v11H3zM9 20h6M12 16v4",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3.5 9h17M3.5 15h17M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18",
  "chevron-start": "M15 6 9 12l6 6",
  "chevron-end": "M9 6l6 6-6 6",
  "chevron-down": "M6 9l6 6 6-6",
  "chevron-up": "M6 15l6-6 6 6",
  plus: "M12 5v14M5 12h14",
  check: "M4 12l5 5L20 6",
  alert: "M12 9v5M12 17h.01M10.3 4.3 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8h.01",
  clipboard: "M9 4h6a1 1 0 0 1 1 1v2H8V5a1 1 0 0 1 1-1zM8 6H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-3M9 12h6M9 16h4",
  lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
  phone: "M6 3h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  "eye-off":
    "M4 4l16 16M10.6 10.6a2 2 0 0 0 2.8 2.8M6.5 6.7C4 8.3 2 12 2 12s3.5 7 10 7a10 10 0 0 0 4.4-1M17.5 17c1.7-1.6 4.5-5 4.5-5s-3.5-7-10-7c-.6 0-1.2 0-1.8.2",
  retry: "M21 12a9 9 0 1 1-3-6.7M21 4v5h-5",
  export: "M12 3v12M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 8v4l3 2",
  calendar: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
  archive: "M3 6h18v4H3zM5 10v9h14v-9M10 14h4M9 6V4h6v2",
  empty: "M4 7h16v13H4zM4 11h16M9 7V4h6v3",
};

export type IconProps = {
  name: IconName;
  size?: number;
  className?: string;
  /** Points along the text direction: mirrored under RTL by CSS. */
  mirrored?: boolean;
};

export function Icon({ name, size = 20, className, mirrored = false }: IconProps): ReactNode {
  const classes = [className, mirrored ? "icon--mirror" : null].filter(Boolean).join(" ");
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-icon={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={classes === "" ? undefined : classes}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
