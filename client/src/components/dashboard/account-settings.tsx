"use client";

// Live account settings page component shared by User, Admin and Super Admin
// settings routes. Loads the owner-scoped profile/preferences/sessions from the
// Express API, then composes small single-purpose cards for profile,
// preferences, password and active sessions. Every mutation is performed by
// its card through the shared browser API client; profile changes also refresh
// the shared auth session so the navbar/profile menu shows the new name.

import { useEffect, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { ProfileSettingsCard } from "@/components/account-settings/profile-settings-card";
import { PreferencesSettingsCard } from "@/components/account-settings/preferences-settings-card";
import { PasswordSecurityCard } from "@/components/account-settings/password-security-card";
import { ActiveSessionsCard } from "@/components/account-settings/active-sessions-card";
import {
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  fetchAccountOverview,
  type AccountOverview,
  type AccountPreferences,
  type AccountProfile,
} from "@/lib/account-settings-api";
import { useAuthSession } from "@/lib/auth-session";

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

export function AccountSettings({
  eyebrow = "Account",
  title = "Profile & Settings",
  description = "Manage your profile information, account preferences, password and active sessions. Changes are saved to your MongoDB account through the authenticated API.",
  showPreferences = true,
}: {
  eyebrow?: string;
  title?: string;
  description?: string;
  showPreferences?: boolean;
}) {
  const { refresh: refreshAuthSession } = useAuthSession();
  const [overview, setOverview] = useState<AccountOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchAccountOverview(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setOverview(data);
          setLoadError("");
        }
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setLoadError(
          errorMessage(caught, "Unable to load account settings from MongoDB.")
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function reloadAccount() {
    setReloading(true);
    setLoadError("");
    try {
      const data = await fetchAccountOverview();
      setOverview(data);
    } catch (caught) {
      setLoadError(
        errorMessage(caught, "Unable to load account settings from MongoDB.")
      );
    } finally {
      setReloading(false);
    }
  }

  function handleProfileUpdated(
    profile: AccountProfile,
    preferences: AccountPreferences
  ) {
    setOverview((previous) =>
      previous ? { ...previous, profile, preferences } : previous
    );
    // Keep the public navbar/dashboard header in sync with the saved name.
    void refreshAuthSession();
  }

  function handlePreferencesUpdated(preferences: AccountPreferences) {
    setOverview((previous) =>
      previous ? { ...previous, preferences } : previous
    );
  }

  async function handleSessionsChanged() {
    const data = await fetchAccountOverview();
    setOverview((previous) =>
      previous ? { ...previous, sessions: data.sessions } : data
    );
  }

  return (
    <>
      <PageHeader
        actions={
          <Button
            className="h-9 px-3.5 text-xs"
            disabled={loading || reloading}
            onClick={() => void reloadAccount()}
            type="button"
            variant="outline"
          >
            {loading || reloading ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            Refresh
          </Button>
        }
        description={description}
        eyebrow={eyebrow}
        title={title}
      />

      {loading ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <LoadingState label="Loading account settings from MongoDB…" />
        </section>
      ) : loadError && !overview ? (
        <ErrorState
          action={
            <Button
              className="h-9 px-3.5 text-xs"
              onClick={() => void reloadAccount()}
              type="button"
            >
              Try again
            </Button>
          }
          message={loadError}
          title="Account settings could not be loaded"
        />
      ) : overview ? (
        <>
          {loadError && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
              role="alert"
            >
              {loadError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ProfileSettingsCard
              onProfileUpdated={handleProfileUpdated}
              profile={overview.profile}
            />
            {showPreferences && (
              <PreferencesSettingsCard
                onPreferencesUpdated={handlePreferencesUpdated}
                preferences={overview.preferences}
              />
            )}
          </div>
          <PasswordSecurityCard />
          <ActiveSessionsCard
            onSessionsChanged={handleSessionsChanged}
            sessions={overview.sessions}
          />
        </>
      ) : null}
    </>
  );
}
