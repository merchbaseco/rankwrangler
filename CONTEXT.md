# RankWrangler terms

Only terms that mislead. Everything else means what it says in the code.

- **Product**: one Amazon listing family, stored under its parent ASIN. Sizes and colors are not separate
  Products.
- **Active / deleted**: whether the listing exists on Amazon. Not whether it is in stock or can be bought.
- **Merch listing**: made by Merch on Demand. `false` also covers "not checked yet".
- **Search run**: what one source returned for one search at one moment. It never changes.
- **Organic search placement**: a Product's position in one search run. Not an Amazon rank we track.
- **Keyword position**: that placement in the newest first-page run. Null means absent or never collected.
- **Bought in past month**: Amazon's badge, a minimum. No badge means "not shown", not zero.
- **Estimated monthly sales**: read off a fitted curve at the current rank. An order of magnitude, never a
  count.
- **Sales-rank drop**: the rank improved. A sign of demand, not a sale.
- **Keyword interest**: a researcher cares about it. Not shopper demand.
- **Keyword popularity**: Amazon's ranking of search terms. Not search volume.
- **History admission**: a Product qualifies for repeated history collection. Having some history doesn't
  mean it does.
- **Provider attempt**: one request sent to a vendor, retries counted separately.
- **Operation**: a receipt for work that can outlive a request. Public callers never see one.
