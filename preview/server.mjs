import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import { categories, information, products, variants } from './catalog.mjs';
import { listingFor } from './listing.mjs';
import { getSession, saveSession, cartLineLimit } from './session.mjs';

const onVercel = process.env.VERCEL === '1';
const previewRoot = onVercel ? join(process.cwd(), 'preview') : dirname(fileURLToPath(import.meta.url));
const theme = join(previewRoot, '../theme');
const headerScripts = '<meta name="robots" content="noindex,nofollow"><script src="/assets/preview.js" defer></script>' +
  (onVercel ? '<script src="/assets/ambi-vercel-metrics.js" defer></script>' : '');
const liquid = new Liquid({ root: join(theme, 'snippets'), extname: '.liquid' });
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);
const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const money = (cents) => currency.format((cents || 0) / 100);
liquid.registerFilter('money_without_trailing_zeros', money);
liquid.registerFilter('money_without_currency', (cents) => ((cents || 0) / 100).toFixed(2));
liquid.registerFilter('asset_url', (name) => '/assets/' + name);
liquid.registerFilter('stylesheet_tag', (url) => '<link rel="stylesheet" href="' + escape(url) + '">');
liquid.registerFilter('image_url', (image, ...attributes) => {
  const width = attributes.find((attribute) => Array.isArray(attribute) && attribute[0] === 'width')?.[1];
  return (width >= 1100 && image?.gallerySrc) || image?.src || '';
});
liquid.registerFilter('image_tag', (url, ...attributes) => {
  const supported = new Set(['class', 'alt', 'loading', 'fetchpriority']);
  const params = Object.fromEntries(attributes.filter(([name]) => supported.has(name)));
  const html = Object.entries(params).map(([key, value]) => key + '="' + escape(value) + '"');
  return '<img src="' + escape(url) + '" width="640" height="640" ' + html.join(' ') + '>';
});

const routes = {
  root_url: '/', search_url: '/search', account_url: '/account',
  cart_url: '/cart', cart_add_url: '/cart/add',
};
const settingsFor = new Map();
const previewSettings = {
  'ambi-header': { announcement: 'Private preview · Sample catalog' },
  'ambi-home': {
    hero: { src: '/assets/ambi-hero.jpg' },
  },
};
const pinMarkup = await readFile(join(previewRoot, 'pin.liquid'), 'utf8');
const previewLayout = (await readFile(join(theme, 'layout/theme.liquid'), 'utf8'))
  .replace(/{% section 'ambi-header' %}/, '{{ preview_header }}')
  .replace(/{% section 'ambi-footer' %}/, '{{ preview_footer }}')
  .replace(/{% render 'meta-tags' %}/, '');

async function renderSection(name, scope) {
  const source = await readFile(join(theme, 'sections', name + '.liquid'), 'utf8');
  if (!settingsFor.has(name)) {
    const schema = source.match(/{% schema %}([\s\S]*?){% endschema %}/);
    const defaults = JSON.parse(schema[1]).settings.filter((setting) => 'default' in setting);
    settingsFor.set(name, Object.fromEntries(defaults.map((setting) => [setting.id, setting.default])));
  }
  let template = source.replace(/{% schema %}[\s\S]*?{% endschema %}/, '')
    .replace(/{% (?:end)?paginate\b[^%]*%}/g, '');
  if (name === 'ambi-product') template = template.replace('{% for block in section.blocks %}{% render block %}{% endfor %}', pinMarkup);
  if (name === 'ambi-cart') template = template.replace('<h1>Your bag</h1>', '<h1>Your bag</h1>{% if cart_notice != blank %}<p class="form-message" role="alert">{{ cart_notice | escape }}</p>{% endif %}');
  return liquid.parseAndRender(template, {
    ...scope,
    section: { settings: { ...settingsFor.get(name), ...previewSettings[name] }, blocks: [] },
  });
}

