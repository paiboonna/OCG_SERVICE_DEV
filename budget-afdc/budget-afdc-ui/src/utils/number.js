export const toNum = (v) => (v == null ? 0 : Number(String(v).replace(/,/g, "")) || 0);

export const fmt = (n) =>
  new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
