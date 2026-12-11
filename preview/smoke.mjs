import assert from 'node:assert/strict';
import { access, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, devices } from 'playwright-core';
import { categories, products, variants } from './catalog.mjs';
import { extraSampleRecords } from './sample-catalog.mjs';

const origin = process.env.AMBI_PREVIEW_URL || 'http://127.0.0.1:4173';
const screenshots = process.env.AMBI_SCREENSHOT_DIR;
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const executablePath = process.env.AMBI_CHROMIUM || (await access(edge).then(() => edge, () => undefined));
const browser = await chromium.launch({ executablePath });
const errors = [];
const leafCollections = ['bedsheets', 'pillow-covers', 'comforters', 'dohars', 'womens-kurtis'];
const productPhotos = new Map(products.map((product) => [product.url, product.featured_image.src]));

function track(page) {
  page.setDefaultTimeout(9000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().startsWith(origin) && (response.status() >= 500 || (
      response.url().startsWith(origin + '/assets/') && response.status() >= 400
    ))) errors.push(response.url() + ' ' + response.status());
  });
  return page;
}

async function shot(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(screenshots, name), animations: 'disabled' });
}

async function checkListingPhotos(page) {
  const cards = await page.locator('.card-link').evaluateAll((links) => links.map((link) => ({
    path: new URL(link.href).pathname,
    src: link.querySelector('img').getAttribute('src'),
  })));
  assert.ok(cards.length > 1);
  for (const { path, src } of cards) assert.equal(src, productPhotos.get(path), path);
}

function readFilterLayout(page) {
  return page.evaluate(() => ['.filter-bar', '.filter-actions', '.result-count'].map((selector) => {
    const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
    return [x + window.scrollX, y + window.scrollY, width, height];
  }));
}

async function checkProductCardStyle(cards) {
  const styles = await cards.evaluateAll((items) => items.map((card) => ({
    background: getComputedStyle(card).backgroundColor,
    radius: getComputedStyle(card).borderTopLeftRadius,
    imageRadius: getComputedStyle(card.querySelector('.card-image')).borderTopLeftRadius,
  })));
  assert.ok(styles.length > 0);
  for (const style of styles) {
    assert.deepEqual(style, { background: 'rgb(247, 236, 223)', radius: '16px', imageRadius: '16px' });
  }
}

async function checkHomepageDepartments(page, { mobile = false } = {}) {
  const departments = page.locator('.lifestyle-grid .department-tile');
  assert.deepEqual(await departments.locator('h2').allTextContents(), ['Home', 'Women’s Kurtis']);
  await page.waitForFunction(() => {
    const photos = [...document.querySelectorAll('.department-photo img')];
    return photos.length === 2 && photos.every((photo) => photo.complete && photo.naturalWidth > 0);
  });
  const [home, kurtis] = await departments.evaluateAll((tiles) => tiles.map((tile) => {
    const { x, y, width, height, bottom } = tile.getBoundingClientRect();
    const photo = tile.querySelector('.department-photo').getBoundingClientRect();
    const labelOverlaysPhoto = [...tile.querySelectorAll('.department-label, .department-label svg')].every((element) => {
      const label = element.getBoundingClientRect();
      return label.left > photo.left && label.right < photo.right && label.top > photo.top && label.bottom < photo.bottom;
    });
    return { x, y, width, height, bottom, labelOverlaysPhoto };
  }));
  const banner = await page.locator('.lifestyle-heading').boundingBox();
  const { left, right, viewportWidth, corners } = await page.locator('.lifestyle-hero').evaluate((hero) => ({
    left: hero.getBoundingClientRect().left,
    right: hero.getBoundingClientRect().right,
    viewportWidth: document.documentElement.clientWidth,
    corners: [...hero.querySelectorAll('.lifestyle-heading, .department-photo')].map((panel) => getComputedStyle(panel).borderTopLeftRadius),
  }));
  assert.equal(left, 0);
  assert.ok(Math.abs(right - viewportWidth) <= 1);
  assert.deepEqual(corners, ['0px', '0px', '0px']);
  assert.ok(Math.abs(home.width - kurtis.width) <= 1 && Math.abs(home.height - kurtis.height) <= 1);
  assert.ok(home.labelOverlaysPhoto && kurtis.labelOverlaysPhoto, 'Department labels and arrows should sit inside the photos');
  if (mobile) {
    assert.ok(home.x < kurtis.x && home.y === kurtis.y);
    assert.ok(Math.abs(home.x + home.width - kurtis.x) < 1, 'Department tiles should meet side by side');
    assert.ok(Math.abs(banner.y + banner.height - home.y) <= 1);
  } else {
    assert.ok(Math.abs(banner.width - home.width) <= 1);
    assert.ok(home.y === banner.y && Math.abs(banner.x + banner.width - home.x) <= 1);
    assert.ok(home.x === kurtis.x && Math.abs(home.bottom - kurtis.y) < 1, 'Stacked department tiles should meet');
    assert.ok(Math.abs(banner.y + banner.height - kurtis.bottom) <= 1);
  }
  assert.ok(kurtis.bottom <= await page.evaluate(() => window.innerHeight));
}

