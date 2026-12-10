import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { BAG_STORAGE_KEY, MAX_BAG_QUANTITY, changeBagQuantity, parseBag, type BagLine } from "../shopping-bag";
import { useAuth } from "./auth-context";
import {
  addFavorite,
  loadFavoriteIds,
  parseFavoriteIds,
  removeFavorite,
  visibleFavoriteIds,
} from "./favorites";
import { supabase } from "./supabase";

const WISHLIST_STORAGE_KEY = "elixir-wishlist-v1";
const STORE_CURRENCY = "KWD" as const;

export type StoreProduct = {
  id: number;
  name: string;
  type: string;
  category: string;
  description: string;
  price: number;
  image: string;
  ingredients: string;
  use: string;
  skin: string[];
  concern: string[];
  currency: "KWD";
  available: boolean;
};

type ProductRow = {
  id: number;
  name_ar: string;
  product_type: string;
  category: string;
  description_ar: string;
  price: number | string;
  currency: string;
  image_path: string;
  ingredients_ar: string;
  usage_instructions_ar: string;
  skin_types: string[] | null;
  concerns: string[] | null;
  available: boolean;
};

type CartState = {
  lines: BagLine[];
  cartCount: number;
  wishlist: number[];
  wishlistLoading: boolean;
  wishlistError: string;
  search: string;
  storageError: string;
  setSearch: (value: string) => void;
  addToBag: (productId: number) => boolean;
  changeQuantity: (productId: number, delta: number) => void;
  removeFromBag: (productId: number) => void;
  clearBag: () => void;
  toggleWishlist: (productId: number) => Promise<boolean>;
};

const CartContext = createContext<CartState | null>(null);

function readLocal<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function readWishlist(): number[] {
  return parseFavoriteIds(readLocal<unknown>(WISHLIST_STORAGE_KEY, []));
}

async function fetchProducts(): Promise<StoreProduct[]> {
  const { data, error } = await supabase
    .from("products")
    .select(
      "id,name_ar,product_type,category,description_ar,price,currency,image_path,ingredients_ar,usage_instructions_ar,skin_types,concerns,available",
    )
    .order("id", { ascending: true });

  if (error) throw new Error(`تعذّر تحميل المنتجات من Supabase: ${error.message}`);
  return ((data ?? []) as ProductRow[]).map((row) => {
    if (row.currency !== STORE_CURRENCY) {
      throw new Error(`المنتج ${row.id} لا يستخدم عملة KWD.`);
    }
    return {
      id: row.id,
      name: row.name_ar,
      type: row.product_type,
      category: row.category,
      description: row.description_ar,
      price: Number(row.price),
      image: row.image_path,
      ingredients: row.ingredients_ar,
      use: row.usage_instructions_ar,
      skin: row.skin_types ?? [],
      concern: row.concerns ?? [],
      currency: STORE_CURRENCY,
      available: row.available,
    };
  });
}

