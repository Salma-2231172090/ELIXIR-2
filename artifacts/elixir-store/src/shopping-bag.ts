export type BagLine = { productId: number; quantity: number };
export const BAG_STORAGE_KEY = 'elixir-shopping-bag-kwd-v1';
export const MAX_BAG_QUANTITY = 10;

export function parseBag(value: unknown): BagLine[] {
  if (!Array.isArray(value)) return [];
  const entries = new Map<number, number>();
  for (const line of value) {
    if (!line || !Number.isInteger(line.productId) || line.productId < 1 ||
      !Number.isInteger(line.quantity) || line.quantity < 1) continue;
    entries.set(line.productId, Math.min(MAX_BAG_QUANTITY, (entries.get(line.productId) ?? 0) + line.quantity));
  }
  return [...entries].map(([productId, quantity]) => ({ productId, quantity }));
}

export function changeBagQuantity(lines: BagLine[], productId: number, delta: number): BagLine[] {
  const existing = lines.find(line => line.productId === productId);
  const quantity = Math.max(0, Math.min(MAX_BAG_QUANTITY, (existing?.quantity ?? 0) + delta));
  if (!existing) return quantity ? [...lines, { productId, quantity }] : lines;
  return lines.map(line => line.productId === productId ? { ...line, quantity } : line)
    .filter(line => line.quantity > 0);
}

// Integer fils prevent rounding errors in KWD totals.
export function bagTotal(lines: BagLine[], products: Array<{ id: number; price: number }>): number {
  return lines.reduce((total, line) => total + Math.round((products.find(p => p.id === line.productId)?.price ?? 0) * 1000) * line.quantity, 0) / 1000;
}
