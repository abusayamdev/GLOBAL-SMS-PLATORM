"use client";

// Profile photo editor. Reads a local image preview, sends its base64 data URL
// to the owner-scoped avatar endpoint (server uploads to ImgBB and stores only
// the safe hosted URL on Better Auth user.image), and supports removal.
// The browser never sees IMGBB_API_KEY or any image-hosting delete URL.

import { useRef, useState } from "react";
import { ImageUp, LoaderCircle, Trash2, UserRound } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  removeAccountAvatar,
  uploadAccountAvatar,
  type AccountPreferences,
  type AccountProfile,
} from "@/lib/account-settings-api";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

function initialsFor(profile: AccountProfile) {
  const source = (profile.name || profile.email || "U").trim();
  const initials = source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "U";
}

export function ProfileAvatarEditor({
  profile,
  onProfileUpdated,
}: {
  profile: AccountProfile;
  onProfileUpdated: (
    profile: AccountProfile,
    preferences: AccountPreferences
  ) => void;
}) {
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function clearSelection() {
    setPreviewDataUrl(null);
    setPreviewName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Choose a PNG, JPG, WEBP, or GIF image file.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Profile photo must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewDataUrl(reader.result);
        setPreviewName(file.name);
      }
    };
    reader.onerror = () => setError("The selected image could not be read.");
    reader.readAsDataURL(file);
  }

  async function handleUpload() {
    if (!previewDataUrl) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await uploadAccountAvatar(previewDataUrl);
      onProfileUpdated(result.profile, result.preferences);
      clearSelection();
      setNotice("Profile photo updated.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to upload profile photo."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setConfirmRemove(false);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await removeAccountAvatar();
      onProfileUpdated(result.profile, result.preferences);
      clearSelection();
      setNotice("Profile photo removed.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to remove profile photo."
      );
    } finally {
      setBusy(false);
    }
  }

  const shownImage = previewDataUrl ?? profile.image ?? null;

  return (
    <div className="grid gap-3 border-b border-slate-100 pb-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-lg font-semibold text-blue-700">
          {shownImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt={`Profile photo for ${profile.name || profile.email}`}
              className="size-full object-cover"
              src={shownImage}
            />
          ) : (
            <span aria-hidden="true">{initialsFor(profile)}</span>
          )}
        </div>
        <div className="grid min-w-0 gap-2">
          <div>
            <p className="text-[11px] font-semibold text-slate-800">Profile photo</p>
            <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
              PNG, JPG, WEBP or GIF up to 2 MB. Uploaded to ImgBB by the server;
              the API key is never exposed to the browser.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label
              className="text-[10px] font-semibold text-slate-600"
              htmlFor="settings-avatar-file"
            >
              Choose a new photo
            </Label>
            <Input
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="h-auto max-w-sm cursor-pointer py-1.5 text-[11px]"
              disabled={busy}
              id="settings-avatar-file"
              onChange={handleFileChange}
              ref={fileInputRef}
              type="file"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {previewDataUrl && (
              <>
                <Button
                  className="h-8 px-3 text-[11px]"
                  disabled={busy}
                  onClick={() => void handleUpload()}
                  type="button"
                >
                  {busy ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" />
                  ) : (
                    <ImageUp aria-hidden="true" />
                  )}
                  {busy ? "Uploading…" : "Upload photo"}
                </Button>
                <Button
                  className="h-8 px-3 text-[11px]"
                  disabled={busy}
                  onClick={clearSelection}
                  type="button"
                  variant="outline"
                >
                  Cancel
                </Button>
              </>
            )}
            {profile.image && !previewDataUrl && (
              <Button
                className="h-8 px-3 text-[11px]"
                disabled={busy}
                onClick={() => setConfirmRemove(true)}
                type="button"
                variant="outline"
              >
                {busy ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                ) : (
                  <Trash2 aria-hidden="true" />
                )}
                Remove photo
              </Button>
            )}
          </div>
          {previewDataUrl && (
            <p className="text-[10px] text-slate-500">
              Selected: {previewName || "image"} — not uploaded until you press
              Upload photo.
            </p>
          )}
          {!shownImage && !previewDataUrl && (
            <p className="inline-flex items-center gap-1.5 text-[10px] text-slate-500">
              <UserRound aria-hidden="true" className="size-3.5" /> No photo
              uploaded — initials are shown as a fallback.
            </p>
          )}
        </div>
      </div>
      {error && (
        <p className="text-[11px] text-red-700" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <div
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
          role="status"
        >
          {notice}
        </div>
      )}
      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel="Remove photo"
        description="Remove your current profile photo? Your initials will be shown as a fallback."
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void handleRemove()}
        open={confirmRemove}
        title="Remove profile photo?"
        tone="danger"
      />
    </div>
  );
}