async function page(res, url, session, { section, body, title, pageType, data, status = 200 }) {
  const scope = {
    canonical_url: url.origin + url.pathname,
    page_title: title,
    page_description: 'Shop ambi bedding and women’s kurtis for home and wardrobe.',
    request: { locale: { iso_code: 'en-IN' }, page_type: pageType },
    shop: { name: 'ambi', customer_accounts_enabled: true },
    cart: cartSummary(session),
    routes,
    collections: categories,
    content_for_header: headerScripts,
    ...data,
  };
  const [header, content, footer] = await Promise.all([
    renderSection('ambi-header', scope),
    section ? renderSection(section, scope) : liquid.parseAndRender(body, scope),
    renderSection('ambi-footer', scope),
  ]);
  const html = await liquid.parseAndRender(previewLayout, {
    ...scope, preview_header: header, preview_footer: footer, content_for_layout: content,
  });
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function cartSummary(session) {
  const items = [...session.cart].map(([id, quantity], index) => {
    const { variant, product } = variants.get(id);
    return {
      quantity, variant, product, image: variant.featured_image,
      url: product.url + '?variant=' + id,
      url_to_remove: '/cart/change?line=' + (index + 1) + '&quantity=0',
      final_line_price: variant.price * quantity,
    };
  });
  const price = items.reduce((total, line) => total + line.final_line_price, 0);
  return {
    'empty?': items.length === 0,
    items,
    item_count: items.reduce((total, line) => total + line.quantity, 0),
    items_subtotal_price: price,
    total_price: price,
  };
}

const availablePins = new Set(['110001', '400001', '560001', '600001', '700001', '700091']);
const shippingPrice = 9900;
function deliveryFor(pin) {
  return { available: availablePins.has(pin), days: '3–6 business days' };
}

async function parseBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 4096) throw new Error('Invalid preview form.');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return req.headers['content-type']?.startsWith('application/json') ? JSON.parse(text) : new URLSearchParams(text);
}

