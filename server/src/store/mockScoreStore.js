const scoresByUser = new Map();

function sortByPlayedAtDescending(scores) {
  return [...scores].sort((a, b) => new Date(b.playedAt) - new Date(a.playedAt));
}

function findOldestIndex(scores) {
  let oldestIndex = 0;

  for (let i = 1; i < scores.length; i += 1) {
    const current = scores[i];
    const oldest = scores[oldestIndex];

    const currentPlayedAt = new Date(current.playedAt).getTime();
    const oldestPlayedAt = new Date(oldest.playedAt).getTime();

    if (currentPlayedAt < oldestPlayedAt) {
      oldestIndex = i;
      continue;
    }

    if (currentPlayedAt === oldestPlayedAt) {
      if (new Date(current.createdAt).getTime() < new Date(oldest.createdAt).getTime()) {
        oldestIndex = i;
      }
    }
  }

  return oldestIndex;
}

export function listUserScores(userId) {
  const scores = scoresByUser.get(userId) || [];
  return sortByPlayedAtDescending(scores);
}

export function addUserScore(userId, scoreEntry) {
  const existing = scoresByUser.get(userId) || [];
  const next = [...existing, scoreEntry];

  if (next.length > 5) {
    const oldestIndex = findOldestIndex(next);
    next.splice(oldestIndex, 1);
  }

  scoresByUser.set(userId, next);
  return sortByPlayedAtDescending(next);
}
