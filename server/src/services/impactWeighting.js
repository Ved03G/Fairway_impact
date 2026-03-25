function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toSafeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function computeImpactWeight({ subscriptionAmountCents, contributionPercent, recentDonationCents }) {
  const subscription = Math.max(0, toSafeNumber(subscriptionAmountCents));
  const contribution = clamp(toSafeNumber(contributionPercent, 10), 10, 100);
  const donations = Math.max(0, toSafeNumber(recentDonationCents));

  const subscriptionFactor = clamp(subscription / 10000, 0, 1);
  const contributionFactor = clamp((contribution - 10) / 90, 0, 1);
  const donationFactor = clamp(donations / 50000, 0, 1);

  const score = Number(
    (
      (subscriptionFactor * 0.5)
      + (contributionFactor * 0.3)
      + (donationFactor * 0.2)
    ).toFixed(4),
  );

  const weight = Math.max(1, Math.round(1 + score * 9));

  return {
    score,
    weight,
    breakdown: {
      subscriptionFactor,
      contributionFactor,
      donationFactor,
    },
  };
}

export function buildImpactWeightedScoreMap(entries) {
  const map = new Map();

  for (const entry of entries || []) {
    if (!Array.isArray(entry.player_numbers) || entry.player_numbers.length === 0) {
      continue;
    }

    const weight = Math.max(1, Number(entry.impact_weight || 1));

    for (const number of entry.player_numbers) {
      map.set(number, (map.get(number) || 0) + weight);
    }
  }

  return map;
}
