"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Eye,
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
import { ConfirmDialog, FormDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { useAuthSession } from "@/lib/auth-session";

type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  validRole: boolean;
  status: "active" | "blocked";
  banned: boolean;
  banReason: string | null;
  banExpiresAt: string | null;
  emailVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
  loginCount: number | null;
  activeSessionCount: number;
  latestSessionAt: string | null;
  latestSessionExpiresAt: string | null;
  providers: string[];
  hasCredentialAccount: boolean;
  checkedAt: string;
};

type UserSummary = {
  total: number;
  active: number;
  blocked: number;
  admins: number;
  superAdmins: number;
  users: number;
  loggedInUsers: number;
};

type PendingAction =
  | { type: "block"; user: ManagedUser }
  | { type: "unblock"; user: ManagedUser }
  | { type: "delete"; user: ManagedUser }
  | { type: "role"; user: ManagedUser; role: "user" | "admin" }
  | null;

async function fetchUsers(signal?: AbortSignal) {
  const response = await fetch("/api/v1/admin/users", {
    cache: "no-store",
    credentials: "include",
    signal,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (response.status === 403) {
      throw new Error("Only a Super Admin can view or manage users.");
    }
    throw new Error(
      body?.error?.message ?? "Users could not be loaded from the database."
    );
  }
  return body.data as { users: ManagedUser[]; summary: UserSummary };
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function SuperAdminUsersPage() {
  const { session: authSession } = useAuthSession();
  const [users, setUsers] = useState<ManagedUser[]>([]);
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
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<ManagedUser | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchUsers(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setUsers(data.users);
        setSummary(data.summary);
        setLoadError("");
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Users could not be loaded from the database."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function reloadUsers() {
    try {
      const data = await fetchUsers();
      setUsers(data.users);
      setSummary(data.summary);
      setLoadError("");
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Users could not be loaded from the database."
      );
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    return users.filter((user) => {
      const matchesSearch =
        !search.trim() ||
        `${user.name} ${user.email} ${user.role}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesRole = roleFilter === "all" || user.role === roleFilter;
      const matchesStatus =
        statusFilter === "all" || user.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [roleFilter, search, statusFilter, users]);

  const paged = paginate(filtered, page, 8);
  const currentUserId = authSession?.user.id ?? null;

  async function refreshUsers(message?: string) {
    setActionBusy(true);
    setActionError("");
    setNotice("");
    try {
      const data = await fetchUsers();
      setUsers(data.users);
      setSummary(data.summary);
      if (message) setNotice(message);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "The action could not be confirmed. Refresh and try again."
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function confirmPendingAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    setActionBusy(true);
    setActionError("");
    setNotice("");
    try {
      const endpoint =
        action.type === "block"
          ? `/api/v1/admin/users/${encodeURIComponent(action.user.id)}/block`
          : action.type === "unblock"
            ? `/api/v1/admin/users/${encodeURIComponent(action.user.id)}/unblock`
            : action.type === "role"
              ? `/api/v1/admin/users/${encodeURIComponent(action.user.id)}/role`
              : `/api/v1/admin/users/${encodeURIComponent(action.user.id)}`;
      const response = await fetch(endpoint, {
        method: action.type === "delete" ? "DELETE" : "POST",
        credentials: "include",
        headers:
          action.type === "delete"
            ? undefined
            : { "content-type": "application/json" },
        body:
          action.type === "role"
            ? JSON.stringify({ role: action.role })
            : action.type === "block"
              ? JSON.stringify({})
              : undefined,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          body?.error?.message ?? "Unable to complete this user action."
        );
      }
      const message =
        action.type === "block"
          ? `${action.user.name || action.user.email} was blocked and all active sessions were revoked.`
          : action.type === "unblock"
            ? `${action.user.name || action.user.email} was unblocked and can sign in again.`
            : action.type === "role"
              ? `${action.user.name || action.user.email} is now ${action.role === "admin" ? "an Admin" : "a User"}.`
              : `${action.user.name || action.user.email} was permanently deleted.`;
      await refreshUsers(message);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to complete this user action."
      );
      setActionBusy(false);
    }
  }

  const columns: DataTableColumn<ManagedUser>[] = [
    {
      key: "user",
      header: "User",
      render: (user) => (
        <>
          <span className="font-semibold text-slate-800">
            {user.name || "Unnamed user"}
          </span>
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
      render: (user) => (
        <StatusBadge
          status={user.status}
          label={user.status === "blocked" ? "Blocked" : "Active"}
        />
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (user) => (user.createdAt ? formatDate(user.createdAt).split(",")[0] : "—"),
    },
    {
      key: "lastLogin",
      header: "Last login",
      render: (user) => (
        <>
          <span className="text-slate-700">{formatDate(user.lastLoginAt)}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {user.loginCount === null ? "Login count unavailable" : `${user.loginCount} login${user.loginCount === 1 ? "" : "s"}`}
          </span>
        </>
      ),
    },
    {
      key: "sessions",
      header: "Active sessions",
      render: (user) => (
        <>
          <span className="font-semibold text-slate-800">{user.activeSessionCount}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {user.emailVerified ? "Email verified" : "Email unverified"}
          </span>
        </>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (user) => {
        const isSelf = currentUserId !== null && user.id === currentUserId;
        return (
          <div className="flex flex-wrap gap-1.5">
            <button
              className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
              onClick={() => setViewing(user)}
              type="button"
            >
              <Eye aria-hidden="true" className="mr-1 inline size-3" /> Details
            </button>
            {!isSelf && (
              <>
                {user.role === "user" && (
                  <button
                    className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-violet-600 transition-colors hover:bg-violet-50 disabled:opacity-50"
                    disabled={actionBusy}
                    onClick={() =>
                      setPendingAction({ type: "role", user, role: "admin" })
                    }
                    type="button"
                  >
                    Make Admin
                  </button>
                )}
                {user.role === "admin" && (
                  <button
                    className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-violet-600 transition-colors hover:bg-violet-50 disabled:opacity-50"
                    disabled={actionBusy}
                    onClick={() =>
                      setPendingAction({ type: "role", user, role: "user" })
                    }
                    type="button"
                  >
                    Demote to User
                  </button>
                )}
                <button
                  className={`rounded-md px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                    user.status === "active"
                      ? "text-amber-700 hover:bg-amber-50"
                      : "text-emerald-600 hover:bg-emerald-50"
                  }`}
                  disabled={actionBusy}
                  onClick={() =>
                    setPendingAction({
                      type: user.status === "active" ? "block" : "unblock",
                      user,
                    })
                  }
                  type="button"
                >
                  {user.status === "active" ? (
                    <UserX aria-hidden="true" className="mr-1 inline size-3" />
                  ) : (
                    <UserCheck aria-hidden="true" className="mr-1 inline size-3" />
                  )}
                  {user.status === "active" ? "Block" : "Unblock"}
                </button>
                <button
                  className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                  disabled={actionBusy}
                  onClick={() => setPendingAction({ type: "delete", user })}
                  type="button"
                >
                  <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
                </button>
              </>
            )}
            {isSelf && (
              <span className="self-center text-[10px] text-slate-400">Current account</span>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        description="Live registered accounts from MongoDB, including login counts, last login, active sessions, roles, and block status. Blocking revokes active sessions immediately; deleting permanently removes the account. Only Super Admin can manage users."
        eyebrow="User Management"
        actions={
          <Button
            className="h-9 px-3.5 text-xs"
            disabled={loading || actionBusy}
            onClick={() => {
              setLoading(true);
              setLoadError("");
              setNotice("");
              void reloadUsers();
            }}
            type="button"
            variant="outline"
          >
            {loading || actionBusy ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            Refresh
          </Button>
        }
        title="User Management"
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          hint="Real registered accounts in MongoDB"
          icon={Users}
          label="Registered users"
          value={summary.total}
        />
        <StatCard
          hint="Currently active accounts"
          icon={UserCheck}
          label="Active accounts"
          tone="mint"
          value={summary.active}
        />
        <StatCard
          hint="Blocked accounts (cannot sign in)"
          icon={UserX}
          label="Blocked accounts"
          tone="amber"
          value={summary.blocked}
        />
        <StatCard
          hint="Users with login history or an active session"
          icon={Users}
          label="Logged-in users"
          tone="violet"
          value={summary.loggedInUsers}
        />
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
              <option value="super_admin">Super Admin</option>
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
              <option value="blocked">Blocked</option>
            </select>
          </div>
        </div>
        {loading ? (
          <LoadingState label="Loading users from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => {
                  setLoading(true);
                  setLoadError("");
                  void reloadUsers();
                }}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="Users could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live registered users from MongoDB"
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
        title={viewing?.name || viewing?.email || "User details"}
        wide
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="break-all font-medium text-slate-800">{viewing.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Role</dt>
              <dd><StatusBadge status={viewing.role} /></dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge
                  status={viewing.status}
                  label={viewing.status === "blocked" ? "Blocked" : "Active"}
                />
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Email verified</dt>
              <dd className="font-medium text-slate-800">
                {viewing.emailVerified ? "Yes" : "No"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Registered</dt>
              <dd className="font-medium text-slate-800">{formatDate(viewing.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Last login</dt>
              <dd className="font-medium text-slate-800">{formatDate(viewing.lastLoginAt)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Login count</dt>
              <dd className="font-medium text-slate-800">
                {viewing.loginCount === null ? "Not recorded" : viewing.loginCount}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Active sessions</dt>
              <dd className="font-medium text-slate-800">{viewing.activeSessionCount}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Latest session created</dt>
              <dd className="font-medium text-slate-800">{formatDate(viewing.latestSessionAt)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Latest session expiry</dt>
              <dd className="font-medium text-slate-800">
                {formatDate(viewing.latestSessionExpiresAt)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Credential account</dt>
              <dd className="font-medium text-slate-800">
                {viewing.hasCredentialAccount ? "Yes (password hashed)" : "No"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Sign-in providers</dt>
              <dd className="font-medium text-slate-800">
                {viewing.providers.length ? viewing.providers.join(", ") : "—"}
              </dd>
            </div>
            {viewing.banned && (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Block reason</dt>
                <dd className="font-medium text-amber-800">{viewing.banReason ?? "—"}</dd>
              </div>
            )}
            <div className="sm:col-span-2">
              <dt className="text-slate-500">User ID</dt>
              <dd className="break-all font-mono text-[10px] text-slate-700">{viewing.id}</dd>
            </div>
          </dl>
        )}
      </FormDialog>

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel={
          pendingAction?.type === "delete"
            ? "Delete user"
            : pendingAction?.type === "block"
              ? "Block user"
              : pendingAction?.type === "role"
                ? pendingAction.role === "admin"
                  ? "Make Admin"
                  : "Demote to User"
                : "Unblock user"
        }
        description={
          pendingAction
            ? pendingAction.type === "delete"
              ? `Permanently delete "${pendingAction.user.name || pendingAction.user.email}"? Their sessions, credentials, and account will be removed from MongoDB. This cannot be undone.`
              : pendingAction.type === "block"
                ? `Block "${pendingAction.user.name || pendingAction.user.email}"? They will not be able to sign in and all active sessions will be revoked immediately.`
                : pendingAction.type === "role"
                  ? `Change the role of "${pendingAction.user.name || pendingAction.user.email}" from ${pendingAction.user.role} to ${pendingAction.role}? This updates real Better Auth access immediately and is audited.`
                  : `Unblock "${pendingAction.user.name || pendingAction.user.email}"? They will be able to sign in again.`
            : ""
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void confirmPendingAction()}
        open={pendingAction !== null}
        title={
          pendingAction?.type === "delete"
            ? "Delete user permanently?"
            : pendingAction?.type === "block"
              ? "Block this user?"
              : pendingAction?.type === "role"
                ? pendingAction.role === "admin"
                  ? "Promote this user to Admin?"
                  : "Demote this Admin to User?"
                : "Unblock this user?"
        }
        tone={
          pendingAction?.type === "delete" ||
          pendingAction?.type === "block" ||
          (pendingAction?.type === "role" && pendingAction.role === "user")
            ? "danger"
            : "default"
        }
      />

      <p className="text-[10px] leading-5 text-slate-500">
        Blocking and deleting users require a verified Super Admin session over the trusted
        origin. Passwords, password hashes, session tokens, and connection strings are never
        returned by the user-management API. Super Admin accounts are created only through
        the secure offline bootstrap process.
      </p>
    </>
  );
}
