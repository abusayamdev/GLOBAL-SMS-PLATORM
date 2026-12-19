"use client";

import { useMemo, useState } from "react";
import { Eye, UserCog, UserMinus, UserX } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog, FormDialog } from "@/components/dashboard/dialogs";
import { DemoTag, PageHeader, StatusBadge } from "@/components/dashboard/primitives";
import { demoUsers } from "@/lib/demo-data";

type AdminRow = (typeof demoUsers)[number];
type PendingAdminAction =
  | { type: "demote"; admin: AdminRow }
  | { type: "status"; admin: AdminRow }
  | null;

export default function SuperAdminAdminsPage() {
  const [admins, setAdmins] = useState<AdminRow[]>(
    demoUsers.filter((user) => user.role === "admin")
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<AdminRow | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAdminAction>(null);
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    return admins.filter((admin) => {
      const matchesSearch =
        !search.trim() ||
        `${admin.name} ${admin.email}`.toLowerCase().includes(search.trim().toLowerCase());
      const matchesStatus = statusFilter === "all" || admin.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [admins, search, statusFilter]);

  const paged = paginate(filtered, page, 6);

  function confirmAction() {
    if (!pendingAction) return;
    const { type, admin } = pendingAction;
    if (type === "demote") {
      setAdmins((current) => current.filter((item) => item.id !== admin.id));
      setNotice(
        `UI preview only — demoted ${admin.name} to user in local demo state. No database record was changed.`
      );
    } else {
      const nextStatus = admin.status === "active" ? "inactive" : "active";
      setAdmins((current) =>
        current.map((item) => (item.id === admin.id ? { ...item, status: nextStatus } : item))
      );
      setNotice(
        `UI preview only — ${nextStatus === "active" ? "activated" : "deactivated"} ${admin.name} in local demo state. No database record was changed.`
      );
    }
    setPendingAction(null);
  }

  const columns: DataTableColumn<AdminRow>[] = [
    {
      key: "admin",
      header: "Admin",
      render: (admin) => (
        <>
          <span className="font-semibold text-slate-800">{admin.name}</span>
          <span className="mt-0.5 block text-[10px] text-slate-400">{admin.email}</span>
        </>
      ),
    },
    { key: "role", header: "Role", render: () => <StatusBadge status="admin" /> },
    { key: "status", header: "Status", render: (admin) => <StatusBadge status={admin.status} /> },
    { key: "joined", header: "Joined", render: (admin) => admin.joinedAt },
    { key: "lastActive", header: "Last active", render: (admin) => admin.lastActive },
    {
      key: "actions",
      header: "Actions",
      render: (admin) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 hover:bg-blue-50"
            onClick={() => setViewing(admin)}
            type="button"
          >
            <Eye aria-hidden="true" className="mr-1 inline size-3" /> Details
          </button>
          <button
            className={`rounded-md px-1.5 py-1 text-[10px] font-semibold ${
              admin.status === "active"
                ? "text-red-600 hover:bg-red-50"
                : "text-emerald-600 hover:bg-emerald-50"
            }`}
            onClick={() => setPendingAction({ type: "status", admin })}
            type="button"
          >
            <UserX aria-hidden="true" className="mr-1 inline size-3" />
            {admin.status === "active" ? "Deactivate" : "Activate"}
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-violet-600 hover:bg-violet-50"
            onClick={() => setPendingAction({ type: "demote", admin })}
            type="button"
          >
            <UserMinus aria-hidden="true" className="mr-1 inline size-3" /> Demote to User
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Review admin accounts, their status and demotion actions in the design preview. Changes are local demo state only."
        eyebrow="Admin Management"
        actions={<DemoTag />}
        title="Admin Management"
      />

      {notice && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-[11px] text-slate-600 shadow-xs">
        <span className="inline-flex size-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
          <UserCog aria-hidden="true" className="size-4" />
        </span>
        <span>
          <strong className="font-semibold text-slate-800">{admins.length} admin accounts</strong>{" "}
          shown in this preview. Admins cannot promote, demote or manage roles.
        </span>
      </div>

      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        aria-label="Admin accounts table"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search admin accounts"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search admin name or email…"
            value={search}
          />
          <select
            aria-label="Filter admins by status"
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
        <DataTable
          caption="Sample admin accounts"
          columns={columns}
          emptyMessage="No admin accounts match the current search and filter."
          emptyTitle="No admin accounts found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="admins"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <FormDialog
        cancelLabel="Close"
        onCancel={() => setViewing(null)}
        onSubmit={() => setViewing(null)}
        open={viewing !== null}
        submitLabel="Done"
        title={viewing?.name ?? "Admin details"}
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-800">{viewing.email}</dd></div>
            <div><dt className="text-slate-500">Status</dt><dd><StatusBadge status={viewing.status} /></dd></div>
            <div><dt className="text-slate-500">Joined</dt><dd className="font-medium text-slate-800">{viewing.joinedAt}</dd></div>
            <div><dt className="text-slate-500">Last active</dt><dd className="font-medium text-slate-800">{viewing.lastActive}</dd></div>
            <div className="sm:col-span-2"><dt className="text-slate-500">Account ID (demo)</dt><dd className="font-medium text-slate-800">{viewing.id}</dd></div>
          </dl>
        )}
      </FormDialog>

      <ConfirmDialog
        confirmLabel={pendingAction?.type === "demote" ? "Demote preview" : "Confirm"}
        description={
          pendingAction?.type === "demote"
            ? `Demote “${pendingAction.admin.name}” from admin to user in local demo state? This is a design preview and does not update any database or revoke real access.`
            : pendingAction
              ? `Change the account status of “${pendingAction.admin.name}” in local demo state? No real access or session changes occur.`
              : ""
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={confirmAction}
        open={pendingAction !== null}
        title={
          pendingAction?.type === "demote"
            ? "Demote Admin to User?"
            : pendingAction?.admin.status === "active"
              ? "Deactivate admin account preview?"
              : "Activate admin account preview?"
        }
        tone={pendingAction?.type === "status" && pendingAction.admin.status === "active" ? "danger" : "default"}
      />
    </>
  );
}
