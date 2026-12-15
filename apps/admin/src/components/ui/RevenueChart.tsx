import type { AdminRevenueWeek } from "@dr-pargal/contracts";
import type { ReactNode } from "react";
import { formatDay, formatMoney } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { EmptyState, Skeleton } from "./Feedback";

/**
 * Chart (#16): one SVG, two series, no chart library.
 *
 * R-2: time runs left to right in both page directions, so the *plot* is `dir="ltr"`
 * while the panel, legend, currency and dates stay in the page direction. The
 * previous period is dashed `chart-2`. There is no draw-in animation (§8). A text
 * alternative and a data-table fallback are part of the component, not an option.
 */
const WIDTH = 640;
const HEIGHT = 220;
const PAD = 16;

export function RevenueChart({
  weeks,
  loading = false,
}: {
  weeks: AdminRevenueWeek[];
  loading?: boolean;
}): ReactNode {
  const { t, locale } = useLocale();

  if (loading) return <Skeleton variant="card" label={t("common.loading")} />;
  if (weeks.length === 0) return <EmptyState icon="reports" title={t("chart.empty")} />;

  const max = Math.max(
    1,
    ...weeks.map((week) => Math.max(week.currentPiastres, week.previousPiastres)),
  );
  const innerWidth = WIDTH - PAD * 2;
  const innerHeight = HEIGHT - PAD * 2;
  const lastIndex = weeks.length - 1;

  const x = (index: number): number =>
    PAD + (lastIndex === 0 ? innerWidth / 2 : (index / lastIndex) * innerWidth);
  const y = (value: number): number => PAD + innerHeight - (value / max) * innerHeight;

  const line = (pick: (week: AdminRevenueWeek) => number): string =>
    weeks
      .map((week, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(pick(week)).toFixed(1)}`)
      .join(" ");

  const currentLine = line((week) => week.currentPiastres);
  const previousLine = line((week) => week.previousPiastres);
  const baseline = PAD + innerHeight;
  const area = `${currentLine} L${x(lastIndex).toFixed(1)} ${baseline.toFixed(1)} L${x(0).toFixed(1)} ${baseline.toFixed(1)} Z`;

  const first = weeks[0];
  const last = weeks[lastIndex];

  return (
    <div className="chart">
      <ul className="chart__legend">
        <li className="chart__legend-item">
          <span className="chart__swatch chart__swatch--current" aria-hidden="true" />
          {t("chart.series.current")}
        </li>
        <li className="chart__legend-item">
          <span className="chart__swatch chart__swatch--previous" aria-hidden="true" />
          {t("chart.series.previous")}
        </li>
      </ul>

      <div className="chart__plot" dir="ltr">
        <svg
          className="chart__svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={t("chart.alt")}
          preserveAspectRatio="none"
        >
          <title>{t("chart.title")}</title>
          {[0, 0.5, 1].map((step) => (
            <line
              key={step}
              className="chart__grid"
              x1={PAD}
              x2={WIDTH - PAD}
              y1={PAD + innerHeight * step}
              y2={PAD + innerHeight * step}
            />
          ))}
          <path className="chart__area" d={area} />
          <path className="chart__line chart__line--previous" d={previousLine} />
          <path className="chart__line chart__line--current" d={currentLine} />
        </svg>
      </div>

      <div className="chart__axis">
        <span>{first === undefined ? null : formatDay(locale, first.weekStart)}</span>
        <span>{last === undefined ? null : formatDay(locale, last.weekStart)}</span>
      </div>

      <details className="chart__data">
        <summary className="chart__summary">{t("chart.table.toggle")}</summary>
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">{t("chart.caption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("chart.column.week")}</th>
                <th scope="col" className="table__cell--numeric">
                  {t("chart.series.current")}
                </th>
                <th scope="col" className="table__cell--numeric">
                  {t("chart.series.previous")}
                </th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.weekStart}>
                  <th scope="row">{formatDay(locale, week.weekStart)}</th>
                  <td className="table__cell--numeric">{formatMoney(locale, week.currentPiastres)}</td>
                  <td className="table__cell--numeric">{formatMoney(locale, week.previousPiastres)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
