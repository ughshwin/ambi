const pageSize = 24;
const minKey = 'filter.v.price.gte';
const maxKey = 'filter.v.price.lte';

const sorters = {
  manual: { name: 'Featured' },
  'price-ascending': { name: 'Price, low to high', compare: (a, b) => a.price_min - b.price_min },
  'price-descending': { name: 'Price, high to low', compare: (a, b) => b.price_min - a.price_min },
  'title-ascending': { name: 'Name, A to Z', compare: (a, b) => a.title.localeCompare(b.title) },
};
const sortOptions = Object.entries(sorters).map(([value, { name }]) => ({ value, name }));

const facets = [
  { label: 'Category', key: 'filter.p.product_type', value: (item) => item.type },
  { label: 'Size', key: 'filter.v.option.size', value: (_, variant) => variant.options[0] },
  { label: 'Fabric', key: 'filter.p.m.ambi.material', value: (item) => item.material },
  { label: 'Colour', key: 'filter.p.m.ambi.colour', value: (item) => item.colour },
  {
    label: 'Availability', key: 'filter.v.availability',
    value: (_, variant) => variant.available ? '1' : '0',
    optionLabel: (value) => value === '1' ? 'In stock' : 'Sold out',
  },
];

function priceInPaise(value) {
  if (!value?.trim()) return null;
  const price = Number(value);
  const paise = Math.round(price * 100);
  return Number.isSafeInteger(paise) && price >= 0 ? paise : null;
}

function withMatchingVariants(item, matches) {
  if (matches.length === item.variants.length) return item;
  const lowest = matches.reduce((a, b) => a.price <= b.price ? a : b);
  return {
    ...item,
    available: matches.some((variant) => variant.available),
    price_min: lowest.price,
    price_varies: matches.some((variant) => variant.price !== lowest.price),
    url: item.url + '?variant=' + lowest.id,
  };
}

function pageOf(items, url) {
  const pages = Math.ceil(items.length / pageSize);
  const request = Number(url.searchParams.get('page'));
  const current = Number.isInteger(request) ? Math.max(1, Math.min(pages, request)) : 1;
  const start = (current - 1) * pageSize;
  const pageUrl = (number) => {
    const params = new URLSearchParams(url.searchParams);
    if (number === 1) params.delete('page');
    else params.set('page', number);
    return url.pathname + (params.size ? '?' + params : '');
  };
  const window = pages <= 7
    ? Array.from({ length: pages }, (_, index) => index + 1)
    : [...new Set([1, current - 1, current, current + 1, pages])].filter((number) => number >= 1 && number <= pages);
  const parts = window.flatMap((number, index) => [
    ...(index > 0 && number - window[index - 1] > 1 ? [{ title: '…', is_link: false }] : []),
    { title: number, is_link: number !== current, url: pageUrl(number) },
  ]);
  return {
    items: items.slice(start, start + pageSize),
    count: items.length,
    paginate: {
      pages, current_page: current, parts,
      previous: current > 1 ? { url: pageUrl(current - 1) } : null,
      next: current < pages ? { url: pageUrl(current + 1) } : null,
    },
  };
}

export function listingFor(items, url) {
  const params = url.searchParams;
  const min = priceInPaise(params.get(minKey));
  const max = priceInPaise(params.get(maxKey));
  const selected = new Map(facets.map(({ key }) => [key, new Set(params.getAll(key))]));

  function matches(item, variant, exceptKey) {
    return (min === null || variant.price >= min) && (max === null || variant.price <= max)
      && facets.every(({ key, value }) => {
        const values = selected.get(key);
        return key === exceptKey || values.size === 0 || values.has(value(item, variant));
      });
  }

  const filters = facets.flatMap(({ label, key, value, optionLabel }) => {
    const active = selected.get(key);
    const counts = new Map([...active].map((option) => [option, 0]));
    for (const item of items) {
      const counted = new Set();
      for (const variant of item.variants) {
        const option = value(item, variant);
        if (!counts.has(option)) counts.set(option, 0);
        if (matches(item, variant, key)) counted.add(option);
      }
      for (const option of counted) counts.set(option, counts.get(option) + 1);
    }
    if (counts.size < 2 && active.size === 0) return [];
    const values = [...counts.entries()].map(([option, count]) => ({
      param_name: key, value: option, label: optionLabel ? optionLabel(option) : option,
      count, active: active.has(option),
    }));
    return [{ label, type: 'list', values, active_values: values.filter((option) => option.active) }];
  });
  filters.push({
    label: 'Price', type: 'price_range',
    min_value: { param_name: minKey, value: min },
    max_value: { param_name: maxKey, value: max },
    range_max: Math.max(0, ...items.flatMap((item) => item.variants.map((variant) => variant.price))),
  });

  const filtered = items.flatMap((item) => {
    const matched = item.variants.filter((variant) => matches(item, variant));
    return matched.length ? [withMatchingVariants(item, matched)] : [];
  });
  const sort = params.get('sort_by');
  if (Object.hasOwn(sorters, sort) && sorters[sort].compare) filtered.sort(sorters[sort].compare);
  return {
    ...pageOf(filtered, url),
    filters, sort_by: sort, default_sort_by: 'manual', sort_options: sortOptions,
  };
}
