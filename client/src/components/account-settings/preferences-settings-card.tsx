"use client";

// Account preferences card. Notification toggles and timezone are persisted on
// the authenticated user's MongoDB document via the owner-scoped API.

import { useState, type FormEvent } from "react";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  updateAccountPreferences,
  type AccountPreferences,
} from "@/lib/account-settings-api";

const TIMEZONES = [
  { value: "UTC", label: "UTC" },
  { value: "Asia/Dhaka", label: "Asia/Dhaka" },
  { value: "Europe/London", label: "Europe/London" },
] as const;

export function PreferencesSettingsCard({
  preferences,
  onPreferencesUpdated,
}: {
  preferences: AccountPreferences;
  onPreferencesUpdated: (preferences: AccountPreferences) => void;
}) {
  const [reportNotifications, setReportNotifications] = useState(
    preferences.reportNotifications
  );
  const [securityReminders, setSecurityReminders] = useState(
    preferences.securityReminders
  );
  const [productAnnouncements, setProductAnnouncements] = useState(
    preferences.productAnnouncements
  );
  const [timezone, setTimezone] = useState(preferences.timezone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await updateAccountPreferences({
        reportNotifications,
        securityReminders,
        productAnnouncements,
        timezone,
      });
      onPreferencesUpdated(result.preferences);
      setNotice("Preferences saved.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to update preferences."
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
            Account preferences
          </CardTitle>
          <CardDescription className="mt-1 text-[10px] leading-4">
            Notification and regional preferences saved to your account.
          </CardDescription>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 [&_svg]:size-4"
        >
          <SlidersHorizontal />
        </span>
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <form onSubmit={handleSubmit}>
          <div className="grid gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={reportNotifications}
                disabled={busy}
                id="settings-report-notifications"
                onCheckedChange={(checked) =>
                  setReportNotifications(checked === true)
                }
              />
              <Label
                className="text-xs font-normal text-slate-700"
                htmlFor="settings-report-notifications"
              >
                Email me operational report notifications
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={securityReminders}
                disabled={busy}
                id="settings-security-reminders"
                onCheckedChange={(checked) =>
                  setSecurityReminders(checked === true)
                }
              />
              <Label
                className="text-xs font-normal text-slate-700"
                htmlFor="settings-security-reminders"
              >
                Show security reminders in the dashboard
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={productAnnouncements}
                disabled={busy}
                id="settings-product-announcements"
                onCheckedChange={(checked) =>
                  setProductAnnouncements(checked === true)
                }
              />
              <Label
                className="text-xs font-normal text-slate-700"
                htmlFor="settings-product-announcements"
              >
                Product update announcements
              </Label>
            </div>
            <div className="grid gap-1.5">
              <Label
                className="text-[11px] font-semibold text-slate-700"
                htmlFor="settings-timezone"
              >
                Preferred timezone
              </Label>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                disabled={busy}
                id="settings-timezone"
                onChange={(event) => setTimezone(event.target.value)}
                value={timezone}
              >
                {TIMEZONES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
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
              {busy && (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              )}
              {busy ? "Saving…" : "Save preferences"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
