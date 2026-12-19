// Server-side image hosting adapter for Sender ID evidence images.
// Uses ImgBB's upload API and keeps IMGBB_API_KEY strictly on the server.
// No image is stored in MongoDB; only safe ImgBB URLs returned by the adapter
// are persisted on the sender request document.

export const IMGBB_UPLOAD_URL = "https://api.imgbb.com/1/upload";
export const MAX_EVIDENCE_IMAGE_BYTES = 2 * 1024 * 1024;

export class ImageHostingError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ImageHostingError";
    this.status = status;
    this.code = code;
    this.expose = status === 503;
  }
}

const ALLOWED_MIME_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

// Verify the decoded bytes match the declared image type so a renamed or
// mislabeled payload cannot be forwarded to the image host. Supports the four
// evidence formats accepted by this feature.
function matchesImageSignature(buffer, extension) {
  if (extension === "png") {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return (
      buffer.length >= signature.length &&
      signature.every((byte, index) => buffer[index] === byte)
    );
  }
  if (extension === "jpg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (extension === "gif") {
    const header = buffer.subarray(0, 6).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (extension === "webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function parseImageDataUrl(dataUrl) {
  if (typeof dataUrl !== "string" || dataUrl.length === 0) {
    throw new ImageHostingError(
      400,
      "INVALID_IMAGE",
      "Choose a valid image file."
    );
  }
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new ImageHostingError(
      400,
      "INVALID_IMAGE",
      "Choose a valid PNG, JPG, WEBP, or GIF image file."
    );
  }
  const mime = match[1].toLowerCase();
  const extension = ALLOWED_MIME_TYPES.get(mime);
  if (!extension) {
    throw new ImageHostingError(
      400,
      "INVALID_IMAGE_TYPE",
      "Only PNG, JPG, WEBP, or GIF images are supported."
    );
  }
  const base64 = match[2].replace(/\s+/g, "");
  let buffer;
  try {
    buffer = Buffer.from(base64, "base64");
  } catch {
    throw new ImageHostingError(
      400,
      "INVALID_IMAGE",
      "The selected image could not be read."
    );
  }
  if (!buffer || buffer.length === 0) {
    throw new ImageHostingError(
      400,
      "INVALID_IMAGE",
      "The selected image is empty."
    );
  }
  if (buffer.length > MAX_EVIDENCE_IMAGE_BYTES) {
    throw new ImageHostingError(
      400,
      "IMAGE_TOO_LARGE",
      "Evidence image must be 2 MB or smaller."
    );
  }
  if (!matchesImageSignature(buffer, extension)) {
    throw new ImageHostingError(
      400,
      "INVALID_IMAGE",
      "The selected file content does not match its image type."
    );
  }
  return {
    base64,
    buffer,
    extension,
    mime,
    size: buffer.length,
  };
}

function validateHostedUrl(value, fieldName) {
  if (typeof value !== "string" || !value) {
    throw new ImageHostingError(
      503,
      "IMAGE_UPLOAD_FAILED",
      "Image upload failed. Please try again later."
    );
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new ImageHostingError(
      503,
      "IMAGE_UPLOAD_FAILED",
      "Image upload failed. Please try again later."
    );
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHost =
    host === "i.ibb.co" || host === "ibb.co" || host.endsWith(".ibb.co");
  if (parsed.protocol !== "https:" || !allowedHost) {
    throw new ImageHostingError(
      503,
      "IMAGE_UPLOAD_FAILED",
      "Image upload failed. Please try again later."
    );
  }
  return parsed.toString();
}

function sanitizeUploadName(name) {
  const clean = String(name ?? "")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return clean || "sender-id-evidence";
}

export function createImgbbImageHost({
  apiKey = process.env.IMGBB_API_KEY,
  fetchImpl = fetch,
  uploadUrl = IMGBB_UPLOAD_URL,
  now = () => new Date(),
} = {}) {
  const normalizedKey = typeof apiKey === "string" ? apiKey.trim() : "";
  const configured = normalizedKey.length > 0;

  async function uploadDataUrl(imageDataUrl, { name } = {}) {
    if (!configured) {
      throw new ImageHostingError(
        503,
        "IMAGE_HOSTING_NOT_CONFIGURED",
        "Image upload is not configured. Upload without an image or add IMGBB_API_KEY on the server."
      );
    }
    const { buffer, extension } = parseImageDataUrl(imageDataUrl);

    const form = new FormData();
    form.append("key", normalizedKey);
    form.append("image", buffer.toString("base64"));
    form.append("name", `${sanitizeUploadName(name)}-${Date.now()}.${extension}`);

    let response;
    try {
      response = await fetchImpl(uploadUrl, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ImageHostingError(
        503,
        "IMAGE_UPLOAD_FAILED",
        "Image upload failed. Please try again later."
      );
    }
    if (!response?.ok) {
      throw new ImageHostingError(
        503,
        "IMAGE_UPLOAD_FAILED",
        "Image upload failed. Please try again later."
      );
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new ImageHostingError(
        503,
        "IMAGE_UPLOAD_FAILED",
        "Image upload failed. Please try again later."
      );
    }
    if (!body?.success || !body?.data?.url) {
      throw new ImageHostingError(
        503,
        "IMAGE_UPLOAD_FAILED",
        "Image upload failed. Please try again later."
      );
    }

    const url = validateHostedUrl(body.data.url, "url");
    const displayUrl = body.data.display_url
      ? validateHostedUrl(body.data.display_url, "display_url")
      : url;
    const thumbUrl = body.data.thumb?.url
      ? validateHostedUrl(body.data.thumb.url, "thumb.url")
      : url;

    return {
      url,
      displayUrl,
      thumbUrl,
      hostedBy: "imgbb",
      uploadedAt: now().toISOString(),
    };
  }

  return Object.freeze({
    uploadDataUrl,
    isConfigured: () => configured,
  });
}
