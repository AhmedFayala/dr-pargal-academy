import type {
  AdminPaymentListResponse,
  AdminPaymentSummary,
  AdminStudentListResponse,
  AdminStudentSummary,
} from "@dr-pargal/contracts";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { formatCount, formatDateTime, formatMoney } from "../../lib/format";
import { useDebouncedValue } from "../../lib/hooks";
import { useApiQuery } from "../../lib/query";
import { useRouter } from "../../lib/router";
import { searchReady, searchTerm, studentsSearchHref } from "../../lib/search";
import { sectionsApi } from "../../lib/sections";
import { useLocale } from "../../providers/LocaleProvider";
import { useSession } from "../../providers/SessionProvider";
import { Icon } from "../icons";

/**
 * The shell search (#6): one field that answers as the operator types, in two
 * groups — students and payments — over the same two list endpoints the sections
 * use. Enter opens the Students list with the same `q` applied, and choosing a row
 * opens its detail. A query shorter than the API's two-character minimum is a hint,
 * never a request, and a query with no match says so instead of showing every row.
 *
 * There is exactly one clear affordance: the input is `type="text"` (a native
 * `type="search"` cancel control would be a second, differently-named clear button),
 * and this component's button carries `common.clearSearch`.
 */
type SearchOption =
  | { kind: "student"; key: string; href: string; primary: string; secondary: string | null }
  | { kind: "payment"; key: string; href: string; primary: string; secondary: string };

const RESULT_LIMIT = 5;

export function GlobalSearch(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const { navigate } = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const term = searchTerm(useDebouncedValue(query, 250));
  const ready = searchReady(term);

  const students = useApiQuery<AdminStudentListResponse>(
    `global-search-students|${ready ? term : ""}`,
    (signal) =>
      ready
        ? sectionsApi.students(api, { q: term, limit: RESULT_LIMIT }, signal)
        : Promise.resolve({ items: [], nextCursor: null }),
  );
  const payments = useApiQuery<AdminPaymentListResponse>(
    `global-search-payments|${ready ? term : ""}`,
    (signal) =>
      ready
        ? sectionsApi.payments(api, { q: term, limit: RESULT_LIMIT }, signal)
        : Promise.resolve({ items: [], nextCursor: null }),
  );

  const options = useMemo<SearchOption[]>(() => {
    if (!ready) return [];
    const studentOptions = (students.data?.items ?? []).map((row: AdminStudentSummary) => ({
      kind: "student" as const,
      key: `student-${row.id}`,
      href: `/students/${row.id}`,
      primary: row.name ?? row.email,
      secondary: row.name === undefined ? null : row.email,
    }));
    const paymentOptions = (payments.data?.items ?? []).map((row: AdminPaymentSummary) => ({
      kind: "payment" as const,
      key: `payment-${row.orderId}`,
      href: `/payments/${row.orderId}`,
      primary: row.studentName ?? row.studentEmail,
      secondary: `${formatMoney(locale, row.amountPiastres)} · ${formatDateTime(locale, row.createdAt)}`,
    }));
    return [...studentOptions, ...paymentOptions];
  }, [ready, students.data, payments.data, locale]);

  const loading = ready && (students.loading || payments.loading);
  const failed = students.error !== null || payments.error !== null;
  const show = open && ready;
  const activeOption = show && active >= 0 ? options[active] : undefined;

  useEffect(() => {
    setActive(-1);
  }, [term]);

  useEffect(() => {
    if (!show) return;
    const onPointerDown = (event: PointerEvent): void => {
      if (boxRef.current === null) return;
      if (event.target instanceof Node && boxRef.current.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [show]);

  const choose = (option: SearchOption): void => {
    setOpen(false);
    navigate(option.href);
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (activeOption !== undefined) {
      choose(activeOption);
      return;
    }
    if (!ready) return;
    setOpen(false);
    navigate(studentsSearchHref(term));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!ready || options.length === 0) return;
      setOpen(true);
      setActive((current) => {
        if (current < 0) return event.key === "ArrowDown" ? 0 : options.length - 1;
        const next = event.key === "ArrowDown" ? current + 1 : current - 1;
        if (next < 0) return options.length - 1;
        if (next >= options.length) return 0;
        return next;
      });
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === "Tab") setOpen(false);
  };

  return (
    <form className="topsearch" role="search" onSubmit={submit}>
      <div className="search" ref={boxRef}>
        <span className="search__icon" aria-hidden="true">
          <Icon name="search" size={16} />
        </span>
        <input
          ref={inputRef}
          className="search__input"
          type="text"
          role="searchbox"
          aria-label={t("shell.search")}
          placeholder={t("shell.searchPlaceholder")}
          value={query}
          autoComplete="off"
          aria-expanded={show}
          aria-controls={show ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            activeOption === undefined ? undefined : `${listId}-${activeOption.key}`
          }
          aria-describedby={`${listId}-status`}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {query === "" ? null : (
          <button
            type="button"
            className="search__clear"
            aria-label={t("common.clearSearch")}
            onClick={() => {
              setQuery("");
              setOpen(false);
              inputRef.current?.focus();
            }}
          >
            <Icon name="close" size={14} />
          </button>
        )}
        {loading ? <span className="search__spinner" aria-hidden="true" /> : null}
      </div>

      {show ? (
        <div className="topsearch__popover">
          {options.length > 0 ? (
            <ul className="topsearch__list" id={listId} role="listbox" aria-label={t("search.results")}>
              {(["student", "payment"] as const).map((kind) => {
                const group = options.filter((option) => option.kind === kind);
                if (group.length === 0) return null;
                return (
                  <li key={kind} role="presentation" className="topsearch__group">
                    <p className="topsearch__group-title">
                      {kind === "student" ? t("search.group.students") : t("search.group.payments")}
                    </p>
                    <ul role="none">
                      {group.map((option) => {
                        const index = options.indexOf(option);
                        return (
                          <li
                            key={option.key}
                            id={`${listId}-${option.key}`}
                            role="option"
                            aria-selected={index === active}
                            className={[
                              "topsearch__option",
                              index === active ? "topsearch__option--active" : null,
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            onMouseDown={(event) => {
                              event.preventDefault();
                              choose(option);
                            }}
                            onMouseEnter={() => setActive(index)}
                          >
                            <span className="topsearch__option-icon" aria-hidden="true">
                              <Icon
                                name={option.kind === "student" ? "students" : "payments"}
                                size={16}
                              />
                            </span>
                            <span className="topsearch__option-body">
                              <span className="topsearch__option-primary">{option.primary}</span>
                              {option.secondary === null ? null : (
                                <span className="topsearch__option-secondary">{option.secondary}</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          ) : loading ? (
            <p className="topsearch__empty">{t("search.searching")}</p>
          ) : failed ? (
            <p className="topsearch__empty">{t("error.INTERNAL_ERROR")}</p>
          ) : (
            <p className="topsearch__empty">{t("search.noResults", { query: term })}</p>
          )}
          {options.length > 0 ? (
            <p className="topsearch__meta">
              {t("search.count", { count: formatCount(locale, options.length) })} ·{" "}
              {t("search.openAll")}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="sr-only" id={`${listId}-status`} role="status" aria-live="polite">
        {!ready
          ? t("search.minChars")
          : loading
            ? t("search.searching")
            : failed
              ? t("error.INTERNAL_ERROR")
              : options.length === 0
                ? t("search.noResults", { query: term })
                : `${t("search.count", { count: formatCount(locale, options.length) })}. ${t("search.openAll")}`}
      </p>
    </form>
  );
}
