# Rawatlogi MCP tools

<!-- Classification: INTERNAL -->

All list tools take `page` (1-based) and `pageSize` (max 50, default 20).

| Area | Tool | Required input | Notes |
| --- | --- | --- | --- |
| Overview | `get_workspace_summary` | – | Counts, recent records, upcoming posts |
| Discovery | `get_discovery_brief` | – | Optional `area`, `focus`. Start here for any first product lookup |
| Products | `list_products` | – | `query` |
| | `get_product` | `productId` | Includes evidence and posts |
| | `create_product` | `name`, `category`, `affiliateUrl` | Also `variant`, `manufacturerUrl`, `ingredients`, `advertisedClaims`, `notes`, `price` (IDR), `commission` (%), `confirmed`, `imageId` |
| | `update_product` | `productId` | Only fields given change. Content edits send approved posts back to draft |
| | `delete_product` | `productId` | Refused if it has evidence or posts |
| Images | `upload_product_image` | `imageBase64` or `imageUrl` | With `productId` → product photo |
| | `upload_post_segment_image` | `postId`, `segmentIndex` + image | Replaces that segment's image |
| | `get_image` | `imageId` | Returns image content |
| | `get_image_brief` | `postId` | Sizes, product photo, approved evidence, image guidelines |
| Research | `get_research_brief` | `productId` | Product, existing evidence, search and analysis instructions (you search with your own tools) |
| Evidence | `list_evidence` | – | `productId`, `approved` |
| | `create_evidence` | `productId`, `title`, `url` | Also `sourceId`, `year`, `authors`, `abstract`, `access`, `studyType`, `claim`, `limitations`, `verdict`, `approved` |
| | `update_evidence` | `evidenceId` | Changing evidence sends posts using it back to draft |
| | `delete_evidence` | `evidenceId` | Refused if a post uses it |
| Writing | `get_writing_brief` | `productId` | Product, approved evidence, budgets |
| | `save_drafts` | `productId`, `draft` | Creates one X and one Threads draft. Product must be confirmed |
| Posts | `list_posts` | – | `productId`, `status`, `platform`, `scheduled` |
| | `get_post` | `postId` | |
| | `create_post` | `title`, `platform`, `segments` | Empty `productId` = brand post. Prefer `save_drafts` for product drafts |
| | `update_post` | `postId` | `segments`, `segmentImages`, `area`, `evidenceLevel`, `series`, `sourceIds`, `scheduledAtJakarta`, `status`, `publishedUrl`, `warnings` |
| | `delete_post` | `postId` | Unpublished only |
| Calendar | `get_calendar` | `from`, `to` (`YYYY-MM-DD`, WIB) | |
| Backup | `export_workspace` | – | JSON backup; excludes image bytes |

**Shapes**

- Draft (`save_drafts`): `{ "title", "x": [..], "threads": [..], "sourceIds": [approved evidence IDs], "warnings": [..], "area", "evidenceLevel", "series" }`
