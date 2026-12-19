import Link from "next/link";
import {
  BadgeCheck,
  BarChart3,
  Contact,
  MessageSquare,
  Send,
  UsersRound,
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
  DEMO_NOTICE,
  demoActivitySeries,
  demoContacts,
  demoContactGroups,
  demoMessages,
  demoSenderIds,
} from "@/lib/demo-data";

export default function AdminOverviewPage() {
  const delivered = demoMessages.filter((message) => message.status === "delivered").length;
  const sent = demoMessages.filter((message) => message.status === "sent").length;
  const failed = demoMessages.filter((message) => message.status === "failed").length;
  const pending = demoMessages.filter((message) => message.status === "pending").length;
  const total = demoMessages.length;
  const deliveryRate = Math.round((delivered / total) * 100);
  const approvedSenderIds = demoSenderIds.filter((sender) => sender.status === "approved").length;

  return (
    <>
      <PageHeader
        description="Operational overview of SMS activity, delivery performance and messaging resources. Admin access includes SMS operations, contacts, groups, Sender IDs and reports — without user or role administration."
        eyebrow="Admin Dashboard"
        actions={
          <>
            <DemoTag />
            <Link className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 bg-blue-600 text-white hover:bg-blue-700" href="/admin/sms/send">
              <Send aria-hidden="true" />
              Send SMS
            </Link>
          </>
        }
        title="Operational overview"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="Sample messages in this preview" icon={MessageSquare} label="Messages" value={total} />
        <StatCard hint={`${delivered} of ${total} sample messages delivered`} icon={BarChart3} label="Delivered" tone="mint" value={`${deliveryRate}%`} />
        <StatCard hint={`${demoContacts.length} sample contacts`} icon={Contact} label="Contacts" tone="violet" value={demoContacts.length} />
        <StatCard hint={`${approvedSenderIds} approved, ${demoSenderIds.length - approvedSenderIds} in review`} icon={BadgeCheck} label="Sender IDs" tone="amber" value={demoSenderIds.length} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section aria-labelledby="admin-activity-chart-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 id="admin-activity-chart-title">SMS activity summary</h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">Weekly submitted and delivered sample volume.</p>
            </div>
            <Link className="text-[10px] font-semibold text-blue-600 hover:underline" href="/admin/reports">View reports</Link>
          </div>
          <MiniBarChart ariaLabel="Sample weekly SMS submitted and delivered chart" data={demoActivitySeries} />
        </section>

        <div className="grid gap-4">
          <section aria-labelledby="admin-delivery-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 id="admin-delivery-title">Delivery statistics</h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500">Sample status split across preview messages.</p>
              </div>
            </div>
            <div className="grid gap-4">
              <ProgressBar label={`Delivered (${delivered})`} tone="mint" value={(delivered / total) * 100} />
              <ProgressBar label={`Sent awaiting receipt (${sent})`} value={(sent / total) * 100} />
              <ProgressBar label={`Pending (${pending})`} tone="amber" value={(pending / total) * 100} />
              <ProgressBar label={`Failed (${failed})`} tone="amber" value={(failed / total) * 100} />
            </div>
            <p className="text-[10px] leading-5 text-slate-500 mt-3">{DEMO_NOTICE}</p>
          </section>

          <section aria-labelledby="admin-resources-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <h2 id="admin-resources-title">Operational resources</h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 border-slate-200 bg-white text-slate-800 hover:bg-slate-50" href="/admin/sms">
                <MessageSquare aria-hidden="true" /> SMS history
              </Link>
              <Link className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 border-slate-200 bg-white text-slate-800 hover:bg-slate-50" href="/admin/contacts">
                <Contact aria-hidden="true" /> Contacts
              </Link>
              <Link className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 border-slate-200 bg-white text-slate-800 hover:bg-slate-50" href="/admin/contact-groups">
                <UsersRound aria-hidden="true" /> Contact groups ({demoContactGroups.length})
              </Link>
              <Link className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 border-slate-200 bg-white text-slate-800 hover:bg-slate-50" href="/admin/sender-ids">
                <BadgeCheck aria-hidden="true" /> Sender IDs
              </Link>
            </div>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section aria-labelledby="admin-recent-sms-title" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 id="admin-recent-sms-title">Recent SMS activity</h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">Sample message records for layout preview.</p>
            </div>
            <Link className="text-[10px] font-semibold text-blue-600 hover:underline" href="/admin/sms">Open SMS management</Link>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-[11px] [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle [&_td]:text-slate-600 [&_th]:border-t [&_th]:border-b [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[10px] [&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-slate-500 [&_th]:uppercase [&_tbody_tr:hover]:bg-slate-50/70 [&_tbody_tr:last-child_td]:border-b-0">
              <caption className="sr-only">Sample recent SMS activity</caption>
              <thead>
                <tr>
                  <th scope="col">Recipient</th>
                  <th scope="col">Sender ID</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {demoMessages.slice(0, 5).map((message) => (
                  <tr key={message.id}>
                    <td>
                      <span className="font-semibold text-slate-800">{message.recipient}</span>
                      <span className="mt-0.5 block text-[10px] text-slate-400">{message.message}</span>
                    </td>
                    <td>{message.senderId}</td>
                    <td><StatusBadge status={message.status} /></td>
                    <td>{message.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="admin-events-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <h2 id="admin-events-title">Recent operational events</h2>
          </div>
          <ul className="m-0 grid list-none gap-0 p-0">
            <li className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0">
              <span className="grid min-w-0 gap-1">
                <strong>Sample SMS submitted</strong>
                <span>MSG-1041 · Sender ID GLOBALSMS</span>
              </span>
              <span className="shrink-0 text-[9px] whitespace-nowrap text-slate-400">09:42</span>
            </li>
            <li className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0">
              <span className="grid min-w-0 gap-1">
                <strong>Sample delivery status received</strong>
                <span>MSG-1040 marked delivered (preview)</span>
              </span>
              <span className="shrink-0 text-[9px] whitespace-nowrap text-slate-400">09:19</span>
            </li>
            <li className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0">
              <span className="grid min-w-0 gap-1">
                <strong>Sample Sender ID submitted</strong>
                <span>GSMS-ALERT awaiting review (preview)</span>
              </span>
              <span className="shrink-0 text-[9px] whitespace-nowrap text-slate-400">Yesterday</span>
            </li>
            <li className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 text-[11px] first:pt-0 last:border-b-0 last:pb-0">
              <span className="grid min-w-0 gap-1">
                <strong>Sample contact group updated</strong>
                <span>Customers group membership (preview)</span>
              </span>
              <span className="shrink-0 text-[9px] whitespace-nowrap text-slate-400">Dec 18</span>
            </li>
          </ul>
          <p className="text-[10px] leading-5 text-slate-500 mt-3">
            Events shown are design fixtures, not live provider or database results.
          </p>
        </section>
      </div>
    </>
  );
}
