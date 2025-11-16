// lib/format.ts
export function formatNumber(
  value: number | null | undefined,
  decimals = 2,
  locale = 'en-US', // <- this gives 1.000,00 style
): string {
  if (value == null || !Number.isFinite(value)) return '—';

  return value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatQuantity(
  value: number | null | undefined,
  decimals = 0,
  locale = 'en-US',
): string {
  if (value == null || !Number.isFinite(value)) return '—';

  return value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
