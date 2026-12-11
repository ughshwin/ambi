import { extraSampleRecords } from './sample-catalog.mjs';

const featuredRecords = [
  {
    id: 1, handle: 'gul-paisley-bedsheet', category: 'bedsheets', title: 'Gul Paisley Bedsheet', hasStyledGallery: true,
    description: 'A scattered burgundy print on an ivory ground, finished with a floral border.',
    material: 'Cotton', pack: '1 flat bedsheet and 2 pillow covers', construction: 'Flat sheet for draping or tucking',
    care: 'Machine wash cold with similar colours. Line dry in shade.',
    colour: 'Ivory', prices: [1699, 1899, 1899], sizes: ['Queen', 'King', 'King'],
    dimensions: ['229 × 254 cm (90 × 100 in)', '274 × 274 cm (108 × 108 in)', '274 × 274 cm (108 × 108 in)'],
    stock: [8, 0, 4], prints: ['Paisley', 'Paisley', 'Floral'],
  },
  {
    id: 2, handle: 'neel-floral-pillow-covers', category: 'pillow-covers', title: 'Neel Floral Pillow Covers', hasStyledGallery: true,
    description: 'A pair of teal pillow covers with a fine botanical print and contrasting border.',
    material: 'Cotton', pack: '2 pillow covers', construction: 'Envelope closure',
    care: 'Machine wash cold. Iron on reverse if needed.',
    colour: 'Teal', prices: [699, 849], sizes: ['Standard', 'Large'],
    dimensions: ['46 × 69 cm (18 × 27 in)', '51 × 76 cm (20 × 30 in)'], stock: [8, 5],
  },
  {
    id: 3, handle: 'anaar-quilted-comforter', category: 'comforters', title: 'Anaar Quilted Comforter',
    description: 'Deep wine with a tone-on-tone floral print and generous quilted channels.',
    material: 'Cotton shell', pack: '1 comforter', construction: 'Cotton shell with polyester fill',
    care: 'Use a gentle cold wash. Dry fully before storing.',
    colour: 'Wine', prices: [2799, 3299], sizes: ['Single', 'Double'],
    dimensions: ['152 × 229 cm (60 × 90 in)', '229 × 254 cm (90 × 100 in)'], stock: [3, 5],
  },
  {
    id: 4, handle: 'kesari-floral-dohar', category: 'dohars', title: 'Kesari Floral Dohar',
    description: 'Marigold flowers and a fine border on a lightweight layered summer cover.',
    material: 'Cotton', pack: '1 dohar', construction: 'Three layers of cotton with stitched edges',
    care: 'Machine wash cold on a gentle cycle. Line dry in shade.',
    colour: 'Marigold', prices: [1299, 1799], sizes: ['Single', 'Double'],
    dimensions: ['152 × 229 cm (60 × 90 in)', '229 × 254 cm (90 × 100 in)'], stock: [6, 7],
  },
  {
    id: 5, handle: 'gulab-cotton-kurti', category: 'womens-kurtis', title: 'Gulab Cotton Kurti', hasStyledGallery: true,
    description: 'A straight-cut maroon kurti with a small floral print and three-quarter sleeves.',
    material: 'Cotton', pack: '1 kurti', construction: 'Straight fit, knee-length hem, split round neckline',
    care: 'Wash cold with similar colours. Line dry in shade.',
    colour: 'Maroon', prices: [1499, 1499, 1499, 1499], sizes: ['S', 'M', 'L', 'XL'],
    dimensions: [
      'Bust 94 cm (37 in) · Length 104 cm (41 in)',
      'Bust 99 cm (39 in) · Length 104 cm (41 in)',
      'Bust 104 cm (41 in) · Length 107 cm (42 in)',
      'Bust 109 cm (43 in) · Length 107 cm (42 in)',
    ],
    stock: [3, 5, 2, 0],
  },
];

const categoryRecords = {
  bedsheets: ['Bedsheets', 'Printed sheets with dimensions and set contents shown for every size.'],
  'pillow-covers': ['Pillow Covers', 'Change the look of the bed with coordinating prints and borders.'],
  comforters: ['Comforters', 'Quilted layers for a fuller, warmer bed.'],
  dohars: ['Dohars', 'Light layers with a soft drape for warmer evenings.'],
  'womens-kurtis': ['Women’s Kurtis', 'Browse everyday kurtis and compare garment measurements for each size.'],
};

function productImage(id, file, alt, hasHighResolution = false) {
  const src = '/assets/' + file;
  return { id, src, alt, ...(hasHighResolution && { gallerySrc: src.replace(/\.jpg$/, '-hires.jpg') }) };
}

