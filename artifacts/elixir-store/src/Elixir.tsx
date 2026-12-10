import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Link, useLocation } from 'wouter';
import {
  ArrowLeft, ArrowUpLeft, Check, Heart, Minus, Plus, Search, ShoppingBag,
  Trash2, X, Droplets, Leaf, ShieldCheck, AlertCircle,
} from 'lucide-react';
import { MAX_BAG_QUANTITY, bagTotal, type BagLine } from './shopping-bag';
import { formatKwd, productImageUrl, useStoreCart, useStoreProducts, type StoreProduct } from './lib/store-context';
import { formatProductCount } from './lib/i18n';
import { useLanguage } from './lib/i18n-context';
import './elixir-group.css';

const categories = ['الكل', 'غسول', 'سيروم', 'ترطيب'];
const concernOptions = ['جفاف', 'بهتان', 'احمرار', 'تصبغات', 'مسام', 'ملمس'];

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
  const { language, direction, t } = useLanguage();
  const productsQuery = useStoreProducts();
  const products = productsQuery.data ?? [];
  const {
    lines,
    cartCount,
    wishlist,
    wishlistLoading,
    search,
    storageError,
    setSearch,
    addToBag,
    changeQuantity,
    removeFromBag,
    toggleWishlist,
  } = useStoreCart();
  const [, setLocation] = useLocation();
  const [category, setCategory] = useState('الكل');
  const [drawer, setDrawer] = useState<'cart' | 'favorites' | null>(null);
  const [quick, setQuick] = useState<StoreProduct | null>(null);
  const [toast, setToast] = useState('');
  const [skin, setSkin] = useState('');
  const [concern, setConcern] = useState('');
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLElement>(null);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const closeQuick = useCallback(() => setQuick(null), []);
  useOverlay(!!drawer, closeDrawer, drawerRef);
  useOverlay(!!quick, closeQuick, modalRef);

  useEffect(() => {
    document.title = `${t("الرئيسية")} | ${language === "ar" ? "إكسير ELIXIR" : "ELIXIR"}`;
    const meta = document.querySelector('meta[name="description"]') ?? document.createElement("meta");
    meta.setAttribute("name", "description");
    meta.setAttribute("content", t("عناية تستمد هدوءها من الطبيعة، وتمنح بشرتكِ ما تحتاجه لتشرق بجمالها الحقيقي. لحظات صغيرة، وأثر يدوم."));
    document.head.appendChild(meta);
  }, [language, t]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const productMatches = useMemo(() => products.filter((product) => {
    const query = search.trim().toLocaleLowerCase();
    const terms = `${product.name} ${product.type} ${t(product.type)} ${product.category} ${t(product.category)} ${product.description} ${product.ingredients} ${product.skin.map(t).join(" ")} ${product.concern.map(t).join(" ")}`.toLocaleLowerCase();
    return (!query || terms.includes(query)) && (category === 'الكل' || product.category === category);
  }), [category, products, search]);
  const cartCurrency = 'KWD';
  const cartTotal = bagTotal(lines, products);
  const productFor = (line: BagLine) => products.find((item) => item.id === line.productId);
  const canAdd = (product: StoreProduct) => product.currency === 'KWD';
  const favoriteProducts = products.filter((product) => wishlist.includes(product.id));
  const recommended = useMemo(() => {
    if (!quizSubmitted || !skin || !concern) return null;
    return products.find((item) => item.skin.includes(skin) && item.concern.includes(concern))
      ?? products.find((item) => item.concern.includes(concern)) ?? null;
  }, [concern, products, quizSubmitted, skin]);

  const proceedToCheckout = () => {
    if (lines.length) setLocation('/checkout');
  };
  const addToCart = (product: StoreProduct) => {
    if (!canAdd(product)) return;
    if (!addToBag(product.id)) {
      setToast(t('الحد الأقصى ١٠ قطع من كل منتج'));
      return;
    }
    setDrawer('cart');
    setToast(t('أُضيف المنتج إلى سلتكِ بالدينار الكويتي'));
  };
  const toggleFavorite = async (id: number) => {
    const exists = wishlist.includes(id);
    const saved = await toggleWishlist(id);
    if (saved) setToast(exists ? t('أُزيل من قائمتكِ المفضلة') : t('أُضيف إلى قائمتكِ المفضلة'));
  };
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return <>
    <div className="elix-home" dir={direction}>
      <section className="elix-container elix-opening-quote-band" aria-label={t("فلسفة إكسير")}><p className="elix-opening-quote">{t("«العناية ليست إضافةً للجمال، بل عودةٌ لطيفة إلى الذات.»")}</p></section>
      <section className="elix-container elix-hero" id="home"><div className="elix-hero-copy"><span className="elix-kicker">{t("طقسٌ من النقاء اليومي")}</span><h1 className="elix-display">{t("نقاءٌ")}<br /><span>{t("يتجدّد")}</span></h1><p>{t("عناية تستمد هدوءها من الطبيعة، وتمنح بشرتكِ ما تحتاجه لتشرق بجمالها الحقيقي. لحظات صغيرة، وأثر يدوم.")}</p><div className="elix-hero-actions"><Link className="elix-button" href="/products" data-testid="link-home-shop">{t("اكتشفي المجموعة")} <ArrowLeft /></Link><button className="elix-secondary-button" onClick={() => scrollTo('quiz')} data-testid="button-home-quiz">{t("اكتشفي روتينكِ")} <ArrowLeft /></button></div><div className="elix-hero-foot"><span>{t("عناية نقية")}</span><i /><span>{t("مستوحاة من الطبيعة")}</span></div></div><div className="elix-hero-art"><img src={productImageUrl('elixir-hero.jpg')} alt={t("عبوة إكسير للعناية بالبشرة على حجر طبيعي")} /><span className="elix-hero-index">EST. 2024 — KUWAIT</span><div className="elix-art-stamp"><div><b>{t("نقاء")}</b>{t("يتجدّد")}</div></div></div></section>
      <section className="elix-container elix-story" id="story"><div><span className="elix-kicker">{t("حكاية إكسير")}</span><h2 className="elix-display">{t("التفاصيل الصغيرة,")}<br />{t("تصنع الفارق")}</h2></div><div className="elix-story-copy"><p>{t("في إكسير، نؤمن أن الجمال لا يحتاج إلى الكثير؛ بل إلى ما يشبهكِ. نختار مكوناتنا بعناية، ونصوغها في تركيبات لطيفة تمنح البشرة مساحة لتكون على طبيعتها.")}</p><p>{t("من خيرات الأرض العربية، إلى تفاصيل روتينكِ اليومي — عناية هادئة، صادقة، ومصممة لترافقكِ كما أنتِ.")}</p><div className="elix-story-sign"><span /> {t("جمالكِ على مهل")}</div></div></section>
      <section className="elix-ritual" id="quiz"><div className="elix-container"><div className="elix-ritual-head"><span className="elix-kicker">{t("خطوتكِ الأولى")}</span><h2 className="elix-display">{t("لنتعرّف على بشرتكِ")}</h2><p>{t("اختاري ما يصف بشرتكِ اليوم، وسنقترح لكِ بداية لطيفة.")}</p></div><div className="elix-quiz">
        <div className="elix-field"><label>{t("١. نوع بشرتكِ")}</label><div className="elix-options">{['جافة', 'دهنية', 'مختلطة', 'عادية', 'حساسة'].map((item) => <button key={item} className={`elix-option ${skin === item ? 'active' : ''}`} aria-pressed={skin === item} onClick={() => { setSkin(item); setQuizSubmitted(false); }} data-testid={`button-skin-${item}`}>{t(item)}</button>)}</div></div>
        <div className="elix-field"><label>{t("٢. ما أكثر ما يشغلكِ؟")}</label><div className="elix-options">{concernOptions.map((item) => <button key={item} className={`elix-option ${concern === item ? 'active' : ''}`} aria-pressed={concern === item} onClick={() => { setConcern(item); setQuizSubmitted(false); }} data-testid={`button-concern-${item}`}>{t(item)}</button>)}</div></div>
        <button className="elix-button" onClick={() => { if (skin && concern) setQuizSubmitted(true); else setToast(t('اختاري نوع بشرتكِ واحتياجها أولاً')); }} data-testid="button-quiz-submit">{t("اكتشفي ترشيحكِ")} <ArrowLeft /></button>
      </div>{quizSubmitted && (recommended ? <div className="elix-recommendation" data-testid="text-quiz-recommendation">{t("ترشيحنا لكِ:")} <b>{recommended.name}</b> — {t("عناية تلائم بشرتكِ")} {t(skin)} {t("واحتياجها إلى")} {t(concern)}. <button className="elix-add" disabled={!canAdd(recommended)} onClick={() => addToCart(recommended)} data-testid={`button-quiz-add-${recommended.id}`}>{t("أضيفيه للسلة")} <ArrowLeft /></button></div> : <p className="elix-recommendation">{t("لا يتوفر ترشيح مطابق حالياً. يمكنكِ استكشاف المجموعة كاملة.")}</p>)}</div></section>
      <section className="elix-container elix-products-section" id="products"><div className="elix-section-heading"><div><span className="elix-kicker">{t("اختيارات إكسير")}</span><h2 className="elix-display">{t("عناية، من القلب.")}</h2><p>{t("تركيبات نقية ترافق كل خطوة في طقسكِ اليومي.")}</p></div></div>
        <p className="elix-cart-note" role="status">{t("الطلبات في هذه النسخة تجريبية فقط؛ لا يوجد دفع إلكتروني ولن يُخصم أي مبلغ.")}</p>
        <div className="elix-product-controls"><div className="elix-categories" role="tablist" aria-label={t("تصفية حسب الفئة")}>{categories.map((item) => <button key={item} role="tab" aria-selected={category === item} className={`elix-cat ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)} data-testid={`button-home-category-${item}`}>{t(item)}</button>)}</div><span className="elix-result-count" data-testid="text-home-product-count">{productsQuery.isLoading ? t('جارٍ تحميل المنتجات') : formatProductCount(productMatches.length, language)}</span></div>
        {productsQuery.isLoading ? <div className="elix-grid" aria-label={t("جارٍ تحميل المنتجات")}>{[0, 1, 2].map((item) => <div className="elix-card elix-skeleton-card" key={item}><div className="elix-card-image elix-skeleton" /><div className="elix-card-content"><span className="elix-skeleton-line" /><span className="elix-skeleton-line" /><span className="elix-skeleton-line short" /></div></div>)}</div>
          : productsQuery.isError ? <div className="elix-empty" role="alert"><AlertCircle /><h3>{t("تعذّر تحميل مجموعة إكسير")}</h3><p>{t("لا يمكن عرض المنتجات الآن. تحققي من اتصالكِ ثم حاولي مجدداً.")}</p><button className="elix-button" onClick={() => void productsQuery.refetch()} disabled={productsQuery.isFetching} data-testid="button-home-retry-products">{productsQuery.isFetching ? t('جارٍ المحاولة…') : t('إعادة المحاولة')} <ArrowLeft /></button></div>
          : products.length === 0 ? <div className="elix-empty"><ShoppingBag /><h3>{t("المجموعة غير متاحة حالياً")}</h3><p>{t("ستظهر المنتجات هنا عند توفرها في المتجر.")}</p></div>
          : productMatches.length ? <div className="elix-grid">{productMatches.map((product, index) => <article className={`elix-card elix-card-product-${product.id} ${product.image.includes('night-balm') ? 'elix-card-night-balm' : ''} ${product.image.includes('sunscreen') ? 'elix-card-sunscreen' : ''}`} key={product.id} style={{ animationDelay: `${index * 70}ms` }}>
            <div className="elix-card-image"><img src={productImageUrl(product.image)} alt={`${product.name} ${t("إكسير")}`} />
              <button className={`elix-card-fav ${wishlist.includes(product.id) ? 'is-fav' : ''}`} aria-label={wishlist.includes(product.id) ? t('إزالة من المفضلة') : t('إضافة للمفضلة')} onClick={() => { void toggleFavorite(product.id); }} data-testid={`button-home-favorite-${product.id}`}><Heart /></button>
              <button className="elix-quick" onClick={() => setQuick(product)} data-testid={`button-home-quick-view-${product.id}`}>{t("معاينة سريعة")}</button>
            </div><div className="elix-card-content"><div className="elix-card-meta"><span>{t(product.type)}</span><span>{t("من مجموعة إكسير")}</span></div><h3 className="elix-card-title" data-testid={`text-home-product-name-${product.id}`}>{product.name}</h3><p className="elix-card-desc">{product.description}</p><button className="elix-card-details-link" onClick={() => setQuick(product)} data-testid={`button-home-details-${product.id}`}>{t("التفاصيل والمكونات")} <ArrowUpLeft size={14} /></button><div className="elix-card-bottom"><span className="elix-price" data-testid={`text-home-price-${product.id}`}>{formatKwd(product.price, language)}</span><button className="elix-add" disabled={!canAdd(product)} onClick={() => addToCart(product)} data-testid={`button-home-add-${product.id}`}>{t("أضيفي للسلة")} <ArrowUpLeft /></button></div></div>
          </article>)}</div> : <div className="elix-empty"><Search /><h3>{t("لم نعثر على ما تبحثين عنه")}</h3><p>{t("جرّبي كلمة أخرى أو اختاري فئة مختلفة.")}</p><button className="elix-card-details-link" onClick={() => { setSearch(''); setCategory('الكل'); }}>{t("مسح الفلاتر")} <ArrowLeft size={14} /></button></div>}
        <div className="elix-promise"><div className="elix-promise-item"><Leaf /><div><b>{t("مكونات مختارة")}</b><small>{t("من وحي الطبيعة")}</small></div></div><span className="elix-promise-sep" /><div className="elix-promise-item"><Droplets /><div><b>{t("تركيبات لطيفة")}</b><small>{t("لعناية متوازنة كل يوم")}</small></div></div><span className="elix-promise-sep" /><div className="elix-promise-item"><ShieldCheck /><div><b>{t("جمال على مهل")}</b><small>{t("طقسٌ من العناية الذاتية")}</small></div></div></div>
       </section>
    </div>
    {storageError && <p className="elix-cart-note" role="status">{storageError}</p>}
    {drawer && <><div className="elix-overlay" onClick={() => setDrawer(null)} /><aside ref={drawerRef} tabIndex={-1} className="elix-drawer" aria-label={drawer === 'cart' ? t('سلة التسوق') : t('قائمة المفضلة')} aria-modal="true" role="dialog">
      <div className="elix-drawer-head"><h2>{drawer === 'cart' ? t('سلتكِ') : t('قائمتكِ المفضلة')}<span data-testid="text-drawer-count">{formatProductCount(drawer === 'cart' ? cartCount : wishlist.length, language)}</span></h2><button className="elix-icon-btn" aria-label={t("إغلاق")} onClick={closeDrawer} data-testid="button-close-drawer"><X /></button></div>
      <div className="elix-drawer-body">{drawer === 'favorites' && wishlistLoading ? <div className="elix-drawer-empty"><Heart /><p>{t("جار تحميل مفضلاتكِ…")}</p></div> : drawer === 'cart' ? <>
        {lines.length ? lines.map((line) => { const item = productFor(line); return <div className="elix-line-item" key={line.productId} data-testid={`row-drawer-cart-${line.productId}`}>{item && <img src={productImageUrl(item.image)} alt={item.name} />}<div className="elix-line-detail"><h3>{item?.name ?? t('منتج لم يعد متاحاً')}</h3><p>{item ? formatKwd(item.price, language) : t('أزيلي هذا المنتج لإتمام الطلب')}</p><div className="elix-qty"><button aria-label={t("تقليل الكمية")} onClick={() => changeQuantity(line.productId, -1)} data-testid={`button-drawer-minus-${line.productId}`}><Minus /></button><span>{line.quantity}</span><button disabled={line.quantity >= MAX_BAG_QUANTITY || !item} aria-label={t("زيادة الكمية")} onClick={() => changeQuantity(line.productId, 1)} data-testid={`button-drawer-plus-${line.productId}`}><Plus /></button></div></div><div className="elix-line-price">{item ? formatKwd(item.price * line.quantity, language) : ''}<button className="elix-remove" aria-label={t("حذف المنتج")} onClick={() => removeFromBag(line.productId)} data-testid={`button-drawer-remove-${line.productId}`}><Trash2 /></button></div></div>; }) : <div className="elix-drawer-empty"><ShoppingBag /><p>{t("سلتكِ تنتظر أولى اختياراتكِ.")}</p></div>}
      </> : favoriteProducts.length ? favoriteProducts.map((item) => <div className="elix-line-item" key={item.id}><img src={productImageUrl(item.image)} alt={item.name} /><div className="elix-line-detail"><h3>{item.name}</h3><p>{item.description}</p><button className="elix-add" disabled={!canAdd(item)} onClick={() => addToCart(item)}>{t("أضيفي للسلة")} <ArrowLeft /></button></div><div className="elix-line-price">{formatKwd(item.price, language)}<button className="elix-remove" aria-label={t("إزالة من المفضلة")} onClick={() => { void toggleFavorite(item.id); }}><Trash2 /></button></div></div>) : <div className="elix-drawer-empty"><Heart /><p>{t("ستجدين هنا اختياراتكِ المحببة.")}</p></div>}</div>
      {drawer === 'cart' && <div className="elix-drawer-foot"><p className="elix-shipping-copy">{t("مجموع المنتجات بالدينار الكويتي، ولا يشمل الشحن.")}</p><div className="elix-total-row"><span>{t("المجموع")}</span><b data-testid="text-drawer-total">{formatKwd(cartTotal, language)}</b></div><p className="elix-cart-note" role="status">{t("الطلب تجريبي فقط؛ لن يُخصم أي مبلغ.")}</p><button className="elix-button" style={{ width: '100%' }} disabled={!lines.length} onClick={proceedToCheckout} data-testid="button-drawer-checkout">{t("متابعة إلى تأكيد الطلب")} <ArrowLeft /></button></div>}</aside></>}
    {quick && <><div className="elix-overlay" onClick={closeQuick} /><div className="elix-modal-wrap" onClick={closeQuick}><section ref={modalRef} tabIndex={-1} className="elix-modal" role="dialog" aria-modal="true" aria-label={`${t("تفاصيل")} ${quick.name}`} onClick={(event) => event.stopPropagation()}>
      <button className="elix-icon-btn elix-modal-close" aria-label={t("إغلاق")} onClick={closeQuick} data-testid="button-close-quick-view"><X /></button><div className={`elix-modal-image elix-modal-product-${quick.id} ${quick.image.includes('night-balm') ? 'elix-modal-night-balm' : ''} ${quick.image.includes('sunscreen') ? 'elix-modal-sunscreen' : ''}`}><img src={productImageUrl(quick.image)} alt={quick.name} /></div><div className="elix-modal-content"><span className="elix-kicker">{t(quick.type)} · {t("من مجموعة إكسير")}</span><h2 data-testid={`text-quick-product-name-${quick.id}`}>{quick.name}</h2><p>{quick.description} — {t("بتركيبة تتناغم مع طقسكِ اليومي.")}</p><div className="elix-detail-block"><b>{t("تلائم")}</b><p>{t("بشرة")} {quick.skin.map(t).join(language === "ar" ? "، " : ", ")} · {t("عناية بـ")} {quick.concern.map(t).join(language === "ar" ? "، " : ", ")}</p></div><div className="elix-detail-block"><b>{t("مكونات مختارة")}</b><p>{quick.ingredients}</p></div><div className="elix-detail-block"><b>{t("طريقة الاستخدام")}</b><p>{quick.use}</p></div><div className="elix-modal-bottom"><span className="elix-price">{formatKwd(quick.price, language)}</span><button className="elix-button" disabled={!canAdd(quick)} onClick={() => { closeQuick(); addToCart(quick); }} data-testid={`button-quick-add-${quick.id}`}>{t("أضيفي للسلة")} <ShoppingBag /></button></div></div>
    </section></div></>}
    {toast && <div className="elix-toast" role="status" data-testid="status-home-toast"><Check />{toast}</div>}
   </>;
}
