import { Router, type IRouter } from "express";
import { db, newsletterSubscribers } from "@workspace/db";
import {
  ListStoreProductsResponse, SaveStoreCartBody, SaveStoreCartResponse,
  SubscribeStoreNewsletterBody, SubscribeStoreNewsletterResponse,
} from "@workspace/api-zod";
import { getStoreProducts, synchronizeCart } from "../lib/elixir-store";
import { CommerceConfigurationError } from "../lib/elixir-currency";

const router: IRouter = Router();
const windows = new Map<string, { count: number; until: number }>();
router.use("/store", (req, res, next) => {
  if (req.method === "GET") { next(); return; }
  const key = req.ip ?? "unknown";
  const now = Date.now();
  if (windows.size > 5000) for (const [id, item] of windows) if (item.until < now) windows.delete(id);
  let bucket = windows.get(key);
  if (!bucket || bucket.until < now) { bucket = { count: 0, until: now + 60_000 }; windows.set(key, bucket); }
  if (++bucket.count > 60) { res.status(429).json({ error: "طلبات كثيرة، يرجى المحاولة بعد دقيقة." }); return; }
  next();
});
router.get("/store/products", async (req, res): Promise<void> => {
  try {
    const products = await getStoreProducts();
    res.json(ListStoreProductsResponse.parse(products));
  } catch (error) {
    req.log.warn("Shopify catalog request failed");
    res.status(503).json({ error: error instanceof CommerceConfigurationError ? error.message : "تعذر تحميل المنتجات من Shopify. يرجى المحاولة مجدداً." });
  }
});
router.post("/store/cart", async (req, res): Promise<void> => {
  const parsed = SaveStoreCartBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "بيانات السلة غير صالحة." }); return; }
  try {
    const cart = await synchronizeCart(parsed.data);
    res.json(SaveStoreCartResponse.parse(cart));
  } catch (error) {
    req.log.warn("Shopify cart synchronization failed");
    res.status(422).json({ error: error instanceof CommerceConfigurationError ? error.message : "تعذر تحديث السلة. قد تكون الكمية المطلوبة غير متاحة؛ راجعي المنتجات وحاولي مجدداً." });
  }
});
router.post("/store/newsletter", async (req, res): Promise<void> => {
  const parsed = SubscribeStoreNewsletterBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "يرجى إدخال بريد إلكتروني صحيح." }); return; }
  try {
    await db.insert(newsletterSubscribers).values({ email: parsed.data.email.trim().toLowerCase() }).onConflictDoNothing();
    res.json(SubscribeStoreNewsletterResponse.parse({ message: "تم حفظ اشتراككِ في قائمة إكسير. شكراً لاهتمامكِ." }));
  } catch {
    req.log.warn("Newsletter subscription failed");
    res.status(503).json({ error: "تعذر حفظ الاشتراك حالياً. حاولي مجدداً لاحقاً." });
  }
});
export default router;
