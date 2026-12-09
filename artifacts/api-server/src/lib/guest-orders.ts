import crypto from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { logger } from "./logger";
import {
  getTrustedGuestPublicOrigin,
  GUEST_VERIFICATION_RETRY_MESSAGE,
} from "./guest-security";

const FREE_OR_SANDBOX_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "resend.dev",
]);

export class GuestOrderError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GuestOrderError";
    this.status = status;
  }
}

export type GuestOrderItemRecord = {
  id: string;
  product_id: number;
  product_name_ar: string;
  image_path: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

export type GuestOrderRecord = {
  id: string;
  status: "demo_submitted";
  currency: "KWD";
  subtotal: number;
  shipping_total: number;
  total: number;
  customer_name: string;
  customer_email: string;
  phone: string;
  delivery_address: string;
  notes: string | null;
  created_at: string;
  order_items: GuestOrderItemRecord[];
};

type RawGuestOrder = Omit<
  GuestOrderRecord,
  "subtotal" | "shipping_total" | "total" | "order_items"
> & {
  subtotal: number | string;
  shipping_total: number | string;
  total: number | string;
  order_items: Array<
    Omit<GuestOrderItemRecord, "unit_price" | "line_total"> & {
      unit_price: number | string;
      line_total: number | string;
    }
  > | null;
};

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateHighEntropyToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function getGuestSupabaseConfig(): { url: string; serviceRoleKey: string } {
  const isProd = process.env["NODE_ENV"] === "production";
  const url = isProd
    ? (process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"])?.trim()
    : process.env["ELIXIR_GUEST_SUPABASE_URL"]?.trim();
  const serviceRoleKey = isProd
    ? process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()
    : process.env["ELIXIR_GUEST_TEST_SUPABASE_SERVICE_ROLE_KEY"]?.trim();

  if (!url || !serviceRoleKey) {
    throw new GuestOrderError(
      503,
      "خدمة طلبات الضيوف غير مهيأة حالياً على الخادم.",
    );
  }

  return { url: url.replace(/\/$/, ""), serviceRoleKey };
}

async function callGuestRpc<T>(
  functionName: string,
  params: Record<string, unknown>,
): Promise<T> {
  const { url, serviceRoleKey } = getGuestSupabaseConfig();
  const headers: Record<string, string> = {
    "content-type": "application/json",
    apikey: serviceRoleKey,
  };
  if (serviceRoleKey.startsWith("eyJ")) {
    headers["authorization"] = `Bearer ${serviceRoleKey}`;
  }
  const response = await fetch(`${url}/rest/v1/rpc/${functionName}`, {
    method: "POST",
    headers,
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    let pgMessage = "";
    try {
      const payload = (await response.json()) as { message?: string };
      pgMessage = payload.message ?? "";
    } catch {
      pgMessage = "";
    }

    if (pgMessage.includes("rate limit exceeded")) {
      throw new GuestOrderError(
        429,
        "تجاوزتِ الحد المسموح لطلبات التحقق لهذا البريد. حاولي مجدداً بعد ساعة.",
      );
    }

    if (pgMessage.includes("cannot be retried")) {
      throw new GuestOrderError(
        409,
        "لا يمكن إعادة إرسال هذا الطلب بنفس المفتاح. أنشئي طلباً جديداً.",
      );
    }

    if (pgMessage.includes("not available for demo orders")) {
      throw new GuestOrderError(
        400,
        "أحد المنتجات المختارة غير متاح حالياً للطلب.",
      );
    }

    if (response.status >= 400 && response.status < 500) {
      throw new GuestOrderError(
        400,
        "تعذّر التحقق من بيانات الطلب. راجعي المنتجات والبيانات المدخلة وحاولي مجدداً.",
      );
    }

    logger.error(
      { functionName, status: response.status },
      "Guest order RPC call failed",
    );
    throw new GuestOrderError(
      503,
      "تعذّر الاتصال بخدمة الطلبات حالياً. حاولي مجدداً لاحقاً.",
    );
  }

  return (await response.json()) as T;
}

function normalizeGuestOrder(raw: RawGuestOrder): GuestOrderRecord {
  return {
    ...raw,
    subtotal: Number(raw.subtotal),
    shipping_total: Number(raw.shipping_total),
    total: Number(raw.total),
    order_items: (raw.order_items ?? []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      line_total: Number(item.line_total),
    })),
  };
}

function getVerifiedSenderAddress(): string | null {
  const raw = process.env["ELIXIR_GUEST_EMAIL_FROM"]?.trim();
  if (!raw) return null;

  const angleMatch = raw.match(/<([^>]+)>/);
  const email = (angleMatch ? angleMatch[1] : raw).trim().toLowerCase();
  const atIndex = email.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === email.length - 1) return null;

  const domain = email.slice(atIndex + 1);
  if (FREE_OR_SANDBOX_DOMAINS.has(domain)) return null;

  return raw;
}

