import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowUpLeft, Check, Heart, Menu, Minus, Plus,
  Search, ShoppingBag, Star, Trash2, X, Droplets, Leaf, ShieldCheck,
} from "lucide-react";
import "./_group.css";
import "./Elixir.css";

type Product = {
  id: number; name: string; type: string; category: string; description: string;
  price: number; rating: string; image: string; ingredients: string; use: string;
  skin: string[]; concern: string[];
};
type CartLine = { id: number; quantity: number };
const products: Product[] = [
  { id: 1, name: "غسول الصفاء اللطيف", type: "غسول", category: "غسول", description: "تنظيف نقي يحفظ توازن البشرة الطبيعي", price: 8.5, rating: "٤٫٩", image: "elixir-cleanser.jpg", ingredients: "ماء الورد الدمشقي، خلاصة البابونج، ومستخلص الشوفان المهدئ.", use: "دلّكي كمية صغيرة على بشرة مبللة صباحاً ومساءً، ثم اشطفيها بماء فاتر.", skin: ["جافة", "مختلطة", "حساسة"], concern: ["جفاف", "بهتان", "احمرار"] },
  { id: 2, name: "سيروم الإشراق", type: "سيروم", category: "سيروم", description: "لمسة مضيئة تعيد للبشرة نضارتها", price: 14.75, rating: "٤٫٨", image: "elixir-serum.jpg", ingredients: "فيتامين سي المستقر، حمض الهيالورونيك، وخلاصة الرمان.", use: "ضعي ٣ قطرات على بشرة نظيفة، وربّتي بلطف حتى الامتصاص.", skin: ["مختلطة", "دهنية", "عادية"], concern: ["بهتان", "تصبغات", "ملمس"] },
  { id: 3, name: "كريم الندى المرطب", type: "ترطيب", category: "ترطيب", description: "ترطيب عميق بملمس حريري خفيف", price: 12, rating: "٥٫٠", image: "elixir-moisturizer.jpg", ingredients: "زبدة الشيا، السيراميد النباتي، وزيت بذور التين الشوكي.", use: "وزّعي طبقة رقيقة على الوجه والرقبة بعد السيروم صباحاً ومساءً.", skin: ["جافة", "عادية", "حساسة"], concern: ["جفاف", "شد", "احمرار"] },
  { id: 4, name: "تونر توازن الورد", type: "تونر", category: "سيروم", description: "انتعاش هادئ ومسام أكثر صفاءً", price: 9.25, rating: "٤٫٧", image: "elixir-toner.jpg", ingredients: "ماء الورد، النياسيناميد بتركيز لطيف، وخلاصة الخيار.", use: "يمسح بقطنة أو يربّت باليدين على الوجه بعد التنظيف.", skin: ["دهنية", "مختلطة", "عادية"], concern: ["مسام", "احمرار", "بهتان"] },
  { id: 5, name: "بلسم الليل المخملي", type: "ترطيب", category: "ترطيب", description: "عناية ليلية غنية توقظ نعومة البشرة", price: 16.5, rating: "٤٫٩", image: "elixir-moisturizer.jpg", ingredients: "زيت اللوز الحلو، سكوالان نباتي، وخلاصة اللبان.", use: "استخدميه مساءً كآخر خطوة في روتينك، مع تدليك لطيف بحركات تصاعدية.", skin: ["جافة", "عادية"], concern: ["جفاف", "ملمس", "شد"] },
  { id: 6, name: "واقي الشمس اليومي", type: "حماية", category: "ترطيب", description: "حماية يومية بلمسة ناعمة غير لامعة", price: 11.5, rating: "٤٫٨", image: "elixir-sun.jpg", ingredients: "فلاتر واسعة الطيف، فيتامين إي، وخلاصة الشاي الأخضر.", use: "ضعيه بسخاء قبل التعرض للشمس بـ١٥ دقيقة وجدّديه كل ساعتين.", skin: ["جافة", "دهنية", "مختلطة", "عادية", "حساسة"], concern: ["تصبغات", "بهتان"] },
];
const categories = ["الكل", "غسول", "سيروم", "ترطيب"];
const concernOptions = ["جفاف", "بهتان", "احمرار", "تصبغات", "مسام", "ملمس"];
const currency = (value: number) => `${value.toFixed(value % 1 ? 2 : 0)} د.ك`;

