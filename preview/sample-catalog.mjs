const colours = ['Ivory', 'Teal', 'Wine', 'Marigold', 'Maroon', 'Indigo', 'Sage', 'Rose', 'Sand', 'Charcoal'];
const designNames = ['Aangan', 'Aarohi', 'Gulshan', 'Kiran', 'Meher', 'Mogra', 'Noor', 'Rooh', 'Saanjh', 'Tara'];
const prints = ['Floral', 'Paisley', 'Ikat', 'Stripe', 'Jaal', 'Botanical', 'Chevron', 'Dot', 'Vine', 'Leaf'];

const families = {
  bedsheets: {
    title: 'Bedsheet',
    pack: '1 bedsheet and 2 pillow covers',
    fabrics: ['Cotton', 'Cotton Percale', 'Cotton Sateen', 'Cotton Blend'],
    constructions: ['Flat sheet with a stitched hem', 'Flat sheet with a contrasting border', 'Flat sheet with a printed reverse'],
    startingPrice: 699,
    priceStep: 30,
    sizePremium: 130,
    sizes: [['Single', 152, 229], ['Queen', 229, 254], ['King', 274, 274]],
  },
  'pillow-covers': {
    title: 'Pillow Covers',
    pack: '2 pillow covers',
    fabrics: ['Cotton', 'Linen Blend', 'Cotton Sateen', 'Cotton Blend'],
    constructions: ['Envelope closure', 'Concealed zip closure', 'Envelope closure with piped edges'],
    startingPrice: 299,
    priceStep: 12,
    sizePremium: 70,
    sizes: [['Standard', 46, 69], ['Large', 51, 76], ['Square', 45, 45]],
  },
  comforters: {
    title: 'Comforter',
    pack: '1 comforter',
    fabrics: ['Cotton shell', 'Microfibre shell', 'Cotton Blend shell'],
    constructions: ['Channel quilting with fibre fill', 'Box quilting with fibre fill', 'Quilted binding with fibre fill'],
    startingPrice: 1299,
    priceStep: 45,
    sizePremium: 250,
    sizes: [['Single', 152, 229], ['Double', 229, 254], ['King', 274, 274]],
  },
  dohars: {
    title: 'Dohar',
    pack: '1 dohar',
    fabrics: ['Cotton', 'Cotton Muslin', 'Cotton Blend'],
    constructions: ['Three layers with stitched edges', 'Three layers with contrast binding', 'Two layers with a printed reverse'],
    startingPrice: 799,
    priceStep: 27,
    sizePremium: 160,
    sizes: [['Single', 152, 229], ['Double', 229, 254], ['King', 274, 274]],
  },
  'womens-kurtis': {
    title: 'Kurti',
    pack: '1 kurti',
    fabrics: ['Cotton', 'Rayon', 'Linen Blend', 'Cotton Blend'],
    constructions: ['Straight fit with a split neckline', 'A-line fit with a round neckline', 'Straight fit with a band collar'],
    startingPrice: 599,
    priceStep: 23,
    sizePremium: 40,
    sizes: [['XS', 89, 102], ['S', 94, 104], ['M', 99, 104], ['L', 104, 107], ['XL', 109, 107], ['XXL', 114, 109]],
  },
};

const inches = (centimetres) => Math.round(centimetres / 2.54);

export const extraSampleRecords = Object.entries(families).flatMap(([category, family], categoryIndex) => (
  Array.from({ length: 99 }, (_, index) => {
    const collectionIndex = Math.floor(index / prints.length);
    const design = designNames[collectionIndex];
    const print = prints[index % prints.length];
    const colour = colours[(index * 3 + collectionIndex + categoryIndex) % colours.length];
    const title = [design, print, family.title].join(' ');
    const sizeCount = 1 + (Math.floor(index / 3) % family.sizes.length);
    const offset = index % (family.sizes.length - sizeCount + 1);
    const sizes = family.sizes.slice(offset, offset + sizeCount);
    const basePrice = family.startingPrice + ((index * 37) % 99) * family.priceStep;
    const soldOut = index % 9 === 0;

    return {
      id: (categoryIndex + 1) * 100 + index,
      handle: title.toLowerCase().replaceAll(' ', '-'),
      category,
      title,
      description: colour + ' colourway with a ' + print.toLowerCase() + ' pattern.',
      material: family.fabrics[(index + collectionIndex) % family.fabrics.length],
      pack: family.pack,
      construction: family.constructions[index % family.constructions.length],
      care: 'Wash cold with similar colours and follow the garment or product care label.',
      colour,
      prices: sizes.map((_, sizeIndex) => basePrice + (offset + sizeIndex) * family.sizePremium),
      sizes: sizes.map(([size]) => size),
      dimensions: sizes.map(([, first, second]) => category === 'womens-kurtis'
        ? `Bust ${first} cm (${inches(first)} in) · Length ${second} cm (${inches(second)} in)`
        : `${first} × ${second} cm (${inches(first)} × ${inches(second)} in)`),
      stock: sizes.map((_, sizeIndex) => soldOut || (sizeIndex > 0 && (index + sizeIndex) % 5 === 0)
        ? 0
        : 1 + ((index * 7 + sizeIndex) % 18)),
    };
  })
));
