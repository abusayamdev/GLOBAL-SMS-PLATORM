"use client";

// Reusable dynamic country-code phone input. The user chooses any country from
// the static ISO/dial-code catalogue and enters a national number; the component
// emits a normalized E.164 value (+<dialCode><national>) so callers never need
// to ask users to type the country code manually.

import { useState } from "react";
import { Globe2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  COUNTRY_CALLING_CODES,
  DEFAULT_COUNTRY_ISO2,
  buildE164Phone,
  countryFlag,
  findCountryByIso2,
  parsePhoneToCountryParts,
} from "@/lib/country-calling-codes";
import { cn } from "cn";

export function PhoneNumberInput({
  id = "phone-number",
  label = "Phone number",
  initialValue = "",
  defaultIso2 = DEFAULT_COUNTRY_ISO2,
  disabled = false,
  error = "",
  hint = "",
  placeholder = "National number",
  onChange,
}: {
  id?: string;
  label?: string;
  initialValue?: string;
  defaultIso2?: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
  placeholder?: string;
  onChange: (e164: string) => void;
}) {
  const initial = parsePhoneToCountryParts(initialValue, defaultIso2);
  const [iso2, setIso2] = useState(initial.iso2);
  const [localNumber, setLocalNumber] = useState(initial.localNumber);
  const selectedCountry =
    findCountryByIso2(iso2) ?? findCountryByIso2(DEFAULT_COUNTRY_ISO2);
  const dialCode = selectedCountry?.dialCode ?? "880";
  const e164 = buildE164Phone(selectedCountry?.iso2 ?? iso2, localNumber);

  function emit(nextIso2: string, nextLocal: string) {
    onChange(buildE164Phone(nextIso2, nextLocal));
  }

  return (
    <div className="grid gap-1.5">
      <Label
        className="text-[11px] font-semibold text-slate-700"
        htmlFor={`${id}-local`}
      >
        {label}
      </Label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm"
          >
            {countryFlag(selectedCountry?.iso2 ?? iso2)}
          </span>
          <select
            aria-label="Country calling code"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-2 pl-8 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15 disabled:opacity-60"
            disabled={disabled}
            onChange={(event) => {
              const nextIso2 = event.target.value;
              setIso2(nextIso2);
              emit(nextIso2, localNumber);
            }}
            value={selectedCountry?.iso2 ?? iso2}
          >
            {COUNTRY_CALLING_CODES.map((country) => (
              <option key={country.iso2} value={country.iso2}>
                {country.name} (+{country.dialCode})
              </option>
            ))}
          </select>
        </div>
        <div
          className={cn(
            "flex h-9 items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:border-blue-500 focus-within:ring-3 focus-within:ring-blue-500/15",
            error ? "border-red-300" : "border-slate-200",
            disabled && "opacity-60"
          )}
        >
          <span className="inline-flex h-full shrink-0 items-center gap-1 border-r border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-600">
            <Globe2 aria-hidden="true" className="size-3.5 text-slate-400" />+
            {dialCode}
          </span>
          <Input
            aria-invalid={error ? true : undefined}
            aria-label={`${label} without country code`}
            autoComplete="tel-national"
            className="h-8 min-w-0 flex-1 rounded-none border-0 bg-transparent px-2.5 text-xs shadow-none focus-visible:border-0 focus-visible:ring-0"
            disabled={disabled}
            id={`${id}-local`}
            inputMode="tel"
            onChange={(event) => {
              const nextLocal = event.target.value.replace(/[^\d\s()-]/g, "");
              setLocalNumber(nextLocal);
              emit(selectedCountry?.iso2 ?? iso2, nextLocal);
            }}
            placeholder={placeholder}
            type="tel"
            value={localNumber}
          />
        </div>
      </div>
      <p className="text-[10px] leading-4 text-slate-500">
        {e164
          ? `International format: ${e164}`
          : "Choose a country and enter the national number without the country code."}
      </p>
      {hint && !error && (
        <p className="text-[10px] leading-4 text-slate-500">{hint}</p>
      )}
      {error && (
        <p className="text-[11px] text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
