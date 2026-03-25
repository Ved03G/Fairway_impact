export function validateScorePayload(payload) {
  const score = Number(payload?.score);
  const playedAt = payload?.playedAt;

  if (!Number.isInteger(score) || score < 1 || score > 45) {
    return { ok: false, error: "Score must be an integer between 1 and 45" };
  }

  if (!playedAt || Number.isNaN(Date.parse(playedAt))) {
    return { ok: false, error: "playedAt must be a valid date" };
  }

  const normalizedDate = new Date(playedAt).toISOString().slice(0, 10);
  const todayUtc = new Date().toISOString().slice(0, 10);

  if (normalizedDate > todayUtc) {
    return { ok: false, error: "playedAt cannot be in the future" };
  }

  return {
    ok: true,
    value: {
      score,
      playedAt: new Date(playedAt).toISOString(),
    },
  };
}
