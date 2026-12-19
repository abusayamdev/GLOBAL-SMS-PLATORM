import Link from "next/link";
import { BarChart3, Bell, FileText, ShieldCheck } from "lucide-react";
import {
  DemoTag,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import {
  DEMO_NOTICE,
  demoNotifications,
  demoReports,
} from "@/lib/demo-data";

export default function UserOverviewPage() {
  return (
    <>
      <PageHeader
        description="Your account overview and available report activity. As a user you can view the dashboard and authorized reports; SMS sending and operational management are not available to this role."
        eyebrow="User Dashboard"
        actions={<DemoTag />}
        title="Welcome to your workspace."
      />

      <section aria-labelledby="user-summary-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2 id="user-summary-title">Account summary</h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">{DEMO_NOTICE}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-slate-600 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-blue-700">Role: user</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#e8eef7] bg-[#f9fbfe] p-4">
          <span className="auth-page__assurance-icon" aria-hidden="true">
            <ShieldCheck size={18} />
          </span>
          <span className="grid gap-1 text-[12px]">
            <strong className="text-[13px] text-navy">Role-aware access is active</strong>
            <span className="text-muted-foreground">
              Your account can view the User Dashboard and authorized reports.
              Contact, SMS, Sender ID and administrative tools are intentionally
              not shown or granted to the user role.
            </span>
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          hint="Sample report fixtures available in this preview"
          icon={FileText}
          label="Report listings"
          value={demoReports.length}
        />
        <StatCard
          hint="Delivery, usage, quality and audience previews"
          icon={BarChart3}
          label="Report categories"
          tone="mint"
          value={new Set(demoReports.map((report) => report.type)).size}
        />
        <StatCard
          hint="Design preview only"
          icon={ShieldCheck}
          label="Account role"
          tone="violet"
          value="User"
        />
        <StatCard
          hint="Sample notifications shown below"
          icon={Bell}
          label="Notifications"
          tone="amber"
          value={demoNotifications.length}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section aria-labelledby="user-reports-overview" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 id="user-reports-overview">Available reports</h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">A preview of report listings you can open.</p>
            </div>
            <Link className="text-[10px] font-semibold text-blue-600 hover:underline" href="/user/reports">
              View all reports
            </Link>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-[11px] [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle [&_td]:text-slate-600 [&_th]:border-t [&_th]:border-b [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[10px] [&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-slate-500 [&_th]:uppercase [&_tbody_tr:hover]:bg-slate-50/70 [&_tbody_tr:last-child_td]:border-b-0">
              <caption className="sr-only">Sample available reports</caption>
              <thead>
                <tr>
                  <th scope="col">Report</th>
                  <th scope="col">Type</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {demoReports.slice(0, 4).map((report) => (
                  <tr key={report.id}>
                    <td>
                      <span className="font-semibold text-slate-800">{report.title}</span>
                      <span className="mt-0.5 block text-[10px] text-slate-400">{report.description}</span>
                    </td>
                    <td>{report.type}</td>
                    <td>{report.updatedAt}</td>
                    <td><StatusBadge status={report.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid gap-4">
          <section aria-labelledby="user-recent-activity" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <h2 id="user-recent-activity">Recent report activity</h2>
            </div>
            <ul className="m-0 grid list-none gap-0 p-0">
              {demoReports.slice(0, 3).map((report) => (
                <li className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0" key={report.id}>
                  <span className="grid min-w-0 gap-1">
                    <strong>{report.title}</strong>
                    <span>{report.type} · {report.dateRange}</span>
                  </span>
                  <span className="shrink-0 text-[9px] whitespace-nowrap text-slate-400">{report.updatedAt}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="user-notifications" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <h2 id="user-notifications">Notifications</h2>
            </div>
            <ul className="m-0 grid list-none gap-0 p-0">
              {demoNotifications.map((item) => (
                <li className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0" key={item.id}>
                  <span className="grid min-w-0 gap-1">
                    <strong>{item.title}</strong>
                    <span>{item.body}</span>
                  </span>
                  <span className="shrink-0 text-[9px] whitespace-nowrap text-slate-400">{item.time}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
