import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useParams } from "wouter";
import { ArrowRight, ArrowUpLeft, Check, ChevronDown, Heart, MailCheck, Minus, Plus, ShoppingBag, Trash2, UserRound } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth-context";
import { authErrorMessage, signOutSafely } from "../lib/auth-state";
import { formatKwd, productImageUrl, useStoreCart, useStoreProducts, type StoreProduct } from "../lib/store-context";
import { createDemoOrder, loadMyOrder, loadMyOrders, type DemoOrder } from "../lib/orders";
import { submitGuestOrder, type GuestOrderSubmission } from "../lib/guest-orders";
import { CatalogGrid, PageIntro } from "../components/storefront";
import { bagTotal } from "../shopping-bag";

const checkoutSchema = z.object({
  customerName: z.string().trim().min(2, "اكتبي الاسم الكامل.").max(100, "الاسم طويل جداً."),
  phone: z.string().trim().min(7, "أدخلي رقم هاتف صحيحاً.").max(32, "رقم الهاتف طويل جداً."),
  deliveryAddress: z.string().trim().min(5, "أدخلي عنوان التوصيل.").max(500, "العنوان طويل جداً."),
  notes: z.string().max(1000, "الملاحظات طويلة جداً."),
});

const guestCheckoutSchema = checkoutSchema.extend({
  customerEmail: z.string().trim().email("أدخلي بريداً إلكترونياً صحيحاً.").max(254, "البريد الإلكتروني طويل جداً."),
});

const accountFormShape = z.object({
  email: z.string().trim().email("أدخلي بريداً إلكترونياً صحيحاً."),
  password: z.string().min(6, "كلمة المرور يجب ألا تقل عن ٦ أحرف.").max(72, "كلمة المرور طويلة جداً."),
  name: z.string().optional(),
});
type AccountFormValues = z.infer<typeof accountFormShape>;

// Use the verified public deployment rather than a temporary Replit preview.
const AUTH_CONFIRMATION_REDIRECT_URL = "https://elixir-redesign.replit.app";

function PageTitle({ title, description }: { title: string; description: string }) {
  useEffect(() => { document.title = `${title} | إكسير ELIXIR`; const meta = document.querySelector('meta[name="description"]') ?? document.createElement("meta"); meta.setAttribute("name", "description"); meta.setAttribute("content", description); document.head.appendChild(meta); }, [title, description]);
  return null;
}

