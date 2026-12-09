import {
  createGuestDemoOrder as apiCreateGuestDemoOrder,
  getGuestOrder as apiGetGuestOrder,
  listGuestOrders as apiListGuestOrders,
  logoutGuestSession as apiLogoutGuestSession,
  verifyGuestOrderAccess as apiVerifyGuestOrderAccess,
  type GuestOrder,
  type GuestOrderSubmission,
  type GuestVerificationResult,
} from "@workspace/api-client-react";
import type { BagLine } from "../shopping-bag";

export type { GuestOrder, GuestOrderSubmission, GuestVerificationResult };

function extractApiError(err: unknown, fallback: string): Error {
  if (err && typeof err === "object" && "data" in err) {
    const data = (err as { data?: { error?: unknown } }).data;
    if (typeof data?.error === "string" && data.error.trim()) {
      return new Error(data.error);
    }
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(fallback);
}

export async function submitGuestOrder(input: {
  requestKey: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  deliveryAddress: string;
  notes: string;
  lines: BagLine[];
}): Promise<GuestOrderSubmission> {
  try {
    return await apiCreateGuestDemoOrder(
      {
        requestKey: input.requestKey,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail.trim().toLowerCase(),
        phone: input.phone.trim(),
        deliveryAddress: input.deliveryAddress.trim(),
        notes: input.notes.trim() || undefined,
        items: input.lines.map(({ productId, quantity }) => ({
          productId,
          quantity,
        })),
      },
      { credentials: "include" },
    );
  } catch (err) {
    throw extractApiError(err, "تعذّر إرسال طلب الضيف. حاولي مرة أخرى.");
  }
}

export async function verifyGuestAccess(
  challengeId: string,
  token: string,
): Promise<GuestVerificationResult> {
  if (typeof window !== "undefined" && window.location.protocol !== "https:") {
    throw new Error("يتطلب التحقق اتصالاً آمناً عبر HTTPS.");
  }
  try {
    return await apiVerifyGuestOrderAccess(
      { challengeId, token },
      { credentials: "include" },
    );
  } catch (err) {
    throw extractApiError(err, "رابط التحقق غير صالح أو منتهي الصلاحية.");
  }
}

export async function loadGuestOrders(): Promise<{
  authenticated: boolean;
  orders: GuestOrder[];
}> {
  try {
    const result = await apiListGuestOrders({ credentials: "include" });
    return { authenticated: true, orders: result.orders };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "status" in err &&
      (err as { status?: number }).status === 401
    ) {
      return { authenticated: false, orders: [] };
    }
    throw extractApiError(err, "تعذّر تحميل طلبات الضيف.");
  }
}

export async function loadGuestOrder(id: string): Promise<GuestOrder> {
  try {
    return await apiGetGuestOrder(id, { credentials: "include" });
  } catch (err) {
    throw extractApiError(err, "لم نعثر على هذا الطلب ضمن جلستكِ الحالية.");
  }
}

export async function logoutGuest(): Promise<string> {
  try {
    const result = await apiLogoutGuestSession({ credentials: "include" });
    return result.message;
  } catch (err) {
    throw extractApiError(err, "تعذّر إنهاء جلسة الضيف.");
  }
}
