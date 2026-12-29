---
summary: What Amazon, Keepa and Jev do that their docs leave out, with how and when we learned it.
read_when:
  - changing anything that calls or parses Amazon, Keepa, Brand Analytics, autocomplete or Jev
  - provider data looks wrong, late, duplicated or empty
  - grouping ranks or sales by day
---

# Provider facts

These are things we measured or got burned by. Shorter ones sit beside the code as `// WARNING:` lines.
The date says when we learned it, not that it is still true.

Before relying on one, check the vendor's live docs. Fix or delete what is wrong, and add what you learn
with the date. Read published numbers such as rate limits live:
[Amazon SP-API](https://developer-docs.amazon/sp-api/reference/),
[Keepa](https://keepa.com/api-docs/product-object.html).

## Amazon

- **The US day runs on Pacific time.** Grouping by another time zone puts late-day data on the wrong date,
  with no error. *Unverified:* in our code from 2025-11-11 with no source, and Amazon's docs don't give a
  time zone for the search terms report. **Our history groups by UTC days today,** so a rank seen after 4 or
  5 PM Pacific counts toward the next day. No commit says whether that was a choice.
- **Brand Analytics publishes a week one or two days after it ends.** Asking sooner returns `CANCELLED`,
  which looks like a failure but means "not yet" (2026-03 and 2026-10).
- **A listing left out of a successful Catalog lookup is gone. A failed lookup means nothing.** Mixing them
  up marks live listings deleted during an outage (2026-02-26).
- **Every size and color shares the parent's sales rank.** Checked on clothing, phone cases, PopSockets,
  mugs, tumblers, yoga mats, pillow covers and backpacks (2026-10-30).
- **Amazon shows a list price only during a discount.** No list price, or one at or below the current price,
  means the listing is at its normal price.
- **The "bought in past month" badge is a floor, not a count.** It climbs in steps, disappears under 50 a
  month, and is missing on some fast sellers. Keepa passes it on as `monthlySold`.
- **Catalog search order is not Amazon's search-page order,** and it shifts between calls. Never show it as
  organic rank (2026-10).
- **Merch listings carry template bullets and standard package sizes, with exceptions.** Amazon rewrote the
  bullets of some 2017 to 2019 listings, and other sellers copy the bullets (2026-11). The rules are in
  `merch-listing-classification.ts`, and the reasons in [decisions](decisions.md#products).

## Keepa

- **Main rank can have a category.** [Keepa's product object](https://keepa.com/api-docs/product-object.html)
  gives its node ID in `salesRankReference`. RankWrangler stores that ID with `bsr_main` when available.
  Filtering to `category_id = -1` hid real histories from Explore even though the dev seed worked
  (2026-12-25).
- **Search returns Amazon's order without sponsored results.** Keepa documents this. Our older docs said it
  didn't.
- **A parent ASIN returns rank history only.** Ask through a variant for price and monthly sales
  (2026-10-30).

## Cloudflare

- **Use the public image host for [transformations](https://developers.cloudflare.com/images/optimization/transformations/url/).**
  On 2026-12-29 the same Amazon photo returned a 302 to Access on the dashboard host and a transparent
  WebP on the image host. Keep redirects disabled so a login page cannot masquerade as a thumbnail.

## Jev

- **Put the text inside each question.** When many questions pointed by index into one shared list, Jev got
  27 of 50 right at 100 questions, against 49 of 50 with the text included. Every request reported success.
  TypeSafe's own example uses the index pattern. Tested on jev-1.13.0 (2026-10-26), not on newer versions.
