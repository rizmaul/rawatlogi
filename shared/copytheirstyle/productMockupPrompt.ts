// Prompt for turning one product photo into a clean white-background product mockup with Gemini.
// The product photo is sent after the prompt as the only image.

export type MockupProduct = { name: string; brand?: string; category: string; variant?: string; colors?: string; material?: string };

export const PRODUCT_MOCKUP_PROMPT = `TASK: Recreate the product in the uploaded photo as a clean e-commerce product mockup.

PRODUCT FIDELITY (highest priority):
- Show the exact same item: identical silhouette, cut, proportions, colour, fabric texture, pattern or print, stitching, seams, hardware (buttons, zippers, buckles, eyelets, soles), labels and any logo or text already on the product, in the same position and scale.
- Do not redesign, recolour, simplify or "improve" the product. Do not add, remove or move details, pockets, logos or text.
- If several items appear, show only the main product described below.

STAGING:
- Pure white (#FFFFFF) seamless background, edge to edge, with no gradient, floor line, props or scenery.
- One product, centred, fully in frame with even margins on all sides; nothing cropped.
- Remove any person, body part, mannequin, hanger, tag gun, packaging, hand or prop. Apparel is shown as a neat ghost-mannequin (invisible form) front view, keeping its natural 3D shape; shoes, bags and accessories in a clean three-quarter front view.
- Soft, even studio lighting with true-to-life colour and neutral whites; a faint natural contact shadow directly under the product is allowed, nothing else.
- Fabric looks real: natural folds and weave texture, no plastic or CGI sheen.

STRICT EXCLUSIONS:
No added text, captions, prices, watermarks, borders, invented logos or brand marks, no extra products, no models, no coloured or textured background.`;

export function productMockupPrompt(p: MockupProduct) {
  const clean = (s = "", max = 200) => s.replace(/\s+/g, " ").trim().slice(0, max);
  const details = [
    `Name: ${clean(p.name)}`,
    p.brand && `Brand: ${clean(p.brand)}`,
    `Category: ${clean(p.category)}`,
    p.variant && `Variant: ${clean(p.variant)}`,
    p.colors && `Colours: ${clean(p.colors)}`,
    p.material && `Material: ${clean(p.material)}`,
  ].filter(Boolean);
  return `${PRODUCT_MOCKUP_PROMPT}\n\nMAIN PRODUCT (for identification only; the photo wins if they disagree):\n${details.join("\n")}`;
}
