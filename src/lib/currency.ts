/**
 * Integer-paise currency utilities (en-IN formatting, zero floating-point drift).
 */

export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function toRupees(paise: number): number {
  return paise / 100;
}

export function formatINR(paise: number, options?: { showDecimals?: boolean; showSign?: boolean }): string {
  const showDecimals = options?.showDecimals ?? (paise % 100 !== 0);
  const absRupees = Math.abs(paise) / 100;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0
  }).format(absRupees);

  const prefix = paise < 0 ? "-" : options?.showSign && paise > 0 ? "+" : "";
  return `${prefix}₹${formatted}`;
}

export function buildUpiLink(params: {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  note?: string;
}): string {
  const amount = (params.amountPaise / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim(),
    am: amount,
    cu: "INR",
    tn: params.note ?? "Spiti Trip Settlement"
  });
  return `upi://pay?${query.toString()}`;
}
