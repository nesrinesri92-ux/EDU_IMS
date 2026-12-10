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
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const app = express();
app.use(cookieParser());
app.use("/api/suppliers", supplierRoutes);
app.use("/api/procurement", procurementRoutes);
app.use("/api/requests", requestRoutes);
app.use(helmet());
app.use(cors({ origin: "http://localhost:5173", credentials: true }));


app.use(express.json());
app.use(cookieParser());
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

app.use("/api/auth", authRoutes);
app.use("/api/org", orgRoutes);
app.use("/api/users", userRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/stock", stockRoutes);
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
app.use(errorHandler);

export default app;