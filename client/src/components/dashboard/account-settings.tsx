"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Lock, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader } from "@/components/dashboard/primitives";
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
import { Textarea } from "@/components/ui/textarea";
import { fetchServerSession } from "@/lib/server-session";

export function AccountSettings({
  eyebrow = "Account",
  title = "Profile & Settings",
  description = "Review your profile, preferences and password/security controls. Profile edits and password changes are UI previews and are not connected to the authentication backend yet.",
  showPreferences = true,
}: {
  eyebrow?: string;
  title?: string;
  description?: string;
  showPreferences?: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("user");
  const [bio, setBio] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [preferenceNotice, setPreferenceNotice] = useState("");
  const [securityNotice, setSecurityNotice] = useState("");
  const [securityError, setSecurityError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    let active = true;
    void fetchServerSession().then((result) => {
      if (!active || result.status !== "authenticated") return;
      setName(result.session.user.name ?? "");
      setEmail(result.session.user.email);
      setRole(result.session.user.role);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileNotice(
      "UI preview only — profile changes are not saved because a profile update endpoint is not implemented yet."
    );
  }

  function handlePreferencesSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPreferenceNotice(
      "UI preview only — preferences are not persisted to any backend yet."
    );
  }

  function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSecurityNotice("");
    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      setSecurityError(
        "Enter your current password and a new password of 8 to 128 characters."
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setSecurityError("New password and confirmation do not match.");
      return;
    }
    setSecurityError("");
    setSecurityNotice(
      "UI preview only — password changes are not submitted. Existing authentication behavior is unchanged."
    );
  }

  return (
    <>
      <PageHeader description={description} eyebrow={eyebrow} title={title} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">
                Profile information
              </CardTitle>
              <CardDescription className="mt-1 text-[10px] leading-4">
                Values marked as preview are not saved from this screen.
              </CardDescription>
            </div>
            <span
              aria-hidden="true"
              className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4"
            >
              <UserRound />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <form onSubmit={handleProfileSubmit}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-name">
                    Full name
                  </Label>
                  <Input
                    className="h-9 text-xs"
                    id="settings-name"
                    onChange={(event) => setName(event.target.value)}
                    type="text"
                    value={name}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-email">
                    Email address
                  </Label>
                  <Input
                    className="h-9 text-xs"
                    id="settings-email"
                    readOnly
                    type="email"
                    value={email}
                  />
                  <p className="text-[10px] text-slate-500">
                    Email changes are not available in this preview.
                  </p>
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-role">
                    Account role
                  </Label>
                  <Input
                    className="h-9 text-xs"
                    id="settings-role"
                    readOnly
                    type="text"
                    value={role.replace("_", " ")}
                  />
                  <p className="text-[10px] text-slate-500">
                    Roles are assigned server-side and cannot be changed here.
                  </p>
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-bio">
                    Short note (preview)
                  </Label>
                  <Textarea
                    className="min-h-20 text-xs"
                    id="settings-bio"
                    onChange={(event) => setBio(event.target.value)}
                    placeholder="Optional profile note for preview only"
                    value={bio}
                  />
                </div>
              </div>
              {profileNotice && (
                <div
                  className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
                  role="status"
                >
                  {profileNotice}
                </div>
              )}
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button className="h-9 px-3.5 text-xs" type="submit">
                  Save profile preview
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {showPreferences && (
          <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
            <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-900">
                  Account preferences
                </CardTitle>
                <CardDescription className="mt-1 text-[10px] leading-4">
                  Demo controls for notification and regional preferences.
                </CardDescription>
              </div>
              <span
                aria-hidden="true"
                className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 [&_svg]:size-4"
              >
                <ShieldCheck />
              </span>
            </CardHeader>
            <CardContent className="p-4 pt-2">
              <form onSubmit={handlePreferencesSubmit}>
                <div className="grid gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input className="size-4 accent-blue-600" defaultChecked type="checkbox" />
                    Email me operational report notifications (preview)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input className="size-4 accent-blue-600" defaultChecked type="checkbox" />
                    Show security reminders in the dashboard (preview)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input className="size-4 accent-blue-600" type="checkbox" />
                    Product update announcements (preview)
                  </label>
                  <div className="grid gap-1.5">
                    <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-timezone">
                      Preferred timezone
                    </Label>
                    <select
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                      defaultValue="UTC"
                      id="settings-timezone"
                    >
                      <option value="UTC">UTC (preview)</option>
                      <option value="Asia/Dhaka">Asia/Dhaka (preview)</option>
                      <option value="Europe/London">Europe/London (preview)</option>
                    </select>
                  </div>
                </div>
                {preferenceNotice && (
                  <div
                    className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
                    role="status"
                  >
                    {preferenceNotice}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button className="h-9 px-3.5 text-xs" type="submit" variant="outline">
                    Save preferences preview
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
        <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
          <div>
            <CardTitle className="text-sm font-semibold text-slate-900">
              Password &amp; security
            </CardTitle>
            <CardDescription className="mt-1 text-[10px] leading-4">
              Password changes are not wired in this design phase; existing login and
              registration stay unchanged.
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
          <form onSubmit={handlePasswordSubmit}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5 sm:col-span-2">
                <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-current-password">
                  Current password
                </Label>
                <Input
                  autoComplete="current-password"
                  className="h-9 text-xs"
                  id="settings-current-password"
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  type="password"
                  value={currentPassword}
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-new-password">
                  New password
                </Label>
                <Input
                  autoComplete="new-password"
                  className="h-9 text-xs"
                  id="settings-new-password"
                  onChange={(event) => setNewPassword(event.target.value)}
                  type="password"
                  value={newPassword}
                />
                <p className="text-[10px] text-slate-500">
                  Use 8 to 128 characters (preview validation).
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-confirm-password">
                  Confirm new password
                </Label>
                <Input
                  autoComplete="new-password"
                  className="h-9 text-xs"
                  id="settings-confirm-password"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  type="password"
                  value={confirmPassword}
                />
              </div>
            </div>
            {securityError && (
              <p className="mt-2 text-[11px] text-red-700" role="alert">
                {securityError}
              </p>
            )}
            {securityNotice && (
              <div
                className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
                role="status"
              >
                {securityNotice}
              </div>
            )}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button className="h-9 px-3.5 text-xs" type="submit" variant="outline">
                <KeyRound aria-hidden="true" />
                Update password preview
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
