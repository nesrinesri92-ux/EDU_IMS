import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_BYTES,
  normalizeOptionalImageUrl,
  validateImageUpload,
} from "./upload.service.js";

describe("Image Upload Validation & Fallback", () => {
  it("accepts valid PNG, JPG, and WebP files under 2 MB", () => {
    expect(
      validateImageUpload({ mimeType: "image/png", sizeBytes: 1024, originalName: "avatar.png" })
    ).toEqual({ ext: ".png" });

    expect(
      validateImageUpload({ mimeType: "image/jpeg", sizeBytes: 50000, originalName: "laptop.jpg" })
    ).toEqual({ ext: ".jpg" });

    expect(
      validateImageUpload({ mimeType: "image/webp", sizeBytes: 12000, originalName: "logo.webp" })
    ).toEqual({ ext: ".webp" });
  });

  it("rejects unsupported file types and extensions", () => {
    expect(() =>
      validateImageUpload({
        mimeType: "application/pdf",
        sizeBytes: 2048,
        originalName: "doc.pdf",
      })
    ).toThrow(/Only JPG, PNG, and WebP/);

    expect(() =>
      validateImageUpload({
        mimeType: "image/png",
        sizeBytes: 2048,
        originalName: "script.exe",
      })
    ).toThrow(/Invalid file extension/);
  });

  it("rejects empty files and files larger than 2 MB", () => {
    expect(() =>
      validateImageUpload({ mimeType: "image/png", sizeBytes: 0, originalName: "empty.png" })
    ).toThrow(/empty/);

    expect(() =>
      validateImageUpload({
        mimeType: "image/png",
        sizeBytes: MAX_IMAGE_BYTES + 1,
        originalName: "huge.png",
      })
    ).toThrow(/2 MB/);
  });

  it("normalizes missing or blank image URLs to null safely", () => {
    expect(normalizeOptionalImageUrl(undefined)).toBeNull();
    expect(normalizeOptionalImageUrl(null)).toBeNull();
    expect(normalizeOptionalImageUrl("   ")).toBeNull();
    expect(normalizeOptionalImageUrl("/api/uploads/items/a.png")).toBe("/api/uploads/items/a.png");
  });
});