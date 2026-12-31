import "dotenv/config"; // must be first
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import protectedRoutes from "./routes/protected.js";
import mfaRoutes from "./routes/mfa.js";
import orgRoutes from "./routes/orgs.js";
import jwksRoutes from "./routes/jwks.js";

export const app = express();

app.use(express.json());
app.use(cookieParser());
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
  : ["http://localhost:3000"];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (server-to-server, curl, etc.)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  }),
);

app.use("/auth", authRoutes);
app.use("/api", protectedRoutes);
app.use("/mfa", mfaRoutes);
app.use("/orgs", orgRoutes);
app.use("/.well-known", jwksRoutes);

// Remember when the server started, so /healthz can report uptime
const startedAt = new Date().toISOString();

app.get("/healthz", (_req, res) => {
  // A health check must always be fresh, never cached
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    version: process.env.npm_package_version ?? "unknown",
    commit: process.env.GIT_COMMIT ?? "local",
    startedAt,
    uptimeSeconds: Math.round(process.uptime()),
  });
});
