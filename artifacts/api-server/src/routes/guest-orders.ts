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

function isSecureRequest(req: Request): boolean {
  if (process.env["NODE_ENV"] === "production") return true;
  return req.secure || req.get("x-forwarded-proto") === "https";
}

function getRequestOrigin(req: Request): string {
  const proto =
    req.get("x-forwarded-proto") ?? (req.secure ? "https" : "http");
  const host = req.get("x-forwarded-host") ?? req.get("host") ?? "localhost";
  return `${proto}://${host}`;
}

function setGuestSessionCookie(
  req: Request,
  res: Response,
  rawSessionToken: string,
): void {
  res.cookie(GUEST_SESSION_COOKIE, rawSessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: GUEST_COOKIE_PATH,
    maxAge: GUEST_SESSION_MAX_AGE_MS,
  });
}

function clearGuestSessionCookie(req: Request, res: Response): void {
  res.clearCookie(GUEST_SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: GUEST_COOKIE_PATH,
  });
}

function readGuestSessionCookie(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[GUEST_SESSION_COOKIE];
  return typeof value === "string" && value.length >= 32 ? value : null;
}

function getExpectedHost(req: Request): string {
  return (req.get("x-forwarded-host") ?? req.get("host") ?? "")
    .split(",")[0]
    .trim()
    .toLowerCase();
}

function requireSameOrigin(req: Request, res: Response): boolean {
  const fetchSite = req.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    res.status(403).json({ error: "طلب غير مصرح به من مصدر خارجي." });
    return false;
  }

  const expectedHost = getExpectedHost(req);
  const originHeader = req.get("origin")?.trim();
  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (!expectedHost || originHost !== expectedHost) {
        res.status(403).json({ error: "طلب غير مصرح به من مصدر خارجي." });
        return false;
      }
    } catch {
      res.status(403).json({ error: "طلب غير مصرح به من مصدر خارجي." });
      return false;
    }
    return true;
  }

  const refererHeader = req.get("referer")?.trim();
  if (refererHeader) {
    try {
      const refererHost = new URL(refererHeader).host.toLowerCase();
      if (!expectedHost || refererHost !== expectedHost) {
        res.status(403).json({ error: "طلب غير مصرح به من مصدر خارجي." });
        return false;
      }
    } catch {
      res.status(403).json({ error: "طلب غير مصرح به من مصدر خارجي." });
      return false;
    }
  }

  return true;
}

router.use("/store/guest", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

function handleGuestError(req: Request, res: Response, err: unknown): void {
  if (err instanceof GuestOrderError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  req.log.error({ err }, "Unexpected guest order error");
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
    const result = await submitGuestDemoOrder(
      parsed.data,
      getRequestOrigin(req),
    );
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

    setGuestSessionCookie(req, res, result.rawSessionToken);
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
      clearGuestSessionCookie(req, res);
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
      clearGuestSessionCookie(req, res);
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
  clearGuestSessionCookie(req, res);

  if (sessionToken) {
    try {
      await revokeGuestSessionToken(sessionToken);
    } catch (err) {
      req.log.warn({ err }, "Failed to revoke guest session on logout");
    }
  }

  res.json(
    LogoutGuestSessionResponse.parse({ message: "تم إنهاء جلسة الضيف." }),
  );
});

export default router;
