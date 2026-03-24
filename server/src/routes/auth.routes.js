import { Router } from "express";

const authRouter = Router();

authRouter.get("/session", (_req, res) => {
  res.status(200).json({
    authenticated: false,
    user: null,
  });
});

export default authRouter;
