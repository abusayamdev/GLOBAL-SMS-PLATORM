"use client";

// Active sessions card. Lists the signed-in user's own active Better Auth
// sessions (safe metadata only; no session tokens) and lets them revoke one
// other device or all other devices. The current browser session is preserved.

import { useState } from "react";
import { LoaderCircle, LogOut, MonitorSmartphone, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  describeSessionDevice,
  formatAccountDate,
  revokeAccountSession,
  revokeOtherAccountSessions,
  type AccountSession,
} from "@/lib/account-settings-api";

type ConfirmTarget =
  | { type: "one"; session: AccountSession }
  | { type: "others"; count: number }
  | null;

export function ActiveSessionsCard({
  sessions,
  onSessionsChanged,
}: {
  sessions: { total: number; items: AccountSession[] };
  onSessionsChanged: () => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const busy = busyId !== null || revokingOthers;
  const otherSessions = sessions.items.filter((session) => !session.current);

  async function handleRevokeOne(session: AccountSession) {
    setConfirmTarget(null);
    setBusyId(session.id);
    setError("");
    setNotice("");
    try {
      await revokeAccountSession(session.id);
      setNotice("Session revoked. That device will need to sign in again.");
      await onSessionsChanged();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to revoke session."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeOthers() {
    setConfirmTarget(null);
    setRevokingOthers(true);
    setError("");
    setNotice("");
    try {
      const result = await revokeOtherAccountSessions();
      setNotice(
        `Signed out from ${result.revokedCount} other session${result.revokedCount === 1 ? "" : "s"}.`
      );
      await onSessionsChanged();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to revoke other sessions."
      );
    } finally {
      setRevokingOthers(false);
    }
  }

  const confirmDescription =
    confirmTarget?.type === "one"
      ? `Revoke the session for ${describeSessionDevice(confirmTarget.session.userAgent)}? That device will need to sign in again.`
      : confirmTarget?.type === "others"
        ? `Sign out from ${confirmTarget.count} other active session${confirmTarget.count === 1 ? "" : "s"}? Your current session will stay signed in.`
        : "";

  return (
    <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
      <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-900">
            Active sessions
          </CardTitle>
          <CardDescription className="mt-1 text-[10px] leading-4">
            Devices currently signed in to your account. Session tokens are
            never shown or sent to the browser.
          </CardDescription>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4"
        >
          <MonitorSmartphone />
        </span>
      </CardHeader>
      <CardContent className="grid gap-3 p-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] text-slate-500">
            {sessions.total} active session{sessions.total === 1 ? "" : "s"} for
            your account.
          </p>
          <Button
            className="h-8 px-3 text-[11px]"
            disabled={busy || otherSessions.length === 0}
            onClick={() =>
              setConfirmTarget({ type: "others", count: otherSessions.length })
            }
            type="button"
            variant="outline"
          >
            {revokingOthers ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <LogOut aria-hidden="true" />
            )}
            Sign out other sessions
          </Button>
        </div>

        {sessions.items.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500">
            <RefreshCw
              aria-hidden="true"
              className="mx-auto mb-1.5 size-4 text-slate-400"
            />
            No active sessions found. Refresh the page or sign in again.
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-2 p-0">
            {sessions.items.map((session) => (
              <li
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                key={session.id}
              >
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[11px] font-semibold text-slate-800">
                      {describeSessionDevice(session.userAgent)}
                    </strong>
                    {session.current && (
                      <Badge variant="success">Current session</Badge>
                    )}
                  </div>
                  <span className="text-[10px] leading-4 text-slate-500">
                    Signed in {formatAccountDate(session.createdAt)}
                  </span>
                  <span className="text-[10px] leading-4 text-slate-500">
                    Expires {formatAccountDate(session.expiresAt)}
                  </span>
                  {session.userAgent && (
                    <span
                      className="max-w-full truncate text-[10px] text-slate-400"
                      title={session.userAgent}
                    >
                      {session.userAgent}
                    </span>
                  )}
                </div>
                {!session.current && (
                  <Button
                    className="h-8 px-3 text-[11px]"
                    disabled={busy}
                    onClick={() => setConfirmTarget({ type: "one", session })}
                    type="button"
                    variant="destructive"
                  >
                    {busyId === session.id ? (
                      <LoaderCircle aria-hidden="true" className="animate-spin" />
                    ) : null}
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {error && (
          <p className="text-[11px] text-red-700" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <div
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
            role="status"
          >
            {notice}
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel={
          confirmTarget?.type === "one"
            ? "Revoke session"
            : "Sign out other sessions"
        }
        description={confirmDescription}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget?.type === "one") {
            void handleRevokeOne(confirmTarget.session);
          } else if (confirmTarget?.type === "others") {
            void handleRevokeOthers();
          }
        }}
        open={confirmTarget !== null}
        title={
          confirmTarget?.type === "one"
            ? "Revoke this session?"
            : "Sign out other sessions?"
        }
        tone="danger"
      />
    </Card>
  );
}