export function ProductsPage() {
  const { data: products, isLoading, isError, refetch } = useStoreProducts();
  const { search, wishlist, wishlistLoading } = useStoreCart();
  const [category, setCategory] = useState("الكل");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [location] = useLocation();
  useEffect(() => setFavoritesOnly(new URLSearchParams(window.location.search).get("favorites") === "1"), [location]);
  const categories = useMemo(() => ["الكل", ...Array.from(new Set<string>((products ?? []).map((item: StoreProduct) => item.category)))], [products]);
  const filtered = (products ?? []).filter((item: StoreProduct) => {
    const q = search.trim().toLocaleLowerCase();
    const matches = `${item.name} ${item.type} ${item.category} ${item.description} ${item.ingredients} ${item.skin.join(" ")}`.toLocaleLowerCase().includes(q);
    return matches && (category === "الكل" || item.category === category) && (!favoritesOnly || wishlist.includes(item.id));
  });
  return <section className="sx-page sx-catalog">
    <PageTitle title="المجموعة" description="اكتشفي مجموعة إكسير للعناية اليومية بالبشرة، بتركيبات ومكونات مختارة بعناية." />
    <PageIntro eyebrow="اختيارات إكسير · الكويت" title={favoritesOnly ? "اختياراتكِ المحببة" : "عناية، من القلب."} description="تركيبات نقية ترافق كل خطوة في طقسكِ اليومي." />
    <div className="sx-catalog-controls"><div className="sx-category-tabs" role="tablist" aria-label="تصفية المنتجات">{categories.map(item => <button key={item} role="tab" aria-selected={item === category} className={item === category ? "active" : ""} onClick={() => setCategory(item)} data-testid={`button-category-${item}`}>{item}</button>)}</div><span data-testid="text-catalog-count">{filtered.length} منتجات</span></div>
    {isLoading ? <div className="sx-skeleton-list" aria-label="جارٍ تحميل المنتجات">{[1,2,3].map(n => <div className="sx-skeleton-row" key={n}><div /><span /><span /></div>)}</div>
      : isError ? <div className="sx-state sx-error" role="alert"><h2>تعذّر تحميل المجموعة</h2><p>تحققي من اتصالكِ ثم حاولي مجدداً.</p><button className="sx-button" onClick={() => void refetch()} disabled={false} data-testid="button-retry-products">إعادة المحاولة</button></div>
      : !products?.length ? <div className="sx-state"><ShoppingBag /><h2>المجموعة غير متاحة حالياً</h2><p>ستظهر اختيارات إكسير هنا قريباً.</p></div>
      : favoritesOnly && wishlistLoading ? <div className="sx-state" aria-label="جار تحميل المفضلة">جار تحميل مفضلاتكِ…</div>
      : filtered.length ? <CatalogGrid products={filtered} /> : <div className="sx-state"><Heart /><h2>{favoritesOnly ? "لم تحفظي منتجات بعد" : "لم نعثر على ما تبحثين عنه"}</h2><p>{favoritesOnly ? "اختاري رمز القلب بجانب أي منتج ليظهر هنا." : "جرّبي كلمة أخرى أو اختاري فئة مختلفة."}</p><button className="sx-text-button" onClick={() => { setCategory("الكل"); if (favoritesOnly) setFavoritesOnly(false); }} data-testid="button-clear-filters">عرض المجموعة كاملة</button></div>}
    <div className="sx-catalog-note"><span>01 / 03</span><p>مكونات مختارة بعناية، لأن بشرتكِ تستحق أن تعرف ما تضعينه عليها.</p><span>صُنع بعناية في الكويت</span></div>
  </section>;
}

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: products, isLoading, isError, refetch } = useStoreProducts();
  const { addToBag, wishlist, toggleWishlist } = useStoreCart();
  const product = products?.find(item => item.id === Number(id));
  if (isLoading) return <section className="sx-page"><PageIntro eyebrow="إكسير" title="لحظة من فضلكِ" description="نحضّر تفاصيل المنتج."/><div className="sx-detail-skeleton" /></section>;
  if (isError) return <section className="sx-page"><div className="sx-state sx-error"><h1>تعذّر تحميل المنتج</h1><button onClick={() => void refetch()} className="sx-button" data-testid="button-retry-product">إعادة المحاولة</button></div></section>;
  if (!product) return <section className="sx-page"><div className="sx-state"><h1>لم نعثر على هذا المنتج</h1><Link href="/products" className="sx-text-button" data-testid="link-back-catalog">العودة إلى المجموعة</Link></div></section>;
  return <ProductDetail product={product} favorite={wishlist.includes(product.id)} add={() => addToBag(product.id)} toggle={() => toggleWishlist(product.id)} />;
}
function ProductDetail({ product, favorite, add, toggle }: { product: StoreProduct; favorite: boolean; add: () => boolean; toggle: () => Promise<boolean> }) {
  const [notice, setNotice] = useState("");
  return <section className="sx-page sx-detail">
    <PageTitle title={product.name} description={product.description} />
    <Link href="/products" className="sx-back-link" data-testid="link-back-products"><ArrowRight size={16}/> العودة إلى المجموعة</Link>
    <div className="sx-detail-layout"><div className="sx-detail-image"><img src={productImageUrl(product.image)} alt={product.name} data-testid={`img-detail-${product.id}`} /><span>ELIXIR · KUWAIT</span></div>
      <div className="sx-detail-copy"><span className="sx-eyebrow">{product.type} / {product.category}</span><h1 data-testid={`text-detail-name-${product.id}`}>{product.name}</h1><p className="sx-detail-description">{product.description}</p><strong className="sx-detail-price" data-testid={`text-detail-price-${product.id}`}>{formatKwd(product.price)}</strong><div className="sx-detail-actions"><button className="sx-button" onClick={() => setNotice(add() ? "أُضيف إلى سلتكِ" : "وصلتِ إلى الحد الأقصى لهذا المنتج")} data-testid={`button-detail-add-${product.id}`}>أضيفي إلى السلة <ShoppingBag size={17}/></button><button className={`sx-heart sx-detail-heart ${favorite ? "is-active" : ""}`} onClick={() => { void toggle(); }} aria-label={favorite ? "إزالة من المفضلة" : "إضافة إلى المفضلة"} data-testid={`button-detail-favorite-${product.id}`}><Heart /></button></div>
      {notice && <p className="sx-add-feedback" role="status" data-testid={`status-detail-add-${product.id}`}>{notice}</p>}
      <div className="sx-detail-facts"><Fact title="يلائم" text={product.skin.length ? `بشرة ${product.skin.join("، ")}` : "جميع أنواع البشرة"} /><Fact title="للعناية بـ" text={product.concern.length ? product.concern.join("، ") : product.category} /><Fact title="المكونات" text={product.ingredients} /><Fact title="طريقة الاستخدام" text={product.use} /></div>
      <p className="sx-availability" data-testid={`status-availability-${product.id}`}>{product.available ? "متوفر للطلب التجريبي" : "المخزون غير متاح · يمكن إضافته للطلب التجريبي"} · لا يتم خصم أي مبلغ</p></div>
    </div>
  </section>;
}
function Fact({ title, text }: { title: string; text: string }) { return <details className="sx-fact" open data-testid={`details-product-${title}`}><summary data-testid={`summary-product-${title}`}>{title}<ChevronDown size={16}/></summary><p data-testid={`text-product-${title}`}>{text}</p></details>; }

