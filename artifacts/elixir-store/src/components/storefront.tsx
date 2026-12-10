import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Heart, ShoppingBag } from "lucide-react";
import { formatKwd, productImageUrl, useStoreCart, useStoreProducts, type StoreProduct } from "../lib/store-context";
import { useLanguage } from "../lib/i18n-context";

export function useProductCatalog() {
  const { data = [], ...query } = useStoreProducts();
  return { products: data, ...query };
}

export function ProductCard({ product }: { product: StoreProduct }) {
  const { wishlist, toggleWishlist, addToBag } = useStoreCart();
  const { language, t } = useLanguage();
  const [notice, setNotice] = useState("");
  const favorite = wishlist.includes(product.id);
  const add = () => setNotice(addToBag(product.id) ? t("أُضيف إلى سلتكِ") : t("وصلتِ إلى الحد الأقصى لهذا المنتج"));
  return <article className="sx-product-card" data-testid={`card-product-${product.id}`}>
    <Link href={`/products/${product.id}`} className="sx-product-visual" data-testid={`link-product-image-${product.id}`}>
      <img src={productImageUrl(product.image)} alt={product.name} loading="lazy" data-testid={`img-product-${product.id}`} />
      <span className="sx-visual-index">0{product.id}</span>
    </Link>
    <div className="sx-product-info">
      <div className="sx-product-heading"><div><small>{t(product.type)} <span>·</span> {t(product.category)}</small><Link href={`/products/${product.id}`} className="sx-product-name" data-testid={`link-product-name-${product.id}`}>{product.name}</Link><small className="sx-stock-note">{product.available ? t("متوفر") : t("المخزون غير متاح · إضافة متاحة لطلب تجريبي")}</small></div>
        <button className={`sx-heart ${favorite ? "is-active" : ""}`} onClick={() => { void toggleWishlist(product.id); }} aria-label={favorite ? t("إزالة من المفضلة") : t("إضافة إلى المفضلة")} aria-pressed={favorite} data-testid={`button-favorite-${product.id}`}><Heart size={19} /></button></div>
      <p>{product.description}</p>
      <div className="sx-product-buy"><strong data-testid={`text-product-price-${product.id}`}>{formatKwd(product.price, language)}</strong><button onClick={add} className="sx-add-button" data-testid={`button-add-product-${product.id}`}>{t("أضيفي للسلة")} <ShoppingBag size={15} /></button></div>
      {notice && <span className="sx-add-feedback" role="status" data-testid={`status-add-product-${product.id}`}>{notice}</span>}
    </div>
  </article>;
}

export function CatalogGrid({ products }: { products: StoreProduct[] }) {
  const catalog = useMemo(() => products, [products]);
  return <div className="sx-product-list">{catalog.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}

export function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="sx-page-intro"><span className="sx-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>;
}
