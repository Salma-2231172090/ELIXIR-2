import { useState } from "react";
import { ArrowDownLeft, ArrowUpLeft, Heart, Menu, Search, ShoppingBag, Sparkles, Star } from "lucide-react";
import "./editorialstory.css";
import "./EditorialStory.css";

const editorialItems = [
  { name: "سيروم الإشراق", type: "سيروم · 30 مل", price: "14.750", image: "elixir-editorial-serum.png" },
  { name: "غسول الصفاء اللطيف", type: "تنظيف · 150 مل", price: "8.500", image: "elixir-editorial-cleanser.png" },
  { name: "كريم الندى المرطب", type: "ترطيب · 50 مل", price: "12.000", image: "elixir-editorial-cream.png" },
];

export function EditorialStory() {
  const [category, setCategory] = useState("الكل");
  const [saved, setSaved] = useState<number[]>([]);
  const [cart, setCart] = useState(0);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const visible = editorialItems.filter((item) => category === "الكل" || item.type.includes(category));
  const notify = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(""), 2200); };

  return (
    <main className="es-page" dir="rtl">
      <div className="es-topline"><span>طقس من الأرض، صيغ بعناية</span><span>التوصيل المجاني للطلبات فوق ٣٥ د.ك</span></div>
      <header className="es-nav">
        <button className="es-mobile-menu" onClick={() => setMenu(!menu)} aria-label="القائمة"><Menu /></button>
        <a className="es-wordmark" href="#es-home"><span>إكسير</span><small>ELIXIR · KUWAIT</small></a>
        <nav className={menu ? "es-nav-links open" : "es-nav-links"}>
          <a href="#es-home">البداية</a><a href="#es-story">حكايتنا</a><a href="#es-collection">المجموعة</a><a href="#es-journal">دفتر العناية</a>
        </nav>
        <div className="es-tools">
          <button aria-label="بحث" onClick={() => document.getElementById("es-collection")?.scrollIntoView({ behavior: "smooth" })}><Search /></button>
          <button aria-label="المفضلة" onClick={() => notify(`${saved.length} منتجات في قائمتكِ`)}><Heart />{saved.length > 0 && <i>{saved.length}</i>}</button>
          <button aria-label="السلة" onClick={() => notify(cart ? `${cart} قطع في حقيبتكِ` : "حقيبتكِ بانتظار طقسكِ")}><ShoppingBag />{cart > 0 && <i>{cart}</i>}</button>
        </div>
      </header>

      <section id="es-home" className="es-hero">
        <div className="es-hero-copy">
          <div className="es-overline"><span /> مجموعة العناية اليومية · ٠١</div>
          <h1>جمالٌ<br /><em>يسكن</em> التفاصيل.</h1>
          <p className="es-lead">كل قطرة حكاية من الطبيعة. عناية هادئة تستمع لبشرتكِ، وتترك لها مساحة لتكون كما هي.</p>
          <a className="es-cta" href="#es-collection">اكتشفي المجموعة <ArrowDownLeft size={17} /></a>
          <div className="es-hero-note"><span>01 / 03</span><span className="es-line" /><span>نقاء يتجدد</span></div>
        </div>
        <div className="es-hero-visual">
          <img src="/__mockup/images/elixir-hero.jpg" alt="سيروم إكسير في ضوء صباحي ناعم" />
          <div className="es-photo-label"><span>إكسير</span><small>سرّ العناية، وجمال يبدأ بالاهتمام</small></div>
          <span className="es-photo-index">EST. 2024 · KUWAIT</span>
        </div>
        <div className="es-hero-vertical">عنايةٌ تليق بإيقاعكِ</div>
      </section>

      <section id="es-story" className="es-story">
        <div className="es-story-kicker"><Sparkles size={15} /> من الطبيعة، إلى طقسكِ</div>
        <div className="es-story-main"><h2>لسنا هنا<br />لنغيّركِ.</h2><p>نصنع لحظات صغيرة من العناية النقية، لأن أجمل ما في بشرتكِ هو حقيقتها. مكونات مختارة، وعود صادقة، ورفقٌ كل يوم.</p></div>
        <div className="es-story-bottom"><span>١٠٠٪ عناية واعية</span><span>تركيبات مختارة بعناية</span><span>صُنع بحب في الكويت</span></div>
      </section>

      <section id="es-collection" className="es-collection">
        <div className="es-section-head"><div><span className="es-overline">من رفّ إكسير</span><h2>طقوسكِ، ببساطة.</h2></div><a href="#es-journal">اكتشفي حكايتنا <ArrowUpLeft size={16} /></a></div>
        <div className="es-filter-row">{["الكل", "سيروم", "تنظيف", "ترطيب"].map((item) => <button key={item} onClick={() => setCategory(item)} className={category === item ? "active" : ""}>{item}</button>)}</div>
        <div className="es-products">
          {visible.map((product) => {
            const index = editorialItems.indexOf(product);
            return <article className="es-product" key={product.name}>
              <div className="es-product-image"><img src={`/__mockup/images/${product.image}`} alt={product.name} /><button className={saved.includes(index) ? "es-fav selected" : "es-fav"} aria-label="أضيفي للمفضلة" onClick={() => setSaved((current) => current.includes(index) ? current.filter((id) => id !== index) : [...current, index])}><Heart size={17} fill={saved.includes(index) ? "currentColor" : "none"} /></button><span className="es-product-number">0{index + 1}</span></div>
              <div className="es-product-meta"><div><small>{product.type}</small><h3>{product.name}</h3></div><span className="es-rating"><Star size={12} fill="currentColor" /> ٤٫٩</span></div>
              <div className="es-product-bottom"><span>{product.price} <small>د.ك</small></span><button onClick={() => { setCart((count) => count + 1); notify("أُضيف إلى حقيبتكِ"); }}>أضيفي إلى الطقس <ArrowUpLeft size={14} /></button></div>
            </article>;
          })}
        </div>
        {visible.length === 0 && <p className="es-empty">سنضيف هذه الخطوة قريباً.</p>}
      </section>

      <section id="es-journal" className="es-journal"><span>ملاحظة من إكسير · ٠١</span><p>«العناية ليست إضافةً للجمال، بل عودةٌ لطيفة إلى الذات.»</p><a href="#es-story">اقرئي حكايتنا <ArrowUpLeft size={16} /></a></section>
      <footer className="es-footer"><div className="es-footer-brand"><span>إكسير</span><small>نقاء يتجدد</small></div><p>إكسير.. سرّ العناية، وجمال يبدأ بالاهتمام.</p><div className="es-footer-links"><a href="#es-home">الرئيسية</a><a href="#es-collection">المنتجات</a><a href="#es-story">قصتنا</a></div><small>© إكسير ٢٠٢٥</small></footer>
      {notice && <div className="es-toast">{notice}</div>}
    </main>
  );
}
