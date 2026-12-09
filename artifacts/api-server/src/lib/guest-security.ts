export type GuestRequestHeaders = {
  origin?: string;
  referer?: string;
  secFetchSite?: string;
};

export const GUEST_VERIFICATION_RETRY_MESSAGE =
  "حُفظ طلبكِ بانتظار التحقق، لكن تعذّر إرسال رسالة التحقق. أعيدي إرسال الطلب من النموذج نفسه؛ سيُعاد استخدام الطلب الحالي ولن يُنشأ طلب مكرر. إذا وصلتِ إلى حد المحاولات، انتظري ساعة قبل المحاولة التالية.";

function getExactOrigin(value: string, allowPath = false): string | null {
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (!allowPath && url.pathname !== "/")
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function parseAllowedGuestOrigins(
  raw = process.env["ELIXIR_GUEST_ALLOWED_ORIGINS"] ?? "",
): Set<string> {
  const values = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!values.length) return new Set();

  const origins = new Set<string>();
  for (const value of values) {
    const origin = getExactOrigin(value);
    if (!origin) return new Set();
    origins.add(origin);
  }
  return origins;
}

export function isTrustedGuestMutation(
  headers: GuestRequestHeaders,
  allowedOrigins = parseAllowedGuestOrigins(),
): boolean {
  if (!allowedOrigins.size) return false;

  const fetchSite = headers.secFetchSite?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin") return false;

  const suppliedOrigins: string[] = [];
  if (headers.origin?.trim()) {
    const origin = getExactOrigin(headers.origin.trim());
    if (!origin) return false;
    suppliedOrigins.push(origin);
  }
  if (headers.referer?.trim()) {
    const refererOrigin = getExactOrigin(headers.referer.trim(), true);
    if (!refererOrigin) return false;
    suppliedOrigins.push(refererOrigin);
  }

  // Fetch Metadata is a useful negative signal, but it does not identify the
  // trusted application origin. Require Origin or Referer as the positive proof.
  if (!suppliedOrigins.length) return false;
  if (suppliedOrigins.some((origin) => !allowedOrigins.has(origin))) return false;
  return suppliedOrigins.every((origin) => origin === suppliedOrigins[0]);
}

export function isTrustedHttpsGuestMutation(
  headers: GuestRequestHeaders,
  allowedOrigins = parseAllowedGuestOrigins(),
): boolean {
  if (!isTrustedGuestMutation(headers, allowedOrigins)) return false;
  const candidate = headers.origin?.trim() || headers.referer?.trim();
  if (!candidate) return false;
  try {
    return new URL(candidate).protocol === "https:";
  } catch {
    return false;
  }
}

export function getTrustedGuestPublicOrigin(
  publicOrigin = process.env["ELIXIR_GUEST_PUBLIC_ORIGIN"] ?? "",
  allowedOrigins = parseAllowedGuestOrigins(),
): string | null {
  const origin = getExactOrigin(publicOrigin.trim());
  if (!origin || !origin.startsWith("https://")) return null;
  return allowedOrigins.has(origin) ? origin : null;
}

export function guestRequestLogProjection(req: {
  id?: string | number;
  method?: string;
  url?: string;
}): { id?: string | number; method?: string; url?: string } {
  return {
    id: req.id,
    method: req.method,
    url: req.url?.split("?")[0],
  };
}

export async function revokeGuestSessionBeforeClear(
  token: string,
  revoke: (value: string) => Promise<boolean>,
  clear: () => void,
): Promise<boolean> {
  const revoked = await revoke(token);
  if (!revoked) return false;
  clear();
  return true;
}
