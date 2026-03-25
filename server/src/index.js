import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFoundHandler } from "./middleware/notFound.js";
import adminRouter from "./routes/admin.routes.js";
import authRouter from "./routes/auth.routes.js";
import charitiesRouter from "./routes/charities.routes.js";
import drawsRouter from "./routes/draws.routes.js";
import healthRouter from "./routes/health.routes.js";
import scoresRouter from "./routes/scores.routes.js";
import stripeRouter from "./routes/stripe.routes.js";
import subscriptionsRouter from "./routes/subscriptions.routes.js";

const app = express();
const configuredOrigins = String(env.clientOrigin || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalizedOrigin = String(origin).trim().replace(/\/+$/, "");
      const isAllowed = configuredOrigins.length === 0 || configuredOrigins.includes(normalizedOrigin);

      if (isAllowed) {
        callback(null, true);
        return;
      }

      callback(new Error("CORS origin not allowed"));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use("/api/stripe/webhook", express.raw({ type: "application/json" }));
app.use(express.json());

app.use("/api", healthRouter);
app.use("/api/admin", adminRouter);
app.use("/api/auth", authRouter);
app.use("/api/charities", charitiesRouter);
app.use("/api/draws", drawsRouter);
app.use("/api/scores", scoresRouter);
app.use("/api/stripe", stripeRouter);
app.use("/api/subscriptions", subscriptionsRouter);
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(env.port, () => {
  console.log(`API listening on port ${env.port}`);
});
