import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  ArrowLeft, ArrowUpLeft, Check, Heart, Menu, Minus, Plus, Search, ShoppingBag,
  Trash2, X, Droplets, Leaf, ShieldCheck, AlertCircle, LoaderCircle,
} from 'lucide-react';
import {
  getListStoreProductsQueryKey,
  useListStoreProducts,
  useSaveStoreCart,
  useSubscribeStoreNewsletter,
  type StoreProduct,
  type StoreCart,
} from '@workspace/api-client-react';
import './elixir-group.css';
import './elixir.css';

type CartLine = { variantId: string; quantity: number };
type SavedCart = { cartId?: string; lines: CartLine[] };
const SAVED_CART = 'elixir-shopify-cart-v1';
const SAVED_WISHLIST = 'elixir-wishlist-v1';
const STORE_CURRENCY = 'KWD';
const categories = ['الكل', 'غسول', 'سيروم', 'ترطيب'];
const concernOptions = ['جفاف', 'بهتان', 'احمرار', 'تصبغات', 'مسام', 'ملمس'];

function readSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function money(value: number, currency: string) {
  if (currency !== STORE_CURRENCY) return 'السعر غير متاح';
  try {
    return new Intl.NumberFormat('ar-KW', {
      style: 'currency', currency: STORE_CURRENCY, minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(value);
  } catch {
    return `${value.toFixed(3)} د.ك`;
  }
}

function Logo() {
  return <span className="elix-brand-lockup" aria-label="شعار إكسير ELIXIR">
    <span className="elix-logo-round">
      <span className="elix-wordmark" dir="ltr"><span>ELI</span><svg className="elix-brand-mark" viewBox="0 0 52 44" aria-hidden="true"><path d="M25 38C18 28 13 17 8 5c10 3 18 10 19 21C28 17 35 9 45 5c-3 12-8 22-17 33M11 16c7 1 12 5 15 11m15-11c-6 1-11 5-14 11M26 38C20 34 14 32 7 33m20 5c6-5 12-7 19-8" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"/><circle cx="42" cy="5" r="3.2" fill="currentColor"/></svg><span>IR</span></span>
      <span className="elix-brand-name">إكسير</span><span className="elix-brand-slogan">نقاء يتجدّد</span>
    </span>
  </span>;
}

function useOverlay(active: boolean, close: () => void, ref: RefObject<HTMLElement | null>) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!active) return;
    const prior = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key === 'Tab' && ref.current) {
        const focusable = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]')];
        if (!focusable.length) { event.preventDefault(); ref.current.focus(); return; }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      prior?.focus();
    };
  }, [active, ref]);
}

