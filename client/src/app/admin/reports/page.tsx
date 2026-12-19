"use client";

import { useMemo, useState } from "react";
import { BarChart3, Download, MessageSquare, Send } from "lucide-react";
import {
  DemoTag,
  MiniBarChart,
  PageHeader,
  ProgressBar,
  StatCard,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { demoActivitySeries, demoMessages, demoReportSeries } from "@/lib/demo-data";

export default function AdminReportsPage() {
  const [range, setRange] = useState("7d");
  const [reportType, setReportType] = useState("delivery");
  const [notice, setNotice] = useState("");

  const chartData = useMemo(
    () => (range === "7d" ? demoActivitySeries : demoReportSeries),
    [range]
  );

  const totalSent = chartData.reduce((sum, point) => sum + point.sent, 0);
  const totalDelivered = chartData.reduce((sum, point) => sum + (point.delivered ?? 0), 0);
  const deliveryRate = totalSent === 0 ? 0 : Math.round((totalDelivered / totalSent) * 100);
  const failed = demoMessages.filter((message) => message.status === "failed").length;

  const breakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const message of demoMessages) {
      counts.set(message.status, (counts.get(message.status) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, []);

  return (
    <>
      <PageHeader
        description="SMS delivery and usage reporting preview with filters and charts. All values are design fixtures; no report data is queried from MongoDB."
        eyebrow="Reports"
        actions={<DemoTag />}
        title="Reports & Analytics"
      />

      {notice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="status">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-700" htmlFor="report-type">Report type</label>
          <select
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            id="report-type"
            onChange={(event) => setReportType(event.target.value)}
            value={reportType}
          >
            <option value="delivery">Delivery report</option>
            <option value="usage">Usage report</option>
            <option value="sms">SMS report</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-700" htmlFor="report-range">Date range</label>
          <select
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            id="report-range"
            onChange={(event) => setRange(event.target.value)}
            value={range}
          >
            <option value="7d">Last 7 days (sample)</option>
            <option value="30d">Last 4 weeks (sample)</option>
          </select>
          <Button
            className="h-9 px-3 text-[11px]"
            onClick={() =>
              setNotice("UI preview only — report export is not implemented and no file was generated.")
            }
            type="button"
            variant="outline"
          >
            <Download aria-hidden="true" /> Export preview
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="Sample totals for selected range" icon={Send} label="Submitted" value={totalSent} />
        <StatCard hint={`${deliveryRate}% of sample submissions`} icon={BarChart3} label="Delivered" tone="mint" value={totalDelivered} />
        <StatCard hint="Ratio in sample data" icon={BarChart3} label="Delivery rate" tone="violet" value={`${deliveryRate}%`} />
        <StatCard hint="Sample failed status count" icon={MessageSquare} label="Failed messages" tone="amber" value={failed} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-semibold text-slate-900">
              {reportType === "usage" ? "Usage trend" : reportType === "sms" ? "SMS volume report" : "Delivery report"} — sample
            </CardTitle>
            <CardDescription className="text-[10px] leading-4">
              Submitted vs delivered counts for {range === "7d" ? "the last 7 days" : "the last 4 weeks"}.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <MiniBarChart ariaLabel="Sample admin reports chart" data={chartData} />
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-semibold text-slate-900">Delivery status breakdown</CardTitle>
              <CardDescription className="text-[10px] leading-4">Sample status counts across preview messages.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 p-4 pt-2">
              {breakdown.map(([status, count]) => (
                <ProgressBar
                  key={status}
                  label={`${status} (${count})`}
                  tone={status === "delivered" ? "mint" : status === "failed" ? "amber" : "blue"}
                  value={(count / demoMessages.length) * 100}
                />
              ))}
            </CardContent>
          </Card>
          <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-semibold text-slate-900">Report notes</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-2 text-[11px] leading-6 text-slate-500">
              Report exports, persisted usage records and provider-backed delivery
              data are planned for later phases. Values here are clearly labelled
              sample fixtures.
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