try {
  assert.equal(new Set(products.map((product) => product.handle)).size, 500);
  assert.equal(variants.size, products.reduce((count, product) => count + product.variants.length, 0));
  assert.equal(new Set([...variants.values()].map(({ variant }) => variant.sku)).size, variants.size);
  const colourwayPhotos = new Set();
  for (const { category, colour, handle } of extraSampleRecords) {
    const expected = `/assets/ambi-${category}-${colour.toLowerCase()}.jpg`;
    assert.equal(productPhotos.get('/products/' + handle), expected, handle);
    colourwayPhotos.add(expected);
  }
  assert.equal(colourwayPhotos.size, 50);
  await Promise.all([...colourwayPhotos].map((path) => access(new URL('.' + path, import.meta.url))));
  assert.equal(productPhotos.get('/products/anaar-quilted-comforter'), '/assets/ambi-comforters-wine.jpg');
  assert.equal(productPhotos.get('/products/kesari-floral-dohar'), '/assets/ambi-dohars-marigold.jpg');
  for (const handle of leafCollections) {
    const collection = categories[handle].products;
    assert.equal(collection.length, 100);
    assert.equal(new Set(collection.map((product) => product.colour)).size, 10);
    assert.ok(new Set(collection.map((product) => product.price_min)).size >= 50);
    assert.ok(collection.some((product) => !product.available));
  }
  const page = track(await browser.newPage({ viewport: { width: 1440, height: 1050 } }));
  const response = await page.goto(origin);
  assert.equal(response.status(), 200, await response.text());
  assert.match(await page.locator('h1').innerText(), /The Art of\s+Feeling at Home/);
  await checkHomepageDepartments(page);
  const homeFooter = await page.locator('.site-footer').evaluate((footer) => {
    const { top, bottom } = footer.getBoundingClientRect();
    return { top, bottom, viewportHeight: window.innerHeight, pageHeight: document.documentElement.scrollHeight };
  });
  assert.ok(homeFooter.top >= homeFooter.viewportHeight);
  assert.ok(Math.abs(homeFooter.bottom - homeFooter.pageHeight) <= 1);
  const featuredProducts = [categories.home, categories['womens-kurtis']].flatMap((collection) => (
    collection.products.filter((product) => product.available).slice(0, 3)
  ));
  assert.deepEqual(await page.locator('.featured-grid .card-title').allTextContents(), featuredProducts.map((product) => product.title));
  await checkProductCardStyle(page.locator('.home-product-strip .product-card'));
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(253, 245, 234)');
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => [...document.fonts].some((font) => font.family.includes('Cormorant Garamond') && font.status === 'loaded')), true);
  await shot(page, 'ambi-home.png');
  await page.setViewportSize({ width: 1366, height: 768 });
  await checkHomepageDepartments(page);
  await page.setViewportSize({ width: 1440, height: 1050 });

  await page.getByRole('region', { name: 'Featured collection' }).evaluate((section) => section.scrollIntoView({ block: 'start' }));
  await page.waitForFunction(() => {
    const photos = [...document.querySelectorAll('.featured-grid .card-image img')];
    return photos.length === 6 && photos.every((image) => image.complete && image.naturalWidth > 0);
  });
  await shot(page, 'ambi-featured.png');

  const storySection = page.getByRole('region', { name: 'Dress your home. Dress for the day.' });
  const categorySection = page.getByRole('region', { name: 'Shop by category' });
  assert.equal(await page.evaluate(() => {
    const story = document.querySelector('.home-story');
    const categories = document.querySelector('.home-categories');
    return Boolean(story.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING);
  }), true);
  const categoryLinks = categorySection.locator('.category-row-heading a');
  assert.deepEqual(await categoryLinks.evaluateAll((links) => links.map((link) => new URL(link.href).pathname)),
    leafCollections.map((handle) => '/collections/' + handle));
  for (const handle of leafCollections) {
    const row = categorySection.getByRole('region', { name: categories[handle].title, exact: true });
    const topProducts = categories[handle].products.filter((product) => product.available).slice(0, 6);
    assert.deepEqual(await row.locator('.card-link').evaluateAll((links) => links.map((link) => new URL(link.href).pathname)),
      topProducts.map((product) => product.url));
  }
  await storySection.evaluate((section) => section.scrollIntoView({ block: 'start' }));
  await shot(page, 'ambi-story-and-categories.png');
  await categorySection.evaluate((section) => section.scrollIntoView({ block: 'start' }));
  await page.waitForFunction(() => {
    const photos = [...document.querySelectorAll('.category-row .card-image img')].slice(0, 6);
    return photos.length === 6 && photos.every((image) => image.complete && image.naturalWidth > 0);
  });
  await shot(page, 'ambi-category-rows.png');
  await categorySection.getByRole('link', { name: 'Shop Dohars', exact: true }).click();
  await page.waitForURL('**/collections/dohars');
  assert.equal(await page.locator('.result-count').innerText(), '100 products');
  await page.goBack();
  await page.getByRole('link', { name: 'Our story' }).first().click();
  await page.waitForURL('**/pages/our-story');
  for (const viewport of [{ width: 1440, height: 1200 }, { width: 390, height: 1400 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready);
    const footerBottom = await page.locator('.site-footer').evaluate((footer) => footer.getBoundingClientRect().bottom);
    assert.ok(Math.abs(footerBottom - viewport.height) <= 1, `Our Story footer at ${viewport.width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goBack();

  await page.locator('.lifestyle-grid').getByRole('link', { name: 'Home', exact: true }).click();
  await page.waitForURL('**/collections/home');
  assert.equal(await page.locator('.result-count').innerText(), '400 products');
  assert.equal(await page.locator('.product-card').count(), 24);
  assert.equal(await page.getByRole('heading', { name: 'Gulab Cotton Kurti' }).count(), 0);
  await page.goBack();

  await page.locator('summary[aria-label="Search"]').click();
  await page.getByRole('searchbox', { name: 'Search ambi' }).fill('dohar');
  await page.getByRole('searchbox', { name: 'Search ambi' }).press('Enter');
  await page.getByRole('heading', { name: 'Kesari Floral Dohar' }).waitFor();
  assert.equal(await page.locator('.result-count').innerText(), '100 products');
  await checkProductCardStyle(page.locator('.product-card'));
  const desktopFilter = page.getByRole('button', { name: /^Filters/ });
  const desktopFiltersPanel = page.locator('.filter-menus');
  assert.equal(await desktopFilter.getAttribute('aria-expanded'), 'false');
  assert.equal(await desktopFiltersPanel.isVisible(), false);
  await desktopFilter.click();
  const openFilter = page.locator('.filter-toggle[open] > summary');
  await page.locator('.filter-toggle > summary').filter({ hasText: 'Colour' }).click();
  await page.locator('.filter-toggle > summary').filter({ hasText: 'Price' }).press('Enter');
  assert.deepEqual(await openFilter.allTextContents(), ['Price']);
  await page.getByRole('link', { name: 'Page 5', exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get('q'), 'dohar');
  assert.equal(await page.locator('.product-card').count(), 4);
  await page.goto(origin + '/search?type=product&q=none-available');
  await page.getByRole('heading', { name: 'No products found' }).waitFor();
  await page.getByRole('link', { name: 'Browse all products', exact: true }).click();
  assert.equal(await page.locator('.result-count').innerText(), '500 products');

  const toolbarLayout = await readFilterLayout(page);
  await desktopFilter.click();
  await page.locator('summary').filter({ hasText: 'Colour' }).click();
  assert.deepEqual(await readFilterLayout(page), toolbarLayout);
  await page.locator('summary').filter({ hasText: 'Price' }).click();
  assert.deepEqual(await readFilterLayout(page), toolbarLayout);
  await shot(page, 'ambi-filter-design.png');
  await page.locator('.result-count').click();
  assert.equal(await desktopFiltersPanel.isVisible(), false);
  await desktopFilter.click();
  await page.locator('summary').filter({ hasText: 'Colour' }).click();
  await page.getByRole('checkbox', { name: /^Teal \(/ }).check();
  await page.getByRole('checkbox', { name: /^Wine \(/ }).check();
  await page.getByLabel('Sort by').selectOption('price-ascending');
  await page.getByRole('button', { name: 'Apply' }).click();
  const pageOne = await page.locator('.product-card h3').allTextContents();
  await page.getByRole('link', { name: 'Next page' }).click();
  const savedFilters = new URL(page.url()).searchParams;
  assert.deepEqual(savedFilters.getAll('filter.p.m.ambi.colour'), ['Teal', 'Wine']);
  assert.equal(savedFilters.get('sort_by'), 'price-ascending');
  assert.equal(savedFilters.get('page'), '2');
  const pageTwo = await page.locator('.product-card h3').allTextContents();
  assert.ok(pageTwo.length > 0 && pageTwo.every((title) => !pageOne.includes(title)));
  await checkListingPhotos(page);
  await desktopFilter.click();
  assert.deepEqual(await openFilter.allTextContents(), ['Colour (2)']);
  await shot(page, 'ambi-colour-filter.png');

  await page.locator('summary').filter({ hasText: 'Category' }).click();
  await page.getByRole('checkbox', { name: /^Comforters \(/ }).check();
  await page.locator('summary').filter({ hasText: 'Fabric' }).click();
  assert.deepEqual(await openFilter.allTextContents(), ['Fabric']);
  await page.getByRole('checkbox', { name: /^Cotton shell \(/ }).check();
  await page.locator('summary').filter({ hasText: 'Size' }).click();
  await page.getByRole('checkbox', { name: /^Double \(/ }).check();
  await page.locator('summary').filter({ hasText: 'Availability' }).click();
  await page.getByRole('checkbox', { name: /^In stock \(/ }).check();
  await page.locator('summary').filter({ hasText: 'Price' }).click();
  await page.getByLabel('Min price').fill('1500');
  await page.getByLabel('Max price').fill('5000');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('heading', { name: 'Anaar Quilted Comforter' }).waitFor();
  await page.getByRole('button', { name: 'Filters 6' }).waitFor();
  assert.equal(await desktopFiltersPanel.isVisible(), false);
  assert.deepEqual(await openFilter.allTextContents(), ['Category (1)']);
  assert.equal(await page.locator('.filter-toggle--selected').count(), 6);
  assert.equal(new URL(page.url()).searchParams.has('page'), false);
  const labels = await page.locator('.card-info p').allTextContents();
  assert.ok(labels.length > 1 && labels.every((label) => /Cotton shell · (Teal|Wine)/.test(label)));
  const visiblePrices = (await page.locator('.card-price').allTextContents()).map((label) => Number(label.replace(/[^\d.]/g, '')));
  assert.ok(visiblePrices.every((price, index) => price >= 1500 && price <= 5000 && (!index || price >= visiblePrices[index - 1])));
  assert.equal(await page.locator('.stock-badge').count(), 0);
  await checkListingPhotos(page);
  await shot(page, 'ambi-catalog-filters.png');

  const tealExample = page.locator('.card-link').filter({ hasText: 'Aangan Stripe Comforter' });
  await tealExample.click();
  assert.equal(await page.locator('.product-main-image').getAttribute('src'), '/assets/ambi-comforters-teal.jpg');

  await page.goto(origin + '/collections/dohars?filter.v.availability=0');
  assert.ok(await page.locator('.product-card').count() > 0);
  assert.equal(await page.locator('.product-card').count(), await page.locator('.stock-badge').count());
  await page.goto(origin + '/collections/all?filter.v.price.lte=0');
  await page.getByRole('heading', { name: 'No products found' }).waitFor();

  for (const handle of leafCollections) {
    await page.goto(origin + '/collections/' + handle);
    assert.equal(await page.locator('.result-count').innerText(), '100 products');
    assert.equal(await page.locator('.product-card').count(), 24);
    await checkProductCardStyle(page.locator('.product-card'));
  }
  const desktopColumns = await page.locator('.product-grid').evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
  assert.equal(desktopColumns, 4);
  if (screenshots) {
    await page.goto(origin + '/collections/bedsheets');
    await shot(page, 'ambi-desktop-catalog.png');
  }

  await page.goto(origin + '/products/gul-paisley-bedsheet');
  await page.getByRole('heading', { name: 'Gul Paisley Bedsheet', exact: true }).waitFor();
  await checkProductCardStyle(page.getByRole('region', { name: 'More from ambi' }).locator('.product-card'));
  await shot(page, 'ambi-product.png');
  await page.getByText('King', { exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Sold out' }).isDisabled(), true);
  await page.getByText('Floral', { exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Add to bag' }).isEnabled(), true);
  assert.equal(await page.locator('.product-main-image').getAttribute('src'), '/assets/ambi-hero.jpg');
  assert.match(await page.locator('dd[data-dimensions]').innerText(), /274/);
  await page.locator('#delivery-postcode').fill('560001');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await page.getByText('Sample delivery available', { exact: false }).waitFor();
  await page.locator('#delivery-postcode').fill('999999');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await page.getByText('outside the sample delivery area', { exact: false }).waitFor();

  await page.getByRole('button', { name: 'Add to bag' }).click();
  await page.waitForURL('**/cart');
  assert.match(await page.locator('.cart-line').innerText(), /King \/ Floral/);
  await page.getByLabel('Qty').fill('2');
  await page.getByRole('button', { name: 'Update bag' }).click();
  await page.getByText('₹3,798', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Checkout', exact: true }).click();
  await page.waitForURL('**/checkout');
  await page.getByLabel('Delivery PIN code').fill('999999');
  await page.getByRole('button', { name: 'Review total' }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Complete test order' }).count(), 0);
  await page.getByLabel('Delivery PIN code').fill('560001');
  await page.getByRole('button', { name: 'Review total' }).click();
  await page.getByText('₹3,897', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Simulate payment failure' }).click();
  await page.getByText('Sample payment failed', { exact: false }).waitFor();
  await page.getByLabel('Prepaid method').selectOption('Card');
  await page.getByRole('button', { name: 'Complete test order' }).click();
  await page.getByRole('heading', { name: 'Test order complete' }).waitFor();
  await page.goto(origin + '/cart');
  await page.getByRole('heading', { name: 'Your bag is empty' }).waitFor();
  await page.goto(origin + '/account');
  assert.equal(await page.getByText('Sample paid', { exact: false }).count(), 1);

  await page.goto(origin + '/search?type=product&q=kurti');
  await page.getByRole('link', { name: /Gulab Cotton Kurti/ }).click();
  await page.getByRole('heading', { name: 'Gulab Cotton Kurti' }).waitFor();
  await page.getByRole('link', { name: 'Size guide' }).click();
  await page.locator('#kurti-fit').waitFor();
  assert.equal(new URL(page.url()).hash, '#kurti-fit');
  await page.goBack();
  const sizeChoices = page.getByRole('group', { name: 'Size', exact: true });
  await sizeChoices.getByText('XL', { exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Sold out' }).isDisabled(), true);
  await sizeChoices.getByText('L', { exact: true }).click();
  assert.match(await page.locator('dd[data-dimensions]').innerText(), /Bust 104 cm/);
  const tones = page.locator('[data-skin-tone-picker]');
  assert.deepEqual(await tones.getByRole('radio').evaluateAll((options) => options.map((option) => option.getAttribute('aria-label'))),
    ['Very light', 'Fair', 'Light', 'Light medium', 'Medium', 'Golden tan', 'Caramel', 'Medium deep', 'Deep', 'Very deep']);
  const variantBeforeTone = new URL(page.url()).searchParams.get('variant');
  const originalKurti = page.locator('.product-main-image');
  const tonePreview = page.locator('.skin-tone-composite');
  await originalKurti.evaluate((image) => image.decode());
  assert.ok(await originalKurti.evaluate((image) => image.naturalWidth >= 1200));
  assert.equal(await page.locator('.gallery-thumbnails img').first().getAttribute('src'), '/assets/ambi-womens-kurtis.jpg');
  await tones.getByRole('radio', { name: 'Very deep', exact: true }).check();
  await tonePreview.waitFor({ state: 'visible' });
  assert.equal(await tonePreview.evaluate((canvas) => canvas.width), await originalKurti.evaluate((image) => image.naturalWidth));
  assert.equal(new URL(page.url()).searchParams.get('variant'), variantBeforeTone);
  await page.getByRole('button', { name: 'View product photo 2' }).click();
  await page.waitForFunction(() => {
    const photo = document.querySelector('.product-main-image');
    const preview = document.querySelector('.skin-tone-composite');
    return !preview.hidden && photo.currentSrc.endsWith('/ambi-womens-kurtis-detail-hires.jpg');
  });
  const detailPixels = await tonePreview.evaluate((preview) => {
    const original = document.createElement('canvas');
    original.width = preview.width;
    original.height = preview.height;
    const source = original.getContext('2d', { willReadFrequently: true });
    source.drawImage(document.querySelector('.product-main-image'), 0, 0, preview.width, preview.height);
    const composite = preview.getContext('2d');
    const sample = (context, x, y) => [...context.getImageData(x, y, 1, 1).data];
    return {
      protectedEdges: [[660, 55], [867, 165], [423, 51]].map(([x, y]) => [sample(source, x, y), sample(composite, x, y)]),
      nearbySkin: [sample(source, 658, 92)[0], sample(composite, 658, 92)[0]],
    };
  });
  for (const [original, preview] of detailPixels.protectedEdges) assert.deepEqual(preview, original);
  assert.ok(detailPixels.nearbySkin[1] < detailPixels.nearbySkin[0]);
  assert.equal(await tones.getByRole('radio', { name: 'Very deep', exact: true }).isChecked(), true);
  await tones.getByRole('radio', { name: 'Light medium', exact: true }).check();
  await tonePreview.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'View product photo 1' }).click();
  await shot(page, 'ambi-kurti.png');
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await page.waitForURL('**/cart');
  assert.match(await page.locator('.cart-line').innerText(), /Gulab Cotton Kurti\s+L/);
  await page.goto(origin + '/products/gul-paisley-bedsheet');
  assert.equal(await page.locator('[data-skin-tone-picker]').count(), 0);
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await page.waitForURL('**/cart');
  assert.equal(await page.locator('.cart-line').count(), 2);
  await page.getByText('₹3,198', { exact: true }).waitFor();

  const ivoryKurti = categories['womens-kurtis'].products.find((product) => product.metafields.ambi.colour.value === 'Ivory');
  await page.goto(origin + ivoryKurti.url);
  await page.getByRole('radio', { name: 'Very deep', exact: true }).check();
  await tonePreview.waitFor({ state: 'visible' });
  assert.equal(await originalKurti.getAttribute('src'), '/assets/ambi-womens-kurtis-ivory-hires.jpg');
  assert.ok(await tonePreview.evaluate(async (canvas) => {
    const picker = document.querySelector('[data-skin-tone-picker]');
    const maskUrl = JSON.parse(picker.dataset.masks)[picker.dataset.imageId];
    if (!maskUrl) return false;
    const mask = new Image();
    mask.src = maskUrl;
    await mask.decode();
    return canvas.width >= 1200 && mask.naturalWidth === canvas.width && mask.naturalHeight === canvas.height;
  }));

  for (const device of ['iPhone 13', 'Pixel 7']) {
    const mobile = track(await browser.newPage(devices[device]));
    await mobile.goto(origin);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await checkHomepageDepartments(mobile, { mobile: true });
    await checkProductCardStyle(mobile.locator('.home-product-strip .product-card'));
    if (device === 'iPhone 13') await shot(mobile, 'ambi-mobile.png');
    const mobileCategories = mobile.getByRole('region', { name: 'Shop by category' });
    assert.equal(await mobileCategories.locator('.category-row').count(), 5);
    const firstStrip = mobileCategories.locator('.home-product-strip').first();
    assert.equal(await firstStrip.getByRole('listitem').count(), 6);
    assert.ok(await firstStrip.evaluate((element) => element.scrollWidth > element.clientWidth));
    await mobile.getByRole('heading', { name: 'Dress your home. Dress for the day.' }).waitFor();
    await mobile.locator('.lifestyle-grid').getByRole('link', { name: 'Women’s Kurtis', exact: true }).click();
    await mobile.waitForURL('**/collections/womens-kurtis');
    await mobile.goBack();
    await mobile.locator('summary[aria-label="Menu"]').click();
    await mobile.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Women’s Kurtis' }).click();
    await mobile.getByRole('heading', { name: 'Women’s Kurtis', exact: true }).waitFor();
    const mobileFilter = mobile.getByRole('button', { name: /^Filters/ });
    const facets = mobile.locator('.filter-menus');
    assert.equal(await mobileFilter.getAttribute('aria-expanded'), 'false');
    assert.equal(await facets.isVisible(), false);
    const mobileToolbar = await readFilterLayout(mobile);
    await mobileFilter.click();
    await facets.waitFor({ state: 'visible' });
    await mobile.locator('.filter-toggle > summary').filter({ hasText: 'Colour' }).click();
    const mobilePrice = mobile.locator('.filter-toggle > summary').filter({ hasText: 'Price' });
    await mobilePrice.click();
    assert.deepEqual(await mobile.locator('.filter-toggle[open] > summary').allTextContents(), ['Price']);
    assert.deepEqual((await readFilterLayout(mobile))[1], mobileToolbar[1]);
    const menuFits = await mobile.locator('.filter-toggle[open] .filter-options').evaluate((menu) => {
      const { left, right, top } = menu.getBoundingClientRect();
      const actions = document.querySelector('.filter-actions').getBoundingClientRect();
      return left >= 0 && right <= window.innerWidth && top >= actions.bottom;
    });
    assert.ok(menuFits);
    await mobile.getByLabel('Min price').press('Escape');
    assert.equal(await mobileFilter.getAttribute('aria-expanded'), 'false');
    assert.equal(await mobileFilter.evaluate((control) => control === document.activeElement), true);
    await mobileFilter.click();
    await mobile.locator('.filter-toggle > summary').filter({ hasText: 'Colour' }).click();
    await mobile.getByRole('checkbox', { name: /^Teal \(/ }).check();
    await mobile.getByLabel('Sort by').selectOption('price-ascending');
    await mobile.getByRole('button', { name: 'Apply', exact: true }).click();
    await mobile.getByRole('button', { name: 'Filters 1' }).waitFor();
    assert.equal(await facets.isVisible(), false);
    const mobileQuery = new URL(mobile.url()).searchParams;
    assert.equal(mobileQuery.get('filter.p.m.ambi.colour'), 'Teal');
    assert.equal(mobileQuery.get('sort_by'), 'price-ascending');
    await mobile.getByRole('link', { name: 'Clear filters' }).click();
    assert.equal(await mobile.locator('.result-count').innerText(), '100 products');
    await mobile.getByRole('link', { name: /Gulab Cotton Kurti/ }).click();
    await mobile.getByRole('button', { name: 'Add to bag' }).click();
    await mobile.waitForURL('**/cart');
    await mobile.getByRole('link', { name: 'Remove Gulab Cotton Kurti' }).click();
    await mobile.getByRole('heading', { name: 'Your bag is empty' }).waitFor();
    if (device === 'iPhone 13' && screenshots) {
      await mobile.goto(origin + '/collections/bedsheets');
      await shot(mobile, 'ambi-mobile-catalog.png');
      await mobileFilter.click();
      await mobilePrice.click();
      await shot(mobile, 'ambi-mobile-filter-design.png');
    }
    await mobile.close();
  }

  assert.deepEqual(errors, []);
  console.log('Passed: 500 products, 50 colourway photos, combined filters, pagination, variants, checkout, and two mobile viewports.');
} finally {
  await browser.close();
}
