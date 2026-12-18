import type { AdminUpcomingLesson } from "@dr-pargal/contracts";
import type { ReactNode } from "react";
import { formatCount } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";
import { Skeleton } from "./Feedback";

/**
 * ScheduleList (#17): the upcoming-lecture list. It is in the inventory from D1 §7
 * but the overview no longer renders it (R-3); Courses & lectures does. Rows are
 * times and titles only — no thumbnail, no card.
 */
export function ScheduleList({
  items,
  loading = false,
}: {
  items: AdminUpcomingLesson[];
  loading?: boolean;
}): ReactNode {
  const { t, locale } = useLocale();

  if (loading) return <Skeleton variant="text" lines={4} label={t("common.loading")} />;
  if (items.length === 0) {
    return (
      <p className="schedule__empty">
        <Icon name="clock" size={16} />
        <span>{t("schedule.empty")}</span>
      </p>
    );
  }

  return (
    <ul className="schedule">
      {items.map((item) => {
        const title = locale === "ar" ? item.titleAr : item.titleEn;
        return (
          <li className="schedule__row" key={item.lessonId}>
            <span className="schedule__icon" aria-hidden="true">
              <Icon name="clock" size={16} />
            </span>
            <span className="schedule__title" title={title}>
              {title}
            </span>
            <span className="schedule__meta">
              {t("schedule.duration", {
                minutes: formatCount(locale, Math.round(item.durationSeconds / 60)),
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
