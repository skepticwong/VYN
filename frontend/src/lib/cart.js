import { useEffect, useState } from 'react';

const KEY = 'vyn-cart';
const read = () => JSON.parse(localStorage.getItem(KEY) || '[]');

function write(items) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('vyn-cart'));
}

export function useCart() {
  const [items, setItems] = useState(read);
  useEffect(() => {
    const on = () => setItems(read());
    window.addEventListener('vyn-cart', on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener('vyn-cart', on); window.removeEventListener('storage', on); };
  }, []);
  return {
    items,
    count: items.reduce((n, i) => n + i.quantity, 0),
    total: items.reduce((n, i) => n + i.quantity * i.price, 0),
    add(product, size, quantity = 1) {
      const cur = read();
      const hit = cur.find((i) => i.product_id === product.id && i.size === size);
      if (hit) hit.quantity += quantity;
      else cur.push({ product_id: product.id, size, quantity, title: product.title, price: product.price, category: product.category });
      write(cur);
    },
    setQuantity(index, quantity) {
      const cur = read();
      if (quantity <= 0) cur.splice(index, 1); else cur[index].quantity = quantity;
      write(cur);
    },
    clear() { write([]); },
  };
}
