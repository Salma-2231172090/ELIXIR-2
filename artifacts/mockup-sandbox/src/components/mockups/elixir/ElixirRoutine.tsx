import { useMemo, useState } from "react";
import {
  ArrowLeft, Check, ChevronLeft, Clock3, Droplets, Heart,
  Leaf, Moon, Plus, RotateCcw, ShieldCheck, Sparkles, Sun,
} from "lucide-react";
import "./elixirroutine.css";

type Product = {
  id: number;
  name: string;
  type: string;
  price: number;
  note: string;
  skin: string[];
  concerns: string[];
  image: string;
};

const products: Product[] = [
  { id: 1, name: "غسول الصفاء اللطيف", type: "تنظيف", price: 8.5, note: "تنظيف رقيق يحفظ توازن البشرة", skin: ["جافة", "مختلطة", "حساسة", "عادية", "دهنية"], concerns: ["جفاف", "بهتان", "احمرار", "مسام"], image: "elixir-cleanser.jpg" },
  { id: 2, name: "تونر توازن الورد", type: "تهيئة", price: 9.25, note: "ماء ورد ونياسيناميد لانتعاش هادئ", skin: ["مختلطة", "دهنية", "عادية"], concerns: ["مسام", "احمرار", "بهتان"], image: "elixir-toner.jpg" },
  { id: 3, name: "سيروم الإشراق", type: "عناية مركّزة", price: 14.75, note: "فيتامين سي مستقر لبشرة أكثر إشراقاً", skin: ["مختلطة", "دهنية", "عادية"], concerns: ["بهتان", "تصبغات", "ملمس"], image: "elixir-serum.jpg" },
  { id: 4, name: "كريم الندى المرطب", type: "ترطيب", price: 12, note: "سيراميد نباتي يترك ملمساً حريرياً", skin: ["جافة", "عادية", "حساسة", "مختلطة"], concerns: ["جفاف", "شد", "احمرار"], image: "elixir-moisturizer.jpg" },
  { id: 5, name: "بلسم الليل المخملي", type: "ترطيب ليلي", price: 16.5, note: "سكوالان نباتي وملمس غني قبل النوم", skin: ["جافة", "عادية"], concerns: ["جفاف", "ملمس", "شد"], image: "elixir-moisturizer.jpg" },
  { id: 6, name: "واقي الشمس اليومي", type: "حماية", price: 11.5, note: "حماية يومية بلمسة ناعمة غير لامعة", skin: ["جافة", "دهنية", "مختلطة", "عادية", "حساسة"], concerns: ["تصبغات", "بهتان", "جفاف", "مسام"], image: "elixir-sun.jpg" },
];
const skins = ["جافة", "دهنية", "مختلطة", "عادية", "حساسة"];
const needs = ["جفاف", "بهتان", "احمرار", "تصبغات", "مسام", "ملمس"];
const cash = (v: number) => `${v.toFixed(v % 1 ? 2 : 0)} د.ك`;