export function CartPage() {
  const { lines, changeQuantity, removeFromBag, clearBag, storageError } = useStoreCart();
  const { data: products = [], isLoading, isError, refetch } = useStoreProducts();
  if (isLoading) return <section className="sx-page"><PageIntro eyebrow="اختياراتكِ" title="سلتكِ" description="جارٍ تحميل تفاصيل المنتجات."/><div className="sx-detail-skeleton"/></section>;
  if (isError) return <section className="sx-page"><PageIntro eyebrow="اختياراتكِ" title="سلتكِ" description="تعذّر تحديث الأسعار."/><div className="sx-state sx-error" role="alert"><p>تحققي من اتصالكِ قبل متابعة الطلب.</p><button className="sx-button" onClick={() => void refetch()} data-testid="button-retry-cart">إعادة المحاولة</button></div></section>;
  const entries = lines.map(line => ({ line, product: products.find(item => item.id === line.productId) }));
  const total = bagTotal(lines, products);
  const hasMissingProduct = entries.some(entry => !entry.product);
  return <section className="sx-page sx-cart-page"><PageTitle title="سلتكِ" description="راجعي اختياراتكِ من إكسير قبل إرسال طلبكِ التجريبي."/><PageIntro eyebrow="اختياراتكِ" title="سلتكِ" description="راجعي منتجاتكِ وكمياتها قبل المتابعة."/>
    {storageError && <p className="sx-inline-alert" role="status" data-testid="status-storage-error">{storageError}</p>}
    {!entries.length ? <div className="sx-state sx-cart-empty"><ShoppingBag/><h2>سلتكِ تنتظر أولى اختياراتكِ</h2><p>اختاري ما يناسب طقسكِ اليومي.</p><Link href="/products" className="sx-button" data-testid="link-shop-products">اكتشفي المجموعة <ArrowUpLeft size={16}/></Link></div> :
      <div className="sx-cart-layout"><div className="sx-cart-lines">{entries.map(({line, product}) => <article className="sx-cart-line" key={line.productId} data-testid={`row-cart-${line.productId}`}>{product ? <Link className="sx-cart-thumb" href={`/products/${product.id}`} data-testid={`link-cart-product-${product.id}`}><img src={productImageUrl(product.image)} alt={product.name}/></Link> : <div className="sx-cart-thumb sx-missing-product" aria-hidden="true"/>}<div className="sx-cart-product">{product ? <Link href={`/products/${product.id}`} data-testid={`link-cart-name-${product.id}`}>{product.name}</Link> : <span>منتج لم يعد متاحاً</span>}<small>{product ? formatKwd(product.price) : "يمكنكِ إزالة هذا المنتج من السلة"}</small>{product && <div className="sx-quantity"><button onClick={() => changeQuantity(product.id, -1)} aria-label="تقليل الكمية" data-testid={`button-quantity-minus-${product.id}`}><Minus size={14}/></button><span data-testid={`text-quantity-${product.id}`}>{line.quantity}</span><button disabled={line.quantity >= 10} onClick={() => changeQuantity(product.id, 1)} aria-label="زيادة الكمية" data-testid={`button-quantity-plus-${product.id}`}><Plus size={14}/></button></div>}</div><strong>{product ? formatKwd(product.price * line.quantity) : "—"}</strong><button className="sx-remove" aria-label={`حذف ${product?.name ?? "المنتج"}`} onClick={() => removeFromBag(line.productId)} data-testid={`button-remove-cart-${line.productId}`}><Trash2 size={17}/></button></article>)}
      <button className="sx-text-button sx-clear-cart" onClick={clearBag} data-testid="button-clear-cart">إفراغ السلة</button></div>
      <aside className="sx-order-summary"><span className="sx-eyebrow">ملخص الطلب</span><h2>الإجمالي</h2><div><span>المجموع الفرعي</span><b data-testid="text-cart-subtotal">{formatKwd(total)}</b></div><div><span>الشحن</span><span>يُحدد لاحقاً</span></div><hr/><div className="sx-summary-total"><span>الإجمالي التقديري</span><b data-testid="text-cart-total">{formatKwd(total)}</b></div><p>طلب تجريبي فقط. لا يوجد دفع إلكتروني أو خصم للمخزون.</p>{hasMissingProduct ? <p className="sx-inline-alert" role="alert" data-testid="status-cart-missing-product">أزيلي المنتجات التي لم تعد موجودة قبل المتابعة.</p> : <Link href="/checkout" className="sx-button" data-testid="link-checkout">متابعة الطلب <ArrowUpLeft size={16}/></Link>}</aside></div>}
  </section>;
}

