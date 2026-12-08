import type { BagLine } from "../shopping-bag";
import { supabase } from "./supabase";

export type OrderItem = {
  id: string;
  product_id: number;
  product_name_ar: string;
  image_path: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

export type DemoOrder = {
  id: string;
  status: "demo_submitted";
  currency: "KWD";
  subtotal: number;
  shipping_total: number;
  total: number;
  customer_name: string;
  customer_email: string;
  phone: string;
  delivery_address: string;
  notes: string | null;
  created_at: string;
  order_items: OrderItem[];
};

type RawOrder = Omit<DemoOrder, "subtotal" | "shipping_total" | "total" | "order_items"> & {
  subtotal: number | string;
  shipping_total: number | string;
  total: number | string;
  order_items: Array<Omit<OrderItem, "unit_price" | "line_total"> & {
    unit_price: number | string;
    line_total: number | string;
  }> | null;
};

function mapOrder(order: RawOrder): DemoOrder {
  return {
    ...order,
    subtotal: Number(order.subtotal),
    shipping_total: Number(order.shipping_total),
    total: Number(order.total),
    order_items: (order.order_items ?? []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      line_total: Number(item.line_total),
    })),
  };
}

export async function createDemoOrder(input: {
  customerName: string;
  phone: string;
  deliveryAddress: string;
  notes: string;
  lines: BagLine[];
}) {
  const { data, error } = await supabase.rpc("create_demo_order", {
    p_customer_name: input.customerName.trim(),
    p_phone: input.phone.trim(),
    p_delivery_address: input.deliveryAddress.trim(),
    p_notes: input.notes.trim() || null,
    p_items: input.lines.map(({ productId, quantity }) => ({
      product_id: productId,
      quantity,
    })),
  });
  if (error) throw new Error(error.message);
  if (typeof data !== "string") {
    throw new Error("لم يُرجع الخادم رقم الطلب المتوقع.");
  }
  return data;
}

const ORDER_COLUMNS =
  "id,status,currency,subtotal,shipping_total,total,customer_name,customer_email,phone,delivery_address,notes,created_at,order_items(id,product_id,product_name_ar,image_path,unit_price,quantity,line_total)";

export async function loadMyOrders(): Promise<DemoOrder[]> {
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as RawOrder[]).map(mapOrder);
}

export async function loadMyOrder(id: string): Promise<DemoOrder> {
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("لم نعثر على هذا الطلب في حسابك.");
  return mapOrder(data as unknown as RawOrder);
}
