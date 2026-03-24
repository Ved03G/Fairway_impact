import { Router } from "express";

const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "golf-charity-api",
    timestamp: new Date().toISOString(),
  });
});

export default healthRouter;
