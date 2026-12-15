import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";

/**
 * Avatar and AvatarButton (#9). The dashboard has exactly two owners, so the avatar
 * is initials — there is no photo upload and no profile surface behind it in this
 * increment. The button keeps the 48 px target.
 */
function initialsFrom(name: string, email: string): string {
  const source = name.trim() === "" ? email : name;
  const parts = source.split(/[\s@._-]+/).filter((part) => part !== "");
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
}

export function Avatar({
  name,
  email,
  size = 32,
}: {
  name: string;
  email: string;
  size?: number;
}): ReactNode {
  return (
    <span
      className="avatar"
      style={{ inlineSize: size, blockSize: size }}
      aria-hidden="true"
    >
      {initialsFrom(name, email)}
    </span>
  );
}

export function AvatarButton({
  name,
  email,
  label,
  onClick,
}: {
  name: string;
  email: string;
  label: string;
  onClick?(): void;
}): ReactNode {
  const { t } = useLocale();
  return (
    <button
      type="button"
      className="avatar-button"
      aria-label={label === "" ? t("shell.account") : label}
      onClick={onClick}
    >
      <Avatar name={name} email={email} size={32} />
    </button>
  );
}