export function Elixir() {
  const productsQuery = useListStoreProducts({ query: { queryKey: getListStoreProductsQueryKey(), retry: false, staleTime: 30_000, refetchInterval: 60_000 } });
  const products = (productsQuery.data ?? []).filter(product => product.currency === STORE_CURRENCY);
  const currencyConflict = productsQuery.data?.some(product => product.currency !== STORE_CURRENCY) ?? false;
  const awaitingCheckout = products.some(product => !product.variantId);
  const saveCart = useSaveStoreCart();
  const newsletter = useSubscribeStoreNewsletter();
  const [savedCart, setSavedCart] = useState<SavedCart>(() => readSaved(SAVED_CART, { lines: [] }));
  const [serverCart, setServerCart] = useState<{ id: string; checkoutUrl: string; total: number; currency: string; lines: CartLine[] } | null>(null);
  const [wishlist, setWishlist] = useState<number[]>(() => readSaved(SAVED_WISHLIST, []));
  const [category, setCategory] = useState('الكل');
  const [search, setSearch] = useState('');
  const [drawer, setDrawer] = useState<'cart' | 'favorites' | null>(null);
  const [quick, setQuick] = useState<StoreProduct | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [skin, setSkin] = useState('');
  const [concern, setConcern] = useState('');
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [newsletterMessage, setNewsletterMessage] = useState('');
  const [newsletterError, setNewsletterError] = useState('');
  const [cartError, setCartError] = useState('');
  const [retryLines, setRetryLines] = useState<CartLine[] | null>(null);
  const [restoreAttempted, setRestoreAttempted] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLElement>(null);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const closeQuick = useCallback(() => setQuick(null), []);
  useOverlay(!!drawer, closeDrawer, drawerRef);
  useOverlay(!!quick, closeQuick, modalRef);

  const acceptCart = useCallback((cart: StoreCart) => {
    if (cart.currency !== STORE_CURRENCY) {
      setServerCart(null);
      setCartError('تم إيقاف الدفع لأن عملة Shopify لا تطابق الدينار الكويتي. لم يُنفذ أي دفع.');
      return false;
    }
    const snapshot = { cartId: cart.id, lines: cart.lines };
    setSavedCart(snapshot);
    setServerCart({ ...cart, lines: cart.lines });
    localStorage.setItem(SAVED_CART, JSON.stringify(snapshot));
    return true;
  }, []);

  useEffect(() => { localStorage.setItem(SAVED_WISHLIST, JSON.stringify(wishlist)); }, [wishlist]);
  useEffect(() => {
    if (!productsQuery.data || restoreAttempted) return;
    setRestoreAttempted(true);
    if (savedCart.lines.length) {
      saveCart.mutate({ data: { cartId: savedCart.cartId, lines: savedCart.lines } }, {
        onSuccess: (cart) => {
          acceptCart(cart);
        },
        onError: () => setCartError('تعذّر استعادة سلتكِ من المتجر. حاولي تحديثها من جديد.'),
      });
    }
  }, [productsQuery.data, restoreAttempted, savedCart, saveCart, acceptCart]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const productMatches = useMemo(() => products.filter((product) => {
    const query = search.trim().toLocaleLowerCase();
    const terms = `${product.name} ${product.type} ${product.category} ${product.description} ${product.ingredients}`.toLocaleLowerCase();
    return (!query || terms.includes(query)) && (category === 'الكل' || product.category === category);
  }), [category, products, search]);
  const lines = serverCart?.lines ?? savedCart.lines;
  const cartCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const cartCurrency = STORE_CURRENCY;
  const productFor = (line: CartLine) => products.find((item) => item.variantId === line.variantId);
  const favoriteProducts = products.filter((product) => wishlist.includes(product.id));
  const recommended = useMemo(() => {
    if (!quizSubmitted || !skin || !concern) return null;
    return products.find((item) => item.skin.includes(skin) && item.concern.includes(concern))
      ?? products.find((item) => item.concern.includes(concern)) ?? null;
  }, [concern, products, quizSubmitted, skin]);

  const syncCart = (next: CartLine[], feedback?: string) => {
    setCartError('');
    setRetryLines(next);
    saveCart.mutate({ data: { cartId: serverCart?.id ?? savedCart.cartId, lines: next } }, {
      onSuccess: (cart) => {
        if (!acceptCart(cart)) return;
        setRetryLines(null);
        if (feedback) setToast(feedback);
      },
      onError: () => setCartError('لم نتمكن من حفظ التغيير في سلة المتجر. تحققي من الاتصال ثم حاولي مجدداً.'),
    });
  };
  const proceedToCheckout = () => {
    if (!serverCart || !lines.length || saveCart.isPending) return;
    setCartError('');
    // Revalidate Shopify's currency and totals immediately before leaving the app.
    saveCart.mutate({ data: { cartId: serverCart.id, lines } }, {
      onSuccess: (cart) => {
        if (acceptCart(cart)) window.location.assign(cart.checkoutUrl);
      },
      onError: () => setCartError('تعذر تأكيد الدفع بالدينار الكويتي. لم يتم تحويلكِ للدفع؛ حاولي مجدداً بعد التحقق من إعداد المتجر.'),
    });
  };
  const addToCart = (product: StoreProduct) => {
    if (!product.available || saveCart.isPending) return;
    const next = lines.some((line) => line.variantId === product.variantId)
      ? lines.map((line) => line.variantId === product.variantId ? { ...line, quantity: Math.min(20, line.quantity + 1) } : line)
      : [...lines, { variantId: product.variantId, quantity: 1 }];
    syncCart(next, 'تمت الإضافة للسلة');
  };
  const updateQuantity = (variantId: string, amount: number) => {
    const next = lines.map((line) => line.variantId === variantId ? { ...line, quantity: line.quantity + amount } : line).filter((line) => line.quantity > 0);
    syncCart(next);
  };
  const removeFromCart = (variantId: string) => syncCart(lines.filter((line) => line.variantId !== variantId));
  const toggleFavorite = (id: number) => {
    const exists = wishlist.includes(id);
    setWishlist((old) => exists ? old.filter((item) => item !== id) : [...old, id]);
    setToast(exists ? 'أُزيل من قائمتكِ المفضلة' : 'أُضيف إلى قائمتكِ المفضلة');
  };
  const scrollTo = (id: string) => {
    setMobileMenu(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };
  const submitNewsletter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNewsletterMessage('');
    setNewsletterError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setNewsletterError('يرجى إدخال بريد إلكتروني صحيح.'); return; }
    if (!consent) { setNewsletterError('يرجى الموافقة على حفظ بريدكِ لتسجيل الاشتراك.'); return; }
    newsletter.mutate({ data: { email: email.trim() } }, {
      onSuccess: (result) => { setNewsletterMessage(result.message); setEmail(''); setConsent(false); },
      onError: () => setNewsletterError('تعذّر تسجيل اشتراككِ الآن. حاولي مرة أخرى لاحقاً.'),
    });
  };
  const navigate = (id: string, text: string) => <a href={`#${id}`} onClick={(event) => { event.preventDefault(); scrollTo(id); }}>{text}</a>;

  return <div className="elixir" dir="rtl">
    <header className="elix-head"><nav className="elix-container elix-nav" aria-label="التنقل الرئيسي">
      <a href="#home" className="elix-brand" onClick={(event) => { event.preventDefault(); scrollTo('home'); }}><Logo /></a>
      <div className="elix-links">{navigate('home', 'الرئيسية')}{navigate('products', 'المنتجات')}{navigate('quiz', 'اختبري بشرتكِ')}{navigate('story', 'قصتنا')}</div>
      <div className="elix-nav-tools"><label className="elix-search"><Search /><input value={search} onChange={(event) => { setSearch(event.target.value); if (event.target.value) scrollTo('products'); }} placeholder="ابحثي عن عنايتكِ" aria-label="ابحثي عن منتج" /></label>
        <button className="elix-icon-btn" aria-label="المفضلة" onClick={() => setDrawer('favorites')}><Heart />{wishlist.length > 0 && <span className="elix-counter">{wishlist.length}</span>}</button>
        <button className="elix-icon-btn" aria-label="السلة" onClick={() => setDrawer('cart')}><ShoppingBag />{cartCount > 0 && <span className="elix-counter">{cartCount}</span>}</button>
        <button className="elix-icon-btn elix-menu-toggle" aria-label={mobileMenu ? 'إغلاق القائمة' : 'فتح القائمة'} onClick={() => setMobileMenu((open) => !open)}>{mobileMenu ? <X /> : <Menu />}</button>
      </div>
    </nav>{mobileMenu && <div className="elix-mobile-nav elix-container">{navigate('home', 'الرئيسية')}{navigate('products', 'المنتجات')}{navigate('quiz', 'اختبري بشرتكِ')}{navigate('story', 'قصتنا')}<label className="elix-search"><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحثي عن عنايتكِ" aria-label="ابحثي عن منتج" /></label></div>}</header>
    <main>
      <section className="elix-container elix-opening-quote-band" aria-label="فلسفة إكسير"><p className="elix-opening-quote">«العناية ليست إضافةً للجمال، بل عودةٌ لطيفة إلى الذات.»</p></section>
      <section className="elix-container elix-hero" id="home"><div className="elix-hero-copy"><span className="elix-kicker">طقسٌ من النقاء اليومي</span><h1 className="elix-display">نقاءٌ<br /><span>يتجدّد</span></h1><p>عناية تستمد هدوءها من الطبيعة، وتمنح بشرتكِ ما تحتاجه لتشرق بجمالها الحقيقي. لحظات صغيرة، وأثر يدوم.</p><button className="elix-button" onClick={() => scrollTo('quiz')}>اكتشفي روتينكِ الآن <ArrowLeft /></button><div className="elix-hero-foot"><span>عناية نقية</span><i /><span>مستوحاة من الطبيعة</span></div></div><div className="elix-hero-art"><img src="/images/elixir-hero.jpg" alt="عبوة إكسير للعناية بالبشرة على حجر طبيعي" /><span className="elix-hero-index">EST. 2024 — KUWAIT</span><div className="elix-art-stamp"><div><b>نقاء</b>يتجدّد</div></div></div></section>
      <section className="elix-container elix-story" id="story"><div><span className="elix-kicker">حكاية إكسير</span><h2 className="elix-display">التفاصيل الصغيرة,<br />تصنع الفارق</h2></div><div className="elix-story-copy"><p>في إكسير، نؤمن أن الجمال لا يحتاج إلى الكثير؛ بل إلى ما يشبهكِ. نختار مكوناتنا بعناية، ونصوغها في تركيبات لطيفة تمنح البشرة مساحة لتكون على طبيعتها.</p><p>من خيرات الأرض العربية، إلى تفاصيل روتينكِ اليومي — عناية هادئة، صادقة، ومصممة لترافقكِ كما أنتِ.</p><div className="elix-story-sign"><span /> جمالكِ على مهل</div></div></section>
      <section className="elix-ritual" id="quiz"><div className="elix-container"><div className="elix-ritual-head"><span className="elix-kicker">خطوتكِ الأولى</span><h2 className="elix-display">لنتعرّف على بشرتكِ</h2><p>اختاري ما يصف بشرتكِ اليوم، وسنقترح لكِ بداية لطيفة.</p></div><div className="elix-quiz">
        <div className="elix-field"><label>١. نوع بشرتكِ</label><div className="elix-options">{['جافة', 'دهنية', 'مختلطة', 'عادية', 'حساسة'].map((item) => <button key={item} className={`elix-option ${skin === item ? 'active' : ''}`} aria-pressed={skin === item} onClick={() => { setSkin(item); setQuizSubmitted(false); }}>{item}</button>)}</div></div>
        <div className="elix-field"><label>٢. ما أكثر ما يشغلكِ؟</label><div className="elix-options">{concernOptions.map((item) => <button key={item} className={`elix-option ${concern === item ? 'active' : ''}`} aria-pressed={concern === item} onClick={() => { setConcern(item); setQuizSubmitted(false); }}>{item}</button>)}</div></div>
        <button className="elix-button" onClick={() => { if (skin && concern) setQuizSubmitted(true); else setToast('اختاري نوع بشرتكِ واحتياجها أولاً'); }}>اكتشفي ترشيحكِ <ArrowLeft /></button>
      </div>{quizSubmitted && (recommended ? <div className="elix-recommendation">ترشيحنا لكِ: <b>{recommended.name}</b> — عناية تلائم بشرتكِ {skin} واحتياجها إلى {concern}. <button className="elix-add" disabled={!recommended.available || saveCart.isPending} onClick={() => addToCart(recommended)}>{recommended.variantId ? 'أضيفيه للسلة' : 'بانتظار تفعيل الدفع'} <ArrowLeft /></button></div> : <p className="elix-recommendation">لا يتوفر ترشيح مطابق حالياً. يمكنكِ استكشاف المجموعة كاملة.</p>)}</div></section>
      <section className="elix-container elix-products-section" id="products"><div className="elix-section-heading"><div><span className="elix-kicker">اختيارات إكسير</span><h2 className="elix-display">عناية، من القلب.</h2><p>تركيبات نقية ترافق كل خطوة في طقسكِ اليومي.</p></div></div>
        {(awaitingCheckout || currencyConflict) && <p className="elix-cart-error" role="status">عملة إكسير ثابتة: الدينار الكويتي (KWD). الشراء متوقف مؤقتاً لأن إعداد الدفع في Shopify لا يطابق العملة المعتمدة. لن تُحوّل الأسعار إلى الدولار.</p>}
        <div className="elix-product-controls"><div className="elix-categories" role="tablist" aria-label="تصفية حسب الفئة">{categories.map((item) => <button key={item} role="tab" aria-selected={category === item} className={`elix-cat ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div><span className="elix-result-count">{productsQuery.isLoading ? 'جارٍ تحميل المنتجات' : `${productMatches.length} منتجات`}</span></div>
        {productsQuery.isLoading ? <div className="elix-grid" aria-label="جارٍ تحميل المنتجات">{[0, 1, 2].map((item) => <div className="elix-card elix-skeleton-card" key={item}><div className="elix-card-image elix-skeleton" /><div className="elix-card-content"><span className="elix-skeleton-line" /><span className="elix-skeleton-line" /><span className="elix-skeleton-line short" /></div></div>)}</div>
          : productsQuery.isError ? <div className="elix-empty" role="alert"><AlertCircle /><h3>تعذّر تحميل مجموعة إكسير</h3><p>لا يمكن عرض المنتجات الآن. تحققي من اتصالكِ ثم حاولي مجدداً.</p><button className="elix-button" onClick={() => void productsQuery.refetch()} disabled={productsQuery.isFetching}>{productsQuery.isFetching ? 'جارٍ المحاولة…' : 'إعادة المحاولة'} <ArrowLeft /></button></div>
          : products.length === 0 ? <div className="elix-empty"><ShoppingBag /><h3>المجموعة غير متاحة حالياً</h3><p>ستظهر المنتجات هنا عند توفرها في المتجر.</p></div>
          : productMatches.length ? <div className="elix-grid">{productMatches.map((product, index) => <article className={`elix-card elix-card-product-${product.id} ${product.image.includes('night-balm') ? 'elix-card-night-balm' : ''} ${product.image.includes('sunscreen') ? 'elix-card-sunscreen' : ''}`} key={product.id} style={{ animationDelay: `${index * 70}ms` }}>
            <div className="elix-card-image"><img src={`/images/${encodeURIComponent(product.image)}`} alt={`${product.name} من إكسير`} />
              <button className={`elix-card-fav ${wishlist.includes(product.id) ? 'is-fav' : ''}`} aria-label={wishlist.includes(product.id) ? 'إزالة من المفضلة' : 'إضافة للمفضلة'} onClick={() => toggleFavorite(product.id)}><Heart /></button>
              <button className="elix-quick" onClick={() => setQuick(product)}>معاينة سريعة</button>
            </div><div className="elix-card-content"><div className="elix-card-meta"><span>{product.type}</span><span>{!product.variantId ? 'بانتظار تفعيل الدفع' : product.available ? 'متوفر في المتجر' : 'غير متوفر حالياً'}</span></div><h3 className="elix-card-title">{product.name}</h3><p className="elix-card-desc">{product.description}</p><button className="elix-card-details-link" onClick={() => setQuick(product)}>التفاصيل والمكونات <ArrowUpLeft size={14} /></button><div className="elix-card-bottom"><span className="elix-price">{money(product.price, product.currency)}</span><button className="elix-add" disabled={!product.available || saveCart.isPending} onClick={() => addToCart(product)}>{!product.variantId ? 'بانتظار تفعيل الدفع' : product.available ? 'أضيفي للسلة' : 'غير متوفر'} <ArrowUpLeft /></button></div></div>
          </article>)}</div> : <div className="elix-empty"><Search /><h3>لم نعثر على ما تبحثين عنه</h3><p>جرّبي كلمة أخرى أو اختاري فئة مختلفة.</p><button className="elix-card-details-link" onClick={() => { setSearch(''); setCategory('الكل'); }}>مسح الفلاتر <ArrowLeft size={14} /></button></div>}
        <div className="elix-promise"><div className="elix-promise-item"><Leaf /><div><b>مكونات مختارة</b><small>من وحي الطبيعة</small></div></div><span className="elix-promise-sep" /><div className="elix-promise-item"><Droplets /><div><b>تركيبات لطيفة</b><small>لعناية متوازنة كل يوم</small></div></div><span className="elix-promise-sep" /><div className="elix-promise-item"><ShieldCheck /><div><b>جمال على مهل</b><small>طقسٌ من العناية الذاتية</small></div></div></div>
      </section>
    </main>
    <footer className="elix-footer"><div className="elix-container"><div className="elix-footer-main"><div className="elix-footer-intro"><a className="elix-brand" href="#home" onClick={(event) => { event.preventDefault(); scrollTo('home'); }}><Logo /></a><p>إكسير.. سرّ العناية، وجمال يبدأ بالاهتمام.</p></div><div><h3>اكتشفي إكسير</h3><div className="elix-footer-links">{navigate('products', 'منتجاتنا')}{navigate('quiz', 'اختبري بشرتكِ')}{navigate('story', 'قصتنا')}</div></div><div className="elix-newsletter"><h3>رسائل على مهل</h3><p>تأمّلات صغيرة ونصائح عناية، تصلكِ من حين لآخر.</p><form className="elix-newsletter-form" onSubmit={submitNewsletter}><input type="email" value={email} onChange={(event) => { setEmail(event.target.value); setNewsletterError(''); }} placeholder="بريدكِ الإلكتروني" aria-label="بريدك الإلكتروني" required /><button type="submit" disabled={newsletter.isPending}>{newsletter.isPending ? 'جارٍ التسجيل' : 'أخبريني'} <ArrowLeft /></button></form><label className="elix-consent"><input type="checkbox" checked={consent} onChange={(event) => { setConsent(event.target.checked); setNewsletterError(''); }} /> أوافق على حفظ بريدي الإلكتروني لتسجيل اشتراكي. لن تُرسل رسائل في الوقت الحالي.</label><p className={`elix-prototype-note ${newsletterError ? 'is-error' : ''}`} role={newsletterError ? 'alert' : 'status'}>{newsletterError || newsletterMessage || 'يُحفظ بريدكِ لتسجيل الاشتراك فقط؛ لا يتم إرسال رسائل بريدية حالياً.'}</p></div></div><div className="elix-footer-bottom"><span>© إكسير. جميع الحقوق محفوظة.</span><span>صُنع بعناية في الكويت</span></div></div></footer>
    {drawer && <><div className="elix-overlay" onClick={() => setDrawer(null)} /><aside ref={drawerRef} tabIndex={-1} className="elix-drawer" aria-label={drawer === 'cart' ? 'سلة التسوق' : 'قائمة المفضلة'} aria-modal="true" role="dialog">
      <div className="elix-drawer-head"><h2>{drawer === 'cart' ? 'سلتكِ' : 'قائمتكِ المفضلة'}<span>{drawer === 'cart' ? `${cartCount} منتجات` : `${wishlist.length} منتجات`}</span></h2><button className="elix-icon-btn" aria-label="إغلاق" onClick={closeDrawer}><X /></button></div>
      <div className="elix-drawer-body">{drawer === 'cart' ? <>
        {cartError && <div className="elix-inline-error" role="alert">{cartError}<button onClick={() => syncCart(retryLines ?? lines)}>إعادة المحاولة</button></div>}
        {saveCart.isPending && <p className="elix-saving" role="status"><LoaderCircle size={16} /> جارٍ حفظ سلتكِ مع المتجر…</p>}
        {lines.length ? lines.map((line) => { const item = productFor(line); return <div className="elix-line-item" key={line.variantId}><img src={item ? `/images/${encodeURIComponent(item.image)}` : ''} alt={item?.name ?? 'منتج'} /><div className="elix-line-detail"><h3>{item?.name ?? 'منتج من المتجر'}</h3><p>{item ? money(item.price, item.currency) : ''}</p><div className="elix-qty"><button disabled={saveCart.isPending} aria-label="تقليل الكمية" onClick={() => updateQuantity(line.variantId, -1)}><Minus /></button><span>{line.quantity}</span><button disabled={saveCart.isPending || line.quantity >= 20} aria-label="زيادة الكمية" onClick={() => updateQuantity(line.variantId, 1)}><Plus /></button></div></div><div className="elix-line-price">{item ? money(item.price * line.quantity, item.currency) : ''}<button className="elix-remove" aria-label="حذف المنتج" disabled={saveCart.isPending} onClick={() => removeFromCart(line.variantId)}><Trash2 /></button></div></div>; }) : <div className="elix-drawer-empty"><ShoppingBag /><p>سلتكِ تنتظر أولى اختياراتكِ.</p></div>}
      </> : favoriteProducts.length ? favoriteProducts.map((item) => <div className="elix-line-item" key={item.id}><img src={`/images/${encodeURIComponent(item.image)}`} alt={item.name} /><div className="elix-line-detail"><h3>{item.name}</h3><p>{item.description}</p><button className="elix-add" disabled={!item.available || saveCart.isPending} onClick={() => addToCart(item)}>أضيفي للسلة <ArrowLeft /></button></div><div className="elix-line-price">{money(item.price, item.currency)}<button className="elix-remove" aria-label="إزالة من المفضلة" onClick={() => toggleFavorite(item.id)}><Trash2 /></button></div></div>) : <div className="elix-drawer-empty"><Heart /><p>ستجدين هنا اختياراتكِ المحببة.</p></div>}</div>
      {drawer === 'cart' && <div className="elix-drawer-foot"><p className="elix-shipping-copy">تُحسب خيارات الشحن والتكلفة عند إتمام الطلب.</p><div className="elix-total-row"><span>المجموع</span><b>{serverCart ? money(serverCart.total, serverCart.currency) : money(0, cartCurrency)}</b></div><button className="elix-button" style={{ width: '100%' }} disabled={!serverCart?.checkoutUrl || lines.length === 0 || saveCart.isPending || !restoreAttempted || serverCart.currency !== STORE_CURRENCY} onClick={proceedToCheckout}>متابعة إلى الدفع <ArrowLeft /></button><p className="elix-cart-note">الدفع بالدينار الكويتي (KWD) فقط عبر متجر إكسير الآمن.</p></div>}</aside></>}
    {quick && <><div className="elix-overlay" onClick={closeQuick} /><div className="elix-modal-wrap" onClick={closeQuick}><section ref={modalRef} tabIndex={-1} className="elix-modal" role="dialog" aria-modal="true" aria-label={`تفاصيل ${quick.name}`} onClick={(event) => event.stopPropagation()}>
      <button className="elix-icon-btn elix-modal-close" aria-label="إغلاق" onClick={closeQuick}><X /></button><div className={`elix-modal-image elix-modal-product-${quick.id} ${quick.image.includes('night-balm') ? 'elix-modal-night-balm' : ''} ${quick.image.includes('sunscreen') ? 'elix-modal-sunscreen' : ''}`}><img src={`/images/${encodeURIComponent(quick.image)}`} alt={quick.name} /></div><div className="elix-modal-content"><span className="elix-kicker">{quick.type} · {quick.available ? 'متوفر في المتجر' : 'غير متوفر حالياً'}</span><h2>{quick.name}</h2><p>{quick.description}، بتركيبة تتناغم مع طقسكِ اليومي.</p><div className="elix-detail-block"><b>تلائم</b><p>بشرة {quick.skin.join('، ')} · عناية بـ{quick.concern.join('، ')}</p></div><div className="elix-detail-block"><b>مكونات مختارة</b><p>{quick.ingredients}</p></div><div className="elix-detail-block"><b>طريقة الاستخدام</b><p>{quick.use}</p></div><div className="elix-modal-bottom"><span className="elix-price">{money(quick.price, quick.currency)}</span><button className="elix-button" disabled={!quick.available || saveCart.isPending} onClick={() => { addToCart(quick); closeQuick(); }}>أضيفي للسلة <ShoppingBag /></button></div></div>
    </section></div></>}
    {toast && <div className="elix-toast" role="status"><Check />{toast}</div>}
  </div>;
}