function readSaved<T,>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}

export function Elixir() {
  const [cart, setCart] = useState<CartLine[]>(() => readSaved("elixir-cart", []));
  const [wishlist, setWishlist] = useState<number[]>(() => readSaved("elixir-wishlist", []));
  const [category, setCategory] = useState("الكل");
  const [search, setSearch] = useState("");
  const [drawer, setDrawer] = useState<"cart" | "favorites" | null>(null);
  const [quick, setQuick] = useState<Product | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [skin, setSkin] = useState("");
  const [concern, setConcern] = useState("");
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [newsletterMessage, setNewsletterMessage] = useState("");
  useEffect(() => { localStorage.setItem("elixir-cart", JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem("elixir-wishlist", JSON.stringify(wishlist)); }, [wishlist]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const filteredProducts = useMemo(() => products.filter((product) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || `${product.name} ${product.type} ${product.description} ${product.ingredients}`.toLocaleLowerCase().includes(query);
    return matchesSearch && (category === "الكل" || product.category === category);
  }), [category, search]);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + (products.find((p) => p.id === item.id)?.price ?? 0) * item.quantity, 0);
  const recommended = useMemo(() => {
    if (!quizSubmitted || !skin || !concern) return null;
    return products.find((item) => item.skin.includes(skin) && item.concern.includes(concern)) ?? products.find((item) => item.concern.includes(concern)) ?? products[0];
  }, [concern, quizSubmitted, skin]);
  const addToCart = (id: number) => {
    setCart((old) => old.some((line) => line.id === id) ? old.map((line) => line.id === id ? { ...line, quantity: line.quantity + 1 } : line) : [...old, { id, quantity: 1 }]);
    setToast("تمت الإضافة للسلة");
  };
  const toggleFavorite = (id: number) => {
    const exists = wishlist.includes(id);
    setWishlist((old) => exists ? old.filter((item) => item !== id) : [...old, id]);
    setToast(exists ? "أُزيل من قائمتكِ المفضلة" : "أُضيف إلى قائمتكِ المفضلة");
  };
  const updateQuantity = (id: number, amount: number) => setCart((old) => old.map((line) => line.id === id ? { ...line, quantity: line.quantity + amount } : line).filter((line) => line.quantity > 0));
  const removeFromCart = (id: number) => setCart((old) => old.filter((line) => line.id !== id));
  const scrollTo = (id: string) => { setMobileMenu(false); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); };
  const submitNewsletter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setNewsletterMessage("يرجى إدخال بريد إلكتروني صحيح."); return; }
    setNewsletterMessage("هذه نسخة تجريبية — لم يتم تسجيل بريدكِ أو إرسال اشتراك.");
    setEmail("");
  };
  const favoriteProducts = products.filter((product) => wishlist.includes(product.id));

  return (
    <div className="elixir" dir="rtl">
      <header className="elix-head">
        <nav className="elix-container elix-nav" aria-label="التنقل الرئيسي">
          <a href="#home" className="elix-brand" onClick={(e) => { e.preventDefault(); scrollTo("home"); }}>
            <span className="elix-brand-lockup" aria-label="شعار إكسير ELIXIR">
              <span className="elix-logo-round">
                <span className="elix-wordmark" dir="ltr"><span>ELI</span><svg className="elix-brand-mark" viewBox="0 0 52 44" aria-hidden="true"><path d="M25 38C18 28 13 17 8 5c10 3 18 10 19 21C28 17 35 9 45 5c-3 12-8 22-17 33M11 16c7 1 12 5 15 11m15-11c-6 1-11 5-14 11M26 38C20 34 14 32 7 33m20 5c6-5 12-7 19-8" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"/><circle cx="42" cy="5" r="3.2" fill="currentColor"/></svg><span>IR</span></span>
                <span className="elix-brand-name">إكسير</span>
                <span className="elix-brand-slogan">نقاء يتجدّد</span>
              </span>
            </span>
          </a>
          <div className="elix-links">
            <a href="#home" onClick={(e) => { e.preventDefault(); scrollTo("home"); }}>الرئيسية</a>
            <a href="#products" onClick={(e) => { e.preventDefault(); scrollTo("products"); }}>المنتجات</a>
            <a href="#quiz" onClick={(e) => { e.preventDefault(); scrollTo("quiz"); }}>اختبري بشرتكِ</a>
            <a href="#story" onClick={(e) => { e.preventDefault(); scrollTo("story"); }}>قصتنا</a>
          </div>
          <div className="elix-nav-tools">
            <label className="elix-search"><Search /><input value={search} onChange={(e) => { setSearch(e.target.value); if (e.target.value) scrollTo("products"); }} placeholder="ابحثي عن عنايتكِ" aria-label="ابحثي عن منتج" /></label>
            <button className="elix-icon-btn" aria-label="المفضلة" onClick={() => setDrawer("favorites")}><Heart />{wishlist.length > 0 && <span className="elix-counter">{wishlist.length}</span>}</button>
            <button className="elix-icon-btn" aria-label="السلة" onClick={() => setDrawer("cart")}><ShoppingBag />{cartCount > 0 && <span className="elix-counter">{cartCount}</span>}</button>
            <button className="elix-icon-btn elix-menu-toggle" aria-label={mobileMenu ? "إغلاق القائمة" : "فتح القائمة"} onClick={() => setMobileMenu((open) => !open)}>{mobileMenu ? <X /> : <Menu />}</button>
          </div>
        </nav>
        {mobileMenu && <div className="elix-mobile-nav elix-container">
          <a href="#home" onClick={(e) => { e.preventDefault(); scrollTo("home"); }}>الرئيسية</a><a href="#products" onClick={(e) => { e.preventDefault(); scrollTo("products"); }}>المنتجات</a>
          <a href="#quiz" onClick={(e) => { e.preventDefault(); scrollTo("quiz"); }}>اختبري بشرتكِ</a><a href="#story" onClick={(e) => { e.preventDefault(); scrollTo("story"); }}>قصتنا</a>
          <label className="elix-search"><Search /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحثي عن عنايتكِ" aria-label="ابحثي عن منتج" /></label>
        </div>}
      </header>

      <main>
        <section className="elix-container elix-opening-quote-band" aria-label="فلسفة إكسير">
          <p className="elix-opening-quote">«العناية ليست إضافةً للجمال، بل عودةٌ لطيفة إلى الذات.»</p>
        </section>
        <section className="elix-container elix-hero" id="home">
          <div className="elix-hero-copy">
            <span className="elix-kicker">طقسٌ من النقاء اليومي</span>
            <h1 className="elix-display">نقاءٌ<br /><span>يتجدّد</span></h1>
            <p>عناية تستمد هدوءها من الطبيعة، وتمنح بشرتكِ ما تحتاجه لتشرق بجمالها الحقيقي. لحظات صغيرة، وأثر يدوم.</p>
            <button className="elix-button" onClick={() => scrollTo("quiz")}>اكتشفي روتينكِ الآن <ArrowLeft /></button>
            <div className="elix-hero-foot"><span>عناية نقية</span><i /><span>مستوحاة من الطبيعة</span></div>
          </div>
          <div className="elix-hero-art">
            <img src="/__mockup/images/elixir-hero.jpg" alt="عبوة إكسير للعناية بالبشرة على حجر طبيعي" />
            <span className="elix-hero-index">EST. 2024 — KUWAIT</span>
            <div className="elix-art-stamp"><div><b>نقاء</b>يتجدّد</div></div>
          </div>
        </section>

        <section className="elix-container elix-story" id="story">
          <div><span className="elix-kicker">حكاية إكسير</span><h2 className="elix-display">التفاصيل الصغيرة,<br />تصنع الفارق</h2></div>
          <div className="elix-story-copy"><p>في إكسير، نؤمن أن الجمال لا يحتاج إلى الكثير؛ بل إلى ما يشبهكِ. نختار مكوناتنا بعناية، ونصوغها في تركيبات لطيفة تمنح البشرة مساحة لتكون على طبيعتها.</p><p>من خيرات الأرض العربية، إلى تفاصيل روتينكِ اليومي — عناية هادئة، صادقة، ومصممة لترافقكِ كما أنتِ.</p><div className="elix-story-sign"><span /> جمالكِ على مهل</div></div>
        </section>

        <section className="elix-ritual" id="quiz">
          <div className="elix-container">
            <div className="elix-ritual-head"><span className="elix-kicker">خطوتكِ الأولى</span><h2 className="elix-display">لنتعرّف على بشرتكِ</h2><p>اختاري ما يصف بشرتكِ اليوم، وسنقترح لكِ بداية لطيفة.</p></div>
            <div className="elix-quiz">
              <div className="elix-field"><label>١. نوع بشرتكِ</label><div className="elix-options">{["جافة", "دهنية", "مختلطة", "عادية", "حساسة"].map((item) => <button key={item} className={`elix-option ${skin === item ? "active" : ""}`} onClick={() => { setSkin(item); setQuizSubmitted(false); }}>{item}</button>)}</div></div>
              <div className="elix-field"><label>٢. ما أكثر ما يشغلكِ؟</label><div className="elix-options">{concernOptions.map((item) => <button key={item} className={`elix-option ${concern === item ? "active" : ""}`} onClick={() => { setConcern(item); setQuizSubmitted(false); }}>{item}</button>)}</div></div>
              <button className="elix-button" onClick={() => { if (skin && concern) setQuizSubmitted(true); else setToast("اختاري نوع بشرتكِ واحتياجها أولاً"); }}>اكتشفي ترشيحكِ <ArrowLeft /></button>
            </div>
            {quizSubmitted && recommended && <div className="elix-recommendation">ترشيحنا لكِ: <b>{recommended.name}</b> — عناية تلائم بشرتكِ {skin} واحتياجها إلى {concern}. <button className="elix-add" onClick={() => addToCart(recommended.id)}>أضيفيه للسلة <ArrowLeft /></button></div>}
          </div>
        </section>

        <section className="elix-container elix-products-section" id="products">
          <div className="elix-section-heading"><div><span className="elix-kicker">اختيارات إكسير</span><h2 className="elix-display">عناية، من القلب.</h2><p>تركيبات نقية ترافق كل خطوة في طقسكِ اليومي.</p></div></div>
          <div className="elix-product-controls"><div className="elix-categories" role="tablist" aria-label="تصفية حسب الفئة">{categories.map((item) => <button key={item} className={`elix-cat ${category === item ? "active" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div><span className="elix-result-count">{filteredProducts.length} منتجات</span></div>
          <div className="elix-grid">
            {filteredProducts.length ? filteredProducts.map((product, index) => <article className="elix-card" key={product.id} style={{ animationDelay: `${index * 70}ms` }}>
              <div className="elix-card-image">
                <img src={`/__mockup/images/${product.image}`} alt={product.name} />
                <div className={`elix-printed-label elix-label-product-${product.id}`} aria-label={`هوية إكسير واسم ${product.name}`}>
                  <span className="elix-label-brand-stack">
                    <span className="elix-label-brand" dir="ltr"><Leaf aria-hidden="true" size={10} /> ELIXIR</span>
                    <b className="elix-label-arabic">إكسير</b>
                    <span className="elix-label-slogan">نقاء يتجدّد</span>
                  </span>
                  <span className="elix-label-rule" aria-hidden="true" />
                  <strong>{product.name}</strong>
                </div>
                <button className={`elix-card-fav ${wishlist.includes(product.id) ? "is-fav" : ""}`} aria-label={wishlist.includes(product.id) ? "إزالة من المفضلة" : "إضافة للمفضلة"} onClick={() => toggleFavorite(product.id)}><Heart /></button>
                <button className="elix-quick" onClick={() => setQuick(product)}>معاينة سريعة</button>
              </div>
              <div className="elix-card-meta"><span>{product.type}</span><span><Star size={12} fill="currentColor" /> {product.rating}</span></div>
              <h3 className="elix-card-title">{product.name}</h3>
              <button className="elix-card-details-link" onClick={() => setQuick(product)}>التفاصيل والمكونات <ArrowUpLeft size={14} /></button>
              <div className="elix-card-bottom"><span className="elix-price">{currency(product.price)}</span><button className="elix-add" onClick={() => addToCart(product.id)}>أضيفي للسلة <ArrowUpLeft /></button></div>
            </article>) : <div className="elix-empty"><Search /><h3>لم نعثر على ما تبحثين عنه</h3><p>جرّبي كلمة أخرى أو اختاري فئة مختلفة.</p></div>}
          </div>
          <div className="elix-promise">
            <div className="elix-promise-item"><Leaf /><div><b>مكونات مختارة</b><small>من وحي الطبيعة</small></div></div><span className="elix-promise-sep" />
            <div className="elix-promise-item"><Droplets /><div><b>تركيبات لطيفة</b><small>لعناية متوازنة كل يوم</small></div></div><span className="elix-promise-sep" />
            <div className="elix-promise-item"><ShieldCheck /><div><b>جمال على مهل</b><small>طقسٌ من العناية الذاتية</small></div></div>
          </div>
        </section>
      </main>

      <footer className="elix-footer">
        <div className="elix-container">
          <div className="elix-footer-main">
             <div className="elix-footer-intro"><a className="elix-brand" href="#home" onClick={(e) => { e.preventDefault(); scrollTo("home"); }}><span className="elix-brand-lockup" aria-label="شعار إكسير ELIXIR"><span className="elix-logo-round"><span className="elix-wordmark" dir="ltr"><span>ELI</span><svg className="elix-brand-mark" viewBox="0 0 52 44" aria-hidden="true"><path d="M25 38C18 28 13 17 8 5c10 3 18 10 19 21C28 17 35 9 45 5c-3 12-8 22-17 33M11 16c7 1 12 5 15 11m15-11c-6 1-11 5-14 11M26 38C20 34 14 32 7 33m20 5c6-5 12-7 19-8" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"/><circle cx="42" cy="5" r="3.2" fill="currentColor"/></svg><span>IR</span></span><span className="elix-brand-name">إكسير</span><span className="elix-brand-slogan">نقاء يتجدّد</span></span></span></a><p>إكسير.. سرّ العناية، وجمال يبدأ بالاهتمام.</p></div>
            <div><h3>اكتشفي إكسير</h3><div className="elix-footer-links"><a href="#products" onClick={(e) => { e.preventDefault(); scrollTo("products"); }}>منتجاتنا</a><a href="#quiz" onClick={(e) => { e.preventDefault(); scrollTo("quiz"); }}>اختبري بشرتكِ</a><a href="#story" onClick={(e) => { e.preventDefault(); scrollTo("story"); }}>قصتنا</a></div></div>
            <div className="elix-newsletter"><h3>رسائل على مهل</h3><p>تأمّلات صغيرة ونصائح عناية، تصلكِ من حين لآخر.</p><form className="elix-newsletter-form" onSubmit={submitNewsletter}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="بريدكِ الإلكتروني" aria-label="بريدك الإلكتروني" /><button type="submit">أخبريني <ArrowLeft /></button></form><p className="elix-prototype-note">{newsletterMessage || "نموذج تجريبي — لا يتم حفظ البريد أو إرسال اشتراك فعلي."}</p></div>
          </div>
          <div className="elix-footer-bottom"><span>© ٢٠٢٤ إكسير. جميع الحقوق محفوظة.</span><span>صُنع بعناية في الكويت</span></div>
        </div>
      </footer>

      {drawer && <>
        <div className="elix-overlay" onClick={() => setDrawer(null)} />
        <aside className="elix-drawer" aria-label={drawer === "cart" ? "سلة التسوق" : "قائمة المفضلة"}>
          <div className="elix-drawer-head"><h2>{drawer === "cart" ? "سلتكِ" : "قائمتكِ المفضلة"}<span>{drawer === "cart" ? `${cartCount} منتجات` : `${wishlist.length} منتجات`}</span></h2><button className="elix-icon-btn" aria-label="إغلاق" onClick={() => setDrawer(null)}><X /></button></div>
          <div className="elix-drawer-body">
            {drawer === "cart" ? (cart.length ? cart.map((line) => { const item = products.find((p) => p.id === line.id); if (!item) return null; return <div className="elix-line-item" key={line.id}>
              <img src={`/__mockup/images/${item.image}`} alt={item.name} /><div className="elix-line-detail"><h3>{item.name}</h3><p>{currency(item.price)}</p><div className="elix-qty"><button aria-label="تقليل الكمية" onClick={() => updateQuantity(item.id, -1)}><Minus /></button><span>{line.quantity}</span><button aria-label="زيادة الكمية" onClick={() => updateQuantity(item.id, 1)}><Plus /></button></div></div><div className="elix-line-price">{currency(item.price * line.quantity)}<button className="elix-remove" aria-label="حذف المنتج" onClick={() => removeFromCart(item.id)}><Trash2 /></button></div>
            </div>; }) : <div className="elix-drawer-empty"><ShoppingBag /><p>سلتكِ تنتظر أولى اختياراتكِ.</p></div>) : favoriteProducts.length ? favoriteProducts.map((item) => <div className="elix-line-item" key={item.id}>
              <img src={`/__mockup/images/${item.image}`} alt={item.name} /><div className="elix-line-detail"><h3>{item.name}</h3><p>{item.description}</p><button className="elix-add" onClick={() => addToCart(item.id)}>أضيفي للسلة <ArrowLeft /></button></div><div className="elix-line-price">{currency(item.price)}<button className="elix-remove" aria-label="إزالة من المفضلة" onClick={() => toggleFavorite(item.id)}><Trash2 /></button></div>
            </div>) : <div className="elix-drawer-empty"><Heart /><p>ستجدين هنا اختياراتكِ المحببة.</p></div>}
          </div>
          {drawer === "cart" && <div className="elix-drawer-foot"><div className="elix-shipping-copy"><span>{cartTotal >= 25 ? "مبارك! حصلتِ على الشحن المجاني" : `باقي ${currency(Math.max(0, 25 - cartTotal))} للشحن المجاني`}</span><span>٢٥ د.ك</span></div><div className="elix-shipping-track"><span style={{ width: `${Math.min(100, cartTotal / 25 * 100)}%` }} /></div><div className="elix-total-row"><span>المجموع</span><b>{currency(cartTotal)}</b></div><button className="elix-button" style={{ width: "100%" }} onClick={() => setToast("هذه تجربة استعراضية — لا توجد عملية دفع.")}>متابعة الاستكشاف <ArrowLeft /></button><p className="elix-cart-note">هذه تجربة متجر استعراضية ولا تتضمن إتمام الدفع.</p></div>}
        </aside>
      </>}
      {quick && <><div className="elix-overlay" onClick={() => setQuick(null)} /><div className="elix-modal-wrap" onClick={() => setQuick(null)}><section className="elix-modal" role="dialog" aria-modal="true" aria-label={`تفاصيل ${quick.name}`} onClick={(e) => e.stopPropagation()}>
         <button className="elix-icon-btn elix-modal-close" aria-label="إغلاق" onClick={() => setQuick(null)}><X /></button><div className="elix-modal-image"><img src={`/__mockup/images/${quick.image}`} alt={quick.name} /><div className="elix-printed-label elix-modal-label" aria-hidden="true"><span className="elix-label-brand-stack"><span className="elix-label-brand" dir="ltr"><Leaf size={10} /> ELIXIR</span><b className="elix-label-arabic">إكسير</b><span className="elix-label-slogan">نقاء يتجدّد</span></span><span className="elix-label-rule" /><strong>{quick.name}</strong></div></div>
         <div className="elix-modal-content"><span className="elix-kicker">{quick.type} · تقييم {quick.rating}</span><h2>{quick.name}</h2><p>{quick.description}، بتركيبة تتناغم مع طقسكِ اليومي.</p><div className="elix-detail-block"><b>تلائم</b><p>بشرة {quick.skin.join("، ")} · عناية بـ{quick.concern.join("، ")}</p></div><div className="elix-detail-block"><b>مكونات مختارة</b><p>{quick.ingredients}</p></div><div className="elix-detail-block"><b>طريقة الاستخدام</b><p>{quick.use}</p></div><div className="elix-modal-bottom"><span className="elix-price">{currency(quick.price)}</span><button className="elix-button" onClick={() => { addToCart(quick.id); setQuick(null); }}>أضيفي للسلة <ShoppingBag /></button></div></div>
      </section></div></>}
      {toast && <div className="elix-toast" role="status"><Check />{toast}</div>}
    </div>
  );
}
