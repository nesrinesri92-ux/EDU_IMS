import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

// GET /api/notifications/seen — returns all notification keys read by this user
router.get("/seen", async (req, res, next) => {
  try {
    const rows = await prisma.notificationRead.findMany({
      where: { userId: req.user!.id },
      select: { notificationKey: true },
    });
    res.json({ seenKeys: rows.map((r) => r.notificationKey) });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/mark-seen — marks one notification as read persistently
router.post("/mark-seen", async (req, res, next) => {
  try {
    const { key } = z.object({ key: z.string().trim().min(1).max(160) }).parse(req.body);
    await prisma.notificationRead.upsert({
      where: {
        userId_notificationKey: {
          userId: req.user!.id,
          notificationKey: key,
        },
      },
      update: { readAt: new Date() },
      create: {
        userId: req.user!.id,
        notificationKey: key,
      },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/mark-all-seen — marks a batch of keys read in one transaction
router.post("/mark-all-seen", async (req, res, next) => {
  try {
    const { keys } = z
      .object({ keys: z.array(z.string().trim().min(1).max(160)).max(200) })
      .parse(req.body);

    if (keys.length > 0) {
      await prisma.notificationRead.createMany({
        data: keys.map((notificationKey) => ({
          userId: req.user!.id,
          notificationKey,
        })),
        skipDuplicates: true,
      });
    }
    res.json({ ok: true, count: keys.length });
  } catch (err) {
    next(err);
  }
});

export default router;