import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth, requireRoles(Role.ADMIN));

const BACKUPS_DIR = path.resolve(process.cwd(), "../backups");

function ensureBackupsDir() {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

function safeBackupPath(fileName: string): string {
  const base = path.basename(fileName);
  if (!base.endsWith(".json.gz") && !base.endsWith(".json")) {
    throw new AppError(400, "Invalid backup file format.");
  }
  const full = path.resolve(BACKUPS_DIR, base);
  if (!full.startsWith(BACKUPS_DIR)) {
    throw new AppError(400, "Invalid backup path.");
  }
  return full;
}

// GET /api/admin/backups — list all saved compressed & JSON backups
router.get("/", (_req, res) => {
  ensureBackupsDir();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith(".json.gz") || f.endsWith(".json") || f.endsWith(".sql.gz"))
    .map((name) => {
      const stat = fs.statSync(path.join(BACKUPS_DIR, name));
      return { name, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({ backups: files });
});

// POST /api/admin/backups/run — creates a gzip-compressed database snapshot immediately
router.post("/run", async (req, res, next) => {
  try {
    ensureBackupsDir();
    const [
      colleges, departments, categories, items, itemVariants, assets, suppliers, systemSettings,
    ] = await Promise.all([
      prisma.college.findMany(),
      prisma.department.findMany(),
      prisma.category.findMany(),
      prisma.item.findMany(),
      prisma.itemVariant.findMany(),
      prisma.asset.findMany(),
      prisma.supplier.findMany(),
      prisma.systemSetting.findMany(),
    ]);

    const payload = JSON.stringify({
      version: "10.0",
      exportedAt: new Date().toISOString(),
      colleges,
      departments,
      categories,
      items,
      itemVariants,
      assets,
      suppliers,
      systemSettings,
    });

    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const fileName = `edu-backup-${stamp}.json.gz`;
    fs.writeFileSync(path.join(BACKUPS_DIR, fileName), zlib.gzipSync(payload));

    await recordAudit({
      actorId: req.user!.id,
      action: "BACKUP_CREATED",
      entityType: "System",
      details: { fileName },
    });

    res.status(201).json({ fileName, sizeBytes: fs.statSync(path.join(BACKUPS_DIR, fileName)).size });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/backups/download/:fileName — download a backup safely
router.get("/download/:fileName", (req, res, next) => {
  try {
    const filePath = safeBackupPath(String(req.params.fileName));
    if (!fs.existsSync(filePath)) throw new AppError(404, "Backup file not found.");
    res.download(filePath);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/backups/restore — safe upsert restore from a selected snapshot
router.post("/restore", async (req, res, next) => {
  try {
    const { fileName } = z.object({ fileName: z.string().min(1) }).parse(req.body);
    const filePath = safeBackupPath(fileName);
    if (!fs.existsSync(filePath)) throw new AppError(404, "Backup file not found.");

    const raw = fs.readFileSync(filePath);
    const jsonText = fileName.endsWith(".gz") ? zlib.gunzipSync(raw).toString("utf-8") : raw.toString("utf-8");
    const parsed = JSON.parse(jsonText) as {
      systemSettings?: Array<{ key: string; value: string; description?: string | null }>;
      categories?: Array<{ id: string; name: string; description?: string | null }>;
      suppliers?: Array<{ id: string; name: string; contactPerson?: string | null; phone?: string | null; email?: string | null; address?: string | null; cityRegion?: string | null }>;
    };

    let restoredCount = 0;
    for (const s of parsed.systemSettings ?? []) {
      await prisma.systemSetting.upsert({
        where: { key: s.key },
        update: { value: s.value, description: s.description ?? null },
        create: { key: s.key, value: s.value, description: s.description ?? null },
      });
      restoredCount++;
    }
    for (const c of parsed.categories ?? []) {
      await prisma.category.upsert({
        where: { name: c.name },
        update: { description: c.description ?? null },
        create: { id: c.id, name: c.name, description: c.description ?? null },
      });
      restoredCount++;
    }
    for (const sup of parsed.suppliers ?? []) {
      await prisma.supplier.upsert({
        where: { name: sup.name },
        update: {
          contactPerson: sup.contactPerson ?? null,
          phone: sup.phone ?? null,
          email: sup.email ?? null,
          address: sup.address ?? null,
          cityRegion: sup.cityRegion ?? null,
        },
        create: {
          id: sup.id,
          name: sup.name,
          contactPerson: sup.contactPerson ?? null,
          phone: sup.phone ?? null,
          email: sup.email ?? null,
          address: sup.address ?? null,
          cityRegion: sup.cityRegion ?? null,
        },
      });
      restoredCount++;
    }

    await recordAudit({
      actorId: req.user!.id,
      action: "BACKUP_RESTORED",
      entityType: "System",
      details: { fileName, restoredCount },
    });

    res.json({ message: `Restored ${restoredCount} configuration/master record(s) from ${fileName}.` });
  } catch (err) {
    next(err);
  }
});

export default router;