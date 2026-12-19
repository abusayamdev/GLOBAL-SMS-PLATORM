"use client";

// Password & security card. Calls the owner-scoped password endpoint which
// delegates to Better Auth changePassword (current password verification +
// Better Auth-compatible hash). Plain passwords are sent only in the request
// body, never logged or persisted by this component.

import { useState, type FormEvent } from "react";
import { KeyRound, LoaderCircle, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeAccountPassword } from "@/lib/account-settings-api";

export function PasswordSecurityCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setError("New password must be 8 to 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("New password must be different from your current password.");
      return;
    }
    setBusy(true);
    try {
      await changeAccountPassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice(
        "Password updated successfully. Other active sessions stay signed in until you revoke them below."
      );
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to update password."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
      <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-900">
            Password &amp; security
          </CardTitle>
          <CardDescription className="mt-1 text-[10px] leading-4">
            Verify your current password and set a new Better Auth-compatible
            credential. Other sessions are managed in Active sessions below.
          </CardDescription>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex size-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 [&_svg]:size-4"
        >
          <Lock />
        </span>
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-current-password"
              >
                Current password
              </Label>
              <Input
                autoComplete="current-password"
                className="h-9 text-xs"
                disabled={busy}
                id="settings-current-password"
                onChange={(event) => setCurrentPassword(event.target.value)}
                type="password"
                value={currentPassword}
              />
            </div>
            <div className="grid gap-1.5">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-new-password"
              >
                New password
              </Label>
              <Input
                autoComplete="new-password"
                className="h-9 text-xs"
                disabled={busy}
                id="settings-new-password"
                onChange={(event) => setNewPassword(event.target.value)}
                type="password"
                value={newPassword}
              />
              <p className="text-[10px] text-slate-500">
                Use 8 to 128 characters.
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-confirm-password"
              >
                Confirm new password
              </Label>
              <Input
                autoComplete="new-password"
                className="h-9 text-xs"
                disabled={busy}
                id="settings-confirm-password"
                onChange={(event) => setConfirmPassword(event.target.value)}
                type="password"
                value={confirmPassword}
              />
            </div>
          </div>
          {error && (
            <p className="mt-2 text-[11px] text-red-700" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <div
              className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
              role="status"
            >
              {notice}
            </div>
          )}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button
              className="h-9 px-3.5 text-xs"
              disabled={busy}
              type="submit"
              variant="outline"
            >
              {busy ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <KeyRound aria-hidden="true" />
              )}
              {busy ? "Updating…" : "Update password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
