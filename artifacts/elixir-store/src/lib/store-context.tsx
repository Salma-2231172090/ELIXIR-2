import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { BAG_STORAGE_KEY, MAX_BAG_QUANTITY, changeBagQuantity, parseBag, type BagLine } from "../shopping-bag";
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
  search: string;
  storageError: string;
  setSearch: (value: string) => void;
  addToBag: (productId: number) => boolean;
  changeQuantity: (productId: number, delta: number) => void;
  removeFromBag: (productId: number) => void;
  clearBag: () => void;
  toggleWishlist: (productId: number) => void;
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
  const saved = readLocal<unknown>(WISHLIST_STORAGE_KEY, []);
  if (!Array.isArray(saved)) return [];
  return [...new Set(saved.filter((id): id is number => typeof id === "number" && Number.isSafeInteger(id)))];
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
  const [lines, setLines] = useState<BagLine[]>(() =>
    parseBag(readLocal<unknown>(BAG_STORAGE_KEY, [])),
  );
  const [wishlist, setWishlist] = useState<number[]>(readWishlist);
  const [search, setSearch] = useState("");
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(lines));
      setStorageError("");
    } catch {
      setStorageError("تعذّر حفظ السلة على هذا الجهاز؛ قد لا تبقى بعد إغلاق الصفحة.");
    }
  }, [lines]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // Wishlist is a convenience; a storage failure should not break shopping.
    }
  }, [wishlist]);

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

  const toggleWishlist = useCallback((productId: number) => {
    setWishlist((old) =>
      old.includes(productId)
        ? old.filter((id) => id !== productId)
        : [...old, productId],
    );
  }, []);

  const value = useMemo(
    () => ({
      lines,
      cartCount: lines.reduce((total, line) => total + line.quantity, 0),
      wishlist,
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
