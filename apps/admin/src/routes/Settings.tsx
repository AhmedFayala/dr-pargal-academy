import type {
  AdminAuditEntry,
  AdminAuditListResponse,
  AdminOwner,
  AdminOwnerSession,
  AdminSettingsResponse,
} from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { DefList, ListError, ListPager, QueryPanel } from "../components/sections/States";
import { Button } from "../components/ui/Button";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { Input } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime } from "../lib/format";
import { BreakableEmail } from "../components/ui/BreakableEmail";
import { useApiQuery, useMutation, usePagedList } from "../lib/query";
import { sectionsApi } from "../lib/sections";
import { auditOutcomeKey, studentStatusKey } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

const PAGE_SIZE = 25;

/**
 * Settings: the owners and their active sessions, the security state the API reports
 * (including the 15-minute idle lock and the 8-hour absolute cap), the sessions
 * themselves, and the audit log. `owner.session.revoke` is the one sensitive action,
 * and it names its target. There is no repeated create action here, so the section
 * has no fixed mobile bar (R-6).
 */
export function SettingsSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [revoking, setRevoking] = useState<AdminOwner | null>(null);

  const query = useApiQuery<AdminSettingsResponse>("settings", (signal) =>
    sectionsApi.settings(api, signal),
  );

  const audit = usePagedList<AdminAuditEntry, AdminAuditListResponse>("audit", (cursor, signal) =>
    sectionsApi.audit(
      api,
      { limit: PAGE_SIZE, ...(cursor === null ? {} : { cursor }) },
      signal,
    ),
  );

  const ownerColumns: Column<AdminOwner>[] = [
    {
      key: "owner",
      header: t("settings.owners.name"),
      titleText: (row) => row.name ?? row.email,
      render: (row) => row.name ?? row.email,
    },
    {
      key: "sessions",
      header: t("settings.owners.sessions"),
      numeric: true,
      render: (row) => formatCount(locale, row.activeSessions),
    },
    {
      key: "email",
      header: t("settings.owners.email"),
      meta: true,
      titleText: (row) => row.email,
      render: (row) => <BreakableEmail value={row.email} />,
    },
    {
      key: "totp",
      header: t("settings.owners.totp"),
      meta: true,
      nowrap: true,
      render: (row) => (row.totpEnrolled ? t("settings.totp.enrolled") : t("settings.totp.pending")),
    },
    {
      key: "lastSession",
      header: t("settings.owners.lastSession"),
      meta: true,
      nowrap: true,
      render: (row) =>
        row.lastSessionAt === null
          ? t("common.none")
          : formatDateTime(locale, row.lastSessionAt),
    },
    {
      key: "status",
      header: t("common.status"),
      meta: true,
      render: (row) => <StatusLabel statusKey={studentStatusKey(row.status)} />,
    },
  ];

  const sessionColumns: Column<AdminOwnerSession>[] = [
    {
      key: "created",
      header: t("settings.sessions.created"),
      nowrap: true,
      render: (row) => formatDateTime(locale, row.createdAt),
    },
    {
      key: "lastUsed",
      header: t("settings.sessions.lastUsed"),
      meta: true,
      nowrap: true,
      render: (row) => formatDateTime(locale, row.lastUsedAt),
    },
    {
      key: "expires",
      header: t("settings.sessions.expires"),
      meta: true,
      nowrap: true,
      render: (row) => formatDateTime(locale, row.absoluteExpiresAt),
    },
    {
      key: "revoked",
      header: t("settings.sessions.revoked"),
      meta: true,
      nowrap: true,
      render: (row) =>
        row.revokedAt === null ? t("common.no") : formatDateTime(locale, row.revokedAt),
    },
    {
      key: "current",
      header: t("settings.sessions.title"),
      meta: true,
      render: (row) => (row.current ? t("settings.sessions.current") : t("common.none")),
    },
  ];

  const auditColumns: Column<AdminAuditEntry>[] = [
    {
      key: "createdAt",
      header: t("common.date"),
      nowrap: true,
      cellClassName: "col--date",
      render: (row) => formatDateTime(locale, row.createdAt),
    },
    {
      key: "action",
      header: t("settings.audit.action"),
      cellClassName: "col--action",
      render: (row) => <span className="mono">{row.action}</span>,
    },
    {
      key: "actor",
      header: t("settings.audit.actor"),
      meta: true,
      cellClassName: "col--actor",
      render: (row) => {
        const value = row.actorEmail ?? row.actorType;
        return (
          <span className="cell--truncate" title={value}>
            {value}
          </span>
        );
      },
    },
    {
      key: "outcome",
      header: t("settings.audit.outcome"),
      meta: true,
      nowrap: true,
      cellClassName: "col--outcome",
      render: (row) => <StatusLabel statusKey={auditOutcomeKey(row.outcome)} />,
    },
    {
      key: "target",
      header: t("settings.audit.target"),
      meta: true,
      cellClassName: "col--target",
      render: (row) => {
        if (row.targetType === null) return t("common.none");
        const value = `${row.targetType} ${row.targetId ?? ""}`.trim();
        return (
          <span className="cell--truncate" title={value}>
            {value}
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader title={t("nav.settings")} subtitle={t("settings.sub")} />

      <QueryPanel query={query}>
        {(data) => (
          <div className="section">
            <Card>
              <Panel title={t("settings.owners.title")}>
                <DataTable<AdminOwner>
                  caption={t("settings.owners.title")}
                  columns={ownerColumns}
                  rows={data.owners}
                  rowKey={(row) => row.id}
                  empty={<EmptyState icon="settings" title={t("common.empty.title")} />}
                  rowActions={(row) => (
                    <div className="row-actions">
                      <Button variant="ghost" icon="lock" onClick={() => setRevoking(row)}>
                        {t("settings.owners.revoke")}
                      </Button>
                    </div>
                  )}
                />
              </Panel>
            </Card>

            <Card>
              <Panel title={t("settings.security.title")}>
                <DefList
                  items={[
                    {
                      label: t("settings.security.idle"),
                      value: t("common.minutes", {
                        minutes: formatCount(locale, data.security.idleMinutes),
                      }),
                    },
                    {
                      label: t("settings.security.absolute"),
                      value: t("common.hours", {
                        hours: formatCount(locale, data.security.absoluteHours),
                      }),
                    },
                    {
                      label: t("settings.security.accessToken"),
                      value: t("common.minutes", {
                        minutes: formatCount(locale, data.security.accessTokenMinutes),
                      }),
                    },
                    {
                      label: t("settings.security.stepUp"),
                      value: t("common.minutes", {
                        minutes: formatCount(locale, data.security.stepUpMinutes),
                      }),
                    },
                    {
                      label: t("settings.security.csrf"),
                      value: <span className="mono">{data.security.csrfHeader}</span>,
                    },
                  ]}
                />
              </Panel>
            </Card>

            <Panel title={t("settings.sessions.title")}>
              <DataTable<AdminOwnerSession>
                caption={t("settings.sessions.title")}
                columns={sessionColumns}
                rows={data.sessions}
                rowKey={(row) => row.id}
                empty={<EmptyState icon="settings" title={t("common.empty.title")} />}
              />
            </Panel>
          </div>
        )}
      </QueryPanel>

      <Card>
        <Panel title={t("settings.audit.title")}>
          <ListError list={audit} />
          <DataTable<AdminAuditEntry>
            caption={t("settings.audit.title")}
            columns={auditColumns}
            rows={audit.items}
            rowKey={(row) => row.id}
            loading={audit.loading && audit.items.length === 0}
            empty={<EmptyState icon="empty" title={t("settings.audit.empty")} />}
            tableClassName="table--audit"
          />
          <ListPager
            list={audit}
            pages={audit.payload === null ? undefined : Math.ceil(audit.payload.total / PAGE_SIZE)}
          />
        </Panel>
      </Card>

      <RevokeSessionsDialog
        owner={revoking}
        onClose={() => setRevoking(null)}
        onDone={query.reload}
      />
    </>
  );
}

/** `owner.session.revoke`: every active session of one owner, with a reason. */
function RevokeSessionsDialog({
  owner,
  onClose,
  onDone,
}: {
  owner: AdminOwner | null;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (owner === null) return;
    if (reason.trim() === "") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const result = await mutation.run(
      () => sectionsApi.revokeOwnerSessions(api, owner.id, { reason: reason.trim() }),
      t("settings.owners.revoke.done", { count: formatCount(locale, owner.activeSessions) }),
    );
    if (result !== null) {
      setReason("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={owner !== null}
      title={t("settings.owners.revoke.title")}
      submitLabel={t("settings.owners.revoke")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      {owner === null ? null : <p className="form__note">{owner.name ?? owner.email}</p>}
      <Input
        label={t("common.reason")}
        placeholder={t("common.reason.placeholder")}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        {...(invalid ? { error: t("auth.error.required") } : {})}
      />
    </ActionDialog>
  );
}
