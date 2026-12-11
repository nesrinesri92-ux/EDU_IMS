import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code = "APP_ERROR"
  ) {
    super(message);
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }

  if (err instanceof ZodError) {
    const details = err.issues
      .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
      .join("; ");
    return res.status(400).json({ error: details, code: "VALIDATION_ERROR" });
  }

  // Handle PostgreSQL / Prisma unique & foreign key errors cleanly
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      return res.status(409).json({ error: "A record with that unique value already exists.", code: "CONFLICT" });
    }
    if (code === "P2003") {
      return res.status(400).json({ error: "Referenced record does not exist or is still in use.", code: "BAD_REFERENCE" });
    }
    if (code === "P2025") {
      return res.status(404).json({ error: "Record not found.", code: "NOT_FOUND" });
    }
  }
if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: string }).code;
    if (code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ error: "Image exceeds the 2 MB maximum size limit.", code: "FILE_TOO_LARGE" });
    }
    // ... existing P2002 / P2003 / P2025 checks
  }
  console.error("Unhandled error:", err);
  return res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
}