import { Router } from "express";
import multer from "multer";
import { Role } from "../generated/prisma/client.js";
import { AppError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { MAX_IMAGE_BYTES, saveValidatedImage, type UploadFolder } from "../services/upload.service.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
});

router.post("/image", requireAuth, upload.single("file"), (req, res, next) => {
  try {
    const folderParam = typeof req.query.folder === "string" ? req.query.folder : "profiles";
    if (!["profiles", "items", "branding"].includes(folderParam)) {
      throw new AppError(400, "Invalid upload folder.");
    }
    const folder = folderParam as UploadFolder;

    if (folder === "branding" && req.user!.role !== Role.ADMIN) {
      throw new AppError(403, "Only Administrators can upload the university logo.");
    }
    if (
      folder === "items" &&
      req.user!.role !== Role.ADMIN &&
      req.user!.role !== Role.STORE_KEEPER
    ) {
      throw new AppError(403, "Only Admins or Store Keepers can upload item images.");
    }

    if (!req.file) {
      throw new AppError(400, "No image file provided.");
    }

    const url = saveValidatedImage({
      folder,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
    });

    res.status(201).json({ url });
  } catch (err) {
    next(err);
  }
});

export default router;