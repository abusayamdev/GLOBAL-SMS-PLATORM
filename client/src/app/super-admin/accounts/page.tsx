"use client";

// Live Account Management page. Uses the shared Super Admin user-management
// API for real account status counts and block/unblock/delete actions.

import { useEffect, useMemo, useState } from "react";
import {
  LoaderCircle,
  RefreshCw,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  ProgressBar,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  blockManagedUser,
  deleteManagedUser,
  fetchManagedUsers,
  formatManagementDate,
  unblockManagedUser,
  type ManagedUser,
  type UserSummary,
} from "@/lib/user-management-api";

type PendingAction =
  | { type: "block" | "unblock" | "delete"; account: ManagedUser }
  | null;

export default function SuperAdminAccountsPage() {
  const [accounts, setAccounts] = useState<ManagedUser[]>([]);
  const [summary, setSummary] = useState<UserSummary>({
    total: 0,
    active: 0,
    blocked: 0,
    admins: 0,
    superAdmins: 0,
    users: 0,
    loggedInUsers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadAccounts(silent = false) {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const data = await fetchManagedUsers();
      setAccounts(data.users);
      setSummary(data.summary);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Accounts could not be loaded from MongoDB."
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
          setAccounts(data.users);
          setSummary(data.summary);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Accounts could not be loaded from MongoDB."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    return accounts.filter((account) => {
      const matchesSearch =
        !search.trim() ||
        `${account.name} ${account.email} ${account.role}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus =
        statusFilter === "all" || account.status === statusFilter;
      const matchesRole = roleFilter === "all" || account.role === roleFilter;
      return matchesSearch && matchesStatus && matchesRole;
    });
  }, [accounts, roleFilter, search, statusFilter]);

  const paged = paginate(filtered, page, 8);

  async function confirmAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      if (action.type === "block") await blockManagedUser(action.account.id);
      else if (action.type === "unblock")
        await unblockManagedUser(action.account.id);
      else await deleteManagedUser(action.account.id);
      const label = action.account.name || action.account.email;
      setNotice(
        action.type === "block"
          ? `${label} was blocked and all active sessions were revoked.`
          : action.type === "unblock"
            ? `${label} was unblocked and can sign in again.`
            : `${label} was permanently deleted.`
      );
      await loadAccounts(true);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to complete this account action."
      );
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<ManagedUser>[] = [
    {
      key: "account",
      header: "Account",
      render: (account) => (
        <>
          <span className="font-semibold text-slate-800">
            {account.name || "Unnamed account"}
          </span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{account.email}</span>
        </>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (account) => <StatusBadge status={account.role} />,
    },
    {
      key: "status",
      header: "Status",
      render: (account) => (
        <StatusBadge
          label={account.status === "blocked" ? "Blocked" : "Active"}
          status={account.status}
        />
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (account) =>
        account.createdAt ? formatManagementDate(account.createdAt).split(",")[0] : "—",
    },
    {
      key: "lastLogin",
      header: "Last login",
      render: (account) => formatManagementDate(account.lastLoginAt),
    },
    {
      key: "actions",
      header: "Actions",
      render: (account) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className={`rounded-md px-1.5 py-1 text-[10px] font-semibold ${
              account.status === "active"
                ? "text-amber-700 hover:bg-amber-50"
                : "text-emerald-600 hover:bg-emerald-50"
            }`}
            disabled={busy}
            onClick={() =>
              setPendingAction({
                type: account.status === "active" ? "block" : "unblock",
                account,
              })
            }
            type="button"
          >
            {account.status === "active" ? (
              <UserX aria-hidden="true" className="mr-1 inline size-3" />
            ) : (
              <UserCheck aria-hidden="true" className="mr-1 inline size-3" />
            )}
            {account.status === "active" ? "Block" : "Unblock"}
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50"
            disabled={busy}
            onClick={() => setPendingAction({ type: "delete", account })}
            type="button"
          >
            <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
          </button>
        </div>
      ),
    },
  ];

  const activePercent =
    summary.total > 0 ? Math.round((summary.active / summary.total) * 100) : 0;
  const blockedPercent =
    summary.total > 0 ? Math.round((summary.blocked / summary.total) * 100) : 0;

  return (
    <>
      <PageHeader
        description="Live account status from MongoDB. Blocking revokes active sessions and prevents sign-in; deleting permanently removes the account, credentials, and sessions."
        eyebrow="Account Management"
        actions={
          <Button
            className="h-9 px-3.5 text-xs"
            disabled={loading || busy}
            onClick={() => {
              setNotice("");
              void loadAccounts();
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
        title="Account Management"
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
          hint="Live accounts in MongoDB"
          icon={Users}
          label="Total accounts"
          value={summary.total}
        />
        <StatCard
          hint="Active accounts"
          icon={UserCheck}
          label="Active"
          tone="mint"
          value={summary.active}
        />
        <StatCard
          hint="Blocked accounts"
          icon={UserX}
          label="Blocked"
          tone="amber"
          value={summary.blocked}
        />
      </div>

      <section
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
        aria-labelledby="account-status-overview-title"
      >
        <h2
          className="text-sm font-semibold tracking-tight text-slate-900"
          id="account-status-overview-title"
        >
          Account status overview
        </h2>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">
          Live active vs blocked account distribution from MongoDB.
        </p>
        <div className="mt-3 grid gap-3">
          <ProgressBar
            label={`Active accounts (${summary.active})`}
            tone="mint"
            value={activePercent}
          />
          <ProgressBar
            label={`Blocked accounts (${summary.blocked})`}
            tone="amber"
            value={blockedPercent}
          />
        </div>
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
              <option value="super_admin">Super Admin</option>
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
              <option value="blocked">Blocked</option>
            </select>
          </div>
        </div>
        {loading ? (
          <LoadingState label="Loading accounts from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void loadAccounts()}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="Accounts could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live account status list from MongoDB"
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
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel={
          pendingAction?.type === "delete"
            ? "Delete account"
            : pendingAction?.type === "block"
              ? "Block account"
              : "Unblock account"
        }
        description={
          pendingAction
            ? pendingAction.type === "delete"
              ? `Permanently delete "${pendingAction.account.name || pendingAction.account.email}"? Their account, credentials, and sessions will be removed from MongoDB. This cannot be undone.`
              : pendingAction.type === "block"
                ? `Block "${pendingAction.account.name || pendingAction.account.email}"? They cannot sign in and all active sessions are revoked.`
                : `Unblock "${pendingAction.account.name || pendingAction.account.email}"? They can sign in again.`
            : ""
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void confirmAction()}
        open={pendingAction !== null}
        title={
          pendingAction?.type === "delete"
            ? "Delete account permanently?"
            : pendingAction?.type === "block"
              ? "Block this account?"
              : "Unblock this account?"
        }
        tone={
          pendingAction?.type === "delete" || pendingAction?.type === "block"
            ? "danger"
            : "default"
        }
      />
    </>
  );
}
