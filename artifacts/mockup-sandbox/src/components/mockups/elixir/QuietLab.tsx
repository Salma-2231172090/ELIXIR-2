import { useMemo, useState } from "react";
import { ArrowLeft, Check, Heart, Search, ShoppingBag, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import "./quietlab.css";

const range = [
  { id: 0, title: "منظف مائي لطيف", family: "تنظيف", tag: "الخطوة ٠١", price: 8.5, skin: "كل أنواع البشرة", benefit: "ينظف دون أن يخلّ بتوازن البشرة", image: "elixir-cleanser.jpg" },
  { id: 1, title: "مصل الورد والندى", family: "سيروم", tag: "الخطوة ٠٢", price: 14.75, skin: "الجافة والحساسة", benefit: "ترطيب عميق ولمسة من الانتعاش", image: "elixir-serum.jpg" },
  { id: 2, title: "كريم الحاجز الناعم", family: "ترطيب", tag: "الخطوة ٠٣", price: 12, skin: "المختلطة والعادية", benefit: "يدعم حاجز البشرة بملمس خفيف", image: "elixir-moisturizer.jpg" },
  { id: 3, title: "تونر بتلات الورد", family: "سيروم", tag: "الخطوة ٠٢", price: 9.25, skin: "الدهنية والمختلطة", benefit: "توازن لطيف وإحساس بالصفاء", image: "elixir-toner.jpg" },
  { id: 4, title: "بلسم الليل المخملي", family: "ترطيب", tag: "الخطوة ٠٣", price: 16.5, skin: "الجافة والعادية", benefit: "تغذية مسائية بملمس غني", image: "elixir-moisturizer.jpg" },
  { id: 5, title: "حماية الشمس اليومية", family: "حماية", tag: "الخطوة ٠٤", price: 11.5, skin: "كل أنواع البشرة", benefit: "حماية يومية بلمسة غير لامعة", image: "elixir-sun.jpg" },
];
const format = (n: number) => `${n.toFixed(3)} د.ك`;

export function QuietLab() {
  const [type, setType] = useState("الكل");
  const [query, setQuery] = useState("");
  const [liked, setLiked] = useState<number[]>([]);
  const [bag, setBag] = useState<number[]>([]);
  const [quiz, setQuiz] = useState("");
  const [done, setDone] = useState(false);
  const filtered = useMemo(() => range.filter((p) => (type === "الكل" || p.family === type) && `${p.title} ${p.benefit}`.includes(query)), [query, type]);
  const recommendation = quiz === "ترطيب" ? range[1] : quiz === "صفاء" ? range[3] : range[2];
  return (
    <main className="ql-page" dir="rtl">
      <div className="ql-announcement"><span>ELIXIR / BEAUTY LAB</span><span>عناية واعية، تُصاغ بهدوء</span></div>
      <header className="ql-nav">
        <a href="#ql-start" className="ql-brand"><span>إكسير</span><small>نقاء يتجدد</small></a>
        <nav><a href="#ql-start">الرئيسية</a><a href="#ql-lab">مختبر البشرة</a><a href="#ql-products">التركيبات</a><a href="#ql-notes">ملاحظاتنا</a></nav>
        <div className="ql-nav-actions"><button aria-label="المفضلة"><Heart />{liked.length > 0 && <i>{liked.length}</i>}</button><button aria-label="الحقيبة"><ShoppingBag />{bag.length > 0 && <i>{bag.length}</i>}</button></div>
      </header>
      <section id="ql-start" className="ql-hero">
        <div className="ql-hero-image"><img src="/__mockup/images/elixir-hero.jpg" alt="لحظة هادئة من العناية بإكسير" /><div className="ql-image-stamp"><span>إكسير</span><small>FORMULATED WITH CARE</small></div><span className="ql-image-note">استمعي لبشرتكِ</span></div>
        <div className="ql-hero-copy"><div className="ql-eyebrow"><span />مختبر العناية اليومية</div><h1>روتينكِ،<br /><i>بمعرفةٍ أعمق.</i></h1><p>بشرتكِ ليست مثل غيرها. نبدأ بالاستماع، ثم نختار ما يناسبها حقاً — تركيبات بسيطة، ونتيجة تشعرين بها.</p><a href="#ql-lab">ابدئي باستكشاف بشرتكِ <ArrowLeft size={16} /></a><div className="ql-stat-row"><span><b>٦</b> تركيبات مختارة</span><span><b>٤</b> خطوات يومية</span><span><b>١</b> لحظة لكِ</span></div></div>
      </section>
      <section id="ql-lab" className="ql-lab">
        <div className="ql-lab-aside"><span className="ql-eyebrow">01 / التوصية الشخصية</span><h2>لنبدأ من<br />احتياجكِ اليوم.</h2><p>اختاري ما تصفين به بشرتكِ الآن، وسنقترح لكِ الخطوة الأقرب.</p><div className="ql-aside-mark">E<span>.</span></div></div>
        <div className="ql-quiz"><div className="ql-question"><span>ما الذي تحتاجه بشرتكِ أكثر؟</span><span>اختيار واحد</span></div><div className="ql-options">{["ترطيب", "صفاء", "توازن"].map((option) => <button key={option} className={quiz === option ? "selected" : ""} onClick={() => { setQuiz(option); setDone(false); }}><span>{option}</span>{quiz === option ? <Check size={17} /> : <span className="ql-radio" />}</button>)}</div><button className="ql-submit" onClick={() => setDone(true)} disabled={!quiz}>اكتشفي توصيتكِ <ArrowLeft size={16} /></button>{done && <div className="ql-recommend"><div><small>اقتراح إكسير لكِ</small><b>{recommendation.title}</b><span>{recommendation.benefit}</span></div><button onClick={() => setBag((old) => [...old, recommendation.id])}>أضيفي · {format(recommendation.price)}</button></div>}</div>
      </section>
      <section id="ql-products" className="ql-products">
        <div className="ql-products-heading"><div><span className="ql-eyebrow">02 / رفّ إكسير</span><h2>تركيباتٌ تُصغي.</h2></div><label className="ql-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحثي عن تركيبة" /><SlidersHorizontal size={15} /></label></div>
        <div className="ql-filter">{["الكل", "تنظيف", "سيروم", "ترطيب"].map((item) => <button key={item} className={type === item ? "active" : ""} onClick={() => setType(item)}>{item}</button>)}</div>
        <div className="ql-grid">{filtered.map((product) => <article className="ql-card" key={product.id}><div className="ql-card-photo"><img src={`/__mockup/images/${product.image}`} alt={product.title} /><span>{product.tag}</span><button aria-label="إضافة للمفضلة" onClick={() => setLiked((old) => old.includes(product.id) ? old.filter((id) => id !== product.id) : [...old, product.id])}><Heart fill={liked.includes(product.id) ? "currentColor" : "none"} /></button></div><div className="ql-card-info"><div><span>{product.family} · {product.skin}</span><h3>{product.title}</h3><p>{product.benefit}</p></div><span className="ql-star"><Star size={12} fill="currentColor" /> ٤٫٩</span></div><div className="ql-card-bottom"><b>{format(product.price)}</b><button onClick={() => setBag((old) => [...old, product.id])}>{bag.includes(product.id) ? "أضيفت للحقيبة" : "أضيفي للعناية"} <ArrowLeft size={14} /></button></div></article>)}</div>
        {filtered.length === 0 && <div className="ql-no-results">لم نجد تركيبة بهذا الاسم. جرّبي البحث بكلمة أخرى.</div>}
      </section>
      <section id="ql-notes" className="ql-notes"><Sparkles /><h2>القليل، حين يُختار بعناية،<br />يكفي ليصنع الفرق.</h2><p>إكسير — سرّ العناية، وجمال يبدأ بالاهتمام.</p></section>
      <footer className="ql-footer"><a className="ql-brand" href="#ql-start"><span>إكسير</span><small>ELIXIR / KUWAIT</small></a><span>نقاء يتجدد</span><div><a href="#ql-products">التركيبات</a><a href="#ql-lab">اختبار البشرة</a><a href="#ql-notes">عن إكسير</a></div><small>© ٢٠٢٥ إكسير</small></footer>
    </main>
  );
}
