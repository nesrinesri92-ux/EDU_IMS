import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { prisma } from "./lib/prisma.js";
import { errorHandler } from "./lib/errors.js";
import authRoutes from "./routes/auth.routes.js";
import orgRoutes from "./routes/org.routes.js";
import userRoutes from "./routes/users.routes.js";
import categoryRoutes from "./routes/categories.routes.js";
import itemRoutes from "./routes/items.routes.js";
import assetRoutes from "./routes/assets.routes.js";
import stockRoutes from "./routes/stock.routes.js";
import requestRoutes from "./routes/requests.routes.js";
import supplierRoutes from "./routes/suppliers.routes.js";
import procurementRoutes from "./routes/procurement.routes.js";
import reportRoutes from "./routes/reports.routes.js";
import uploadRoutes from "./routes/uploads.routes.js";
import maintenanceRoutes from "./routes/maintenance.routes.js";
import { UPLOADS_ROOT } from "./services/upload.service.js";
import distributionRoutes from "./routes/distribution.routes.js";
import efyBudgetRoutes from "./routes/efyBudgets.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import variantRoutes from "./routes/variants.routes.js";
import backupRoutes from "./routes/backups.routes.js";
const app = express();

// 1. Core parsers & security MUST come BEFORE all routes
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  })
);
app.use(cors({ origin: "http://localhost:5173", credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use("/api/notifications", notificationRoutes);
app.use("/api/variants", variantRoutes);
app.use("/api/admin/backups", backupRoutes);
// 2. Health check
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", server: "running", database: "connected" });
  } catch (err) {
    res.status(503).json({
      status: "error",
      server: "running",
      database: "disconnected",
      error: err instanceof Error ? err.message : "Unknown database error",
    });
  }
});

// 3. API Routes
app.use("/api/auth", authRoutes);
app.use("/api/org", orgRoutes);
app.use("/api/users", userRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/procurement", procurementRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/distribution", distributionRoutes);
app.use("/api/efy-budgets", efyBudgetRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/maintenance", maintenanceRoutes);

// 4. Production frontend serving
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.resolve(__dirname, "../../client/dist");

if (process.env.NODE_ENV === "production" && fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
      return res.sendFile(path.join(clientDistPath, "index.html"));
    }
    next();
  });
}

// 5. Global error handler MUST be last
app.use(errorHandler);

export default app;