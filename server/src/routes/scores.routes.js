import { randomUUID } from "node:crypto";
import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { addUserScore, listUserScores } from "../store/mockScoreStore.js";
import { validateScorePayload } from "../utils/scoreValidation.js";

const scoresRouter = Router();

scoresRouter.get("/", requireAuth, (req, res) => {
  const items = listUserScores(req.user.id);

  res.status(200).json({
    count: items.length,
    items,
  });
});

scoresRouter.post("/", requireAuth, (req, res) => {
  const validation = validateScorePayload(req.body);

  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const entry = {
    id: randomUUID(),
    score: validation.value.score,
    playedAt: validation.value.playedAt,
    createdAt: new Date().toISOString(),
  };

  const items = addUserScore(req.user.id, entry);

  return res.status(201).json({
    message: "Score saved",
    count: items.length,
    items,
  });
});

export default scoresRouter;
