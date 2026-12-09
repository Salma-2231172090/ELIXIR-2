import { useState } from "react";

const cleanserImage = "/__mockup/images/elixir-reference-cleanser.png";

export function ElixirCleanserCard() {
  const [saved, setSaved] = useState(false);

  return (
    <main className="cleanser-preview" dir="rtl" lang="ar">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Playfair+Display:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        .cleanser-preview {
          --ivory: #EFE9DF; --sand: #E2D5C3; --brown: #3D281E;
          --blue: #92A8C2; --deep-blue: #738CA9; --muted: #827367;
          min-height: 100dvh; display: grid; place-items: center;
          padding: 34px; background: #e9e1d5; color: var(--brown);
          font-family: 'IBM Plex Sans Arabic', sans-serif;
        }
        .cleanser-shell { width: min(100%, 850px); }
        .cleanser-card {
          display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1fr);
          background: var(--ivory); border: 1px solid rgba(61,40,30,.12);
          box-shadow: 0 18px 52px rgba(61,40,30,.09); overflow: hidden;
        }
        .cleanser-visual { min-height: 430px; position: relative; background: var(--sand); overflow: hidden; }
        .cleanser-visual img { display: block; width: 100%; height: 100%; min-height: 430px; object-fit: cover; object-position: 51% center; }
        .cleanser-copy { display: flex; flex-direction: column; justify-content: center; padding: clamp(24px, 5vw, 54px); }
        .eyebrow { color: var(--deep-blue); font-size: 11px; font-weight: 600; letter-spacing: .08em; }
        .title { margin: 12px 0 9px; font-size: clamp(23px, 3.2vw, 35px); line-height: 1.45; font-weight: 500; }
        .description { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.9; }
        .price-line { display: flex; align-items: baseline; gap: 8px; margin: 22px 0 20px; }
        .price { font-size: 21px; font-weight: 600; direction: ltr; }
        .currency { color: var(--muted); font-size: 12px; }
        .unavailable { align-self: flex-start; padding: 8px 12px; border: 1px solid rgba(61,40,30,.2); color: var(--brown); font-size: 12px; background: rgba(226,213,195,.38); }
        .unavailable::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-left: 8px; vertical-align: 1px; border-radius: 50%; background: var(--deep-blue); }
        .separator { height: 1px; margin: 22px 0 15px; background: rgba(61,40,30,.14); }
        .details { display: grid; gap: 9px; }
        .detail-row { display: grid; grid-template-columns: 80px 1fr; gap: 10px; font-size: 12px; line-height: 1.8; }
        .detail-row dt { color: var(--deep-blue); font-weight: 600; }
        .detail-row dd { margin: 0; color: #67584c; }
        .save-button { align-self: flex-start; margin-top: 20px; padding: 9px 0; border: 0; border-bottom: 1px solid var(--deep-blue); background: transparent; color: var(--brown); font: inherit; font-size: 12px; cursor: pointer; }
        .save-button:focus-visible { outline: 2px solid var(--deep-blue); outline-offset: 4px; }
        .review-note { margin: 12px 2px 0; color: #695b50; font-size: 10px; line-height: 1.7; }
        @media (max-width: 560px) {
          .cleanser-preview { padding: 16px; }
          .cleanser-card { grid-template-columns: minmax(0, .82fr) minmax(0, 1fr); }
          .cleanser-visual, .cleanser-visual img { min-height: 400px; }
          .cleanser-copy { padding: 20px 16px; }
          .title { font-size: 22px; }
          .description { font-size: 12px; }
          .detail-row { grid-template-columns: 1fr; gap: 0; font-size: 11px; }
          .separator { margin: 16px 0 12px; }
          .price-line { flex-wrap: wrap; margin: 17px 0 14px; }
        }
        @media (max-width: 380px) {
          .cleanser-preview { padding: 10px; }
          .cleanser-visual, .cleanser-visual img { min-height: 390px; }
          .cleanser-copy { padding: 16px 12px; }
          .title { font-size: 19px; }
        }
      `}</style>
      <div className="cleanser-shell">
        <article className="cleanser-card" aria-labelledby="cleanser-title">
          <div className="cleanser-visual">
            <img src={cleanserImage} alt="عبوة غسول الصفاء اللطيف ضمن الصورة المرجعية للمنتج" />
          </div>
          <div className="cleanser-copy">
            <span className="eyebrow">طقس العناية اليومي</span>
            <h1 className="title" id="cleanser-title">غسول الصفاء اللطيف</h1>
            <p className="description">تنظيف نقي يحفظ توازن البشرة الطبيعي</p>
            <div className="price-line">
              <span className="price" dir="ltr">8.500</span>
              <span className="currency">د.ك</span>
            </div>
            <span className="unavailable" role="status">غير متوفر حالياً</span>
            <div className="separator" />
            <dl className="details">
              <div className="detail-row"><dt>المكونات</dt><dd>ماء الورد الدمشقي، خلاصة البابونج، ومستخلص الشوفان المهدئ.</dd></div>
              <div className="detail-row"><dt>طريقة الاستخدام</dt><dd>دلّكي كمية صغيرة على بشرة مبللة صباحاً ومساءً، ثم اشطفيها بماء فاتر.</dd></div>
              <div className="detail-row"><dt>يناسب</dt><dd>جافة، مختلطة، حساسة</dd></div>
              <div className="detail-row"><dt>للعناية بـ</dt><dd>جفاف، بهتان، احمرار</dd></div>
            </dl>
            <button className="save-button" type="button" aria-pressed={saved} onClick={() => setSaved((value) => !value)}>
              {saved ? "أُضيف إلى قائمتكِ المفضلة" : "أضيفي إلى قائمتكِ المفضلة"}
            </button>
          </div>
        </article>
        <p className="review-note">ملاحظة للمراجعة: الصورة هي مرجع الكتالوج الحالي من Supabase، وتحتاج إلى تأكيد المالك قبل النشر.</p>
      </div>
    </main>
  );
}
