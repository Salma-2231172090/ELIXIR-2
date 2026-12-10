import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { ArrowLeft, Heart, Search, ShoppingBag, UserRound } from "lucide-react";
import { useSubscribeStoreNewsletter } from "@workspace/api-client-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { AuthProvider, useAuth } from "../lib/auth-context";
import { StoreProvider, useStoreCart } from "../lib/store-context";
import "./storefront.css";

const newsletterSchema = z.object({
  email: z.string().trim().email("أدخلي بريداً إلكترونياً صحيحاً."),
  consent: z.boolean().refine((value) => value, "يرجى الموافقة على حفظ بريدكِ."),
});
type NewsletterValues = z.infer<typeof newsletterSchema>;

function Brand() {
  return <Link href="/" className="sx-brand" aria-label="ELIXIR | إكسير، الصفحة الرئيسية" data-testid="link-brand-home">
    <img className="sx-brand-logo" src={`${import.meta.env.BASE_URL}images/elixir-brand-logo.png`} alt="ELIXIR | إكسير" width={70} height={66} />
  </Link>;
}

function ShellContent({ children }: { children: ReactNode }) {
  const { cartCount, wishlist, wishlistError, search, setSearch } = useStoreCart();
  const { user } = useAuth();
  const [location] = useLocation();
  const [message, setMessage] = useState("");
  const newsletter = useSubscribeStoreNewsletter();
  const form = useForm<NewsletterValues>({
    resolver: zodResolver(newsletterSchema),
    defaultValues: { email: "", consent: false },
  });
  const submitNewsletter = form.handleSubmit((values) => {
    setMessage("");
    newsletter.mutate({ data: { email: values.email.trim() } }, {
      onSuccess: (result) => { setMessage(result.message); form.reset(); },
      onError: () => setMessage("تعذّر تسجيل اشتراككِ الآن. حاولي مرة أخرى."),
    });
  });
  return <div className="sx-store elixir" dir="rtl">
    <div className="sx-topline"><span>عناية يومية، مختارة بعناية</span><span>طلبات تجريبية · لا يوجد دفع إلكتروني</span></div>
    <header className="sx-header">
      <div className="sx-header-inner">
        <Brand />
        <nav className="sx-nav" aria-label="التنقل الرئيسي">
          <Link href="/" data-testid="link-home">الرئيسية</Link>
          <Link href="/products" data-testid="link-products" aria-current={location.startsWith("/products") ? "page" : undefined}>المجموعة</Link>
          <Link href="/account" data-testid="link-account">حسابي</Link>
        </nav>
        <label className="sx-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحثي عن عنايتكِ" aria-label="ابحثي عن منتج" data-testid="input-store-search" /></label>
        <div className="sx-header-actions">
          <Link href="/account" className="sx-account-link" aria-label="حسابي" data-testid="link-account-icon"><UserRound /><span>{user?.user_metadata?.full_name || user?.email || "حسابي"}</span></Link>
          <Link href="/products?favorites=1" className="sx-icon-link" aria-label={`المفضلة ${wishlist.length}`} data-testid="link-favorites"><Heart />{wishlist.length > 0 && <i>{wishlist.length}</i>}</Link>
          <Link href="/cart" className="sx-icon-link" aria-label={`السلة ${cartCount}`} data-testid="link-cart"><ShoppingBag />{cartCount > 0 && <i>{cartCount}</i>}</Link>
        </div>
      </div>
    </header>
    <main className="sx-main">
      {wishlistError && <p className="sx-inline-alert" role="alert" data-testid="status-wishlist-error">{wishlistError}</p>}
      {children}
    </main>
    <footer className="sx-footer">
      <div className="sx-footer-inner">
        <div><Brand /><p>نقاء يتجدّد. عناية هادئة، صادقة، ومصممة لترافق طقسكِ اليومي.</p></div>
        <div className="sx-footer-links"><b>اكتشفي إكسير</b><Link href="/products" data-testid="footer-link-products">المنتجات</Link><Link href="/account" data-testid="footer-link-account">حسابي وطلباتي</Link><Link href="/guest-orders" data-testid="footer-link-guest-orders">طلبات الضيوف</Link><Link href="/cart" data-testid="footer-link-cart">سلة التسوق</Link></div>
        <div className="sx-newsletter"><b>رسائل على مهل</b><p>نصائح عناية وتأملات صغيرة من حين لآخر.</p><Form {...form}><form onSubmit={submitNewsletter}><div className="sx-newsletter-row"><FormField control={form.control} name="email" render={({field})=><FormItem className="sx-newsletter-email"><FormControl><Input type="email" autoComplete="email" placeholder="بريدكِ الإلكتروني" aria-label="بريدكِ الإلكتروني" data-testid="input-newsletter-email" {...field}/></FormControl><FormMessage/></FormItem>}/><button type="submit" disabled={newsletter.isPending} data-testid="button-newsletter-submit">{newsletter.isPending ? "جارٍ التسجيل" : "اشتركي"} <ArrowLeft size={15} /></button></div><FormField control={form.control} name="consent" render={({field})=><FormItem className="sx-newsletter-consent"><FormControl><input type="checkbox" name={field.name} ref={field.ref} checked={field.value} onBlur={field.onBlur} onChange={(event) => field.onChange(event.target.checked)} data-testid="input-newsletter-consent"/></FormControl><FormLabel>أوافق على حفظ بريدي لتسجيل الاشتراك. لن تُرسل رسائل حالياً.</FormLabel><FormMessage/></FormItem>}/></form></Form>{message && <small role="status" data-testid="status-newsletter">{message}</small>}</div>
      </div>
      <div className="sx-footer-bottom"><span>© إكسير · الكويت</span><span>العناية تبدأ بالاهتمام</span></div>
    </footer>
  </div>;
}

export function StoreShell({ children }: { children: ReactNode }) {
  return <AuthProvider><StoreProvider><ShellContent>{children}</ShellContent></StoreProvider></AuthProvider>;
}
