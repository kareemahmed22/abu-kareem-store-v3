export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 99;

export const clampQuantity = (value: number) =>
  Number.isFinite(value)
    ? Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, Math.trunc(value)))
    : MIN_QUANTITY;
