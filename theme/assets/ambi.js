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

const srgbToLinear = Float64Array.from({ length: 256 }, (_, byte) => {
  const encoded = byte / 255;
  return encoded <= .04045 ? encoded / 12.92 : ((encoded + .055) / 1.055) ** 2.4;
});
const linearToSrgb = Uint8ClampedArray.from({ length: 4097 }, (_, index) => {
  const linear = index / 4096;
  return 255 * (linear <= .0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - .055);
});

function skinLuminance(red, green, blue) {
  return .2126 * red + .7152 * green + .0722 * blue;
}

function skinToneGrade(originalTone, selectedTone) {
  const rgb = (tone) => [1, 3, 5].map((start) => srgbToLinear[parseInt(tone.slice(start, start + 2), 16)]);
  const original = rgb(originalTone);
  const selected = rgb(selectedTone);
  const originalLight = skinLuminance(...original);
  const selectedLight = skinLuminance(...selected);
  const gain = (selectedLight / (1 - selectedLight)) / (originalLight / (1 - originalLight));
  return {
    gain,
    original: original.map((channel) => channel / originalLight),
    selected: selected.map((channel) => channel / selectedLight),
    undertoneWeight: .7 + Math.min(.21, Math.abs(Math.log(gain)) * .095),
  };
}

function mapSkinLight(light, gain) {
  // Map the midtones while keeping a continuous roll-off toward the photographed highlights and shadows.
  return gain * light / (1 + (gain - 1) * light);
}

function skinChromaRoom(light, peak) {
  return peak > 1 && light > 0 ? Math.max(0, Math.min(1, (.998 / light - 1) / (peak - 1))) : 1;
}

let skinToneFilterCount = 0;

function createSkinToneFilter(overlay) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';

  const filter = document.createElementNS(svgNamespace, 'filter');
  filter.id = 'ambi-skin-tone-filter-' + ++skinToneFilterCount;
  filter.setAttribute('color-interpolation-filters', 'linearRGB');
  const grayscale = document.createElementNS(svgNamespace, 'feColorMatrix');
  grayscale.setAttribute('values', '.2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 0 0 0 1 0');
  const transfer = document.createElementNS(svgNamespace, 'feComponentTransfer');
  const channels = ['feFuncR', 'feFuncG', 'feFuncB'].map((name) => {
    const channel = document.createElementNS(svgNamespace, name);
    channel.setAttribute('type', 'table');
    transfer.append(channel);
    return channel;
  });
  filter.append(grayscale, transfer);
  svg.append(filter);
  overlay.before(svg);
  overlay.style.filter = 'url(#' + filter.id + ')';

  return (grade) => {
    const peak = Math.max(...grade.selected);
    for (const [index, channel] of channels.entries()) {
      const curve = Array.from({ length: 256 }, (_, level) => {
        const light = mapSkinLight(level / 255, grade.gain);
        return (light * (1 + (grade.selected[index] - 1) * skinChromaRoom(light, peak))).toFixed(5);
      });
      channel.setAttribute('tableValues', curve.join(' '));
    }
  };
}

function createSkinToneComposite(canvas, photo, mask) {
  const { naturalWidth: width, naturalHeight: height } = photo;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  context.drawImage(mask, 0, 0, width, height);
  const maskPixels = context.getImageData(0, 0, width, height).data;
  context.clearRect(0, 0, width, height);
  context.drawImage(photo, 0, 0, width, height);
  const original = context.getImageData(0, 0, width, height).data;
  const originalPixels = new Uint32Array(original.buffer);
  const coverage = new Uint8Array(width * height);
  for (let pixel = 0; pixel < coverage.length; pixel++) coverage[pixel] = maskPixels[pixel * 4 + 3];

  const skinColour = [0, 0, 0];
  for (let pixel = 0; pixel < coverage.length; pixel += 23) {
    if (coverage[pixel] !== 255) continue;
    const offset = pixel * 4;
    for (let channel = 0; channel < 3; channel++) skinColour[channel] += srgbToLinear[original[offset + channel]];
  }
  const referenceLight = skinLuminance(...skinColour);
  const photoUndertone = referenceLight > 0 ? skinColour.map((channel) => channel / referenceLight) : null;

  const edgeSamples = new Map();
  for (let pixel = 0; pixel < coverage.length; pixel++) {
    if (!coverage[pixel] || coverage[pixel] === 255) continue;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    let nearest = 25;
    for (let dy = Math.max(-4, -y); dy <= Math.min(4, height - 1 - y); dy++) {
      for (let dx = Math.max(-4, -x); dx <= Math.min(4, width - 1 - x); dx++) {
        const distance = dx * dx + dy * dy;
        const neighbour = pixel + dy * width + dx;
        if (distance < nearest && coverage[neighbour] === 255) {
          nearest = distance;
          edgeSamples.set(pixel, neighbour * 4);
        }
      }
    }
  }

  const result = context.createImageData(width, height);
  const resultPixels = new Uint32Array(result.data.buffer);
  return (grade) => {
    const reference = photoUndertone ?? grade.original;
    const undertone = reference.map((channel, index) => channel + (grade.selected[index] - channel) * grade.undertoneWeight);
    const shifted = [0, 0, 0];
    resultPixels.set(originalPixels);

    for (let pixel = 0; pixel < coverage.length; pixel++) {
      if (!coverage[pixel]) continue;
      const offset = pixel * 4;
      const amount = coverage[pixel] / 255;
      // At a shared edge, take the colour change from nearby skin so the cloth or hair stays in the original mix.
      const skin = edgeSamples.get(pixel) ?? offset;
      const red = srgbToLinear[original[skin]];
      const green = srgbToLinear[original[skin + 1]];
      const blue = srgbToLinear[original[skin + 2]];
      const light = skinLuminance(red, green, blue);
      const mapped = mapSkinLight(light, grade.gain);
      const detail = .56 / (light + .04);
      shifted[0] = undertone[0] + (red - light * reference[0]) * detail;
      shifted[1] = undertone[1] + (green - light * reference[1]) * detail;
      shifted[2] = undertone[2] + (blue - light * reference[2]) * detail;
      const room = skinChromaRoom(mapped, Math.max(shifted[0], shifted[1], shifted[2]));
      const scale = mapped * room;
      const neutral = mapped - scale;
      for (let channel = 0; channel < 3; channel++) {
        const linear = Math.max(0, Math.min(1, neutral + scale * shifted[channel]));
        const adjusted = linearToSrgb[Math.round(linear * 4096)];
        result.data[offset + channel] = original[offset + channel] +
          amount * (adjusted - original[skin + channel]);
      }
    }
    context.putImageData(result, 0, 0);
  };
}

