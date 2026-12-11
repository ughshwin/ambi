function setupDisclosure(details) {
  const summary = details.querySelector('summary');
  details.addEventListener('toggle', () => {
    if (!details.open) return;
    details.querySelector('input[type="search"]')?.focus();
    for (const other of document.querySelectorAll('.header-search[open], .mobile-menu[open]')) {
      if (other !== details) other.open = false;
    }
  });
  details.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      summary.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (details.open && !details.contains(event.target)) details.open = false;
  });
}

function setupCatalogFilters(bar) {
  const trigger = bar.querySelector('.filter-trigger');
  if (!trigger) return;

  const count = bar.querySelectorAll('.filter-toggle--selected').length;
  if (count) {
    const badge = trigger.querySelector('.filter-trigger-count');
    badge.textContent = count;
    badge.hidden = false;
  }
  trigger.hidden = false;
  bar.dataset.filterReady = '';

  function setExpanded(expanded) {
    trigger.setAttribute('aria-expanded', String(expanded));
  }

  trigger.addEventListener('click', () => setExpanded(trigger.getAttribute('aria-expanded') === 'false'));
  bar.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || trigger.getAttribute('aria-expanded') !== 'true') return;
    setExpanded(false);
    trigger.focus();
  });
  document.addEventListener('click', (event) => {
    if (trigger.getAttribute('aria-expanded') === 'true' && !bar.contains(event.target)) setExpanded(false);
  });
}

function setupProduct(product) {
  const form = product.querySelector('[data-add-product]');
  const variantSelect = product.querySelector('[data-variants]');
  const price = product.querySelector('[data-price]');
  const compare = product.querySelector('[data-compare]');
  const dimensions = product.querySelector('dd[data-dimensions]');
  const button = product.querySelector('[data-add-button]');
  const error = product.querySelector('[data-add-error]');
  const image = product.querySelector('.product-main-image');
  const thumbs = [...product.querySelectorAll('[data-image].thumb')];
  const groups = [...product.querySelectorAll('[data-variant-group]')];
  const variants = [...variantSelect.options].map((option) => ({
    ...option.dataset,
    id: option.value,
    options: JSON.parse(option.dataset.options),
    available: option.dataset.available === 'true',
  }));

  function showImage(src, alt) {
    if (!image || !src) return;
    image.removeAttribute('srcset');
    image.src = src;
    image.alt = alt;
    for (const thumb of thumbs) thumb.setAttribute('aria-pressed', String(thumb.dataset.image === src));
  }

  function updateVariant(updateUrl) {
    const choices = groups.map((group) => group.querySelector('input:checked')?.value);
    const variant = groups.length
      ? variants.find((entry) => choices.every((value, index) => entry.options[index] === value))
      : variants[0];

    for (const [index, group] of groups.entries()) {
      for (const radio of group.querySelectorAll('input')) {
        const canBuy = variants.some((entry) => entry.available && entry.options[index] === radio.value);
        radio.dataset.soldOut = String(!canBuy);
        if (canBuy) radio.removeAttribute('aria-label');
        else radio.setAttribute('aria-label', radio.value + ', sold out');
      }
    }

    button.disabled = !variant?.available;
    button.textContent = variant?.available ? 'Add to bag' : variant ? 'Sold out' : 'Unavailable';
    if (!variant) {
      variantSelect.value = '';
      price.textContent = 'Unavailable';
      compare.hidden = true;
      dimensions.textContent = 'Select another combination';
      return;
    }
    variantSelect.value = variant.id;
    price.textContent = variant.price;
    compare.hidden = !variant.compare;
    compare.textContent = variant.compare;
    dimensions.textContent = variant.dimensions || 'See the size guide';
    if (updateUrl) {
      showImage(variant.image, variant.alt);
      const url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      window.history.replaceState(window.history.state, '', url);
    }
  }

  for (const group of groups) group.addEventListener('change', () => updateVariant(true));
  for (const thumb of thumbs) thumb.addEventListener('click', () => showImage(thumb.dataset.image, thumb.dataset.alt));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const variant = variants.find((entry) => entry.id === variantSelect.value && entry.available);
    if (!variant) return;
    error.hidden = true;
    button.disabled = true;
    button.textContent = 'Adding…';
    try {
      const response = await fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ items: [{ id: variant.id, quantity: 1 }] }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.description || result.message || 'This item could not be added.');
      window.location.assign(form.dataset.cart);
    } catch (cause) {
      error.textContent = cause instanceof TypeError ? 'Check your connection and try again.' : cause.message;
      error.hidden = false;
      updateVariant(false);
    }
  });
  product.dataset.ready = '';
  updateVariant(false);
}

for (const disclosure of document.querySelectorAll('.header-search, .mobile-menu')) setupDisclosure(disclosure);
for (const bar of document.querySelectorAll('.filter-bar')) setupCatalogFilters(bar);
for (const product of document.querySelectorAll('[data-product]')) setupProduct(product);
