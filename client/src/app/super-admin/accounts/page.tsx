"use client";

import { useMemo, useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import {
  DemoTag,
  PageHeader,
  ProgressBar,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { demoUserSummary, demoUsers } from "@/lib/demo-data";

type AccountRow = (typeof demoUsers)[number];

export default function SuperAdminAccountsPage() {
  const [accounts, setAccounts] = useState<AccountRow[]>(demoUsers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AccountRow | null>(null);
  const [notice, setNotice] = useState("");

  const summary = demoUserSummary("super_admin");

  const filtered = useMemo(() => {
    return accounts.filter((account) => {
      const matchesSearch =
        !search.trim() ||
        `${account.name} ${account.email} ${account.role}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus = statusFilter === "all" || account.status === statusFilter;
      const matchesRole = roleFilter === "all" || account.role === roleFilter;
      return matchesSearch && matchesStatus && matchesRole;
    });
  }, [accounts, roleFilter, search, statusFilter]);

  const paged = paginate(filtered, page, 7);

  function toggleStatus() {
    if (!target) return;
    const nextStatus = target.status === "active" ? "inactive" : "active";
    setAccounts((current) =>
      current.map((account) =>
        account.id === target.id ? { ...account, status: nextStatus } : account
      )
    );
    setNotice(
      `UI preview only — ${nextStatus === "active" ? "activated" : "deactivated"} ${target.name} in local demo state. No database record or real session was changed.`
    );
    setTarget(null);
  }

  const columns: DataTableColumn<AccountRow>[] = [
    {
      key: "account",
      header: "Account",
      render: (account) => (
        <>
          <span className="font-semibold text-slate-800">{account.name}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{account.email}</span>
        </>
      ),
    },
    { key: "role", header: "Role", render: (account) => <StatusBadge status={account.role} /> },
    { key: "status", header: "Status", render: (account) => <StatusBadge status={account.status} /> },
    { key: "joined", header: "Joined", render: (account) => account.joinedAt },
    { key: "lastActive", header: "Last active", render: (account) => account.lastActive },
    {
      key: "actions",
      header: "Actions",
      render: (account) => (
        <button
          className={`rounded-md px-1.5 py-1 text-[10px] font-semibold transition-colors ${
            account.status === "active"
              ? "text-red-600 hover:bg-red-50"
              : "text-emerald-600 hover:bg-emerald-50"
          }`}
          onClick={() => setTarget(account)}
          type="button"
        >
          {account.status === "active" ? (
            <UserX aria-hidden="true" className="mr-1 inline size-3" />
          ) : (
            <UserCheck aria-hidden="true" className="mr-1 inline size-3" />
          )}
          {account.status === "active" ? "Deactivate" : "Activate"}
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Review account status across the platform and preview activation/deactivation confirmation flows. Changes here are local demo state only."
        eyebrow="Account Management"
        actions={<DemoTag />}
        title="Account Management"
      />

      {notice && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard hint="Sample accounts" icon={UserCheck} label="Total accounts" value={summary.total} />
        <StatCard hint="Active in sample data" icon={UserCheck} label="Active" tone="mint" value={summary.active} />
        <StatCard hint="Inactive in sample data" icon={UserX} label="Inactive" tone="amber" value={summary.total - summary.active} />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="account-status-overview-title">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2 id="account-status-overview-title" className="text-sm font-semibold tracking-tight text-slate-900">
              Account status overview
            </h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">
              Sample active vs inactive account distribution.
            </p>
          </div>
        </div>
        <div className="grid gap-3">
          <ProgressBar label={`Active accounts (${summary.active})`} tone="mint" value={(summary.active / summary.total) * 100} />
          <ProgressBar label={`Inactive accounts (${summary.total - summary.active})`} tone="amber" value={((summary.total - summary.active) / summary.total) * 100} />
        </div>
        <p className="mt-3 text-[10px] leading-5 text-slate-500">
          Deactivation is designed to block sign-in and revoke sessions. The last active Super Admin cannot be deactivated.
        </p>
      </section>

      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        aria-label="Accounts table"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search accounts"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search name, email or role…"
            value={search}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter accounts by role"
              className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setPage(1);
              }}
              value={roleFilter}
            >
              <option value="all">All roles</option>
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <select
              aria-label="Filter accounts by status"
              className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              value={statusFilter}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
        <DataTable
          caption="Sample account status list"
          columns={columns}
          emptyMessage="No accounts match the current search and filters."
          emptyTitle="No accounts found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="accounts"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <ConfirmDialog
        confirmLabel={target?.status === "active" ? "Deactivate preview" : "Activate preview"}
        description={
          target
            ? target.status === "active"
              ? `Deactivate “${target.name}” in local demo state? This is a design preview only — no database record changes and no real session is revoked.`
              : `Activate “${target.name}” in local demo state? This is a design preview only — no database record changes.`
            : ""
        }
        onCancel={() => setTarget(null)}
        onConfirm={toggleStatus}
        open={target !== null}
        title={target?.status === "active" ? "Deactivate account preview?" : "Activate account preview?"}
        tone={target?.status === "active" ? "danger" : "default"}
      />
    </>
  );
}