export function CheckoutPage() {
  const { user, loading } = useAuth();
  const { lines, clearBag } = useStoreCart();
  const { data: products = [], isLoading: productsLoading, isError: productsError, refetch } = useStoreProducts();
  const [, navigate] = useLocation();
  const [checkoutPath, setCheckoutPath] = useState<"choose" | "guest">("choose");
  const [guestSubmission, setGuestSubmission] = useState<GuestOrderSubmission | null>(null);
  const [guestRequestKey, setGuestRequestKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const total = bagTotal(lines, products);
  const form = useForm<z.infer<typeof checkoutSchema>>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { customerName: "", phone: "", deliveryAddress: "", notes: "" },
  });
  const guestForm = useForm<z.infer<typeof guestCheckoutSchema>>({
    resolver: zodResolver(guestCheckoutSchema),
    defaultValues: { customerName: "", customerEmail: "", phone: "", deliveryAddress: "", notes: "" },
  });
  useEffect(() => {
    const name = user?.user_metadata?.full_name;
    if (typeof name === "string") form.setValue("customerName", name);
  }, [form, user]);
  const submit = form.handleSubmit(async (values) => {
    setError("");
    if (!user || !lines.length || pending) return;
    setPending(true);
    try {
      const orderId = await createDemoOrder({
        customerName: values.customerName,
        phone: values.phone,
        deliveryAddress: values.deliveryAddress,
        notes: values.notes,
        lines,
      });
      clearBag();
      navigate(`/orders/${orderId}`);
    }
    catch (err) { setError(err instanceof Error ? err.message : "تعذّر إرسال الطلب. حاولي مرة أخرى."); }
    finally { setPending(false); }
  });
  const submitGuest = guestForm.handleSubmit(async (values) => {
    setError("");
    if (user || !lines.length || pending) return;
    setPending(true);
    try {
      const result = await submitGuestOrder({
        requestKey: guestRequestKey,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
        phone: values.phone,
        deliveryAddress: values.deliveryAddress,
        notes: values.notes,
        lines,
      });
      clearBag();
      setGuestSubmission(result);
      setGuestRequestKey(crypto.randomUUID());
    }
    catch (err) { setError(err instanceof Error ? err.message : "تعذّر إرسال طلب الضيف. حاولي مرة أخرى."); }
    finally { setPending(false); }
  });
  if (loading) return <section className="sx-page"><div className="sx-detail-skeleton"/></section>;
  if (guestSubmission) return <section className="sx-page sx-order-detail">
    <PageTitle title="تم تسجيل طلب الضيف" description="تأكيد تسجيل طلب إكسير التجريبي للضيف." />
    <div className="sx-order-success sx-guest-confirmation" data-testid="card-guest-confirmation">
      <div className="sx-success-mark"><MailCheck/></div>
      <span className="sx-eyebrow">طلب ضيف تجريبي · بانتظار التحقق من البريد</span>
      <h1>تم تسجيل طلبكِ</h1>
      <p data-testid="status-guest-submission">{guestSubmission.message}</p>
      <p>لحماية خصوصيتكِ، لن تُعرض تفاصيل الطلب إلا بعد تأكيد ملكية البريد الإلكتروني. لا يوجد دفع إلكتروني أو خصم للمخزون.</p>
      <div className="sx-state-actions">
        <Link href="/guest-orders" className="sx-button" data-testid="link-guest-orders-after-submit">طلبات الضيوف <ArrowUpLeft size={16}/></Link>
        <Link href="/products" className="sx-text-button" data-testid="link-guest-continue-shopping">العودة إلى المجموعة</Link>
      </div>
    </div>
  </section>;
  if (!lines.length) return <section className="sx-page"><div className="sx-state"><ShoppingBag/><h1>سلتكِ فارغة</h1><Link href="/products" className="sx-button" data-testid="link-checkout-shop">اكتشفي المجموعة</Link></div></section>;
  if (productsLoading) return <section className="sx-page"><PageIntro eyebrow="الخطوة الأخيرة" title="تفاصيل التوصيل" description="جارٍ تحديث الأسعار."/><div className="sx-detail-skeleton"/></section>;
  if (productsError) return <section className="sx-page"><PageIntro eyebrow="الخطوة الأخيرة" title="تعذّر تحديث الطلب" description="لم نتمكن من قراءة أسعار المجموعة."/><div className="sx-state sx-error" role="alert"><button className="sx-button" onClick={() => void refetch()} data-testid="button-retry-checkout-products">إعادة المحاولة</button></div></section>;
  if (lines.some(line => !products.some(product => product.id === line.productId))) return <section className="sx-page"><PageIntro eyebrow="الخطوة الأخيرة" title="راجعي سلتكِ" description="تغيرت المجموعة منذ آخر زيارة."/><div className="sx-state" role="alert"><p>أزيلي المنتج غير المتاح من السلة ثم حاولي مجدداً.</p><Link href="/cart" className="sx-button" data-testid="link-checkout-review-cart">مراجعة السلة</Link></div></section>;
  if (!user && checkoutPath === "choose") return <section className="sx-page sx-checkout">
    <PageTitle title="إتمام الطلب" description="اختاري بين الدخول إلى حسابكِ أو المتابعة كضيفة لإرسال طلب تجريبي."/>
    <PageIntro eyebrow="الخطوة الأخيرة" title="كيف تفضّلين المتابعة؟" description="طلب تجريبي آمن — لا يوجد دفع إلكتروني أو خصم للمخزون."/>
    <div className="sx-checkout-choices" data-testid="section-checkout-choices">
      <article className="sx-choice-card">
        <UserRound size={22}/>
        <span className="sx-eyebrow">مسار الحساب</span>
        <h2>تسجيل الدخول أو إنشاء حساب</h2>
        <p>احفظي طلباتكِ التجريبية في سجل حسابكِ وتابعيها في أي وقت.</p>
        <Link href="/account" className="sx-button" data-testid="link-checkout-account">الدخول إلى حسابي <ArrowUpLeft size={16}/></Link>
      </article>
      <article className="sx-choice-card">
        <MailCheck size={22}/>
        <span className="sx-eyebrow">بدون حساب</span>
        <h2>المتابعة كضيفة</h2>
        <p>أرسلي طلبكِ التجريبي بلا حساب. تُعرض تفاصيل الطلب فقط بعد تأكيد ملكية بريدكِ الإلكتروني.</p>
        <button type="button" className="sx-button" onClick={() => { setError(""); setCheckoutPath("guest"); }} data-testid="button-checkout-guest">متابعة كضيفة <ArrowUpLeft size={16}/></button>
      </article>
    </div>
  </section>;
  if (!user) return <section className="sx-page sx-checkout">
    <PageTitle title="طلب كضيفة" description="أرسلي طلب إكسير التجريبي كضيفة بدون حساب."/>
    <button type="button" className="sx-back-link" onClick={() => { setError(""); setCheckoutPath("choose"); }} data-testid="button-back-checkout-choices"><ArrowRight size={16}/> تغيير طريقة المتابعة</button>
    <PageIntro eyebrow="طلب كضيفة · بدون حساب" title="تفاصيل التوصيل" description="طلب تجريبي آمن — لن تُعرض تفاصيل الطلب إلا بعد تأكيد البريد الإلكتروني، ولا يوجد دفع إلكتروني."/>
    <Form {...guestForm}><form className="sx-checkout-form" onSubmit={submitGuest}><div className="sx-form-fields">
      <FormField control={guestForm.control} name="customerName" render={({ field }) => <FormItem><FormLabel>الاسم الكامل</FormLabel><FormControl><Input autoComplete="name" data-testid="input-guest-name" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={guestForm.control} name="customerEmail" render={({ field }) => <FormItem><FormLabel>البريد الإلكتروني <span>للتحقق وعرض الطلب</span></FormLabel><FormControl><Input type="email" autoComplete="email" data-testid="input-guest-email" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={guestForm.control} name="phone" render={({ field }) => <FormItem className="sx-field-wide"><FormLabel>رقم الهاتف</FormLabel><FormControl><Input type="tel" autoComplete="tel" data-testid="input-guest-phone" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={guestForm.control} name="deliveryAddress" render={({ field }) => <FormItem className="sx-field-wide"><FormLabel>عنوان التوصيل</FormLabel><FormControl><Textarea rows={3} autoComplete="street-address" data-testid="input-guest-delivery-address" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={guestForm.control} name="notes" render={({ field }) => <FormItem className="sx-field-wide"><FormLabel>ملاحظات <span>اختياري</span></FormLabel><FormControl><Textarea rows={2} data-testid="input-guest-order-notes" {...field} /></FormControl><FormMessage /></FormItem>} />
    </div>
      <aside className="sx-order-summary"><span className="sx-eyebrow">ملخص طلب الضيف</span><h2>{lines.reduce((n,line)=>n+line.quantity,0)} منتجات</h2>{lines.map(line => {const item=products.find(p=>p.id===line.productId); return item ? <div className="sx-checkout-item" key={line.productId}><span>{item.name} <small>× {line.quantity}</small></span><b>{formatKwd(item.price*line.quantity)}</b></div>:null})}<hr/><div className="sx-summary-total"><span>المجموع بالدينار الكويتي</span><b>{formatKwd(total)}</b></div><p>سيُسجل هذا الطلب كطلب ضيف تجريبي فقط. تُحسب الأسعار من الخادم ولا يوجد دفع إلكتروني.</p>{error && <p className="sx-inline-alert" role="alert" data-testid="status-guest-checkout-error">{error}</p>}<button className="sx-button" type="submit" disabled={pending} data-testid="button-submit-guest-order">{pending ? "جارٍ تسجيل الطلب…" : "إرسال الطلب التجريبي كضيفة"} <Check size={16}/></button></aside>
    </form>
    </Form>
  </section>;
  return <section className="sx-page sx-checkout"><PageTitle title="إرسال الطلب" description="أرسلي طلب إكسير التجريبي."/><PageIntro eyebrow="الخطوة الأخيرة" title="تفاصيل التوصيل" description="طلب تجريبي آمن — لا يوجد دفع إلكتروني أو خصم للمخزون."/>
    <Form {...form}><form className="sx-checkout-form" onSubmit={submit}><div className="sx-form-fields">
      <FormField control={form.control} name="customerName" render={({ field }) => <FormItem><FormLabel>الاسم الكامل</FormLabel><FormControl><Input autoComplete="name" data-testid="input-customer-name" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={form.control} name="phone" render={({ field }) => <FormItem><FormLabel>رقم الهاتف</FormLabel><FormControl><Input type="tel" autoComplete="tel" data-testid="input-customer-phone" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={form.control} name="deliveryAddress" render={({ field }) => <FormItem className="sx-field-wide"><FormLabel>عنوان التوصيل</FormLabel><FormControl><Textarea rows={3} autoComplete="street-address" data-testid="input-delivery-address" {...field} /></FormControl><FormMessage /></FormItem>} />
      <FormField control={form.control} name="notes" render={({ field }) => <FormItem className="sx-field-wide"><FormLabel>ملاحظات <span>اختياري</span></FormLabel><FormControl><Textarea rows={2} data-testid="input-order-notes" {...field} /></FormControl><FormMessage /></FormItem>} />
    </div>
      <aside className="sx-order-summary"><span className="sx-eyebrow">ملخص الطلب</span><h2>{lines.reduce((n,line)=>n+line.quantity,0)} منتجات</h2>{lines.map(line => {const item=products.find(p=>p.id===line.productId); return item ? <div className="sx-checkout-item" key={line.productId}><span>{item.name} <small>× {line.quantity}</small></span><b>{formatKwd(item.price*line.quantity)}</b></div>:null})}<hr/><div className="sx-summary-total"><span>المجموع بالدينار الكويتي</span><b>{formatKwd(total)}</b></div><p>سيُسجل هذا الطلب كطلب تجريبي فقط. لن يتم تحصيل أي مبلغ أو خصم المخزون.</p>{error && <p className="sx-inline-alert" role="alert" data-testid="status-checkout-error">{error}</p>}<button className="sx-button" type="submit" disabled={pending} data-testid="button-submit-order">{pending ? "جارٍ إرسال الطلب…" : "تأكيد الطلب التجريبي"} <Check size={16}/></button></aside>
    </form>
    </Form>
  </section>;
}

export function AccountPage() {
  const { user, loading, authError } = useAuth();
  const [, navigate] = useLocation();
  const [mode, setMode] = useState<"signin"|"signup">("signin");
  const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  const [statusIsError, setStatusIsError] = useState(false);
  const [orders, setOrders] = useState<DemoOrder[] | null>(null); const [orderError, setOrderError] = useState("");
  const accountSchema = useMemo(
    () => accountFormShape.superRefine((values, context) => {
      if (mode === "signup" && (values.name ?? "").trim().length < 2) {
        context.addIssue({ code: "custom", path: ["name"], message: "أدخلي اسمكِ." });
      }
    }),
    [mode],
  );
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: { email: "", password: "", name: "" },
  });
  useEffect(() => {
    form.reset({ email: "", password: "", name: "" });
  }, [form, mode]);
  useEffect(() => {
    let alive = true;
    setOrderError("");
    setOrders(null);
    if (!user) return () => { alive = false; };
    loadMyOrders()
      .then((rows) => { if (alive) setOrders(rows); })
      .catch((err) => { if (alive) setOrderError(err instanceof Error ? err.message : "تعذّر تحميل الطلبات."); });
    return () => { alive = false; };
  }, [user]);
  const submit = form.handleSubmit(async (values) => {
    setBusy(true);
    setStatus("");
    try {
      const result = mode === "signup"
        ? await supabase.auth.signUp({
          email: values.email.trim(),
          password: values.password,
          options: {
            emailRedirectTo: AUTH_CONFIRMATION_REDIRECT_URL,
            data: { full_name: values.name?.trim() ?? "" },
          },
        })
        : await supabase.auth.signInWithPassword({
          email: values.email.trim(),
          password: values.password,
        });
      if (result.error) throw result.error;
      setStatus(mode === "signup"
        ? "تم إنشاء الحساب. تحققي من بريدكِ لإتمام التفعيل إذا طُلب ذلك."
        : "تم تسجيل الدخول.");
      setStatusIsError(false);
    } catch (err) {
      setStatus(authErrorMessage(err, "تعذّر إتمام العملية. تحققي من بياناتكِ وحاولي مرة أخرى."));
      setStatusIsError(true);
    } finally {
      setBusy(false);
    }
  });
  const signOut = async () => {
    setStatus("");
    setStatusIsError(false);
    const result = await signOutSafely(() => supabase.auth.signOut(), setBusy);
    if (!result.ok) {
      setStatus(authErrorMessage(result.error, "تعذّر تسجيل الخروج. تحققي من اتصالكِ وحاولي مرة أخرى."));
      setStatusIsError(true);
      return;
    }
    // AuthProvider changes the visible user only when Supabase emits the
    // corresponding auth event; failed sign-out never forces a guest view.
    setStatus("تم تسجيل الخروج.");
  };
  return <section className="sx-page sx-account"><PageTitle title="حسابي" description="إدارة حسابكِ وطلبات إكسير التجريبية."/><PageIntro eyebrow="مساحتكِ الخاصة" title={user ? "أهلاً بكِ" : "حساب إكسير"} description={user ? "تابعي طلباتكِ التجريبية وتفاصيلها." : "أنشئي حساباً لحفظ طلباتكِ ومتابعتها."}/>
    {loading ? <div className="sx-detail-skeleton"/> : !user && authError ? <div className="sx-state" role="alert" data-testid="status-auth-restore-error"><h1>تعذّر استعادة الجلسة</h1><p>{authError}</p></div> : !user ? <Form {...form}><form className="sx-auth-card" onSubmit={submit}><div className="sx-mode-tabs"><button type="button" className={mode==="signin"?"active":""} onClick={()=>setMode("signin")} data-testid="button-mode-signin">تسجيل الدخول</button><button type="button" className={mode==="signup"?"active":""} onClick={()=>setMode("signup")} data-testid="button-mode-signup">إنشاء حساب</button></div>{mode==="signup"&&<FormField control={form.control} name="name" render={({field})=><FormItem><FormLabel>الاسم</FormLabel><FormControl><Input autoComplete="name" data-testid="input-account-name" {...field} value={field.value ?? ""}/></FormControl><FormMessage/></FormItem>}/>}<FormField control={form.control} name="email" render={({field})=><FormItem><FormLabel>البريد الإلكتروني</FormLabel><FormControl><Input type="email" autoComplete="email" data-testid="input-account-email" {...field}/></FormControl><FormMessage/></FormItem>}/><FormField control={form.control} name="password" render={({field})=><FormItem><FormLabel>كلمة المرور</FormLabel><FormControl><Input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} data-testid="input-account-password" {...field}/></FormControl><FormMessage/></FormItem>}/><button className="sx-button" disabled={busy} data-testid="button-account-submit">{busy?"جارٍ التنفيذ…":mode==="signup"?"إنشاء حساب":"دخول"} <ArrowUpLeft size={16}/></button>{status&&<p role={statusIsError?"alert":"status"} data-testid="status-account">{status}</p>}</form></Form> :
    <div className="sx-account-content"><div className="sx-account-bar"><div><span className="sx-eyebrow">مسجّلة الدخول باسم</span><strong data-testid="text-account-email">{user.email}</strong></div><button className="sx-text-button" onClick={signOut} disabled={busy} data-testid="button-signout">تسجيل الخروج</button></div>{authError&&<p role="alert" data-testid="status-auth-session-error">{authError}</p>}{status&&<p role={statusIsError?"alert":"status"} data-testid="status-account">{status}</p>}<div className="sx-orders-heading"><div><span className="sx-eyebrow">سجل الطلبات</span><h2>طلباتكِ</h2></div><Link href="/products" className="sx-text-button" data-testid="link-account-shop">تسوّقي الآن <ArrowUpLeft size={15}/></Link></div>{orderError?<div className="sx-inline-alert" role="alert" data-testid="status-orders-error">{orderError}</div>:orders===null?<div className="sx-skeleton-row"/>:orders.length===0?<div className="sx-state sx-small-state"><ShoppingBag/><h3>لا توجد طلبات بعد</h3><p>ستجدين طلباتكِ هنا بعد إرسالها.</p></div>:<div className="sx-orders-list">{orders.map(order=><Link href={`/orders/${order.id}`} className="sx-order-row" key={order.id} data-testid={`link-order-${order.id}`}><div><small>طلب تجريبي · {new Date(order.created_at).toLocaleDateString("ar-KW")}</small><strong>{order.order_items.length} منتجات</strong></div><b>{formatKwd(order.total)}</b><span className="sx-status-pill">تم الاستلام</span><ArrowUpLeft size={17}/></Link>)}</div>}</div>}
  </section>;
}

export function OrderDetailPage() {
  const { id } = useParams<{id:string}>();
  const { user, loading } = useAuth();
  const [, navigate] = useLocation();
  const [order,setOrder]=useState<DemoOrder|null>(null);const [error,setError]=useState("");
  useEffect(()=>{if(!user||!id)return;let alive=true;loadMyOrder(id).then(value=>{if(alive)setOrder(value)}).catch(err=>{if(alive)setError(err instanceof Error?err.message:"تعذّر تحميل الطلب.")});return()=>{alive=false}},[id,user]);
  if(loading)return <section className="sx-page"><div className="sx-detail-skeleton"/></section>;
  if(!user)return <section className="sx-page"><div className="sx-state"><h1>هذا الطلب خاص بصاحب الحساب</h1><p>سجّلي الدخول بالحساب الذي أرسل الطلب.</p><Link href="/account" className="sx-button" data-testid="link-order-signin">تسجيل الدخول</Link></div></section>;
  if(error)return <section className="sx-page"><PageTitle title="تفاصيل الطلب" description="تفاصيل الطلب التجريبي."/><div className="sx-state" role="alert"><h1>تعذّر عرض الطلب</h1><p>{error}</p><button className="sx-text-button" onClick={()=>navigate("/account")} data-testid="button-orders-back">العودة إلى طلباتي</button></div></section>;
  if(!order)return <section className="sx-page"><div className="sx-detail-skeleton"/></section>;
  return <section className="sx-page sx-order-detail"><PageTitle title="تم استلام الطلب" description="تفاصيل طلبكِ التجريبي من إكسير."/><div className="sx-order-success"><div className="sx-success-mark"><Check/></div><span className="sx-eyebrow">طلب تجريبي · {new Date(order.created_at).toLocaleDateString("ar-KW")}</span><h1>وصلنا طلبكِ</h1><p>تم تسجيل طلبكِ للتجربة. لا يوجد دفع إلكتروني أو خصم للمخزون.</p><span className="sx-order-id" data-testid="text-order-id">رقم الطلب · {order.id}</span></div><div className="sx-order-detail-grid"><div className="sx-order-items">{order.order_items.map(item=><article className="sx-order-item" key={item.id} data-testid={`row-order-item-${item.id}`}><img src={productImageUrl(item.image_path)} alt={item.product_name_ar}/><div><strong>{item.product_name_ar}</strong><small>{formatKwd(item.unit_price)} × {item.quantity}</small></div><b>{formatKwd(item.line_total)}</b></article>)}</div><aside className="sx-order-summary"><span className="sx-eyebrow">ملخص الطلب</span><div><span>المجموع الفرعي</span><b>{formatKwd(order.subtotal)}</b></div><div><span>الشحن</span><b>{formatKwd(order.shipping_total)}</b></div><hr/><div className="sx-summary-total"><span>الإجمالي</span><b data-testid="text-order-total">{formatKwd(order.total)}</b></div><div className="sx-delivery-data"><b>التوصيل إلى</b><span>{order.customer_name}</span><span dir="ltr">{order.phone}</span><span>{order.delivery_address}</span>{order.notes&&<span>{order.notes}</span>}</div></aside></div><Link href="/account" className="sx-text-button" data-testid="link-back-account">العودة إلى حسابي <ArrowUpLeft size={15}/></Link></section>;
}
