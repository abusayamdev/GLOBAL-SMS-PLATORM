"use client";

// Super Admin SMS provider readiness card. Shows safe provider status from
// server environment configuration (mock test provider vs Twilio). Credentials
// are configured only in server env vars; no secret value is fetched or shown.

import { useEffect, useState } from "react";
import { LoaderCircle, RadioTower, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/dashboard/primitives";
import {
  fetchSmsProviderStatus,
  type SmsProviderStatus,
} from "@/lib/sms-api";

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

export function SmsProviderStatusCard() {
  const [status, setStatus] = useState<SmsProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchSmsProviderStatus(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setStatus(data);
          setError("");
        }
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setError(
          errorMessage(caught, "SMS provider status could not be loaded.")
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function reload() {
    setReloading(true);
    setError("");
    try {
      setStatus(await fetchSmsProviderStatus());
    } catch (caught) {
      setError(
        errorMessage(caught, "SMS provider status could not be loaded.")
      );
    } finally {
      setReloading(false);
    }
  }

  return (
    <Card className="gap-0 border border-slate-200 py-0 shadow-xs">
      <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-900">
            SMS provider settings
          </CardTitle>
          <CardDescription className="mt-1 text-[10px] leading-4">
            Server-side SMS provider readiness. Twilio secrets live only in
            server environment variables and are never stored in MongoDB or sent
            to this browser.
          </CardDescription>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4"
        >
          <RadioTower />
        </span>
      </CardHeader>
      <CardContent className="grid gap-3 p-4 pt-2">
        {loading ? (
          <LoadingState label="Loading SMS provider status…" />
        ) : error && !status ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void reload()}
                type="button"
              >
                Try again
              </Button>
            }
            message={error}
            title="SMS provider status could not be loaded"
          />
        ) : status ? (
          <>
            {error && (
              <div
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
                role="alert"
              >
                {error}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={status.live ? "success" : "warning"}>
                {status.provider === "twilio" ? "Twilio" : "Mock test provider"}
              </Badge>
              <Badge variant={status.live ? "success" : "warning"}>
                {status.live ? "Live mode" : "Test mode"}
              </Badge>
              <Badge variant={status.configured ? "success" : "danger"}>
                {status.configured ? "Configured" : "Not configured"}
              </Badge>
            </div>
            <p className="text-[11px] leading-5 text-slate-600">{status.note}</p>

            {status.missing.length > 0 && (
              <div
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
                role="alert"
              >
                Missing server environment variables:{" "}
                <span className="font-mono text-[10px]">
                  {status.missing.join(", ")}
                </span>
              </div>
            )}

            {status.checks.length > 0 && (
              <ul className="m-0 grid list-none gap-2 p-0">
                {status.checks.map((check) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2"
                    key={check.key}
                  >
                    <span className="grid gap-0.5">
                      <span className="text-[11px] font-semibold text-slate-800">
                        {check.label}
                        {check.optional ? " (optional)" : ""}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {check.env}
                      </span>
                    </span>
                    <Badge variant={check.configured ? "success" : "warning"}>
                      {check.configured ? "Configured" : "Not set"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <p className="inline-flex items-start gap-1.5 text-[10px] leading-5 text-slate-500">
                <ShieldCheck
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-emerald-600"
                />
                Configure server env values only in local/deployment secrets;
                never place Twilio credentials in client env or commit them.
                Mock is the default and sends no real SMS. Twilio trial
                accounts can only send to recipient numbers verified in the
                Twilio Console.
              </p>
              <Button
                className="h-8 px-3 text-[11px]"
                disabled={reloading}
                onClick={() => void reload()}
                type="button"
                variant="outline"
              >
                {reloading ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                ) : (
                  <RefreshCw aria-hidden="true" />
                )}
                Refresh status
              </Button>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
