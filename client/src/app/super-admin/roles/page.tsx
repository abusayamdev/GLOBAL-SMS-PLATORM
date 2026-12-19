"use client";

import { useState } from "react";
import { Check, Lock, ShieldCheck, User, UserCog, X } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import { DemoTag, PageHeader, StatusBadge } from "@/components/dashboard/primitives";

const roleCards = [
  {
    role: "user",
    title: "User",
    icon: User,
    description:
      "Default role assigned to every public registration on the server. Can view the User Dashboard and authorized reports only.",
    capabilities: [
      "View the User Dashboard",
      "View authorized reports",
      "No SMS sending, contacts, groups or Sender ID management",
      "No administrative APIs or account management",
    ],
  },
  {
    role: "admin",
    title: "Admin",
    icon: UserCog,
    description:
      "Operational role for managing SMS activity, contacts, contact groups, Sender IDs and operational reports.",
    capabilities: [
      "Dashboard, reports and message visibility",
      "Send SMS and manage contacts, groups and Sender IDs",
      "No user, role, account-status, settings or audit access",
      "Cannot promote/demote or change their own role",
    ],
  },
  {
    role: "super_admin",
    title: "Super Admin",
    icon: ShieldCheck,
    description:
      "Highest platform authority. Reviews users, roles, account status, platform settings, reports and audit logs.",
    capabilities: [
      "All operational permissions",
      "View users, promote/demote roles, activate/deactivate accounts",
      "Manage platform settings and read administrative audit logs",
      "Created only via the secure offline bootstrap process",
    ],
  },
] as const;

const matrixRows = [
  { capability: "Dashboard and Reports viewing", user: true, admin: true, super_admin: true },
  { capability: "SMS sending", user: false, admin: true, super_admin: true },
  { capability: "Own Contacts management", user: false, admin: true, super_admin: true },
  { capability: "Own Contact Groups management", user: false, admin: true, super_admin: true },
  { capability: "Own Sender IDs management", user: false, admin: true, super_admin: true },
  { capability: "View all registered users", user: false, admin: false, super_admin: true },
  { capability: "Promote or demote user roles", user: false, admin: false, super_admin: true },
  { capability: "Activate/deactivate accounts", user: false, admin: false, super_admin: true },
  { capability: "Manage platform settings", user: false, admin: false, super_admin: true },
  { capability: "Read administrative audit logs", user: false, admin: false, super_admin: true },
  { capability: "Manage invitations during legacy phase", user: false, admin: false, super_admin: true },
  { capability: "Create Super Admin through public API", user: false, admin: false, super_admin: false },
];

function AllowCell({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
      <Check aria-hidden="true" className="size-3.5" /> Allow
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
      <X aria-hidden="true" className="size-3.5" /> Deny
    </span>
  );
}

export default function SuperAdminRolesPage() {
  const [pending, setPending] = useState<null | "promote" | "demote">(null);
  const [notice, setNotice] = useState("");

  return (
    <>
      <PageHeader
        description="Reference for the three active roles and their approved permission matrix. Sensitive changes require confirmation dialogs; public creation of Super Admin is impossible by design."
        eyebrow="Role Management"
        actions={<DemoTag />}
        title="Role Management"
      />

      {notice && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {roleCards.map((card) => {
          const Icon = card.icon;
          return (
            <section
              className="flex h-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              key={card.role}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  aria-hidden="true"
                  className="inline-flex size-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4"
                >
                  <Icon />
                </span>
                <StatusBadge status={card.role} />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-slate-900">{card.title}</h2>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">{card.description}</p>
              </div>
              <ul className="m-0 grid list-none gap-2 p-0">
                {card.capabilities.map((capability) => (
                  <li className="flex items-start gap-2 text-[11px] leading-5 text-slate-600" key={capability}>
                    <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    {capability}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <section
        aria-labelledby="role-matrix-title"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
      >
        <div className="p-4 pb-2.5">
          <h2 id="role-matrix-title" className="text-sm font-semibold tracking-tight text-slate-900">
            Approved permission matrix
          </h2>
          <p className="mt-1 text-[10px] leading-4 text-slate-500">
            Backend authorization enforces this matrix for every protected API request.
          </p>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[11px] [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-2.5 [&_td]:text-slate-600 [&_th]:border-y [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[10px] [&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-slate-500 [&_th]:uppercase">
            <caption className="sr-only">Approved three-role permission matrix</caption>
            <thead>
              <tr>
                <th scope="col">Capability</th>
                <th scope="col">user</th>
                <th scope="col">admin</th>
                <th scope="col">super_admin</th>
              </tr>
            </thead>
            <tbody>
              {matrixRows.map((row) => (
                <tr key={row.capability}>
                  <td className="font-medium text-slate-700">{row.capability}</td>
                  <td><AllowCell allowed={row.user} /></td>
                  <td><AllowCell allowed={row.admin} /></td>
                  <td><AllowCell allowed={row.super_admin} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="role-sensitive-title">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2 id="role-sensitive-title" className="text-sm font-semibold tracking-tight text-slate-900">
              Sensitive operation confirmation preview
            </h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">
              Promote/demote actions demonstrate the confirmation-dialog pattern. They are not connected to a role-management API yet.
            </p>
          </div>
          <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 [&_svg]:size-4">
            <Lock />
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-blue-700"
            onClick={() => setPending("promote")}
            type="button"
          >
            Preview promote User to Admin
          </button>
          <button
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            onClick={() => setPending("demote")}
            type="button"
          >
            Preview demote Admin to User
          </button>
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-5 text-slate-600">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-500" />
          <span>
            Super Admin accounts cannot be created through this UI or any public API.
            The last active Super Admin is protected from demotion or deactivation.
          </span>
        </div>
      </section>

      <ConfirmDialog
        confirmLabel="Confirm preview"
        description={
          pending === "promote"
            ? "Promoting a User to Admin is a sensitive role change. This button only demonstrates the confirmation dialog — no role was changed and no database record was touched."
            : "Demoting an Admin to User is a sensitive role change. This button only demonstrates the confirmation dialog — no role was changed and no database record was touched."
        }
        onCancel={() => setPending(null)}
        onConfirm={() => {
          setNotice(
            pending === "promote"
              ? "UI preview only — no user was promoted. Sensitive role changes require a confirmed backend workflow and audit logging."
              : "UI preview only — no admin was demoted. Sensitive role changes require a confirmed backend workflow and audit logging."
          );
          setPending(null);
        }}
        open={pending !== null}
        title={pending === "promote" ? "Promote User to Admin?" : "Demote Admin to User?"}
        tone={pending === "demote" ? "danger" : "default"}
      />
    </>
  );
}
