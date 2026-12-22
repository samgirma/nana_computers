import { useState, useEffect, useCallback } from "react";

export interface CartItem {
  id: string;
  title: string;
  price: number;
  currency: string;
  imageUrl: string;
  category: string;
  quantity: number;
}

const CART_STORAGE_KEY = "nano_cart_items";
const CART_EVENT = "nano-cart-updated";

function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CART_EVENT, { detail: items }));
  } catch {
    // ignore storage errors
  }
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(() => readCart());

  useEffect(() => {
    const sync = () => setItems(readCart());
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const addItem = useCallback(
    (product: {
      id: string;
      title: string;
      price: number;
      currency?: string;
      imageUrl?: string;
      category?: string;
    }) => {
      const current = readCart();
      const idx = current.findIndex((i) => i.id === product.id);
      let next: CartItem[];
      if (idx >= 0) {
        next = current.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1 } : item,
        );
      } else {
        next = [
          ...current,
          {
            id: product.id,
            title: product.title,
            price: product.price,
            currency: product.currency || "ETB",
            imageUrl: product.imageUrl || "",
            category: product.category || "Device",
            quantity: 1,
          },
        ];
      }
      writeCart(next);
      setItems(next);
    },
    [],
  );

  const removeItem = useCallback((id: string) => {
    const next = readCart().filter((i) => i.id !== id);
    writeCart(next);
    setItems(next);
  }, []);

  const updateQuantity = useCallback((id: string, delta: number) => {
    const next = readCart()
      .map((i) => (i.id === id ? { ...i, quantity: i.quantity + delta } : i))
      .filter((i) => i.quantity > 0);
    writeCart(next);
    setItems(next);
  }, []);

  const clearCart = useCallback(() => {
    writeCart([]);
    setItems([]);
  }, []);

  const isInCart = useCallback((id: string) => items.some((i) => i.id === id), [items]);
  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return {
    items,
    totalCount,
    totalPrice,
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    isInCart,
  };
}
