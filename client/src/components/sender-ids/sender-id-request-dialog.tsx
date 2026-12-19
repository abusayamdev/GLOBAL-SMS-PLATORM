"use client";

// Sender ID request form dialog (shadcn FormDialog/Input/Label/Button).
// Keeps local form state, reads an optional evidence image as a base64 data
// URL, validates image type/size client-side, and hands payload to the page
// which performs the real API request (server uploads images to ImgBB).

import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { FormDialog } from "@/components/dashboard/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export type SenderIdRequestPayload = {
  name: string;
  country: string;
  imageDataUrl?: string;
};

export function SenderIdRequestDialog({
  busy = false,
  error = "",
  onCancel,
  onSubmit,
}: {
  busy?: boolean;
  error?: string;
  onCancel: () => void;
  onSubmit: (payload: SenderIdRequestPayload) => void;
}) {
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>();
  const [imageName, setImageName] = useState("");
  const [localError, setLocalError] = useState("");

  function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setLocalError("");
    if (!ALLOWED_TYPES.includes(file.type)) {
      setLocalError("Choose a PNG, JPG, WEBP, or GIF image file.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setLocalError("Evidence image must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
        setImageName(file.name);
      }
    };
    reader.onerror = () => setLocalError("The selected image could not be read.");
    reader.readAsDataURL(file);
  }

  function handleSubmit() {
    const cleanName = name.trim().toUpperCase();
    const cleanCountry = country.trim();
    if (!cleanName || cleanName.length > 11 || !/^[A-Za-z0-9 ]+$/.test(cleanName)) {
      setLocalError("Enter a Sender ID of 1 to 11 letters, numbers or spaces.");
      return;
    }
    if (!cleanCountry) {
      setLocalError("Enter the destination country for this Sender ID.");
      return;
    }
    setLocalError("");
    onSubmit({
      name: cleanName,
      country: cleanCountry,
      ...(imageDataUrl ? { imageDataUrl } : {}),
    });
  }

  const shownError = localError || error;

  return (
    <FormDialog
      cancelLabel="Cancel"
      description="Submit a real Sender ID request to MongoDB. An evidence image is optional and is uploaded to ImgBB by the server when provided."
      onCancel={onCancel}
      onSubmit={handleSubmit}
      open
      submitLabel={busy ? "Submitting…" : "Submit request"}
      title="Request a Sender ID"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label className="text-[11px] text-slate-700" htmlFor="sender-form-name">
            Sender ID name
          </Label>
          <Input
            className="h-9 text-xs"
            disabled={busy}
            id="sender-form-name"
            maxLength={11}
            onChange={(event) => setName(event.target.value)}
            placeholder="GLOBALSMS"
            type="text"
            value={name}
          />
          <p className="text-[10px] text-slate-500">1–11 letters, numbers or spaces.</p>
        </div>
        <div className="grid gap-1.5">
          <Label className="text-[11px] text-slate-700" htmlFor="sender-form-country">
            Country
          </Label>
          <Input
            className="h-9 text-xs"
            disabled={busy}
            id="sender-form-country"
            onChange={(event) => setCountry(event.target.value)}
            placeholder="Bangladesh"
            type="text"
            value={country}
          />
          <p className="text-[10px] text-slate-500">Destination country for this Sender ID.</p>
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label className="text-[11px] text-slate-700" htmlFor="sender-form-image">
            Supporting evidence image (optional)
          </Label>
          <Input
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="h-auto cursor-pointer py-2 text-xs"
            disabled={busy}
            id="sender-form-image"
            onChange={handleImageChange}
            type="file"
          />
          <p className="text-[10px] text-slate-500">
            PNG, JPG, WEBP or GIF up to 2 MB. Uploaded to ImgBB from the server; the API key is never exposed to the browser.
          </p>
          {imageDataUrl && (
            <div className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="Selected evidence preview"
                className="h-24 max-w-[220px] rounded-lg border border-slate-200 bg-white object-contain"
                src={imageDataUrl}
              />
              <div className="grid gap-1 text-[10px] text-slate-600">
                <span className="font-semibold text-slate-800">{imageName}</span>
                <span>Ready to upload when you submit.</span>
                <Button
                  className="mt-1 h-7 w-fit px-2 text-[10px]"
                  disabled={busy}
                  onClick={() => {
                    setImageDataUrl(undefined);
                    setImageName("");
                    const input = document.getElementById("sender-form-image") as HTMLInputElement | null;
                    if (input) input.value = "";
                  }}
                  type="button"
                  variant="outline"
                >
                  <X aria-hidden="true" /> Remove image
                </Button>
              </div>
            </div>
          )}
          {!imageDataUrl && (
            <p className="inline-flex items-center gap-1.5 text-[10px] text-slate-500">
              <ImagePlus aria-hidden="true" className="size-3.5" /> No image selected — you can submit without one.
            </p>
          )}
        </div>
      </div>
      {shownError && (
        <p className="mt-2 text-[11px] text-red-700" role="alert">
          {shownError}
        </p>
      )}
    </FormDialog>
  );
}
