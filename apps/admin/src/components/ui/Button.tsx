import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "../icons";

/**
 * Button (inventory #11) and IconButton (#12). One implementation, variants are
 * props. 48 px high, 14 radius, 16 px icon; loading keeps the width by overlaying a
 * spinner on the unchanged label (D1 §7.1, §7.2).
 */
export type ButtonVariant = "primary" | "secondary" | "ghost";

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
  variant?: ButtonVariant;
  block?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconEnd?: IconName;
  className?: string;
  children: ReactNode;
};

export function Button({
  variant = "primary",
  block = false,
  loading = false,
  icon,
  iconEnd,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps): ReactNode {
  const classes = [
    "btn",
    `btn--${variant}`,
    block ? "btn--block" : null,
    loading ? "btn--loading" : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...rest}
      type={type}
      className={classes}
      disabled={disabled === true || loading}
      aria-busy={loading ? true : undefined}
    >
      {icon === undefined ? null : <Icon name={icon} size={16} />}
      <span className="btn__label">{children}</span>
      {iconEnd === undefined ? null : <Icon name={iconEnd} size={16} mirrored />}
      {loading ? <span className="btn__spinner" aria-hidden="true" /> : null}
    </button>
  );
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
  icon: IconName;
  label: string;
  tone?: "default" | "quiet";
  className?: string;
};

export function IconButton({
  icon,
  label,
  tone = "default",
  className,
  type = "button",
  ...rest
}: IconButtonProps): ReactNode {
  const classes = ["icon-btn", `icon-btn--${tone}`, className].filter(Boolean).join(" ");
  return (
    <button {...rest} type={type} className={classes} aria-label={label}>
      <Icon name={icon} size={20} />
    </button>
  );
}