export const products = [...featuredRecords, ...extraSampleRecords].map((record, index) => {
  const [type] = categoryRecords[record.category];
  const url = '/products/' + record.handle;
  const photoStem = 'ambi-' + record.category;
  const mainPhoto = record.hasStyledGallery ? photoStem : photoStem + '-' + record.colour.toLowerCase();
  const isKurti = record.category === 'womens-kurtis';
  const images = [productImage(record.id * 10, mainPhoto + '.jpg', record.title + ' in ' + record.colour, isKurti)];
  if (record.hasStyledGallery) {
    images.push(productImage(record.id * 10 + 1, photoStem + '-detail.jpg', 'Fabric detail of ' + record.title, isKurti));
  }
  if (record.prints) images.push(productImage(13, 'ambi-hero.jpg', 'Ivory bedding with a floral print'));
  const skinToneMasks = isKurti
    ? Object.fromEntries(images.map(({ id, src }) => [id, src.replace('ambi-womens-kurtis', 'ambi-kurti-skin').replace(/\.jpg$/, '.png')]))
    : null;
  const variants = record.sizes.map((size, index) => {
    const options = record.prints ? [size, record.prints[index]] : [size];
    return {
      id: record.id * 100 + index + 1,
      sku: 'SAMPLE-' + record.id + '-' + (index + 1),
      title: options.join(' / '),
      options,
      stock: record.stock[index],
      available: record.stock[index] > 0,
      price: record.prices[index] * 100,
      featured_image: record.prints?.[index] === 'Floral' ? images[2] : images[0],
      metafields: { ambi: { dimensions: { value: record.dimensions[index] } } },
    };
  });
  return {
    ...record, type, url, images, variants,
    sampleOrderCount: index < featuredRecords.length ? 500 - index : 10 + (record.id * 73) % 257,
    object_type: 'product',
    description: '<p>' + record.description + '</p>',
    featured_image: images[0],
    price_min: Math.min(...variants.map((variant) => variant.price)),
    price_varies: new Set(record.prices).size > 1,
    available: variants.some((variant) => variant.available),
    has_only_default_variant: false,
    options_with_values: [
      { name: 'Size', values: [...new Set(record.sizes)] },
      ...(record.prints ? [{ name: 'Print', values: [...new Set(record.prints)] }] : []),
    ],
    collections: [{ handle: record.category, title: type, url: '/collections/' + record.category }],
    metafields: {
      ambi: {
        material: { value: record.material },
        colour: { value: record.colour },
        pack_contents: { value: record.pack },
        construction: { value: record.construction },
        care: { value: record.care },
        ...(skinToneMasks && { skin_tone_masks: { value: skinToneMasks } }),
      },
    },
  };
});

const bySampleSales = (first, second) => second.sampleOrderCount - first.sampleOrderCount;
export const categories = Object.fromEntries(
  Object.entries(categoryRecords).map(([handle, [title, description]]) => [
    handle, {
      handle, title, description, url: '/collections/' + handle,
      products: products.filter((product) => product.category === handle).sort(bySampleSales),
    },
  ]),
);
categories.all = { handle: 'all', title: 'Shop all', url: '/collections/all', products };
categories.home = {
  handle: 'home', title: 'Home', url: '/collections/home',
  description: 'Bedsheets, pillow covers, comforters, and dohars.',
  products: ['bedsheets', 'pillow-covers', 'comforters', 'dohars'].flatMap((handle) => categories[handle].products).sort(bySampleSales),
};
categories.featured = {
  handle: 'featured', title: 'Featured collection', url: '/collections/featured',
  products: [products[0], products[1], products[3], products[4]],
};

export const variants = new Map(products.flatMap((product) => product.variants.map((variant) => [
  String(variant.id), { product, variant },
])));

export const information = {
  'our-story': ['Our Story', '<p>We’re a family building ambi around the everyday things that make a place feel like yours. It might be a set of printed sheets, a dohar folded at the foot of the bed, or a kurti you look forward to putting on.</p><p>We bring the same love of colour, print, and comfort to both sides of the shop, for the home you make and for the life you live in it.</p>'],
  'size-care': ['Size & Care', '<h2>Measure your bed</h2><p>Measure the width and length of your mattress. For a fitted sheet, include the depth of the mattress and any topper. For a flat sheet, allow extra fabric at the sides and foot if you like to tuck it in.</p><h2>Check your pillow inserts</h2><p>Measure the insert seam to seam and compare it with the cover dimensions. The product page lists how many covers come in each pack.</p><h2>Follow the care label</h2><p>Check the instructions provided with each product for water temperature, drying, and ironing.</p>'],
  shipping: ['Shipping', '<p>This preview shows an example domestic shipping flow. Try PIN codes <strong>110001</strong>, <strong>400001</strong>, or <strong>560001</strong> to see delivery available.</p><p>Real coverage, delivery estimates, and shipping rates will appear when ambi connects its delivery service.</p>'],
  returns: ['Returns & Refunds', '<p>The launch returns policy will appear here once ambi confirms its return window, eligibility, and return shipping charges.</p><p>For an order query, use the <a class="text-link" href="/pages/contact">Contact</a> page and include your order number.</p>'],
  privacy: ['Privacy', '<p>This private preview uses a session cookie to remember your sample shopping bag. It does not request real contact or payment information.</p>'],
  terms: ['Terms', '<p>Products, prices, stock, and payment results shown in this private preview are sample data. Preview orders do not create a purchase.</p>'],
  contact: ['Contact', '<p>The branded support inbox and contact form will be available when the store launches. Order queries should include the order number.</p>'],
};
