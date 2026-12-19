"use client";

import { useMemo, useState } from "react";
import { BarChart3, Download, FileText, Send } from "lucide-react";
import {
  DemoTag,
  MiniBarChart,
  PageHeader,
  ProgressBar,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  demoActivitySeries,
  demoPlatformSeries,
  demoReports,
} from "@/lib/demo-data";

export default function SuperAdminReportsPage() {
  const [range, setRange] = useState("6m");
  const [notice, setNotice] = useState("");

  const chartData = useMemo(
    () => (range === "6m" ? demoPlatformSeries : demoActivitySeries),
    [range]
  );
  const totalSent = chartData.reduce((sum, point) => sum + point.sent, 0);
  const totalDelivered = chartData.reduce((sum, point) => sum + (point.delivered ?? 0), 0);
  const deliveryRate = totalSent === 0 ? 0 : Math.round((totalDelivered / totalSent) * 100);

  return (
    <>
      <PageHeader
        description="Platform-level report previews and analytics snapshots. All charts and listings use design fixtures; no live platform reporting API exists yet."
        eyebrow="Platform Reports"
        actions={<DemoTag />}
        title="Platform Reports"
      />

      {notice && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-700" htmlFor="platform-report-range">
            Reporting period
          </label>
          <select
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            id="platform-report-range"
            onChange={(event) => setRange(event.target.value)}
            value={range}
          >
            <option value="6m">Last 6 months (sample)</option>
            <option value="7d">Last 7 days (sample)</option>
          </select>
        </div>
        <Button
          className="h-9 px-3 text-[11px]"
          onClick={() =>
            setNotice("UI preview only — platform report export is not implemented and no file was generated.")
          }
          type="button"
          variant="outline"
        >
          <Download aria-hidden="true" /> Export preview
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="Sample platform totals" icon={Send} label="Submitted" value={totalSent} />
        <StatCard hint={`${deliveryRate}% of sample submissions`} icon={BarChart3} label="Delivered" tone="mint" value={totalDelivered} />
        <StatCard hint="Sample delivery ratio" icon={BarChart3} label="Delivery rate" tone="violet" value={`${deliveryRate}%`} />
        <StatCard hint="Sample archived report snapshots" icon={FileText} label="Report snapshots" tone="amber" value={demoReports.length} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="platform-report-chart-title">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 id="platform-report-chart-title" className="text-sm font-semibold tracking-tight text-slate-900">
                Platform messaging analytics
              </h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">
                Sample submitted vs delivered platform volume for the selected period.
              </p>
            </div>
          </div>
          <MiniBarChart ariaLabel="Sample platform reports chart" data={chartData} />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="platform-report-list-title">
          <div className="mb-3 flex items-start justify-between gap-2.5">
            <h2 id="platform-report-list-title" className="text-sm font-semibold tracking-tight text-slate-900">
              Report snapshots
            </h2>
            <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4">
              <FileText />
            </span>
          </div>
          <ul className="m-0 grid list-none gap-0 p-0">
            {demoReports.map((report) => (
              <li
                className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0"
                key={report.id}
              >
                <span className="grid min-w-0 gap-1">
                  <strong className="font-semibold text-slate-800">{report.title}</strong>
                  <span className="text-[10px] text-slate-500">{report.type} · {report.updatedAt}</span>
                </span>
                <StatusBadge status={report.status} />
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <ProgressBar label="Sample delivery health" tone="mint" value={deliveryRate} />
          </div>
        </section>
      </div>
    </>
  );
}