async function sendGuestVerificationEmail(params: {
  to: string;
  challengeId: string;
  rawToken: string;
  origin: string;
  fromAddress: string;
}): Promise<boolean> {
  const verifyUrl = `${params.origin.replace(/\/$/, "")}/guest-orders#challenge=${encodeURIComponent(params.challengeId)}&token=${encodeURIComponent(params.rawToken)}`;
  try {
    const connectors = new ReplitConnectors();
    const response = await connectors.proxy("resend", "/emails", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        from: params.fromAddress,
        to: [params.to],
        subject: "تأكيد بريدكِ لعرض طلب إكسير التجريبي",
        text: `مرحباً من إكسير.\n\nلتأكيد بريدكِ الإلكتروني وعرض طلبكِ التجريبي، افتحي الرابط التالي (صالح لمدة 15 دقيقة ولمرة واحدة فقط):\n${verifyUrl}\n\nإذا لم ترسلي هذا الطلب، يمكنكِ تجاهل هذه الرسالة.`,
        html: `<div dir="rtl" style="font-family:sans-serif;line-height:1.8;color:#2c2520">
        <h2>تأكيد بريدكِ الإلكتروني — إكسير</h2>
        <p>تم تسجيل طلبكِ التجريبي بنجاح. لعرض تفاصيل الطلب وتأكيد ملكية البريد، اضغطي الرابط أدناه:</p>
        <p><a href="${verifyUrl}" style="display:inline-block;padding:12px 20px;background:#2f455c;color:#ffffff;text-decoration:none">تأكيد البريد وعرض الطلب</a></p>
        <p style="font-size:12px;color:#6e6258">الرابط صالح لمدة 15 دقيقة ويُستخدم مرة واحدة فقط. هذا طلب تجريبي بدون دفع إلكتروني.</p>
      </div>`,
      }),
    });

    if (!response.ok) {
      logger.warn(
        { status: response.status },
        "Resend verification email delivery failed",
      );
      return false;
    }

    return true;
  } catch {
    logger.warn("Resend verification email request failed");
    return false;
  }
}

export async function submitGuestDemoOrder(
  input: {
    requestKey: string;
    customerName: string;
    customerEmail: string;
    phone: string;
    deliveryAddress: string;
    notes?: string;
    items: Array<{ productId: number; quantity: number }>;
  },
): Promise<{
  status: "verification_sent";
  message: string;
}> {
  const fromAddress = getVerifiedSenderAddress();
  const origin = getTrustedGuestPublicOrigin();
  if (!fromAddress || !origin) {
    throw new GuestOrderError(
      503,
      "إرسال رسائل التحقق غير مهيأ بعد. لم يُسجل الطلب؛ أعيدي المحاولة بعد ضبط نطاق مرسل موثّق وعنوان المتجر الآمن.",
    );
  }

  const rawToken = generateHighEntropyToken();
  const tokenHash = sha256Hex(rawToken);

  const rows = await callGuestRpc<
    Array<{
      order_id: string;
      challenge_id: string;
      challenge_expires_at: string;
    }>
  >("create_guest_demo_order", {
    p_request_key: input.requestKey,
    p_customer_name: input.customerName.trim(),
    p_customer_email: input.customerEmail.trim().toLowerCase(),
    p_phone: input.phone.trim(),
    p_delivery_address: input.deliveryAddress.trim(),
    p_notes: input.notes?.trim() || null,
    p_items: input.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
    })),
    p_token_hash: tokenHash,
  });

  const created = rows[0];
  if (!created?.challenge_id) {
    throw new GuestOrderError(500, "تعذّر إنشاء طلب الضيف.");
  }

  const emailSent = await sendGuestVerificationEmail({
    to: input.customerEmail.trim().toLowerCase(),
    challengeId: created.challenge_id,
    rawToken,
    origin,
    fromAddress,
  });

  if (!emailSent) {
    throw new GuestOrderError(503, GUEST_VERIFICATION_RETRY_MESSAGE);
  }

  return {
    status: "verification_sent",
    message:
      "تم تسجيل طلبكِ التجريبي وقَبِل مزود البريد إرسال رابط تحقق لمرة واحدة. افتحي الرابط لعرض تفاصيل الطلب.",
  };
}

export async function redeemGuestChallenge(
  challengeId: string,
  rawToken: string,
): Promise<
  | { verified: true; orderId: string; rawSessionToken: string }
  | { verified: false }
> {
  const tokenHash = sha256Hex(rawToken);
  const rawSessionToken = generateHighEntropyToken();
  const sessionHash = sha256Hex(rawSessionToken);

  const rows = await callGuestRpc<
    Array<{ verified: boolean; order_id: string | null }>
  >("complete_guest_verification", {
    p_challenge_id: challengeId,
    p_token_hash: tokenHash,
    p_session_hash: sessionHash,
  });

  const result = rows[0];
  if (!result?.verified || !result.order_id) {
    return { verified: false };
  }

  return {
    verified: true,
    orderId: result.order_id,
    rawSessionToken,
  };
}

export async function fetchGuestOrders(rawSessionToken: string): Promise<{
  sessionValid: boolean;
  orders: GuestOrderRecord[];
}> {
  const sessionHash = sha256Hex(rawSessionToken);
  const rows = await callGuestRpc<
    Array<{ session_valid: boolean; orders: RawGuestOrder[] | null }>
  >("list_guest_orders", {
    p_session_hash: sessionHash,
  });

  const row = rows[0];
  if (!row?.session_valid) {
    return { sessionValid: false, orders: [] };
  }

  return {
    sessionValid: true,
    orders: (row.orders ?? []).map(normalizeGuestOrder),
  };
}

export async function fetchGuestOrder(
  rawSessionToken: string,
  orderId: string,
): Promise<{
  sessionValid: boolean;
  order: GuestOrderRecord | null;
}> {
  const sessionHash = sha256Hex(rawSessionToken);
  const rows = await callGuestRpc<
    Array<{ session_valid: boolean; order_data: RawGuestOrder | null }>
  >("get_guest_order", {
    p_session_hash: sessionHash,
    p_order_id: orderId,
  });

  const row = rows[0];
  if (!row?.session_valid) {
    return { sessionValid: false, order: null };
  }

  return {
    sessionValid: true,
    order: row.order_data ? normalizeGuestOrder(row.order_data) : null,
  };
}

export async function revokeGuestSessionToken(
  rawSessionToken: string,
): Promise<boolean> {
  const sessionHash = sha256Hex(rawSessionToken);
  return await callGuestRpc<boolean>("revoke_guest_session", {
    p_session_hash: sessionHash,
  });
}
