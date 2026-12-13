import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import { getAllowedOrigins } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorMiddleware.js";

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();
  const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin/non-browser tools (no Origin header) and allowlisted frontend URLs.
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const corsError = new Error("Origin not allowed by CORS policy");
        corsError.status = 403;
        return callback(corsError);
      },
      credentials: true
    })
  );

  // Defense-in-depth origin check for cookie-authenticated state-changing requests.
  app.use((req, res, next) => {
    if (unsafeMethods.has(req.method)) {
      const origin = req.headers.origin;
      if (origin) {
        if (!allowedOrigins.includes(origin)) {
          return res.status(403).json({ message: "Cross-origin state-changing request blocked" });
        }
      } else if (req.headers.referer) {
        try {
          const refererOrigin = new URL(req.headers.referer).origin;
          if (!allowedOrigins.includes(refererOrigin)) {
            return res.status(403).json({ message: "Cross-origin state-changing request blocked" });
          }
        } catch {
          return res.status(403).json({ message: "Invalid request referer" });
        }
      }
    }
    next();
  });

  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", authRoutes);
  app.use("/api/projects", projectRoutes);
  app.use("/api/tasks", taskRoutes);
  app.use("/api/dashboard", dashboardRoutes);

  app.use("/api", notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
