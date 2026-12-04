export const STORE_CURRENCY = "KWD";

export class CommerceConfigurationError extends Error {}

export function requireStoreCurrency(currency: string): void {
  if (currency !== STORE_CURRENCY) {
    throw new CommerceConfigurationError(
      "الدفع متاح بالدينار الكويتي فقط. إعداد عملة Shopify لا يطابق KWD؛ لم يتم تحويل السعر أو تنفيذ الدفع."
    );
  }
}
