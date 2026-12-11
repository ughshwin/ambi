# ambi storefront

The ambi lifestyle shop is a customised version of Shopify Dawn 16.2.0 for bedding and women’s kurtis. The theme in `theme/` uses Shopify for real products, variants, inventory, checkout, customer accounts, contact, and orders. The private preview renders the same ambi Liquid sections with a 500-product sample catalog and simulated checkout.

## Open the private preview

Use Node.js 22 or newer. From the repo root, install dependencies and start the development server.

```sh
npm ci
npm run dev
```

Open the URL the command prints, usually [the localhost preview](http://127.0.0.1:4173). The server tries the next port when the default port is occupied. In PowerShell, you can use `npm.cmd` in place of `npm` if script execution is disabled. Use `npm run preview` to serve the same storefront without watch mode.

Try **Gul Paisley Bedsheet** to see a print change the product photo, or **Gulab Cotton Kurti** to compare garment measurements by size. PIN code `560001` shows a sample delivery quote. Try `999999` to see checkout decline an unsupported destination. The checkout includes a failed-payment rehearsal and a test order that appears in the session’s order history. Preview images, inventory, prices, delivery charges, and orders are sample data.

Open **Shop all** or any of the five collections to test the catalog. Bedsheets, Pillow Covers, Comforters, Dohars, and Women’s Kurtis have 100 products each. Home combines the 400 bedding products. Each collection includes ten colours and a mix of fabrics, prices, sizes, and stock states. Sample items use generated photography matched to their category and colour. Try combining **Teal** and **Wine** with price sorting, then browse to the next page to check that the selections and photos carry over.

The homepage features three Home products and three kurtis. Below the story, each category previews six available products in sample sales order.

Run `npm test` in another terminal while the preview is running. Set `AMBI_PREVIEW_URL` to the printed URL if the port differs from 4173. The test uses the installed Microsoft Edge on Windows. Set `AMBI_CHROMIUM` to point it at a different Chromium executable. To save browser screenshots, set `AMBI_SCREENSHOT_DIR`.

## Deploy the preview on Vercel

Import this repository into Vercel with the repository root as the **Root Directory** and `main` as the production branch. The project configuration builds the static files into `public` and rewrites storefront requests to a Node.js function that uses the same Liquid renderer and routes as localhost. Open `/healthz` on the deployed URL to check that the function can load the 500-product catalog. [Vercel Node.js runtime](https://vercel.com/docs/functions/runtimes/node-js) · [Vercel rewrites](https://vercel.com/docs/routing/rewrites)

The hosted site uses the sample catalog and simulated checkout. The bag and recent test orders are stored in a browser cookie. The Shopify setup below handles real inventory, payments, and fulfilment.

In the Vercel project, open **Analytics** and enable Web Analytics for page views and traffic sources. Open **Speed Insights** and enable it for real-user performance data, then redeploy. Both SDKs are included in the build. Their event callbacks remove query strings and fragments, such as search terms and delivery PIN codes, from page URLs. [Web Analytics setup](https://vercel.com/docs/analytics/quickstart) · [Speed Insights setup](https://vercel.com/docs/speed-insights/quickstart)

Use **Observability** to review storefront function requests and errors, and **Logs** to diagnose individual failures. Use Shopify’s order and inventory reports once the live store is accepting orders. [Vercel Observability](https://vercel.com/docs/observability) · [Runtime logs](https://vercel.com/docs/logs/runtime)

## Set up the Shopify store

1. **Upload the theme as unpublished.** Upload the packaged ZIP under Shopify’s theme library, or use `shopify theme push --path theme --unpublished --store YOUR-SHOP.myshopify.com`. Preview with the family’s merchant account. The theme package contains the brand artwork and fonts. Product and editorial photography belong in the merchant catalog or theme editor. [Shopify theme push](https://shopify.dev/docs/api/shopify-cli/theme/theme-push)
2. **Set the market and stock location.** Set India, INR, and English for the launch market. Add the actual dispatch address and one inventory location. Configure guest checkout and optional customer accounts in Shopify. Enable inventory tracking and use the measured on-hand quantity for each sellable variant.
3. **Create the catalog and collections.** Use collection handles `bedsheets`, `pillow-covers`, `comforters`, `dohars`, and `womens-kurtis`. Create a `home` collection containing the four bedding categories. Set each category’s default sort to **Best selling** for its homepage row. In the homepage editor, pick the hero photo and first featured product for each department, and edit the story copy as needed. The other featured slots use the department collections’ order. Add product photos and assign each print or colour its variant image. Use separate Size and Print or Colour options where the assortment requires them. [Shopify collection sort order](https://help.shopify.com/en/manual/products/collections/collection-layout)
4. **Create the help pages.** Use handles `our-story`, `size-care`, `shipping`, `returns`, `privacy`, `terms`, and `contact`. Assign the `contact` theme template to Contact so inquiries go to the store contact email. Populate the pages with the family’s story, support details, approved policy terms, and any required product and business disclosures. Set the corresponding Shopify checkout policies in Settings. [Department of Consumer Affairs rules and amendments](https://consumeraffairs.gov.in/pages/consumer-protection-acts)
5. **Connect shipping and payment.** Connect Shiprocket via its Shopify channel. Use the packed parcel measurements and dispatch address to determine coverage and rates. Install ZipETA Pro, add its product app block, and configure the same PIN rules for the checker and checkout. Connect Razorpay’s official app as the prepaid payment provider after merchant approval. Use the gateway’s documented test setup before a live payment rehearsal. [Shiprocket setup](https://support.shiprocket.in/support/solutions/articles/43000659886-how-do-i-integrate-shopify-as-a-channel-with-shiprocket-) · [ZipETA](https://apps.shopify.com/progryss-pin-code-checker) · [Razorpay](https://razorpay.com/blog/how-to-add-payment-gateway-in-shopify/)
6. **Finish admin integrations.** In Search & Discovery, enable Product type, Size, Fabric, Colour, Availability, and Price. Set up the branded support inbox and sender domain. Verify that order confirmations and shipment emails use the correct sender and include working order-status links. Configure GST invoicing with the accountant’s approved values where needed. Connect the family’s domain, then verify Shopify Analytics and Search Console. [Search & Discovery](https://help.shopify.com/en/manual/online-store/storefront-search/search-and-discovery-filters) · [GST Invoice India](https://apps.shopify.com/gst-invoice-india)

### Catalog fields

| Shopify resource | Fields |
| --- | --- |
| Product | Title, product type, description, category collection, photo gallery, and any applicable product declarations |
| Variant | SKU, Size, Print or Colour where available, selling price, actual MRP where applicable, variant image, stock, and measured packed weight |
| Product metafields | `ambi.material`, `ambi.colour`, `ambi.pack_contents`, and `ambi.construction` as single-line text, plus `ambi.care` as multi-line text |
| Variant metafields | `ambi.dimensions` and `ambi.packed_dimensions` as single-line text. Include centimetres and inches for the item dimensions. For a shared item size, use `ambi.dimensions` as a product metafield. |

Put flat or fitted and mattress depth in the sheet specifications, closure and single or pair on pillow covers, shell and fill on comforters, and the layer construction on dohars. For kurtis, include fit, neckline and sleeve length in the construction field and use measured garment bust and length for each variant. Set `ambi.colour` on every product if Colour is a product-level filter.

### Skin-tone previews

The sample catalog includes a skin mask for every kurti gallery photo. On Shopify, add a product metafield named `ambi.skin_tone_masks` with type JSON. Map each gallery image’s numeric `image.id` to its mask PNG URL, for example `{"123456789":"https://cdn.shopify.com/example/kurti-skin-mask.png"}`. [Shopify metafields](https://shopify.dev/docs/api/liquid/objects/metafield) · [Shopify image IDs](https://shopify.dev/docs/api/liquid/objects/image#image-id)

Use the photo’s original dimensions and crop for its transparent PNG. Give skin opaque coverage, keep partial coverage at the natural edges, and leave the garment, hair, lips, accessories, and background transparent. Host the photo and mask on the storefront or a CDN that allows cross-origin image requests. The picker appears on kurti products with masks and applies to the current gallery photo.

## Rehearsal and daily operation

- Test variant prices, images, sizes, sold-out states, stock limits, unsupported and supported PINs, guest checkout, order emails, and confirmed, failed, and pending payments. Verify that a gateway-confirmed payment produces one paid Shopify order and that updating the address at checkout reruns the PIN check.
- Run the approved low-value live order through payment, picking, pickup, tracking, invoice, and refund before publishing the theme. Verify that Shopify, Razorpay, and Shiprocket agree on the order and that the customer received the expected email.
- Pack orders from Shopify’s **Paid** queue. Record the shipped parcel and tracking number once in Shiprocket. Review delivery exceptions and compare payouts against paid and refunded orders. On returns, inspect the item before restocking the original SKU.
- Review operational exceptions and frequent size or delivery questions daily during launch week. Update the applicable product page or Size & Care guidance.

Dawn’s Shopify source license is included in the theme. Font licenses and the preview photo briefs are in the workspace.
