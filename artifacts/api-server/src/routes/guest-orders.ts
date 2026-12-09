import { Router, type IRouter, type Request, type Response } from "express";
import {
  CreateGuestDemoOrderBody,
  CreateGuestDemoOrderResponse,
  GetGuestOrderParams,
  GetGuestOrderResponse,
  ListGuestOrdersResponse,
  LogoutGuestSessionResponse,
  VerifyGuestOrderAccessBody,
  VerifyGuestOrderAccessResponse,
} from "@workspace/api-zod";
import {
  GuestOrderError,
  fetchGuestOrder,
  fetchGuestOrders,
  redeemGuestChallenge,
  revokeGuestSessionToken,
  submitGuestDemoOrder,
} from "../lib/guest-orders";
import {
  isTrustedHttpsGuestMutation,
  revokeGuestSessionBeforeClear,
} from "../lib/guest-security";

const router: IRouter = Router();

const GUEST_SESSION_COOKIE = "elixir_guest_session";
const GUEST_COOKIE_PATH = "/api/store/guest";
const GUEST_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const writeBuckets = new Map<string, { count: number; until: number }>();

function checkWriteRateLimit(req: Request, res: Response): boolean {
  const key = `${req.ip ?? "unknown"}:${req.path}`;
  const now = Date.now();
  if (writeBuckets.size > 5000) {
    for (const [id, item] of writeBuckets) {
      if (item.until < now) writeBuckets.delete(id);
    }
  }
  let bucket = writeBuckets.get(key);
  if (!bucket || bucket.until < now) {
    bucket = { count: 0, until: now + 10 * 60_000 };
    writeBuckets.set(key, bucket);
  }
  if (++bucket.count > 12) {
    res
      .status(429)
      .json({ error: "طلبات كثيرة متتالية. يرجى المحاولة بعد عدة دقائق." });
    return false;
  }
  return true;
}

function setGuestSessionCookie(
  res: Response,
  rawSessionToken: string,
): void {
  res.cookie(GUEST_SESSION_COOKIE, rawSessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: GUEST_COOKIE_PATH,
    maxAge: GUEST_SESSION_MAX_AGE_MS,
  });
}

function clearGuestSessionCookie(res: Response): void {
  res.clearCookie(GUEST_SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: GUEST_COOKIE_PATH,
  });
}

function readGuestSessionCookie(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[GUEST_SESSION_COOKIE];
  return typeof value === "string" && value.length >= 32 ? value : null;
}

function requireSameOrigin(req: Request, res: Response): boolean {
  const trusted = isTrustedHttpsGuestMutation({
    origin: req.get("origin"),
    referer: req.get("referer"),
    secFetchSite: req.get("sec-fetch-site"),
  });
  if (!trusted) {
    res.status(403).json({ error: "تعذّر التحقق من مصدر الطلب." });
    return false;
  }
  return true;
}

router.use("/store/guest", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

function handleGuestError(req: Request, res: Response, err: unknown): void {
  if (err instanceof GuestOrderError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  req.log.error(
    {
      errorName: err instanceof Error ? err.name : "UnknownError",
      status: err instanceof GuestOrderError ? err.status : 503,
    },
    "Unexpected guest order error",
  );
  res.status(503).json({ error: "تعذّر إتمام العملية حالياً. حاولي لاحقاً." });
}

router.post("/store/guest/orders", async (req, res): Promise<void> => {
  if (!requireSameOrigin(req, res)) return;
  if (!checkWriteRateLimit(req, res)) return;

  const parsed = CreateGuestDemoOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "يرجى التأكد من صحة بيانات التوصيل والمنتجات." });
    return;
  }

  try {
    const result = await submitGuestDemoOrder(parsed.data);
    res.status(202).json(CreateGuestDemoOrderResponse.parse(result));
  } catch (err) {
    handleGuestError(req, res, err);
  }
});

router.post("/store/guest/verify", async (req, res): Promise<void> => {
  if (!requireSameOrigin(req, res)) return;
  if (!checkWriteRateLimit(req, res)) return;

  const parsed = VerifyGuestOrderAccessBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "رابط التحقق غير صالح أو مكتمل." });
    return;
  }

  try {
    const result = await redeemGuestChallenge(
      parsed.data.challengeId,
      parsed.data.token,
    );
    if (!result.verified) {
      res
        .status(400)
        .json({ error: "رابط التحقق غير صالح أو منتهي الصلاحية." });
      return;
    }

    setGuestSessionCookie(res, result.rawSessionToken);
    res.json(
      VerifyGuestOrderAccessResponse.parse({
        verified: true,
        orderId: result.orderId,
      }),
    );
  } catch (err) {
    handleGuestError(req, res, err);
  }
});

router.get("/store/guest/orders", async (req, res): Promise<void> => {
  const sessionToken = readGuestSessionCookie(req);
  if (!sessionToken) {
    res
      .status(401)
      .json({ error: "يرجى التحقق من بريدكِ الإلكتروني لعرض طلباتكِ كضيفة." });
    return;
  }

  try {
    const result = await fetchGuestOrders(sessionToken);
    if (!result.sessionValid) {
      clearGuestSessionCookie(res);
      res
        .status(401)
        .json({ error: "انتهت جلسة الضيف أو أُلغيت. أعيدي التحقق عبر بريدكِ." });
      return;
    }

    res.json(ListGuestOrdersResponse.parse({ orders: result.orders }));
  } catch (err) {
    handleGuestError(req, res, err);
  }
});

router.get("/store/guest/orders/:id", async (req, res): Promise<void> => {
  const sessionToken = readGuestSessionCookie(req);
  if (!sessionToken) {
    res
      .status(401)
      .json({ error: "يرجى التحقق من بريدكِ الإلكتروني لعرض تفاصيل الطلب." });
    return;
  }

  const params = GetGuestOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "رقم الطلب غير صالح." });
    return;
  }

  try {
    const result = await fetchGuestOrder(sessionToken, params.data.id);
    if (!result.sessionValid) {
      clearGuestSessionCookie(res);
      res
        .status(401)
        .json({ error: "انتهت جلسة الضيف أو أُلغيت. أعيدي التحقق عبر بريدكِ." });
      return;
    }

    if (!result.order) {
      res
        .status(404)
        .json({ error: "لم نعثر على هذا الطلب ضمن جلستكِ الحالية." });
      return;
    }

    res.json(GetGuestOrderResponse.parse(result.order));
  } catch (err) {
    handleGuestError(req, res, err);
  }
});

router.post("/store/guest/logout", async (req, res): Promise<void> => {
  if (!requireSameOrigin(req, res)) return;
  const sessionToken = readGuestSessionCookie(req);
  if (!sessionToken) {
    clearGuestSessionCookie(res);
    res.status(401).json({ error: "لا توجد جلسة ضيف نشطة لإنهائها." });
    return;
  }

  try {
    const revoked = await revokeGuestSessionBeforeClear(
      sessionToken,
      revokeGuestSessionToken,
      () => clearGuestSessionCookie(res),
    );
    if (!revoked) {
      clearGuestSessionCookie(res);
      res.status(401).json({ error: "انتهت جلسة الضيف أو أُلغيت مسبقاً." });
      return;
    }
  } catch {
    req.log.warn(
      { operation: "revoke_guest_session" },
      "Guest session revocation failed",
    );
    res
      .status(503)
      .json({ error: "تعذّر إنهاء الجلسة الآن. أعيدي المحاولة بعد قليل." });
    return;
  }

  res.json(
    LogoutGuestSessionResponse.parse({ message: "تم إنهاء جلسة الضيف." }),
  );
});

export default router;
