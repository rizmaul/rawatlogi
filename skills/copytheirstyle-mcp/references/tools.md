# Copy Their Style MCP tools

<!-- Classification: INTERNAL -->

All list tools take `page` (1-based) and `pageSize` (max 50, default 20).

| Area | Tool | Required input | Notes |
| --- | --- | --- | --- |
| Overview | `get_workspace_summary` | – | Counts, recent records, next 10 scheduled posts |
| Brands | `list_brands` | – | `query`, `origin`. With product/look/post counts |
| | `get_brand` | `brandId` | Brand with its products, looks and posts |
| | `create_brand` | `name` | Also `origin` (`local`/`international`), `priceTier` (`budget`/`mid`/`premium`/`luxury`), `website`, `officialStore`, `instagram`, `tiktok` (handles, no @), `description`, `notes`, `logoImageId`. Names unique (case-insensitive) |
| | `update_brand` | `brandId` | A rename sends approved posts about its products back to draft |
| | `delete_brand` | `brandId` | Refused while products link it |
| Products | `list_products` | – | `query`, `category`, `brandId` |
| | `get_product` | `productId` | Includes its brand and the looks and posts using it |
| | `create_product` | `name`, `category`, `affiliateUrl` | Also `brandId`, `variant`, `marketplace`, `listingUrl`, `colors`, `sizes`, `material`, `sellerClaims`, `notes`, `description` (full listing description, max 6000 chars), `shortDescription` (max 160 chars, shown on the product card), `price` (IDR), `commission` (%), `confirmed`, `imageId`. The dashboard draws the product card itself |
| | `update_product` | `productId` | Only fields given change. Content edits send linked approved posts back to draft |
| | `delete_product` | `productId` | Refused while in use |
| Images | `upload_image` | `imageBase64` or `imageUrl` | With `productId` → product photo (becomes thumbnail); `brandId` → logo; `lookId` → look reference (internal); `postId` → appended to the post carousel |
| | `set_product_photos` | `productId` | `imageIds` (new order; left-out photos are deleted), `thumbnailId` |
| | `generate_product_mockup` | `productId` | `imageId` (default thumbnail). Gemini white-background shot added after that photo. Uses the daily generation limit; only on request |
| | `upload_post_segment_image` | `postId`, `segmentIndex` + image | Replaces that segment's image |
| | `get_image` | `imageId` | Returns image content |
| Looks | `list_looks` | – | `query`, `approved`, `aesthetic` |
| | `get_look` | `lookId` | Pieces, linked products, posts |
| | `create_look` | `title` | Also `inspiration`, `sourceUrl`, `imageId`, `aesthetic`, `occasion`, `description`, `pieces[]`, `approved` |
| | `update_look` | `lookId` | `pieces` replaces the whole list. Edits send approved posts back to draft |
| | `delete_look` | `lookId` | Refused while posts use it |
| | `generate_look_images` | `lookId` | `productIds` (1-10 linked products with photos; default all). Gemini; daily limit; only on request |
| | `remove_look_images` | `lookId`, `imageIds` | Removes generated images |
| Styling | `get_styling_brief` | `lookId` | Look, catalogue, guidelines. Apply with `update_look` |
| Writing | `get_writing_brief` | `lookId` or `productId` | Products, guidelines, budgets, `readyToSave` |
| | `save_drafts` | `draft` + `lookId` or `productId` | Creates 5 draft posts |
| | `generate_captions` | `lookId` and/or `productIds` | `platforms`, `title`, `aesthetic`, `series`, `guidance`. Gemini drafts checked by the save_drafts rules; nothing saved; returns `issues`. Daily limit; only on request |
| Posts | `list_posts` | – | `lookId`, `productId`, `status`, `platform`, `scheduled` |
| | `get_post` | `postId` | |
| | `create_post` | `title`, `platform`, `segments` | Prefer `save_drafts` |
| | `update_post` | `postId` | `segments`, `headline`, `linkUrl`, `aesthetic`, `series`, `scheduledAtJakarta`, `status`, `publishedUrl`, `warnings`, `segmentImages`, `images` (carousel order) |
| | `schedule_posts` | `items` (1-50 `{ postId, scheduledAtJakarta?, status? }`) | Batch schedule/unschedule/approve; returns `saved` and `failed` per post |
| | `delete_post` | `postId` | Unpublished only |
| | `get_image_brief` | `postId` | Sizes, product photos, image guidelines |
| Delete | `delete_records` | `items` (1-100 `{ kind, id }`, kind `brand`/`product`/`look`/`post`) | Only when the user asks. Posts go first, then looks, products, brands; single-delete rules apply; returns `deleted` and `refused` (with reasons) |
| Calendar | `get_calendar` | `from`, `to` (`YYYY-MM-DD`, WIB) | |
| Backup | `export_workspace` | – | JSON of products, looks, posts; excludes image bytes |

**Shapes**

- Piece: `{ "piece": "Kemeja putih oversized", "productId": "<id or empty>", "match": "exact" | "similar", "note": "…" }`