function sendJSON(res, value, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function redirect(res, location) {
  res.writeHead(303, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

const types = { '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
async function sendAsset(res, path) {
  const name = path.slice('/assets/'.length);
  if (!/^(?:ambi[.-][a-z0-9.-]+|preview\.js)$/.test(name) || !Object.hasOwn(types, extname(name))) {
    res.writeHead(404).end();
    return;
  }
  if (name.includes('..')) { res.writeHead(404).end(); return; }
  const files = name === 'preview.js' ? [join(previewRoot, name)] : [join(previewRoot, 'assets', name), join(theme, 'assets', name)];
  for (const file of files) {
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[extname(name)], 'Cache-Control': 'no-cache' });
      res.end(data);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  res.writeHead(404).end();
}

const checkoutBody = await readFile(join(previewRoot, 'checkout.liquid'), 'utf8');
const accountBody = await readFile(join(previewRoot, 'account.liquid'), 'utf8');

async function handle(req, res) {
  const secure = Boolean(req.socket?.encrypted) || (onVercel && process.env.VERCEL_ENV !== 'development');
  const protocol = secure ? 'https' : 'http';
  const url = new URL(req.url, `${protocol}://${req.headers.host || '127.0.0.1'}`);
  if (onVercel && url.searchParams.has('__ambi_path')) {
    if (url.pathname === '/api/storefront') url.pathname = url.searchParams.get('__ambi_path') || url.pathname;
    url.searchParams.delete('__ambi_path');
  }
  const path = url.pathname.replace(/\/$/, '') || '/';
  if (req.method === 'GET' && !onVercel && path.startsWith('/assets/')) return sendAsset(res, path);
  if (['GET', 'HEAD'].includes(req.method) && path === '/healthz') {
    return sendJSON(res, { status: 'ok', storefront: 'ambi-preview', products: products.length });
  }
  if (req.method === 'GET' && path === '/preview/delivery') return sendJSON(res, deliveryFor(url.searchParams.get('pin')));

  const session = getSession(req);
  if (req.method === 'POST' && ['/cart/add', '/cart/add.js'].includes(path)) {
    const data = await parseBody(req);
    const id = String(data instanceof URLSearchParams ? data.get('id') : data?.items?.[0]?.id);
    const selected = variants.get(id)?.variant;
    const count = (session.cart.get(id) || 0) + 1;
    if (!selected || selected.stock < count) return sendJSON(res, { description: 'That quantity is sold out.' }, 422);
    if (!session.cart.has(id) && session.cart.size >= cartLineLimit) {
      return sendJSON(res, { description: 'This sample bag has reached its item limit.' }, 422);
    }
    session.cart.set(id, count);
    saveSession(res, session, secure);
    if (path.endsWith('.js')) return sendJSON(res, { items: [{ id, quantity: count }] });
    return redirect(res, '/cart');
  }
  if (req.method === 'POST' && path === '/cart') {
    const data = await parseBody(req);
    const quantities = data.getAll('updates[]');
    let clipped = false;
    for (const [index, id] of [...session.cart.keys()].entries()) {
      if (!/^\d+$/.test(quantities[index] ?? '')) continue;
      const requested = Number(quantities[index]);
      const quantity = Math.min(variants.get(id).variant.stock, requested);
      if (requested !== quantity) clipped = true;
      if (quantity === 0) session.cart.delete(id);
      else session.cart.set(id, quantity);
    }
    saveSession(res, session, secure);
    if (clipped) return redirect(res, '/cart?stock=1');
    return redirect(res, data.has('checkout') && session.cart.size ? '/checkout' : '/cart');
  }
  if (req.method === 'POST' && path === '/checkout') {
    const data = await parseBody(req);
    const pin = data.get('pin');
    if (!session.cart.size) return redirect(res, '/cart');
    if (!availablePins.has(pin)) return redirect(res, '/checkout');
    if (data.get('outcome') !== 'paid') return redirect(res, '/checkout?pin=' + pin + '&failed=1');
    const order = { id: 'TEST-' + randomUUID().slice(0, 8).toUpperCase(), total: cartSummary(session).total_price + shippingPrice };
    session.orders.unshift(order);
    session.cart.clear();
    saveSession(res, session, secure);
    return redirect(res, '/account?order=' + order.id);
  }
  if (req.method !== 'GET') return sendJSON(res, { description: 'Method not supported in this preview.' }, 405);
  if (path === '/cart/change') {
    const id = [...session.cart.keys()][Number(url.searchParams.get('line')) - 1];
    if (id && url.searchParams.get('quantity') === '0') {
      session.cart.delete(id);
      saveSession(res, session, secure);
    }
    return redirect(res, '/cart');
  }
  if (path === '/') return page(res, url, session, { section: 'ambi-home', title: 'ambi | The Art of Feeling at Home', pageType: 'index' });
  if (path === '/cart') {
    const cart_notice = url.searchParams.has('stock') ? 'One or more quantities were adjusted to match available stock.' : '';
    return page(res, url, session, { section: 'ambi-cart', title: 'Your bag', pageType: 'cart', data: { cart_notice } });
  }
  if (path === '/checkout') {
    if (!session.cart.size) return redirect(res, '/cart');
    const pin = url.searchParams.get('pin') || '';
    return page(res, url, session, {
      body: checkoutBody, title: 'Preview checkout',
      data: { pin, available: deliveryFor(pin).available, failed: url.searchParams.has('failed'), shippingPrice, total: cartSummary(session).total_price + shippingPrice },
    });
  }
  if (path === '/account') {
    const placed = session.orders.find((entry) => entry.id === url.searchParams.get('order'));
    return page(res, url, session, { body: accountBody, title: 'Order history', data: { placed, orders: session.orders } });
  }
  if (path === '/search') {
    const terms = (url.searchParams.get('q') || '').trim().slice(0, 100);
    const tokens = terms.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = products.filter((item) => {
      const details = [item.title, item.material, item.colour, item.type, ...item.sizes, item.description].join(' ').toLowerCase();
      return tokens.every((token) => details.includes(token));
    });
    const listing = listingFor(matches, url);
    const search = { ...listing, terms, performed: Boolean(terms), results: listing.items, results_count: listing.count };
    return page(res, url, session, {
      section: 'ambi-catalog', title: 'Search ambi', pageType: 'search', data: { search, paginate: listing.paginate },
    });
  }
  const [ , resource, slug ] = path.split('/');
  if (resource === 'collections' && Object.hasOwn(categories, slug)) {
    const current = categories[slug];
    const listing = listingFor(current.products, url);
    const collection = { ...current, ...listing, products: listing.items, products_count: listing.count };
    return page(res, url, session, {
      section: 'ambi-catalog', title: current.title, pageType: 'collection', data: { collection, paginate: listing.paginate },
    });
  }
  const record = resource === 'products' && products.find((item) => item.handle === slug);
  if (record) {
    const selected = record.variants.find((variant) => String(variant.id) === url.searchParams.get('variant'));
    const product = { ...record, selected_or_first_available_variant: selected || record.variants.find((variant) => variant.available) || record.variants[0] };
    return page(res, url, session, { section: 'ambi-product', title: product.title, pageType: 'product', data: { product } });
  }
  if (resource === 'pages' && Object.hasOwn(information, slug)) {
    const [title, content] = information[slug];
    return page(res, url, session, { section: 'ambi-page', title, pageType: 'page', data: { page: { title, content, handle: slug } } });
  }
  return page(res, url, session, { section: 'ambi-not-found', title: 'Page not found', status: 404 });
}

export async function handleStorefront(req, res) {
  try {
    await handle(req, res);
  } catch (error) {
    if (onVercel) console.error('Ambi storefront request failed', { method: req.method, error: error.code || error.name });
    else console.error(error);
    if (!res.headersSent) sendJSON(res, { description: 'The private preview could not load this page.' }, 500);
    else res.end();
  }
}
