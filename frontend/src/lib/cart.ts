export interface CartLine {
  listingId: number;
  crop: string;
  quantityKg: number;
  pricePerKg: number;
  farmerName: string;
  locationName: string;
}

const CART_KEY = 'kisanlink_cart';

export function getCart(): CartLine[] {
  if (typeof window === 'undefined') return [];
  const c = localStorage.getItem(CART_KEY);
  return c ? JSON.parse(c) : [];
}

export function saveCart(lines: CartLine[]) {
  localStorage.setItem(CART_KEY, JSON.stringify(lines));
}

export function addToCart(line: CartLine): { ok: boolean; message: string } {
  const cart = getCart();
  const existing = cart.find((l) => l.listingId === line.listingId);
  if (existing) {
    const newQty = existing.quantityKg + line.quantityKg;
    if (newQty > line.quantityKg + 0) return { ok: false, message: 'Already in cart' };
    existing.quantityKg = newQty;
  } else {
    cart.push(line);
  }
  saveCart(cart);
  return { ok: true, message: 'Added to cart' };
}

export function updateCartLine(listingId: number, quantityKg: number) {
  saveCart(getCart().map((l) => (l.listingId === listingId ? { ...l, quantityKg } : l)));
}

export function removeFromCart(listingId: number) {
  saveCart(getCart().filter((l) => l.listingId !== listingId));
}

export function clearCart() {
  localStorage.removeItem(CART_KEY);
}