export function ElixirRoutine() {
  const [period, setPeriod] = useState<"morning" | "evening">("morning");
  const [skin, setSkin] = useState("مختلطة");
  const [need, setNeed] = useState("بهتان");
  const [step, setStep] = useState(1);
  const [chosen, setChosen] = useState<number[]>([]);
  const [saved, setSaved] = useState(false);
  const [toast, setToast] = useState("");

  const routine = useMemo(() => {
    const filtered = products.filter((p) => p.skin.includes(skin) && p.concerns.includes(need));
    const base = [products[0], ...(filtered.some((p) => p.id === 2) ? [products[1]] : []), ...(filtered.find((p) => p.id === 3) ? [products[2]] : []), products[3]];
    if (period === "morning") base.push(products[5]);
    else base[base.length - 1] = filtered.find((p) => p.id === 5) ?? products[4];
    return base.filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i);
  }, [need, period, skin]);

  const chosenProducts = products.filter((p) => chosen.includes(p.id));
  const total = chosenProducts.reduce((sum, p) => sum + p.price, 0);
  const toggleProduct = (id: number) => setChosen((old) => old.includes(id) ? old.filter((i) => i !== id) : [...old, id]);
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };
  const startOver = () => { setStep(1); setChosen([]); setSaved(false); };

  return (
    <div className="er-page" dir="rtl">
      <header className="er-header">
        <a className="er-brand" href="#top" onClick={(e) => e.preventDefault()}>
          <span className="er-mark">إ</span><span>إكسير<small>ELIXIR · KUWAIT</small></span>
        </a>
        <div className="er-header-note"><span className="er-live-dot" /> طقسكِ، كما تحبينه</div>
        <button className="er-heart" aria-label="حفظ الروتين" onClick={() => { setSaved((v) => !v); notify(saved ? "أُزيل الروتين من المحفوظات" : "حُفظ روتينكِ لهذا اليوم"); }}>
          <Heart size={17} fill={saved ? "currentColor" : "none"} /> <span>{saved ? "محفوظ" : "احفظي الروتين"}</span>
        </button>
      </header>
      <main id="top" className="er-shell">
        <section className="er-intro">
          <div className="er-intro-copy">
            <div className="er-eyebrow"><Sparkles size={14} /> طقس يومي · نسخة مصممة لكِ</div>
            <h1>عنايتكِ،<br /><em>على مهل.</em></h1>
            <p>خطوات قليلة، مختارة بعناية لبشرتكِ. أخبرينا بما تحتاجينه اليوم، ودعي إكسير يرتّب طقسكِ.</p>
            <div className="er-intro-meta"><span><Clock3 size={15} /> ٤ دقائق صباحاً</span><i /> <span>عناية تبدأ من الكويت</span></div>
          </div>
          <div className="er-art">
            <div className="er-art-top">ELIXIR / DAILY RITUAL <span>№ 01</span></div>
            <div className="er-sun-orbit"><div className="er-sun" /><span className="er-orbit-dot" /></div>
            <div className="er-art-stem stem-one" /><div className="er-art-stem stem-two" />
            <div className="er-art-caption"><span>نقاءٌ<br />يتجدّد</span><small>A LITTLE RITUAL<br />A LOT OF YOU</small></div>
            <div className="er-art-foot">ماء الورد · ضوء الصباح · لحظتكِ</div>
          </div>
        </section>

        <section className="er-builder">
          <div className="er-builder-heading">
            <div><span className="er-eyebrow">نبنيها معاً</span><h2>روتينكِ اليومي</h2></div>
            <div className="er-step-count"><span>0{step}</span> / 03</div>
          </div>
          <div className="er-progress"><span style={{ width: `${step * 33.33}%` }} /></div>

          {step === 1 && <div className="er-step-panel">
            <div className="er-step-title"><span className="er-step-num">01</span><div><h3>متى يبدأ طقسكِ؟</h3><p>اختاري وقت العناية، وسنضبط الخطوات على إيقاعه.</p></div></div>
            <div className="er-periods">
              <button className={`er-period ${period === "morning" ? "active" : ""}`} onClick={() => { setPeriod("morning"); setChosen([]); }}>
                <span className="er-period-icon morning"><Sun /></span><span className="er-period-copy"><b>صباح الخير</b><small>تنظيف · إشراق · حماية</small></span><span className="er-radio">{period === "morning" && <i />}</span>
              </button>
              <button className={`er-period ${period === "evening" ? "active" : ""}`} onClick={() => { setPeriod("evening"); setChosen([]); }}>
                <span className="er-period-icon evening"><Moon /></span><span className="er-period-copy"><b>مساء الهدوء</b><small>تنظيف · ترميم · استرخاء</small></span><span className="er-radio">{period === "evening" && <i />}</span>
              </button>
            </div>
            <div className="er-step-actions"><span>يمكنكِ تبديل الوقت في أي لحظة.</span><button className="er-primary" onClick={() => setStep(2)}>التالي <ChevronLeft size={16} /></button></div>
          </div>}

          {step === 2 && <div className="er-step-panel">
            <div className="er-step-title"><span className="er-step-num">02</span><div><h3>ما الذي تحتاجه بشرتكِ؟</h3><p>اختياركِ يغيّر ترشيحاتنا، لا قواعدكِ.</p></div></div>
            <div className="er-select-group"><label>نوع البشرة</label><div className="er-chips">{skins.map((item) => <button key={item} onClick={() => setSkin(item)} className={skin === item ? "selected" : ""}>{item}{skin === item && <Check size={13} />}</button>)}</div></div>
            <div className="er-select-group"><label>أكثر ما يشغلكِ الآن</label><div className="er-chips">{needs.map((item) => <button key={item} onClick={() => setNeed(item)} className={need === item ? "selected" : ""}>{item}{need === item && <Check size={13} />}</button>)}</div></div>
            <div className="er-step-actions"><button className="er-back" onClick={() => setStep(1)}><ArrowLeft size={15} /> رجوع</button><button className="er-primary" onClick={() => { setChosen(routine.map((p) => p.id)); setStep(3); }}>شاهدي روتينكِ <ChevronLeft size={16} /></button></div>
          </div>}

          {step === 3 && <div className="er-step-panel er-result-panel">
            <div className="er-result-banner"><div><span className="er-eyebrow">اختير لكِ بعناية</span><h3>طقس {period === "morning" ? "صباحكِ" : "مسائكِ"}</h3><p>لبشرة {skin}، حين يكون {need} في بالكِ.</p></div><div className="er-result-seal"><Leaf /><span>بشرتكِ<br />أولاً</span></div></div>
            <div className="er-routine-list">
              {routine.map((product, i) => {
                const checked = chosen.includes(product.id);
                return <article className={`er-routine-item ${checked ? "included" : ""}`} key={product.id}>
                  <span className="er-routine-index">0{i + 1}</span>
                  <div className="er-product-thumb"><img src={`/__mockup/images/${product.image}`} alt="" /></div>
                  <div className="er-product-info"><span>{product.type}</span><b>{product.name}</b><small>{product.note}</small></div>
                  <span className="er-product-price">{cash(product.price)}</span>
                  <button className={`er-add-toggle ${checked ? "checked" : ""}`} aria-label={checked ? `إزالة ${product.name}` : `إضافة ${product.name}`} onClick={() => toggleProduct(product.id)}>{checked ? <Check size={16} /> : <Plus size={16} />}</button>
                </article>;
              })}
            </div>
            <div className="er-total"><div><span>{chosenProducts.length} خطوات مختارة</span><small>يمكنكِ تعديل اختياركِ أعلاه</small></div><b>{cash(total)}</b></div>
            <div className="er-result-actions"><button className="er-back" onClick={() => setStep(2)}><ArrowLeft size={15} /> تعديل تفضيلاتي</button><button className="er-primary" onClick={() => notify(chosen.length ? `أُضيف ${chosen.length} منتجات إلى سلتكِ التجريبية` : "اختاري منتجاً واحداً على الأقل")}>أضيفي الروتين للسلة <ArrowLeft size={16} /></button></div>
          </div>}
        </section>

        <section className="er-note-strip">
          <div className="er-note-symbol"><Droplets /></div><div><span className="er-eyebrow">تذكير لطيف</span><p>الروتين الأفضل هو الذي يشبهكِ. ابدئي بخطوة، واتركي لبشرتكِ وقتاً لتخبركِ بما تحب.</p></div><span className="er-note-side">بجمالٍ<br />على مهل</span>
        </section>
        <footer className="er-footer"><a className="er-footer-brand" href="#top" onClick={(e) => e.preventDefault()}>إكسير <span>— سرّ العناية</span></a><span><ShieldCheck size={14} /> تركيبات لطيفة، مختارة بعناية</span><button onClick={startOver}><RotateCcw size={14} /> ابدئي من جديد</button></footer>
      </main>
      {toast && <div className="er-toast" role="status"><Check size={16} />{toast}</div>}
    </div>
  );
}

export default ElixirRoutine;