export function useStoreProducts() {
  return useQuery({
    queryKey: ["supabase", "products"],
    queryFn: fetchProducts,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [lines, setLines] = useState<BagLine[]>(() =>
    parseBag(readLocal<unknown>(BAG_STORAGE_KEY, [])),
  );
  const [guestWishlist, setGuestWishlist] = useState<number[]>(readWishlist);
  const [accountWishlist, setAccountWishlist] = useState<{
    userId: string;
    ids: number[];
  } | null>(null);
  const [wishlistLoading, setWishlistLoading] = useState(true);
  const [wishlistError, setWishlistError] = useState("");
  const [search, setSearch] = useState("");
  const [storageError, setStorageError] = useState("");
  const wishlistLocks = useRef(new Set<string>());
  const wishlist = visibleFavoriteIds(authLoading, userId, accountWishlist, guestWishlist);

  useEffect(() => {
    try {
      localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(lines));
      setStorageError("");
    } catch {
      setStorageError("تعذّر حفظ السلة على هذا الجهاز؛ قد لا تبقى بعد إغلاق الصفحة.");
    }
  }, [lines]);

  useEffect(() => {
    let active = true;
    if (authLoading) {
      setWishlistLoading(true);
      return () => { active = false; };
    }
    if (!userId) {
      setAccountWishlist(null);
      setWishlistLoading(false);
      setWishlistError("");
      return () => { active = false; };
    }

    setWishlistLoading(true);
    setWishlistError("");
    void loadFavoriteIds(supabase, userId)
      .then((ids) => {
        if (active) setAccountWishlist({ userId, ids });
      })
      .catch(() => {
        if (active) {
          setAccountWishlist(null);
          setWishlistError("تعذّر تحميل مفضلات حسابكِ من Supabase. أعيدي تحميل الصفحة للمحاولة.");
        }
      })
      .finally(() => {
        if (active) setWishlistLoading(false);
      });
    return () => { active = false; };
  }, [authLoading, userId]);

  useEffect(() => {
    if (authLoading || userId) return;
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(guestWishlist));
    } catch {
      // Keep guest shopping usable even when browser storage is unavailable.
    }
  }, [authLoading, guestWishlist, userId]);

  const addToBag = useCallback((productId: number) => {
    const current = lines.find((line) => line.productId === productId)?.quantity ?? 0;
    if (current >= MAX_BAG_QUANTITY) return false;
    setLines((old) => changeBagQuantity(old, productId, 1));
    return true;
  }, [lines]);

  const changeQuantity = useCallback((productId: number, delta: number) => {
    setLines((old) => changeBagQuantity(old, productId, delta));
  }, []);

  const removeFromBag = useCallback((productId: number) => {
    setLines((old) => old.filter((line) => line.productId !== productId));
  }, []);

  const clearBag = useCallback(() => setLines([]), []);

  const toggleWishlist = useCallback(async (productId: number): Promise<boolean> => {
    setWishlistError("");
    if (authLoading) {
      setWishlistError("جارٍ التحقق من حسابكِ. حاولي مرة أخرى بعد اكتمال التحميل.");
      return false;
    }

    if (!userId) {
      setGuestWishlist((old) =>
        old.includes(productId)
          ? old.filter((id) => id !== productId)
          : [...old, productId],
      );
      return true;
    }

    const current = accountWishlist;
    if (!current || current.userId !== userId) {
      setWishlistError(
        wishlistLoading
          ? "جارٍ تحميل مفضلات حسابكِ. حاولي مرة أخرى بعد اكتمال التحميل."
          : "تعذّر تحميل مفضلات حسابكِ. أعيدي تحميل الصفحة للمحاولة.",
      );
      return false;
    }

    const lock = `${userId}:${productId}`;
    if (wishlistLocks.current.has(lock)) return false;
    wishlistLocks.current.add(lock);
    const alreadySaved = current.ids.includes(productId);
    try {
      if (alreadySaved) {
        await removeFavorite(supabase, userId, productId);
      } else {
        await addFavorite(supabase, userId, productId);
      }
      setAccountWishlist((previous) => {
        if (!previous || previous.userId !== userId) return previous;
        return {
          userId,
          ids: alreadySaved
            ? previous.ids.filter((id) => id !== productId)
            : [...new Set([...previous.ids, productId])],
        };
      });
      return true;
    } catch {
      setWishlistError("تعذّر حفظ التغيير في المفضلة. تحققي من الاتصال وحاولي مرة أخرى.");
      return false;
    } finally {
      wishlistLocks.current.delete(lock);
    }
  }, [accountWishlist, authLoading, userId, wishlistLoading]);

  const value = useMemo(
    () => ({
      lines,
      cartCount: lines.reduce((total, line) => total + line.quantity, 0),
      wishlist,
      wishlistLoading,
      wishlistError,
      search,
      storageError,
      setSearch,
      addToBag,
      changeQuantity,
      removeFromBag,
      clearBag,
      toggleWishlist,
    }),
    [
      addToBag,
      changeQuantity,
      clearBag,
      lines,
      removeFromBag,
      search,
      storageError,
      toggleWishlist,
      wishlist,
      wishlistError,
      wishlistLoading,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useStoreCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useStoreCart must be used inside StoreProvider");
  return context;
}

export function productImageUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const base = import.meta.env.BASE_URL;
  const normalized = path.replace(/^\/+/, "").replace(/^images\//, "");
  return `${base}images/${encodeURIComponent(normalized)}`;
}

export function formatKwd(value: number) {
  return new Intl.NumberFormat("ar-KW", {
    style: "currency",
    currency: STORE_CURRENCY,
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(value);
}
