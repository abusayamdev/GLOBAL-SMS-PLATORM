"use client";

// Live Admin Management page. Reads real users from the shared Super Admin
// user-management API and filters role === "admin"; supports details,
// block/unblock, demote-to-user, and delete with confirmation.

import { useEffect, useMemo, useState } from "react";
import {
  Eye,
  LoaderCircle,
  RefreshCw,
  Trash2,
  UserCog,
  UserMinus,
  UserX,
} from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog, FormDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  blockManagedUser,
  changeManagedUserRole,
  deleteManagedUser,
  fetchManagedUsers,
  formatManagementDate,
  unblockManagedUser,
  type ManagedUser,
} from "@/lib/user-management-api";

type PendingAction =
  | { type: "block"; user: ManagedUser }
  | { type: "unblock"; user: ManagedUser }
  | { type: "demote"; user: ManagedUser }
  | { type: "delete"; user: ManagedUser }
  | null;

export default function SuperAdminAdminsPage() {
  const [allUsers, setAllUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<ManagedUser | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const admins = useMemo(
    () => allUsers.filter((user) => user.role === "admin"),
    [allUsers]
  );

  async function loadAdmins(silent = false) {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const data = await fetchManagedUsers();
      setAllUsers(data.users);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Admin accounts could not be loaded."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchManagedUsers(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setAllUsers(data.users);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Admin accounts could not be loaded."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    return admins.filter((admin) => {
      const matchesSearch =
        !search.trim() ||
        `${admin.name} ${admin.email}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus =
        statusFilter === "all" || admin.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [admins, search, statusFilter]);

  const paged = paginate(filtered, page, 8);

  async function confirmAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      if (action.type === "block") await blockManagedUser(action.user.id);
      else if (action.type === "unblock") await unblockManagedUser(action.user.id);
      else if (action.type === "demote")
        await changeManagedUserRole(action.user.id, "user");
      else await deleteManagedUser(action.user.id);
      const label = action.user.name || action.user.email;
      setNotice(
        action.type === "block"
          ? `${label} was blocked and all active sessions were revoked.`
          : action.type === "unblock"
            ? `${label} was unblocked and can sign in again.`
            : action.type === "demote"
              ? `${label} was demoted to User.`
              : `${label} was permanently deleted.`
      );
      await loadAdmins(true);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to complete this admin action."
      );
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<ManagedUser>[] = [
    {
      key: "admin",
      header: "Admin",
      render: (admin) => (
        <>
          <span className="font-semibold text-slate-800">
            {admin.name || "Unnamed admin"}
          </span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{admin.email}</span>
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (admin) => (
        <StatusBadge
          label={admin.status === "blocked" ? "Blocked" : "Active"}
          status={admin.status}
        />
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (admin) =>
        admin.createdAt ? formatManagementDate(admin.createdAt).split(",")[0] : "—",
    },
    {
      key: "lastLogin",
      header: "Last login",
      render: (admin) => (
        <>
          <span>{formatManagementDate(admin.lastLoginAt)}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {admin.loginCount === null
              ? "Login count unavailable"
              : `${admin.loginCount} login${admin.loginCount === 1 ? "" : "s"}`}
          </span>
        </>
      ),
    },
    {
      key: "sessions",
      header: "Active sessions",
      render: (admin) => admin.activeSessionCount,
    },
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
                ? "text-amber-700 hover:bg-amber-50"
                : "text-emerald-600 hover:bg-emerald-50"
            }`}
            disabled={busy}
            onClick={() =>
              setPendingAction({
                type: admin.status === "active" ? "block" : "unblock",
                user: admin,
              })
            }
            type="button"
          >
            <UserX aria-hidden="true" className="mr-1 inline size-3" />
            {admin.status === "active" ? "Block" : "Unblock"}
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-violet-600 hover:bg-violet-50"
            disabled={busy}
            onClick={() => setPendingAction({ type: "demote", user: admin })}
            type="button"
          >
            <UserMinus aria-hidden="true" className="mr-1 inline size-3" /> Demote to User
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50"
            disabled={busy}
            onClick={() => setPendingAction({ type: "delete", user: admin })}
            type="button"
          >
            <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Live Admin accounts from MongoDB. Super Admin can review details, block/unblock, demote to User, or delete an Admin account; all actions are server-authorized and audited."
        eyebrow="Admin Management"
        actions={
          <Button
            className="h-9 px-3.5 text-xs"
            disabled={loading || busy}
            onClick={() => {
              setNotice("");
              void loadAdmins();
            }}
            type="button"
            variant="outline"
          >
            {loading || busy ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            Refresh
          </Button>
        }
        title="Admin Management"
      />

      {notice && (
        <div
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
          role="status"
        >
          {notice}
        </div>
      )}
      {actionError && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
          role="alert"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          hint="Accounts with the admin role in MongoDB"
          icon={UserCog}
          label="Admin accounts"
          value={admins.length}
        />
        <StatCard
          hint="Active admin accounts"
          icon={UserCog}
          label="Active admins"
          tone="mint"
          value={admins.filter((admin) => admin.status === "active").length}
        />
        <StatCard
          hint="Blocked admin accounts"
          icon={UserX}
          label="Blocked admins"
          tone="amber"
          value={admins.filter((admin) => admin.status === "blocked").length}
        />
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
            <option value="blocked">Blocked</option>
          </select>
        </div>
        {loading ? (
          <LoadingState label="Loading admin accounts from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void loadAdmins()}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="Admin accounts could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live admin accounts from MongoDB"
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
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      <FormDialog
        cancelLabel="Close"
        onCancel={() => setViewing(null)}
        onSubmit={() => setViewing(null)}
        open={viewing !== null}
        submitLabel="Done"
        title={viewing?.name || viewing?.email || "Admin details"}
        wide
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="break-all font-medium text-slate-800">{viewing.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd><StatusBadge status={viewing.status} /></dd>
            </div>
            <div>
              <dt className="text-slate-500">Email verified</dt>
              <dd className="font-medium text-slate-800">{viewing.emailVerified ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Registered</dt>
              <dd className="font-medium text-slate-800">{formatManagementDate(viewing.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Last login</dt>
              <dd className="font-medium text-slate-800">{formatManagementDate(viewing.lastLoginAt)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Active sessions</dt>
              <dd className="font-medium text-slate-800">{viewing.activeSessionCount}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Admin ID</dt>
              <dd className="break-all font-mono text-[10px] text-slate-700">{viewing.id}</dd>
            </div>
          </dl>
        )}
      </FormDialog>

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel={
          pendingAction?.type === "delete"
            ? "Delete admin"
            : pendingAction?.type === "demote"
              ? "Demote to User"
              : pendingAction?.type === "block"
                ? "Block admin"
                : "Unblock admin"
        }
        description={
          pendingAction
            ? pendingAction.type === "delete"
              ? `Permanently delete "${pendingAction.user.name || pendingAction.user.email}"? Their account, credentials, and sessions will be removed from MongoDB. This cannot be undone.`
              : pendingAction.type === "demote"
                ? `Demote "${pendingAction.user.name || pendingAction.user.email}" from admin to user? Their access changes immediately and the action is audited.`
                : pendingAction.type === "block"
                  ? `Block "${pendingAction.user.name || pendingAction.user.email}"? They cannot sign in and all active sessions are revoked.`
                  : `Unblock "${pendingAction.user.name || pendingAction.user.email}"? They can sign in again.`
            : ""
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void confirmAction()}
        open={pendingAction !== null}
        title={
          pendingAction?.type === "delete"
            ? "Delete Admin permanently?"
            : pendingAction?.type === "demote"
              ? "Demote Admin to User?"
              : pendingAction?.type === "block"
                ? "Block this Admin?"
                : "Unblock this Admin?"
        }
        tone={
          pendingAction?.type === "delete" ||
          pendingAction?.type === "block" ||
          pendingAction?.type === "demote"
            ? "danger"
            : "default"
        }
      />
    </>
  );
}
