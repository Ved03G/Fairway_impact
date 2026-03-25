export function formatInr(amount, options = {}) {
  const value = Number(amount || 0);
  const safeValue = Number.isFinite(value) ? value : 0;

  const {
    minimumFractionDigits = 0,
    maximumFractionDigits = 0,
  } = options;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(safeValue);
}

export function formatInrFromCents(cents, options = {}) {
  const value = Number(cents || 0);
  const safeValue = Number.isFinite(value) ? value : 0;

  return formatInr(safeValue / 100, options);
}
