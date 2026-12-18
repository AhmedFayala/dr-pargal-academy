import { STUDENT_STATUSES, type AdminStudentSummary } from "@dr-pargal/contracts";
import { useEffect, useState, type ReactNode } from "react";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import {
  GrantAccessDialog,
  studentLabel,
  type StudentRef,
} from "../components/sections/StudentDialogs";
import { ListError, ListPager } from "../components/sections/States";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { SearchField, Select } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime } from "../lib/format";
import { BreakableEmail } from "../components/ui/BreakableEmail";
import { useDebouncedValue } from "../lib/hooks";
import { usePagedList } from "../lib/query";
import { Link, useRouter } from "../lib/router";
import { searchTermFromLocation } from "../lib/search";
import { sectionsApi } from "../lib/sections";
import { studentStatusKey, type StudentStatusValue } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

const PAGE_SIZE = 25;

/**
 * Students: a searchable, status-filtered list read one API page at a time. Search
 * and filter go to the API as `q` and `status`; nothing is filtered in the browser,
 * so page two of a search is the API's page two.
 *
 * The section's one primary action is `entitlement.grant` (منح وصول): the page-header
 * button on desktop and the fixed labelled bar below 768 px, never both (M-1).
 */
export function StudentsSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const { navigate, search: locationSearch } = useRouter();
  const urlQuery = searchTermFromLocation(locationSearch);
  const [search, setSearch] = useState(urlQuery);
  const [status, setStatus] = useState<StudentStatusValue | "">("");
  const [target, setTarget] = useState<StudentRef | null>(null);
  const [granting, setGranting] = useState(false);

  // The global search navigates here with `?q=`; the destination must show that
  // term in its own field and apply it to the list, not merely receive it.
  useEffect(() => {
    setSearch(urlQuery);
  }, [urlQuery]);

  const settled = useDebouncedValue(search, 300).trim();
  const key = `students|${settled}|${status}`;
  const list = usePagedList<AdminStudentSummary>(key, (cursor, signal) =>
    sectionsApi.students(
      api,
      {
        limit: PAGE_SIZE,
        ...(cursor === null ? {} : { cursor }),
        ...(settled.length >= 2 ? { q: settled } : {}),
        ...(status === "" ? {} : { status }),
      },
      signal,
    ),
  );

  const openGrant = (student: StudentRef | null): void => {
    setTarget(student);
    setGranting(true);
  };

  const columns: Column<AdminStudentSummary>[] = [
    {
      key: "student",
      header: t("students.name"),
      titleText: (row) => studentLabel(row),
      render: (row) => (
        <Link className="link" to={`/students/${row.id}`}>
          {studentLabel(row)}
        </Link>
      ),
    },
    {
      key: "activeEntitlements",
      header: t("students.entitlements"),
      numeric: true,
      nowrap: true,
      render: (row) => formatCount(locale, row.activeEntitlements),
    },
    {
      key: "status",
      header: t("common.status"),
      meta: true,
      render: (row) => <StatusLabel statusKey={studentStatusKey(row.status)} />,
    },
    {
      key: "email",
      header: t("students.email"),
      meta: true,
      titleText: (row) => row.email,
      render: (row) => <BreakableEmail value={row.email} />,
    },
    {
      key: "lastOrderAt",
      header: t("students.lastOrder"),
      meta: true,
      nowrap: true,
      render: (row) => (row.lastOrderAt === null ? t("common.none") : formatDateTime(locale, row.lastOrderAt)),
    },
  ];

  return (
    <>
      <PageHeader
        title={t("nav.students")}
        subtitle={t("students.sub")}
        hideActionBelowMobile
        action={{
          label: t("action.grantAccess"),
          icon: "plus",
          onClick: () => openGrant(null),
        }}
      />

      <Card>
        <div className="toolbar">
          <div className="toolbar__grow">
            <SearchField
              label={t("students.search.label")}
              placeholder={t("students.search.placeholder")}
              value={search}
              onChange={setSearch}
              onClear={() => {
                setSearch("");
                if (urlQuery !== "") navigate("/students", { replace: true });
              }}
              clearLabel={t("common.clearSearch")}
            />
            <p className="form__note">{t("students.search.hint")}</p>
          </div>
          <div className="toolbar__field">
            <Select
              label={t("common.status")}
              value={status}
              options={[
                { value: "", label: t("common.all") },
                ...STUDENT_STATUSES.map((value) => ({
                  value,
                  label: t(studentStatusKey(value)),
                })),
              ]}
              onChange={(event) => setStatus(event.target.value as StudentStatusValue | "")}
            />
          </div>
        </div>

        <ListError list={list} />
        <DataTable<AdminStudentSummary>
          caption={t("nav.students")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading && list.items.length === 0}
          empty={<EmptyState icon="students" title={t("students.empty")} />}
          rowActions={(row) => (
            <div className="row-actions">
              <Button
                variant="ghost"
                icon="plus"
                onClick={() => openGrant({ id: row.id, label: studentLabel(row) })}
              >
                {t("students.grant.row")}
              </Button>
            </div>
          )}
        />
        <ListPager list={list} />
      </Card>

      <GrantAccessDialog
        open={granting}
        student={target}
        onClose={() => setGranting(false)}
        onDone={list.reload}
      />
      <FixedActionBar label={t("action.grantAccess")} onClick={() => openGrant(null)} />
    </>
  );
}