function setupSkinTonePreview(product, image) {
  const picker = product.querySelector('[data-skin-tone-picker]');
  if (!picker || !image) return;

  const masks = JSON.parse(picker.dataset.masks);
  const status = picker.querySelector('[data-skin-tone-status]');
  const overlay = document.createElement('img');
  const composite = document.createElement('canvas');
  const originalTone = picker.querySelector('input[checked]').value;
  let activeImageId = picker.dataset.imageId;
  let prepared;
  let updateFallbackFilter;
  let revision = 0;

  overlay.className = 'skin-tone-overlay';
  overlay.alt = '';
  overlay.hidden = true;
  composite.className = 'skin-tone-composite';
  composite.setAttribute('aria-hidden', 'true');
  composite.hidden = true;
  image.after(overlay, composite);

  async function update(imageId = activeImageId) {
    activeImageId = imageId;
    const currentRevision = ++revision;
    const maskPath = Object.hasOwn(masks, imageId) ? masks[imageId] : null;
    const choice = picker.querySelector('input:checked');
    overlay.hidden = true;
    composite.hidden = true;
    picker.disabled = !maskPath;
    status.textContent = maskPath ? choice.getAttribute('aria-label') : 'Unavailable for this photo';
    if (!maskPath || choice.value === originalTone) return;

    try {
      const maskUrl = new URL(maskPath, document.baseURI);
      if (maskUrl.protocol !== 'https:' && maskUrl.protocol !== 'http:') throw new Error('Invalid mask URL');
      await image.decode();
      if (currentRevision !== revision) return;
      const source = image.currentSrc || image.src;
      if (prepared?.source !== source || prepared?.mask !== maskUrl.href) {
        const mask = new Image();
        mask.crossOrigin = 'anonymous';
        mask.src = maskUrl.href;
        await mask.decode();
        if (currentRevision !== revision) return;
        if (Math.abs(image.naturalWidth / image.naturalHeight - mask.naturalWidth / mask.naturalHeight) > .01) {
          throw new Error('Mask and photo have different aspect ratios');
        }
        let render = null;
        try {
          let photo = image;
          if (new URL(source).origin !== window.location.origin) {
            photo = new Image();
            photo.crossOrigin = 'anonymous';
            photo.src = source;
            await photo.decode();
          }
          if (currentRevision !== revision) return;
          render = createSkinToneComposite(composite, photo, mask);
        } catch (error) {
          if (error.name !== 'SecurityError' && error.name !== 'EncodingError') throw error;
        }
        if (currentRevision !== revision) return;
        prepared = { source, mask: maskUrl.href, render };
      }
      const grade = skinToneGrade(originalTone, choice.value);
      if (prepared.render) {
        prepared.render(grade);
        composite.hidden = false;
        return;
      }

      overlay.src = source;
      await overlay.decode();
      if (currentRevision !== revision) return;
      overlay.style.setProperty('--skin-mask', 'url(' + JSON.stringify(maskUrl.href) + ')');
      updateFallbackFilter ??= createSkinToneFilter(overlay);
      updateFallbackFilter(grade);
      overlay.hidden = false;
    } catch {
      if (currentRevision === revision) status.textContent = 'Preview unavailable';
    }
  }

  picker.hidden = false;
  picker.addEventListener('change', () => update());
  image.addEventListener('load', () => update());
  update();
  return update;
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
  const updateSkinTone = setupSkinTonePreview(product, image);
  const thumbs = [...product.querySelectorAll('[data-image].thumb')];
  const groups = [...product.querySelectorAll('[data-variant-group]')];
  const variants = [...variantSelect.options].map((option) => ({
    ...option.dataset,
    id: option.value,
    options: JSON.parse(option.dataset.options),
    available: option.dataset.available === 'true',
  }));

  function showImage(src, alt, imageId) {
    if (!image || !src) return;
    image.removeAttribute('srcset');
    image.src = src;
    image.alt = alt;
    for (const thumb of thumbs) thumb.setAttribute('aria-pressed', String(thumb.dataset.image === src));
    updateSkinTone?.(imageId);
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
      showImage(variant.image, variant.alt, variant.imageId);
      const url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      window.history.replaceState(window.history.state, '', url);
    }
  }

  for (const group of groups) group.addEventListener('change', () => updateVariant(true));
  for (const thumb of thumbs) thumb.addEventListener('click', () => showImage(thumb.dataset.image, thumb.dataset.alt, thumb.dataset.imageId));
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
