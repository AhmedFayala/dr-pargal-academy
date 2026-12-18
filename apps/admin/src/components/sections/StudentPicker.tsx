import type { AdminStudentListResponse, AdminStudentSummary } from "@dr-pargal/contracts";
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { useDebouncedValue } from "../../lib/hooks";
import { useApiQuery } from "../../lib/query";
import { sectionsApi } from "../../lib/sections";
import { useLocale } from "../../providers/LocaleProvider";
import { useSession } from "../../providers/SessionProvider";
import { Icon } from "../icons";
import { BreakableEmail } from "../ui/BreakableEmail";
import { Button } from "../ui/Button";

/**
 * A student is chosen by name or email; the identifier is resolved internally and
 * never typed by the operator. Searches the same `/v1/admin/students?q=` endpoint the
 * Students section uses (two characters minimum, ten results). Selecting an option
 * hands back `{ id, label, email }`; the dialogs send only `id` to the API.
 */
export type PickedStudent = { id: string; label: string; email: string };

export function StudentPicker({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: PickedStudent | null;
  onChange(next: PickedStudent | null): void;
  error?: string;
}): ReactNode {
  const { t } = useLocale();
  const { api } = useSession();
  const inputId = useId();
  const listId = `${inputId}-list`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const debounced = useDebouncedValue(query, 300).trim();
  const ready = debounced.length >= 2;
  const results = useApiQuery<AdminStudentListResponse>(
    `student-picker|${ready ? debounced : ""}`,
    (signal) =>
      ready
        ? sectionsApi.students(api, { q: debounced, limit: 10 }, signal)
        : Promise.resolve({ items: [], nextCursor: null }),
  );
  const items = ready && results.data !== null ? results.data.items : [];

  useEffect(() => {
    setActive(0);
  }, [debounced]);

  const choose = (student: AdminStudentSummary): void => {
    onChange({ id: student.id, label: student.name ?? student.email, email: student.email });
    setQuery("");
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((current) => Math.min(current + 1, Math.max(items.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter" && open && items[active] !== undefined) {
      event.preventDefault();
      choose(items[active]!);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  if (value !== null) {
    return (
      <div className="field">
        <span className="field__label">{label}</span>
        <div className="picker__selected">
          <span className="picker__identity">
            <span className="picker__name">{value.label}</span>
            <span className="picker__email">
              <BreakableEmail value={value.email} />
            </span>
          </span>
          <Button variant="secondary" onClick={() => onChange(null)}>
            {t("students.picker.change")}
          </Button>
        </div>
        {error === undefined ? null : (
          <p className="field__error">
            <Icon name="alert" size={12} />
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="field">
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="field__control field__control--with-icon">
        <span className="field__icon" aria-hidden="true">
          <Icon name="search" size={16} />
        </span>
        <input
          id={inputId}
          className="input"
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open && ready}
          aria-controls={open && ready ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            open && ready && items[active] !== undefined ? `${listId}-${active}` : undefined
          }
          placeholder={t("students.picker.placeholder")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </div>
      {ready ? null : <p className="field__hint">{t("students.picker.hint")}</p>}
      {open && ready ? (
        <ul className="picker__list" id={listId} role="listbox" aria-label={t("students.picker.results")}>
          {items.map((student, index) => {
            const name = student.name ?? student.email;
            return (
              <li
                key={student.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={
                  index === active ? "picker__option picker__option--active" : "picker__option"
                }
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(student);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span className="picker__name">{name}</span>
                {student.name === undefined ? null : (
                  <span className="picker__email">
                    <BreakableEmail value={student.email} />
                  </span>
                )}
              </li>
            );
          })}
          {!results.loading && items.length === 0 ? (
            <li className="picker__empty" role="presentation">
              {t("students.picker.empty")}
            </li>
          ) : null}
          {results.loading ? (
            <li className="picker__empty" role="presentation">
              {t("common.loading")}
            </li>
          ) : null}
        </ul>
      ) : null}
      {error === undefined ? null : (
        <p className="field__error">
          <Icon name="alert" size={12} />
          {error}
        </p>
      )}
    </div>
  );
}
