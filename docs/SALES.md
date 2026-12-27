# Sale offers (`/admin/sales`)

An offer is a name, a percentage (1–90), a start and end date (whole days, India
time) and a hand-picked list of sarees. ADMIN and SUPER_ADMIN can manage them.
Several offers can run at once.

## Price rules (`lib/sale.ts`)

- The percentage comes off the original price: the compare-at price when the
  saree is already marked down, else the price. Rounded to whole rupees.
- Discounts never add up. A saree sells at the lowest of its own price and the
  price under the strongest live offer that includes it.
- Stored prices are never changed. An offer starts and ends by itself.
- Sarees added after an offer was made are not in it until ticked.
- Sold-out sarees are not listed for selection. One that sells out after being
  ticked stays in the offer.

## Where it applies

`lib/server/sales.ts` prices products after each loader's cache: home, shop,
category and product pages, wishlist, search, the chat assistant, SEO data, the
cart, and both order routes. **A new read of a product price must go through it**
(`withSalePrices`, `withSaleLines` or `applyOffers`), or it will show or charge
the wrong amount.

The live offer with the highest percentage takes the home banner (newest wins a
tie) and links to `/products?offer=<id>`. An offer that lowers no saree is
skipped. With none, the banner shows the biggest markdown as before.

## Things to know

- Checkout charges the price at the moment the order is created. Placed orders
  keep their price.
- A page left open shows the old price until reloaded. `/api/nav-counts` and
  `/api/products/featured` can lag a start or end by about a minute.
- Offers are stored in the `sale_offers` collection, so backups include them.
