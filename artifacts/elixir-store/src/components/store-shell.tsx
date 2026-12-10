import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ChevronDown, Globe2, Heart, Search, ShoppingBag, UserRound } from "lucide-react";
import { useSubscribeStoreNewsletter } from "@workspace/api-client-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { AuthProvider, useAuth } from "../lib/auth-context";
import { StoreProvider, useStoreCart } from "../lib/store-context";
import { useLanguage } from "../lib/i18n-context";
import "./storefront.css";

type NewsletterValues = { email: string; consent: boolean };

function Brand() {
  const { t } = useLanguage();
  return <Link href="/" className="sx-brand" aria-label={t("ELIXIR | إكسير، الصفحة الرئيسية")} data-testid="link-brand-home">
    <img className="sx-brand-logo" src={`${import.meta.env.BASE_URL}images/elixir-brand-logo.png`} alt="ELIXIR | إكسير" width={70} height={66} />
  </Link>;
}

function ShellContent({ children }: { children: ReactNode }) {
  const { cartCount, wishlist, wishlistError, search, setSearch } = useStoreCart();
  const { user } = useAuth();
  const { language, direction, setLanguage, t } = useLanguage();
  const [location] = useLocation();
  const [message, setMessage] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const newsletter = useSubscribeStoreNewsletter();
  const newsletterSchema = z.object({
    email: z.string().trim().email(t("أدخلي بريداً إلكترونياً صحيحاً.")),
    consent: z.boolean().refine((value) => value, t("يرجى الموافقة على حفظ بريدكِ.")),
  });
  const form = useForm<NewsletterValues>({
    resolver: zodResolver(newsletterSchema),
    defaultValues: { email: "", consent: false },
  });
  const submitNewsletter = form.handleSubmit((values) => {
    setMessage("");
    newsletter.mutate({ data: { email: values.email.trim() } }, {
      onSuccess: (result) => { setMessage(t(result.message)); form.reset(); },
      onError: () => setMessage(t("تعذّر تسجيل اشتراككِ الآن. حاولي مرة أخرى.")),
    });
  });
  useEffect(() => {
    setMoreOpen(false);
  }, [location]);
  useEffect(() => {
    if (!moreOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !moreMenuRef.current?.contains(event.target)) {
        setMoreOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreOpen]);
  return <div className="sx-store elixir" dir={direction}>
    <div className="sx-topline"><span>{t("عناية يومية، مختارة بعناية")}</span><span>{t("طلبات تجريبية · لا يوجد دفع إلكتروني")}</span></div>
    <header className="sx-header">
      <div className="sx-header-inner">
        <Brand />
        <nav className="sx-nav" aria-label={t("التنقل الرئيسي")}>
          <Link href="/" data-testid="link-home" aria-current={location === "/" ? "page" : undefined}>{t("الرئيسية")}</Link>
          <Link href="/products" data-testid="link-products" aria-current={location.startsWith("/products") ? "page" : undefined}>{t("المجموعة")}</Link>
          <div className="sx-more" ref={moreMenuRef}>
            <button
              ref={moreButtonRef}
              type="button"
              className="sx-more-trigger"
              aria-expanded={moreOpen}
              aria-controls="sx-more-menu"
              aria-label={t("المزيد")}
              data-testid="button-more-navigation"
              onClick={() => setMoreOpen((open) => !open)}
            >
              {t("المزيد")}<ChevronDown size={14} aria-hidden="true" />
            </button>
            <div id="sx-more-menu" className="sx-more-panel" hidden={!moreOpen}>
              <Link href="/account" data-testid="menu-link-account" aria-current={location.startsWith("/account") || location.startsWith("/orders/") ? "page" : undefined} onClick={() => setMoreOpen(false)}>{t("حسابي وطلباتي")}</Link>
              <Link href="/guest-orders" data-testid="menu-link-guest-orders" aria-current={location.startsWith("/guest-orders") ? "page" : undefined} onClick={() => setMoreOpen(false)}>{t("طلبات الضيوف")}</Link>
            </div>
          </div>
          <label className="sx-language-switch">
            <Globe2 size={15} aria-hidden="true" />
            <span>{t("اللغة")}</span>
            <select value={language} onChange={(event) => setLanguage(event.target.value === "en" ? "en" : "ar")} aria-label={t("اللغة")} data-testid="select-language">
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </label>
        </nav>
        <label className="sx-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("ابحثي عن عنايتكِ")} aria-label={t("ابحثي عن منتج")} data-testid="input-store-search" /></label>
        <div className="sx-header-actions">
          <Link href="/account" className="sx-account-link" aria-label={t("حسابي")} data-testid="link-account-icon"><UserRound /><span>{user?.user_metadata?.full_name || user?.email || t("حسابي")}</span></Link>
          <Link href="/products?favorites=1" className="sx-icon-link" aria-label={`${t("المفضلة")} ${wishlist.length}`} data-testid="link-favorites"><Heart />{wishlist.length > 0 && <i>{wishlist.length}</i>}</Link>
          <Link href="/cart" className="sx-icon-link" aria-label={`${t("السلة")} ${cartCount}`} data-testid="link-cart"><ShoppingBag />{cartCount > 0 && <i>{cartCount}</i>}</Link>
        </div>
      </div>
    </header>
    <main className="sx-main">
      {wishlistError && <p className="sx-inline-alert" role="alert" data-testid="status-wishlist-error">{wishlistError}</p>}
      {children}
    </main>
    <footer className="sx-footer">
      <div className="sx-footer-inner">
        <div><Brand /><p>{t("نقاء يتجدّد. عناية هادئة، صادقة، ومصممة لترافق طقسكِ اليومي.")}</p></div>
        <div className="sx-footer-links"><b>{t("اكتشفي إكسير")}</b><Link href="/products" data-testid="footer-link-products">{t("المنتجات")}</Link><Link href="/account" data-testid="footer-link-account">{t("حسابي وطلباتي")}</Link><Link href="/guest-orders" data-testid="footer-link-guest-orders">{t("طلبات الضيوف")}</Link><Link href="/cart" data-testid="footer-link-cart">{t("سلة التسوق")}</Link></div>
        <div className="sx-newsletter"><b>{t("رسائل على مهل")}</b><p>{t("نصائح عناية وتأملات صغيرة من حين لآخر.")}</p><Form {...form}><form onSubmit={submitNewsletter}><div className="sx-newsletter-row"><FormField control={form.control} name="email" render={({field})=><FormItem className="sx-newsletter-email"><FormControl><Input type="email" autoComplete="email" placeholder={t("بريدكِ الإلكتروني")} aria-label={t("بريدكِ الإلكتروني")} data-testid="input-newsletter-email" {...field}/></FormControl><FormMessage/></FormItem>}/><button type="submit" disabled={newsletter.isPending} data-testid="button-newsletter-submit">{newsletter.isPending ? t("جارٍ التسجيل") : t("اشتركي")} <ArrowLeft size={15} /></button></div><FormField control={form.control} name="consent" render={({field})=><FormItem className="sx-newsletter-consent"><FormControl><input type="checkbox" name={field.name} ref={field.ref} checked={field.value} onBlur={field.onBlur} onChange={(event) => field.onChange(event.target.checked)} data-testid="input-newsletter-consent"/></FormControl><FormLabel>{t("أوافق على حفظ بريدي لتسجيل الاشتراك. لن تُرسل رسائل حالياً.")}</FormLabel><FormMessage/></FormItem>}/></form></Form>{message && <small role="status" data-testid="status-newsletter">{message}</small>}</div>
      </div>
      <div className="sx-footer-bottom"><span>© ELIXIR · Kuwait</span><span>{t("العناية تبدأ بالاهتمام")}</span></div>
    </footer>
  </div>;
}

export function StoreShell({ children }: { children: ReactNode }) {
  return <AuthProvider><StoreProvider><ShellContent>{children}</ShellContent></StoreProvider></AuthProvider>;
}
