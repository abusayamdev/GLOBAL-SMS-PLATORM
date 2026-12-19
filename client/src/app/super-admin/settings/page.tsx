"use client";

import { useState, type FormEvent } from "react";
import { Lock, Mail, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { DemoTag, PageHeader, StatusBadge } from "@/components/dashboard/primitives";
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

export default function SuperAdminSettingsPage() {
  const [platformName, setPlatformName] = useState("Global SMS Management Platform");
  const [supportHours, setSupportHours] = useState("Not published yet");
  const [notice, setNotice] = useState("");
  const [preferenceNotice, setPreferenceNotice] = useState("");

  function handleGeneralSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(
      "UI preview only — platform settings are not persisted because a platform-settings API has not been implemented."
    );
  }

  function handleSecuritySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPreferenceNotice(
      "UI preview only — security preferences are not applied to the authentication backend from this screen."
    );
  }

  return (
    <>
      <PageHeader
        description="A structured preview of platform settings. Nothing on this screen changes real configuration — values shown are placeholders for a future settings API."
        eyebrow="Platform Settings"
        actions={<DemoTag />}
        title="Platform Settings"
      />

      {notice && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">General platform</CardTitle>
              <CardDescription className="mt-1 text-[10px] leading-4">
                Public identity and support placeholders.
              </CardDescription>
            </div>
            <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4">
              <SlidersHorizontal />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <form onSubmit={handleGeneralSubmit}>
              <div className="grid gap-3">
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="platform-name">
                    Platform display name
                  </Label>
                  <Input
                    className="h-9 text-xs"
                    id="platform-name"
                    onChange={(event) => setPlatformName(event.target.value)}
                    type="text"
                    value={platformName}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="support-hours">
                    Support hours (placeholder)
                  </Label>
                  <Input
                    className="h-9 text-xs"
                    id="support-hours"
                    onChange={(event) => setSupportHours(event.target.value)}
                    type="text"
                    value={supportHours}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="platform-email-provider">
                    Email verification provider
                  </Label>
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                    <Mail aria-hidden="true" className="size-3.5 text-slate-500" />
                    <span>Not configured in this design preview</span>
                    <StatusBadge status="pending" label="Provider not set" />
                  </div>
                  <p className="text-[10px] leading-5 text-slate-500">
                    Verification is only required when a real provider adapter is configured
                    and tested. Until then, no verification email is claimed as sent.
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button className="h-9 px-3.5 text-xs" type="submit">
                  Save general settings preview
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">Security &amp; session policy</CardTitle>
              <CardDescription className="mt-1 text-[10px] leading-4">
                Read-only preview of security configuration and placeholders.
              </CardDescription>
            </div>
            <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 [&_svg]:size-4">
              <Lock />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <form onSubmit={handleSecuritySubmit}>
              <div className="grid gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input className="size-4 accent-blue-600" defaultChecked type="checkbox" />
                  Enforce active account status on every protected request (preview)
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input className="size-4 accent-blue-600" defaultChecked type="checkbox" />
                  Require confirmation before sensitive role changes (preview)
                </label>
                <div className="grid gap-1.5">
                  <Label className="text-[11px] font-semibold text-slate-700" htmlFor="settings-support-contact">
                    Support contact placeholder
                  </Label>
                  <Input
                    className="h-9 text-xs"
                    id="settings-support-contact"
                    placeholder="support@example.test (not published)"
                    readOnly
                    type="text"
                    value="support@example.test (not published)"
                  />
                  <p className="text-[10px] leading-5 text-slate-500">
                    Do not publish a support address until it is approved and configured.
                  </p>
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
                  Save security preview
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <section
        className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-[11px] leading-5 text-slate-600 shadow-xs"
        aria-labelledby="settings-boundary-title"
      >
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
        <div>
          <h2 id="settings-boundary-title" className="text-sm font-semibold text-slate-900">
            Configuration boundary
          </h2>
          <p className="mt-1">
            Real platform settings will be delivered in a later approved phase. This page
            demonstrates the settings layout, form states and confirmation patterns without
            claiming any configuration behavior that has not been implemented.
          </p>
        </div>
      </section>
    </>
  );
}
