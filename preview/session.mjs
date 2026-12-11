import { variants } from './catalog.mjs';

const cookieName = 'ambi_preview_v1';
const orderLimit = 8;
const maxAge = 7 * 24 * 60 * 60;
export const cartLineLimit = 100;

export function getSession(req) {
  const prefix = cookieName + '=';
  const encoded = req.headers.cookie?.split(/;\s*/).find((entry) => entry.startsWith(prefix))?.slice(prefix.length);
  const session = { cart: new Map(), orders: [] };
  if (!encoded || encoded.length > 3800) return session;

  try {
    const stored = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    for (const line of Array.isArray(stored?.cart) ? stored.cart.slice(0, cartLineLimit) : []) {
      if (!Array.isArray(line)) continue;
      const [id, quantity] = line;
      const variant = variants.get(id)?.variant;
      if (variant && Number.isInteger(quantity) && quantity > 0 && quantity <= variant.stock) {
        session.cart.set(id, quantity);
      }
    }
    if (Array.isArray(stored?.orders)) {
      session.orders = stored.orders.slice(0, orderLimit).filter((order) =>
        typeof order?.id === 'string' && /^TEST-[A-F0-9]{8}$/.test(order.id) &&
        Number.isSafeInteger(order.total) && order.total >= 0);
    }
  } catch {
    return { cart: new Map(), orders: [] };
  }
  return session;
}

export function saveSession(res, session, secure) {
  const stored = { cart: [...session.cart], orders: session.orders.slice(0, orderLimit) };
  const value = Buffer.from(JSON.stringify(stored)).toString('base64url');
  const attributes = [`Max-Age=${maxAge}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (secure) attributes.push('Secure');
  res.setHeader('Set-Cookie', [`${cookieName}=${value}`, ...attributes].join('; '));
}
