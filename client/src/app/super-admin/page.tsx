import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  BarChart3,
  FileText,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";
import {
  DemoTag,
  MiniBarChart,
  PageHeader,
  ProgressBar,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import {
  demoAuditLogs,
  demoPlatformSeries,
  demoReports,
  demoUserSummary,
  demoUsers,
} from "@/lib/demo-data";

export default function SuperAdminOverviewPage() {
  const summary = demoUserSummary("super_admin");
  const inactive = summary.total - summary.active;
  const admins = demoUsers.filter((user) => user.role === "admin");
  const platformActiveRate = Math.round((summary.active / summary.total) * 100);

  return (
    <>
      <PageHeader
        description="Platform-level overview of accounts, roles, administrative activity and platform usage. Every figure on this page is clearly labelled sample UI data until the corresponding backend APIs exist."
        eyebrow="Super Admin Dashboard"
        actions={
          <>
            <DemoTag />
            <Link
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11px] font-semibold leading-none text-white transition-colors hover:bg-blue-700 [&_svg]:size-4"
              href="/super-admin/users"
            >
              <Users aria-hidden="true" />
              User management
            </Link>
          </>
        }
        title="Platform overview"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="Sample accounts in the preview" icon={Users} label="Total users" value={summary.total} />
        <StatCard hint={`${platformActiveRate}% active in sample data`} icon={UserCheck} label="Active users" tone="mint" value={summary.active} />
        <StatCard hint={`${inactive} inactive in sample data`} icon={UserCog} label="Admin accounts" tone="violet" value={summary.admins} />
        <StatCard hint="Sample platform SMS volume (latest month)" icon={MessageSquare} label="SMS platform activity" tone="amber" value={demoPlatformSeries.at(-1)?.sent ?? 0} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="super-platform-chart-title"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 id="super-platform-chart-title" className="text-sm font-semibold tracking-tight text-slate-900">
                Platform analytics
              </h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">
                Sample monthly SMS platform activity across the platform.
              </p>
            </div>
            <Link className="text-[10px] font-semibold text-blue-600 hover:underline" href="/super-admin/reports">
              Platform reports
            </Link>
          </div>
          <MiniBarChart ariaLabel="Sample platform activity chart" data={demoPlatformSeries} />
        </section>

        <div className="grid gap-4">
          <section aria-labelledby="super-status-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3.5 flex items-start justify-between gap-2.5">
              <div>
                <h2 id="super-status-title" className="text-sm font-semibold tracking-tight text-slate-900">
                  Account status overview
                </h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500">Sample account health summary.</p>
              </div>
              <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 [&_svg]:size-4">
                <ShieldCheck />
              </span>
            </div>
            <div className="grid gap-3">
              <ProgressBar label={`Active accounts (${summary.active})`} tone="mint" value={(summary.active / summary.total) * 100} />
              <ProgressBar label={`Inactive accounts (${inactive})`} tone="amber" value={(inactive / summary.total) * 100} />
              <ProgressBar label={`Standard user accounts (${summary.users})`} value={(summary.users / summary.total) * 100} />
              <ProgressBar label={`Admin accounts (${summary.admins})`} tone="mint" value={(summary.admins / summary.total) * 100} />
            </div>
          </section>

          <section aria-labelledby="super-quick-links-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 id="super-quick-links-title" className="mb-3 text-sm font-semibold tracking-tight text-slate-900">
              Administration shortcuts
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 [&_svg]:size-4" href="/super-admin/users">
                <Users aria-hidden="true" /> Users
              </Link>
              <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 [&_svg]:size-4" href="/super-admin/admins">
                <UserCog aria-hidden="true" /> Admins
              </Link>
              <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 [&_svg]:size-4" href="/super-admin/roles">
                <ShieldCheck aria-hidden="true" /> Roles
              </Link>
              <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 [&_svg]:size-4" href="/super-admin/sender-ids">
                <BadgeCheck aria-hidden="true" /> Sender IDs
              </Link>
              <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 [&_svg]:size-4" href="/super-admin/audit-logs">
                <Activity aria-hidden="true" /> Audit logs
              </Link>
            </div>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="super-recent-activity-title"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-2.5 p-4 pb-2.5">
            <div>
              <h2 id="super-recent-activity-title" className="text-sm font-semibold tracking-tight text-slate-900">
                Recent administrative activity
              </h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">
                Sample audit entries. Live audit writing is a planned backend workflow.
              </p>
            </div>
            <Link className="text-[10px] font-semibold text-blue-600 hover:underline" href="/super-admin/audit-logs">
              Audit logs
            </Link>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-[11px] [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3 [&_td]:text-slate-600 [&_th]:border-y [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[10px] [&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-slate-500 [&_th]:uppercase">
              <caption className="sr-only">Sample recent administrative activity</caption>
              <thead>
                <tr>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Target</th>
                  <th scope="col">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {demoAuditLogs.slice(0, 5).map((event) => (
                  <tr key={event.id}>
                    <td>
                      <span className="font-semibold text-slate-800">{event.actor}</span>
                      <span className="mt-0.5 block text-[10px] text-slate-500">{event.actorRole}</span>
                    </td>
                    <td>{event.action}</td>
                    <td>{event.target}</td>
                    <td>{event.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid gap-4">
          <section aria-labelledby="super-admin-list-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-start justify-between gap-2.5">
              <h2 id="super-admin-list-title" className="text-sm font-semibold tracking-tight text-slate-900">
                Admin accounts
              </h2>
              <Link className="text-[10px] font-semibold text-blue-600 hover:underline" href="/super-admin/admins">
                Manage
              </Link>
            </div>
            <ul className="m-0 grid list-none gap-0 p-0">
              {admins.map((admin) => (
                <li
                  className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0"
                  key={admin.id}
                >
                  <span className="grid min-w-0 gap-1">
                    <strong className="font-semibold text-slate-800">{admin.name}</strong>
                    <span className="text-[10px] text-slate-500">{admin.email}</span>
                  </span>
                  <StatusBadge status={admin.status} />
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="super-reports-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-start justify-between gap-2.5">
              <h2 id="super-reports-title" className="text-sm font-semibold tracking-tight text-slate-900">
                Platform report snapshots
              </h2>
              <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4">
                <FileText />
              </span>
            </div>
            <ul className="m-0 grid list-none gap-2 p-0">
              {demoReports.slice(0, 3).map((report) => (
                <li className="flex items-center justify-between gap-2 text-[11px]" key={report.id}>
                  <span className="text-slate-700">{report.title}</span>
                  <StatusBadge status={report.status} />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-500">
              <BarChart3 aria-hidden="true" className="size-3.5" />
              Sample report listings only.
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
