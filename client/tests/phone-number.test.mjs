import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COUNTRY_CALLING_CODES,
  buildE164Phone,
  countryFlag,
  parsePhoneToCountryParts,
} from "../src/lib/country-calling-codes.ts";

describe("country calling code catalogue and E.164 phone helpers", () => {
  it("contains a broad all-country catalogue with unique ISO codes and valid dial codes", () => {
    assert.equal(COUNTRY_CALLING_CODES.length >= 240, true);
    const isoCodes = new Set(COUNTRY_CALLING_CODES.map((country) => country.iso2));
    assert.equal(isoCodes.size, COUNTRY_CALLING_CODES.length);
    for (const country of COUNTRY_CALLING_CODES) {
      assert.match(country.iso2, /^[A-Z]{2}$/);
      assert.match(country.dialCode, /^[1-9]\d{0,3}$/);
      assert.equal(country.name.length > 0, true);
    }
    const bangladesh = COUNTRY_CALLING_CODES.find((country) => country.iso2 === "BD");
    assert.deepEqual(bangladesh, { iso2: "BD", name: "Bangladesh", dialCode: "880" });
    assert.equal(countryFlag("BD"), "🇧🇩");
  });

  it("builds E.164 values from dynamic country choice and strips national trunk zeros", () => {
    assert.equal(buildE164Phone("BD", "01711000001"), "+8801711000001");
    assert.equal(buildE164Phone("GB", "07911 123456"), "+447911123456");
    assert.equal(buildE164Phone("US", "(415) 555-0100"), "+14155550100");
    assert.equal(buildE164Phone("AE", "0501234567"), "+971501234567");
    assert.equal(buildE164Phone("BD", ""), "");
    assert.equal(buildE164Phone("BD", "000"), "");
  });

  it("parses stored E.164/national phone values back into country + national parts", () => {
    assert.deepEqual(parsePhoneToCountryParts("+8801711000001"), {
      iso2: "BD",
      localNumber: "1711000001",
    });
    assert.deepEqual(parsePhoneToCountryParts("+447911123456"), {
      iso2: "GB",
      localNumber: "7911123456",
    });
    assert.deepEqual(parsePhoneToCountryParts("+12425551234"), {
      iso2: "BS",
      localNumber: "5551234",
    });
    assert.deepEqual(parsePhoneToCountryParts("01711000001"), {
      iso2: "BD",
      localNumber: "01711000001",
    });
    assert.deepEqual(parsePhoneToCountryParts("", "US"), {
      iso2: "US",
      localNumber: "",
    });
  });
});
