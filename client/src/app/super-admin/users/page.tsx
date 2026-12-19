"use client";

import { useMemo, useState } from "react";
import { Eye, UserCheck, UserX, Users } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog, FormDialog } from "@/components/dashboard/dialogs";
import {
  DemoTag,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { demoUsers } from "@/lib/demo-data";

type UserRow = (typeof demoUsers)[number];

type PendingAction =
  | { type: "promote"; user: UserRow }
  | { type: "status"; user: UserRow }
  | null;

export default function SuperAdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>(demoUsers);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<UserRow | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    return users.filter((user) => {
      const matchesSearch =
        !search.trim() ||
        `${user.name} ${user.email} ${user.role}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesRole = roleFilter === "all" || user.role === roleFilter;
      const matchesStatus = statusFilter === "all" || user.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [roleFilter, search, statusFilter, users]);

  const paged = paginate(filtered, page, 6);

  function confirmPendingAction() {
    if (!pendingAction) return;
    const { type, user } = pendingAction;
    if (type === "promote") {
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, role: "admin" } : item))
      );
      setNotice(
        `UI preview only — promoted ${user.name} to admin in local demo state. No database record or session was changed.`
      );
    } else {
      const nextStatus = user.status === "active" ? "inactive" : "active";
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, status: nextStatus } : item))
      );
      setNotice(
        `UI preview only — ${nextStatus === "active" ? "activated" : "deactivated"} ${user.name} in local demo state. No database record was changed.`
      );
    }
    setPendingAction(null);
  }

  const columns: DataTableColumn<UserRow>[] = [
    {
      key: "user",
      header: "User",
      render: (user) => (
        <>
          <span className="font-semibold text-slate-800">{user.name}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{user.email}</span>
        </>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (user) => <StatusBadge status={user.role} />,
    },
    {
      key: "status",
      header: "Status",
      render: (user) => <StatusBadge status={user.status} />,
    },
    { key: "joined", header: "Joined", render: (user) => user.joinedAt },
    { key: "lastActive", header: "Last active", render: (user) => user.lastActive },
    {
      key: "actions",
      header: "Actions",
      render: (user) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
            onClick={() => setViewing(user)}
            type="button"
          >
            <Eye aria-hidden="true" className="mr-1 inline size-3" /> Details
          </button>
          {user.role === "user" && (
            <button
              className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-violet-600 transition-colors hover:bg-violet-50"
              onClick={() => setPendingAction({ type: "promote", user })}
              type="button"
            >
              <UserCheck aria-hidden="true" className="mr-1 inline size-3" /> Promote to Admin
            </button>
          )}
          {user.role !== "super_admin" && (
            <button
              className={`rounded-md px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                user.status === "active"
                  ? "text-red-600 hover:bg-red-50"
                  : "text-emerald-600 hover:bg-emerald-50"
              }`}
              onClick={() => setPendingAction({ type: "status", user })}
              type="button"
            >
              {user.status === "active" ? (
                <UserX aria-hidden="true" className="mr-1 inline size-3" />
              ) : (
                <UserCheck aria-hidden="true" className="mr-1 inline size-3" />
              )}
              {user.status === "active" ? "Deactivate" : "Activate"}
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Search, filter and review registered accounts. Promote users to Admin and activate/deactivate accounts in this design preview. Nothing on this page is saved to MongoDB."
        eyebrow="User Management"
        actions={<DemoTag />}
        title="User Management"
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
        <StatCard hint="Sample accounts in preview" icon={Users} label="Registered users" value={users.length} />
        <StatCard hint="Active in sample data" icon={UserCheck} label="Active accounts" tone="mint" value={users.filter((user) => user.status === "active").length} />
        <StatCard hint="Inactive in sample data" icon={UserX} label="Inactive accounts" tone="amber" value={users.filter((user) => user.status === "inactive").length} />
      </div>

      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        aria-label="Users table"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search users"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search name, email or role…"
            value={search}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter users by role"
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
              aria-label="Filter users by status"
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
          caption="Sample registered users"
          columns={columns}
          emptyMessage="No registered users match the current search and filters."
          emptyTitle="No users found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="users"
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
        title={viewing?.name ?? "User details"}
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-800">{viewing.email}</dd></div>
            <div><dt className="text-slate-500">Role</dt><dd><StatusBadge status={viewing.role} /></dd></div>
            <div><dt className="text-slate-500">Status</dt><dd><StatusBadge status={viewing.status} /></dd></div>
            <div><dt className="text-slate-500">Joined</dt><dd className="font-medium text-slate-800">{viewing.joinedAt}</dd></div>
            <div><dt className="text-slate-500">Last active</dt><dd className="font-medium text-slate-800">{viewing.lastActive}</dd></div>
            <div><dt className="text-slate-500">User ID (demo)</dt><dd className="font-medium text-slate-800">{viewing.id}</dd></div>
          </dl>
        )}
      </FormDialog>

      <ConfirmDialog
        confirmLabel={pendingAction?.type === "promote" ? "Promote preview" : "Confirm"}
        description={
          pendingAction?.type === "promote"
            ? `Promote “${pendingAction.user.name}” from user to admin in local demo state? This is a design preview and does not update any database or grant real access.`
            : pendingAction
              ? `Change the account status of “${pendingAction.user.name}” in local demo state? This is a design preview and does not change real access or revoke sessions.`
              : ""
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={confirmPendingAction}
        open={pendingAction !== null}
        title={
          pendingAction?.type === "promote"
            ? "Promote user to Admin?"
            : pendingAction?.user.status === "active"
              ? "Deactivate account preview?"
              : "Activate account preview?"
        }
        tone={pendingAction?.type === "status" ? "danger" : "default"}
      />

      <p className="text-[10px] leading-5 text-slate-500">
        There is no public action to create a Super Admin. Super Admin access is restricted
        to the secure offline bootstrap process.
      </p>
    </>
  );
}
