import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { AppError } from "../lib/errors.js";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export type UploadFolder = "profiles" | "items" | "branding";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, "../../uploads");

export function validateImageUpload(params: {
  mimeType: string;
  sizeBytes: number;
  originalName: string;
}): { ext: string } {
  if (!params.sizeBytes || params.sizeBytes <= 0) {
    throw new AppError(400, "Uploaded image file is empty.");
  }
  if (params.sizeBytes > MAX_IMAGE_BYTES) {
    throw new AppError(400, "Image exceeds the 2 MB maximum size limit.");
  }

  const extFromMime = ALLOWED_MIME_TO_EXT[params.mimeType.toLowerCase()];
  if (!extFromMime) {
    throw new AppError(400, "Only JPG, PNG, and WebP images are allowed.");
  }

  const rawExt = path.extname(params.originalName).toLowerCase();
  if (rawExt && ![".jpg", ".jpeg", ".png", ".webp"].includes(rawExt)) {
    throw new AppError(400, "Invalid file extension. Allowed: .jpg, .jpeg, .png, .webp");
  }

  return { ext: extFromMime };
}

export function normalizeOptionalImageUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  return url.trim();
}

export function saveValidatedImage(params: {
  folder: UploadFolder;
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}): string {
  const { ext } = validateImageUpload({
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    originalName: params.originalName,
  });

  const targetDir = path.join(UPLOADS_ROOT, params.folder);
  fs.mkdirSync(targetDir, { recursive: true });

  const fileName = `${randomUUID()}${ext}`;
  fs.writeFileSync(path.join(targetDir, fileName), params.buffer);

  return `/api/uploads/${params.folder}/${fileName}`;
}

export function removeStoredImageIfLocal(imageUrl?: string | null) {
  if (!imageUrl || !imageUrl.startsWith("/api/uploads/")) return;
  const relPath = imageUrl.replace("/api/uploads/", "");
  const resolved = path.resolve(UPLOADS_ROOT, relPath);
  if (!resolved.startsWith(UPLOADS_ROOT)) return; // Path traversal guard
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}