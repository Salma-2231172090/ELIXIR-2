import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowUpLeft, Check, MailCheck, ShieldCheck, ShoppingBag } from "lucide-react";
import { PageIntro } from "../components/storefront";
import { formatKwd, productImageUrl } from "../lib/store-context";
import { formatProductCount, formatStoreDate } from "../lib/i18n";
import { useLanguage } from "../lib/i18n-context";
import {
  loadGuestOrder,
  loadGuestOrders,
  logoutGuest,
  verifyGuestAccess,
  type GuestOrder,
} from "../lib/guest-orders";

type GuestVerificationPayload = {
  challengeId: string;
  token: string;
};

type GuestVerificationWindow = Window & {
  __ELIXIR_GUEST_VERIFY?: GuestVerificationPayload;
};

function GuestPageTitle({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { language } = useLanguage();
  useEffect(() => {
    document.title = `${title} | ${language === "ar" ? "إكسير ELIXIR" : "ELIXIR"}`;
    const meta =
      document.querySelector('meta[name="description"]') ??
      document.createElement("meta");
    meta.setAttribute("name", "description");
    meta.setAttribute("content", description);
    document.head.appendChild(meta);
  }, [description, language, title]);
  return null;
}

export function GuestOrdersPage() {
  const { language, t } = useLanguage();
  const [, navigate] = useLocation();
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const verificationWindow = window as GuestVerificationWindow;
    const verification = verificationWindow.__ELIXIR_GUEST_VERIFY;
    delete verificationWindow.__ELIXIR_GUEST_VERIFY;

    async function init() {
      setError("");
      if (verification?.challengeId && verification.token) {
        setVerifying(true);
        try {
          const result = await verifyGuestAccess(
            verification.challengeId,
            verification.token,
          );
          if (!alive) return;
          navigate(`/guest-orders/${result.orderId}`);
          return;
        } catch (err) {
          if (!alive) return;
          setError(t(err instanceof Error ? err.message : "رابط التحقق غير صالح أو منتهي الصلاحية."));
          setVerifying(false);
          setLoading(false);
          return;
        }
      }

      try {
        const result = await loadGuestOrders();
        if (!alive) return;
        setAuthenticated(result.authenticated);
        setOrders(result.orders);
      } catch (err) {
        if (!alive) return;
        setError(t(err instanceof Error ? err.message : "تعذّر تحميل طلبات الضيف."));
      } finally {
        if (alive) setLoading(false);
      }
    }

    void init();
    return () => {
      alive = false;
    };
  }, [navigate, t]);

  const handleLogout = async () => {
    setBusy(true);
    setError("");
    try {
      const msg = await logoutGuest();
      setAuthenticated(false);
      setOrders([]);
      setStatus(t(msg));
    } catch (err) {
      setError(t(err instanceof Error ? err.message : "تعذّر إنهاء جلسة الضيف."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sx-page sx-account">
      <GuestPageTitle
        title={t("طلبات الضيوف")}
        description={t("عرض طلبات إكسير التجريبية للضيوف بعد التحقق من البريد الإلكتروني.")}
      />
      <PageIntro
        eyebrow={t("مساحة الضيوف المحمية")}
        title={t("طلباتكِ كضيفة")}
        description={t("تُعرض تفاصيل طلبات الضيوف فقط بعد تأكيد ملكية البريد الإلكتروني عبر رابط التحقق لمرة واحدة.")}
      />

      {verifying || loading ? (
        <div className="sx-detail-skeleton" />
      ) : error ? (
        <div className="sx-state" role="alert" data-testid="status-guest-orders-error">
          <ShieldCheck />
          <h2>{t("تعذّر التحقق من الجلسة")}</h2>
          <p>{error}</p>
          <Link href="/checkout" className="sx-button" data-testid="link-guest-retry-checkout">
            {t("العودة إلى إتمام الطلب")}
          </Link>
        </div>
      ) : !authenticated ? (
        <div className="sx-state" data-testid="status-guest-unauthenticated">
          <MailCheck />
          <h2>{t("التحقق من البريد مطلوب")}</h2>
          <p>
            {t("لحماية خصوصيتكِ، لا تُعرض طلبات الضيوف برقم الطلب أو البريد وحده. افتحي رابط التحقق المُرسل إلى بريدكِ الإلكتروني، أو سجّلي الدخول بحسابكِ.")}
          </p>
          {status && (
            <p role="status" data-testid="status-guest-logout">
              {status}
            </p>
          )}
          <div className="sx-state-actions">
            <Link href="/checkout" className="sx-button" data-testid="link-guest-to-checkout">
              {t("إتمام طلب جديد")}
            </Link>
            <Link href="/account" className="sx-text-button" data-testid="link-guest-to-account">
              {t("الدخول إلى حسابي")} <ArrowUpLeft size={15} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="sx-account-content">
          <div className="sx-account-bar">
            <div>
                <span className="sx-eyebrow">{t("جلسة ضيف موثّقة")}</span>
              <strong data-testid="text-guest-session-email">
                {orders[0]?.customer_email ?? t("بريدكِ الموثّق")}
              </strong>
            </div>
            <button
              className="sx-text-button"
              onClick={handleLogout}
              disabled={busy}
              data-testid="button-guest-logout"
            >
              {t("إنهاء جلسة الضيف")}
            </button>
          </div>

          <div className="sx-orders-heading">
            <div>
              <span className="sx-eyebrow">{t("سجل طلبات الضيف")}</span>
              <h2>{t("طلباتكِ التجريبية")}</h2>
            </div>
            <Link href="/products" className="sx-text-button" data-testid="link-guest-shop">
              {t("تسوّقي الآن")} <ArrowUpLeft size={15} />
            </Link>
          </div>

          {orders.length === 0 ? (
            <div className="sx-state sx-small-state">
              <ShoppingBag />
              <h3>{t("لا توجد طلبات موثّقة بعد")}</h3>
              <p>{t("ستظهر طلباتكِ هنا فور تأكيد البريد الإلكتروني.")}</p>
            </div>
          ) : (
            <div className="sx-orders-list" data-testid="list-guest-orders">
              {orders.map((order) => (
                <Link
                  href={`/guest-orders/${order.id}`}
                  className="sx-order-row"
                  key={order.id}
                  data-testid={`link-guest-order-${order.id}`}
                >
                  <div>
                    <small>
                      {t("طلب ضيف تجريبي")} ·{" "}
                      {formatStoreDate(order.created_at, language)}
                    </small>
                    <strong>{formatProductCount(order.order_items.length, language)}</strong>
                  </div>
                  <b>{formatKwd(order.total, language)}</b>
                  <span className="sx-status-pill">{t("تم الاستلام")}</span>
                  <ArrowUpLeft size={17} />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function GuestOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { language, t } = useLanguage();
  const [, navigate] = useLocation();
  const [order, setOrder] = useState<GuestOrder | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true);
    setError("");
    loadGuestOrder(id)
      .then((value) => {
        if (alive) setOrder(value);
      })
      .catch((err) => {
        if (alive) {
          setError(
            t(err instanceof Error ? err.message : "هذا الطلب خاص بصاحبته ولا يُعرض برقم الطلب وحده."),
          );
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id, t]);

  if (loading) {
    return (
      <section className="sx-page">
        <GuestPageTitle
          title={t("تفاصيل طلب الضيف")}
          description={t("تفاصيل طلب إكسير التجريبي للضيف.")}
        />
        <div className="sx-detail-skeleton" />
      </section>
    );
  }

  if (error || !order) {
    return (
      <section className="sx-page">
        <GuestPageTitle
          title={t("تفاصيل طلب الضيف")}
          description={t("تفاصيل طلب إكسير التجريبي للضيف.")}
        />
        <div className="sx-state" role="alert" data-testid="status-guest-order-error">
          <ShieldCheck />
          <h1>{t("تعذّر عرض الطلب")}</h1>
          <p>{error || t("لم نعثر على هذا الطلب ضمن جلستكِ الحالية.")}</p>
          <button
            className="sx-text-button"
            onClick={() => navigate("/guest-orders")}
            data-testid="button-guest-orders-back"
          >
            {t("العودة إلى طلبات الضيوف")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="sx-page sx-order-detail">
      <GuestPageTitle
        title={t("تم استلام طلب الضيف")}
        description={t("تفاصيل طلبكِ التجريبي من إكسير.")}
      />
      <div className="sx-order-success">
        <div className="sx-success-mark">
          <Check />
        </div>
        <span className="sx-eyebrow">
          {t("طلب ضيف تجريبي")} ·{" "}
          {formatStoreDate(order.created_at, language)}
        </span>
        <h1>{t("وصلنا طلبكِ")}</h1>
        <p>{t("تم تأكيد بريدكِ وتسجيل الطلب للتجربة. لا يوجد دفع إلكتروني أو خصم للمخزون.")}</p>
        <span className="sx-order-id" data-testid="text-guest-order-id">
          {t("رقم الطلب ·")} {order.id}
        </span>
      </div>

      <div className="sx-order-detail-grid">
        <div className="sx-order-items">
          {order.order_items.map((item) => (
            <article
              className="sx-order-item"
              key={item.id}
              data-testid={`row-guest-order-item-${item.id}`}
            >
              <img
                src={productImageUrl(item.image_path)}
                alt={item.product_name_ar}
              />
              <div>
                <strong>{item.product_name_ar}</strong>
                <small>
                  {formatKwd(item.unit_price, language)} × {item.quantity}
                </small>
              </div>
              <b>{formatKwd(item.line_total, language)}</b>
            </article>
          ))}
        </div>

        <aside className="sx-order-summary">
          <span className="sx-eyebrow">{t("ملخص الطلب")}</span>
          <div>
            <span>{t("المجموع الفرعي")}</span>
            <b>{formatKwd(order.subtotal, language)}</b>
          </div>
          <div>
            <span>{t("الشحن")}</span>
            <b>{formatKwd(order.shipping_total, language)}</b>
          </div>
          <hr />
          <div className="sx-summary-total">
            <span>{t("الإجمالي")}</span>
            <b data-testid="text-guest-order-total">{formatKwd(order.total, language)}</b>
          </div>
          <div className="sx-delivery-data">
            <b>{t("التوصيل إلى")}</b>
            <span>{order.customer_name}</span>
            <span dir="ltr">{order.customer_email}</span>
            <span dir="ltr">{order.phone}</span>
            <span>{order.delivery_address}</span>
            {order.notes && <span>{order.notes}</span>}
          </div>
        </aside>
      </div>

      <Link
        href="/guest-orders"
        className="sx-text-button"
        data-testid="link-back-guest-orders"
      >
        {t("العودة إلى طلبات الضيوف")} <ArrowUpLeft size={15} />
      </Link>
    </section>
  );
}
