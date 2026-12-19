"use client";

// Profile information card for the live account settings page. Name updates go
// through the Better Auth-compatible API; profileNote is stored on the same
// owner-scoped user document. Email/role remain server-managed and read-only.

import { useState, type FormEvent } from "react";
import { LoaderCircle, UserRound } from "lucide-react";
import { ProfileAvatarEditor } from "@/components/account-settings/profile-avatar";
import { StatusBadge } from "@/components/dashboard/primitives";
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
import {
  updateAccountProfile,
  type AccountPreferences,
  type AccountProfile,
} from "@/lib/account-settings-api";

export function ProfileSettingsCard({
  profile,
  onProfileUpdated,
}: {
  profile: AccountProfile;
  onProfileUpdated: (
    profile: AccountProfile,
    preferences: AccountPreferences
  ) => void;
}) {
  const [name, setName] = useState(profile.name);
  const [profileNote, setProfileNote] = useState(profile.profileNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const cleanName = name.trim();
    const cleanNote = profileNote.trim();
    if (!cleanName || cleanName.length > 100) {
      setError("Name must be 1 to 100 characters.");
      return;
    }
    if (cleanNote.length > 300) {
      setError("Short note must be 300 characters or fewer.");
      return;
    }
    setBusy(true);
    try {
      const result = await updateAccountProfile({
        name: cleanName,
        profileNote: cleanNote,
      });
      onProfileUpdated(result.profile, result.preferences);
      setNotice(result.changed ? "Profile saved." : "No profile changes to save.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to update profile."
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
            Profile information
          </CardTitle>
          <CardDescription className="mt-1 text-[10px] leading-4">
            Saved to your MongoDB account record through the authenticated API.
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
        <ProfileAvatarEditor
          onProfileUpdated={onProfileUpdated}
          profile={profile}
        />
        <form className="mt-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-name"
              >
                Full name
              </Label>
              <Input
                className="h-9 text-xs"
                disabled={busy}
                id="settings-name"
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
                type="text"
                value={name}
              />
            </div>
            <div className="grid gap-1.5">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-email"
              >
                Email address
              </Label>
              <Input
                className="h-9 text-xs"
                id="settings-email"
                readOnly
                type="email"
                value={profile.email}
              />
              <p className="text-[10px] text-slate-500">
                Email changes are not available in this phase.
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-role"
              >
                Account role
              </Label>
              <Input
                className="h-9 text-xs"
                id="settings-role"
                readOnly
                type="text"
                value={profile.role.replace("_", " ")}
              />
              <p className="text-[10px] text-slate-500">
                Roles are assigned server-side and cannot be changed here.
              </p>
            </div>
            <div className="grid gap-1.5">
              <span className="text-[11px] font-semibold text-slate-700">
                Account status
              </span>
              <div className="flex h-9 items-center gap-2">
                <StatusBadge
                  status={profile.emailVerified ? "verified" : "unverified"}
                  label={profile.emailVerified ? "Email verified" : "Email unverified"}
                />
              </div>
              <p className="text-[10px] text-slate-500">
                {profile.loginCount !== null
                  ? `${profile.loginCount} recorded sign-in${profile.loginCount === 1 ? "" : "s"}.`
                  : "Login count will appear after the next sign-in."}
              </p>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-bio"
              >
                Short profile note
              </Label>
              <Textarea
                className="min-h-20 text-xs"
                disabled={busy}
                id="settings-bio"
                maxLength={300}
                onChange={(event) => setProfileNote(event.target.value)}
                placeholder="Optional profile note saved with your account"
                value={profileNote}
              />
              <p className="text-[10px] text-slate-500">
                Optional, up to 300 characters.
              </p>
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
            >
              {busy && (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              )}
              {busy ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
