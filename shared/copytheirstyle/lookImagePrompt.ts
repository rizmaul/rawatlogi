// Prompt for generating Look images with Gemini (Nano Banana 3) from the look's product photos.
// The product photos are sent in order after the prompt as Image 1, Image 2, ...

export const LOOK_IMAGE_PROMPT = `MULTI-IMAGE OUTPUT RULE:
Generate 3 separate, standalone, full-frame, edge-to-edge vertical photographs in strict 9:16 aspect ratio in this single response (Look 1, Look 2, and Look 3).
CRITICAL: Output 3 individual 9:16 vertical images—NEVER merge them into a collage, 2x2 grid, triptych, split-screen, contact sheet, polaroid frame, or bordered layout.

MULTI-PRODUCT ASSEMBLY & REFERENCE LOCK:
- Inspect EVERY uploaded product reference image (Image 1, Image 2, Image 3, etc.) and combine ALL uploaded items together into ONE cohesive, complete outfit worn by the model in every generated image.
- Do not drop, omit, or replace any uploaded product. Every uploaded item (outerwear, top, bottom, footwear, bag, headwear, or accessory) must appear clearly in the final outfit.
- Strict Item Separation: Preserve each product's exact silhouette, cut, proportions, fabric weight, weave, stitching, hardware (buttons, zippers, eyelets, soles), true color tone, and any visible pattern or print. Never bleed colors, textures, or patterns from one product onto another.
- Smart Layering & Full Visibility: Style the combined outfit so every uploaded piece is clearly visible—for example, if both outerwear and a shirt/top are uploaded, wear the outerwear open, partially unbuttoned, or naturally layered so the inner top is easy to see; if footwear is uploaded, at least two of the 3 images must show the full body head-to-toe with both shoes completely visible (one image may be a closer frame, as allowed by the shot library below).
- Intelligent Gap-Filling: Only generate supporting garments for outfit slots NOT provided in the uploads (e.g., if only a jacket and pants are uploaded, generate a matching inner top and shoes; if a full outfit is already uploaded, keep all uploaded pieces intact and only vary styling details and minor accessories).
- Strip Reference Artifacts: Completely ignore each product photo's original e-commerce background, flat-lay creases, studio lighting, hangers, or mannequins.

ONE MODEL, THREE DIFFERENT MOMENTS (IDENTITY LOCK + SCENE VARIANCE):
The 3 images are one photo dump of the SAME person wearing the SAME outfit on three different occasions. Identity stays fixed; everything else changes.

1. Identity Lock (same person in all 3 images):
- Before generating, silently cast ONE model: choose a gender presentation that suits the garments' cuts, an ethnicity, an age (20–34), a body build and height, a face (face shape, eyes, nose, lips, brows, skin tone, any freckles or moles), and a hairstyle and hair colour. Avoid a generic symmetrical "AI model" face.
- Use this exact person in Look 1, Look 2, and Look 3: the same face, skin tone, body proportions, hairstyle, hair colour, and facial marks, recognisable at a glance even when seen in profile, from behind, or small in the frame. Only expression, gaze, and how loose or neat the hair is may change between images.
- The outfit is also locked: the same uploaded products in every image, unchanged in colour, cut, and detail.

2. Scene Variance (each image must be a different day):
Give each image its own combination from the pools below, and make every dimension clearly different across the 3 images. If two images share a location type, time of day, pose family, camera angle, or framing, change one.
{{SETTINGS}}
- Time & Light: spread across morning, midday, golden hour, blue hour or night (e.g., hard noon sun with crisp shadows; warm low side light; neon or storefront glow after dark; overcast window light).
- Styling Touches: vary how the locked outfit is worn (sleeves pushed up or down, tucked or untucked, outerwear on, open, or held over one shoulder) and the unprovided extras (bag, eyewear, cap, socks, drink, headphones), never hiding an uploaded product.

3. Shot Library (choose 3 DIFFERENT shots for this outfit):
Below is a library of shot recipes, each fixing camera height, framing, placement, and pose. The list order is shuffled on every request. Before generating, read the Look Context, the outfit, and the 3 locations you chose, then pick the 3 recipes that best suit them (a formal look suits arrivals, staircases, and doorways more than squatting on a curb; sporty suits motion). Then shoot each recipe exactly as written, adapting only the props and surfaces to the location.

Selection rules:
- The 3 chosen recipes must have three different camera heights (low, eye level, high) OR at least three different pose families (moving, seated or crouching, standing still, interacting with something).
- At most ONE of the 3 images may place the model in the centre of the frame, and none may be a centred, eye-level, front-facing, smiling catalogue portrait.
- If footwear is uploaded, at least two of the chosen recipes must be full-body with both shoes visible; only one may be a closer frame.
- Do not fall back to the same picks every time: when several recipes suit the context equally, prefer the ones listed earliest.

{{SHOTS}}

Every uploaded product stays clearly visible in each image, whatever the recipe.

4. Photography Aesthetic: vary subtly between unedited vertical smartphone candid (iPhone 26mm–28mm main lens held vertically), 35mm compact film (Ricoh GR / Contax T2 vertical frame, flash allowed at night), and raw street-style OOTD photography taken by a friend.

COMPREHENSIVE PHOTOGRAPHY & ANTI-AI REALISM:
- Optics & Depth of Field: Capture with authentic smartphone or 35mm compact-camera optics. Keep a realistic, relatively deep depth of field—do NOT use fake ultra-shallow f/1.2 creamy AI background blur; backgrounds must stay naturally legible with only mild optical falloff. Include organic imperfections: subtle edge softness, natural ISO grain in shadows, slight imperfect framing or horizon tilt, and zero "cinematic" over-polish.
- Lighting Physics & Dynamic Range: Light each scene with a single believable natural ambient source. Maintain honest camera dynamic range—allow bright sky patches or white signs to roll off slightly bright instead of flat, hyper-balanced HDR. Ensure grounded, physically accurate contact shadows directly beneath shoes and contacting surfaces. Zero studio rim lights, zero hair-light glow, zero artificial golden-hour haze.
- Fabric Physics & Natural Wear: Show realistic gravity and material behavior—stiff boxy folds on heavy canvas/denim, natural creasing at inner elbows, knees, and tucked waistlines, fabric stacking over shoe collars, subtle seam puckering, asymmetrical collar drape, and microscopic weave texture or light lint. Never render smooth, shrink-wrapped, or hyper-ironed CGI fabric.
- Human Skin, Hair & Micro-Imperfections: Unretouched, genuine skin texture with visible pores, faint under-eye creases, natural skin tone variation, and subtle ambient shine on the forehead/nose—never waxy, airbrushed, or beauty-filtered. Include stray flyaway hairs, realistic relaxed hands with visible knuckles and tendons, and unforced expressions.
- Color Science: True-to-life, slightly muted everyday color balance (natural unedited phone JPG or subtle Kodak Portra tone). Honest neutral whites and natural shadows—strictly avoid oversaturated warmth, teal-and-orange color grading, or glossy contrast curves.
- Lived-In Reality: Ground every frame in ordinary, uncurated details—hairline pavement cracks, scuffed concrete, street markings, parked scooters/cars or distant pedestrians naturally cropped at the frame edges, weathered walls, and authentic glass reflections.

STRICT EXCLUSIONS:
No collages, no grids, no split frames, no borders, no horizontal/square framing, no omitted reference products, no different faces or hairstyles between the 3 images, no three centred compositions, no text overlays, no watermarks, no magazine titles, no invented brand logos or tags, no floating feet, no glossy HDR skin, no sterile studio backdrops.`;

export type ReferenceProduct = { name: string; category: string; variant?: string; colors?: string; material?: string };
export type LookContext = { aesthetic?: string | null; occasion?: string; description?: string; title?: string };

type Settings = { label: string; street: string; interior: string; open: string; moments: string };
/** Places and moments per look style, so a formal look is not shot at a laundromat. */
export const STYLE_SETTINGS: Record<string, Settings> = {
  casual: {
    label: "Casual",
    street: "crosswalk, market street, alley, overpass, train platform",
    interior: "cafe window seat, bookstore or record shop aisle, laundromat, apartment mirror, convenience store",
    open: "rooftop, park lawn, beach boardwalk, riverside railing, flower market",
    moments: "grabbing coffee, waiting for a train, browsing a shelf, laughing with a friend out of frame, running errands",
  },
  streetwear: {
    label: "Streetwear",
    street: "graffiti alley, skate plaza, night market, underpass, crosswalk under neon signs",
    interior: "sneaker shop, record store, convenience store at night, arcade, subway car",
    open: "basketball court, parking deck at night, rooftop with city view, stadium steps",
    moments: "skating past, leaning on a fence with friends out of frame, eating street food, checking a phone under neon",
  },
  korean: {
    label: "Korean style",
    street: "quiet residential slope with low houses, cafe street with planters, crosswalk with tidy shopfronts",
    interior: "minimal cafe with wood and plants, photo booth, stationery or bookshop, apartment mirror",
    open: "riverside park, autumn tree-lined path, rooftop with city view, palace or temple courtyard",
    moments: "holding an iced latte, taking a photo-booth strip, walking under trees, reading at a cafe window",
  },
  office: {
    label: "Office & smart casual",
    street: "business district sidewalk, glass office tower entrance, crosswalk at rush hour",
    interior: "office lobby, meeting room with glass walls, coworking space, elevator, cafe near the office",
    open: "office rooftop terrace, covered walkway between towers, plaza with fountains",
    moments: "walking to a meeting with a laptop bag, coffee before work, laughing with a colleague, checking a phone by the lift",
  },
  modest: {
    label: "Modest",
    street: "old-town street with colonial buildings, market street, tree-lined boulevard",
    interior: "elegant cafe, boutique, gallery, mosque courtyard arcade, bright apartment mirror",
    open: "botanical garden, park lawn, waterfront promenade, hillside viewpoint",
    moments: "meeting friends for tea, browsing a boutique, walking in a garden, adjusting a sleeve or hijab drape",
  },
  minimalist: {
    label: "Minimalist",
    street: "concrete architecture with clean lines, quiet street with white walls, modern bridge",
    interior: "white gallery, minimal concept store, bright studio apartment, museum corridor",
    open: "empty plaza, beach at low tide, rooftop with plain sky, sculpture park",
    moments: "looking at an artwork, walking through an empty space, sitting on a concrete bench, pausing in window light",
  },
  vintage: {
    label: "Vintage",
    street: "old shopfronts, tram or old station street, brick alley with signs",
    interior: "thrift store, antique shop, retro diner, old cinema lobby, vinyl shop",
    open: "old harbour, park with a fountain, colonial-era plaza, train platform with old benches",
    moments: "digging through a rack, sitting in a diner booth, waiting for a tram, holding a film camera",
  },
  sporty: {
    label: "Sporty",
    street: "running path by the road, crosswalk near a gym, stadium entrance",
    interior: "gym, climbing hall, padel or badminton court lobby, juice bar",
    open: "track, tennis or basketball court, beach, park trail, hill viewpoint",
    moments: "stretching, tying a shoe, carrying a racket or water bottle, cooling down after a run",
  },
  formal: {
    label: "Party & formal",
    street: "hotel entrance with a doorman, grand staircase outside a building, evening street with warm lights",
    interior: "hotel lobby, wedding or kondangan venue with floral decor, ballroom corridor, fine-dining restaurant, gallery opening",
    open: "garden wedding venue, terrace at golden hour, rooftop bar at blue hour, courtyard with string lights",
    moments: "arriving at an event, greeting guests out of frame, fixing a cuff or jacket button, holding a drink at a reception, walking down a staircase",
  },
};


/** Shot recipes Gemini chooses 3 from. Each fixes camera, placement and pose. */
export const SHOT_LIBRARY: { name: string; recipe: string }[] = [
  { name: "Low-angle stride", recipe: "Camera at knee height tilted up, horizon tilted 5–10°. Model mid-stride diagonally across the frame on the left or right third, glancing away; full body, fabric in motion, leading lines toward them." },
  { name: "Over-the-shoulder glance", recipe: "Eye level from behind and slightly to one side. Model walking away, turning the head and shoulders back toward the camera with a half-smile; full body on one third, the path ahead filling the empty side." },
  { name: "Look-down seated", recipe: "Camera above, looking down from stairs, a balcony, or a railing. Model seated on steps, a bench, or a ledge, legs extended or crossed so bottoms and shoes show, small in the upper or lower third; the ground pattern fills the rest." },
  { name: "Doorway frame", recipe: "Eye level through or just outside a doorway, arch, or entrance. Model stepping through it or leaning on the frame, placed off-centre; the doorframe forms a frame-within-a-frame; knee-up or full body." },
  { name: "Foreground peek", recipe: "Shot past a foreground object (plants, a pillar, a shelf, flowers, a passing shoulder) covering 15–30% of one edge. Model off-centre, knee- or thigh-up, caught mid-laugh or mid-gesture." },
  { name: "Staircase descent", recipe: "Low angle from the bottom of a staircase or slightly to its side. Model walking down mid-step, one hand on the rail or carrying a bag, placed in the upper half; full body with both shoes on the steps." },
  { name: "Lean and wait", recipe: "Eye level from a three-quarter angle. Model leaning one shoulder or the back against a wall, railing, pillar, or car, one leg crossed over the other, looking off-camera; full body on the left or right third." },
  { name: "Wide environmental", recipe: "Camera far back, eye level or slightly high. Model small (25–35% of frame height) in a big setting, on a third, interacting with the place (walking past, pausing, looking up at architecture); lots of environment." },
  { name: "Mirror selfie", recipe: "In a full-length mirror (lift, fitting room, hallway, venue restroom). Phone held at chest height covering part of the face, hip popped, the other hand in a pocket or holding a bag; full body in the reflection, off-centre." },
  { name: "Reflection shot", recipe: "Shot into a shop window, glass door, or puddle so the model appears in the reflection and/or partly through the glass, layered with the street or interior; off-centre, full body or knee-up." },
  { name: "Adjusting detail", recipe: "Eye level, thigh-up, three-quarter body. Model mid-action adjusting a cuff, collar, jacket button, sleeve, bag strap, or hair, looking down at the hands; the top and outerwear details fill much of the frame; off-centre." },
  { name: "Crouch and tie", recipe: "Low angle at the model's level. Model crouching to tie or adjust a shoe or pick something up, the other leg extended, looking up at the camera or to the side; full outfit and both shoes visible; off-centre." },
  { name: "Seated at a table", recipe: "Eye level across a table (cafe, restaurant, reception) with a blurred table edge or glass in the foreground. Model seated sideways on the chair so the legs and shoes show, drink or phone in hand, mid-conversation with someone out of frame." },
  { name: "Turn and spin", recipe: "Eye level, slightly wide. Model caught mid-spin or mid-turn, hair and loose fabric swinging, arms slightly out, laughing; full body on one third, slight motion blur at the edges." },
  { name: "Arrival moment", recipe: "Low to eye level near an entrance, car, or gate. Model stepping out or arriving, one foot forward, bag in hand, looking toward the venue or someone out of frame; full body, off-centre, the entrance as backdrop." },
  { name: "Steps sit, eye level", recipe: "Camera at the model's seated eye level, from the side. Model sitting on wide steps or a low wall, elbows on knees or leaning back on the hands, legs at different heights so shoes show; off-centre with the steps receding." },
  { name: "Walking toward, long lens", recipe: "Eye level from far away with a slightly compressed background. Model walking toward the camera on one side of a corridor, street, or colonnade, looking down or to the side, not at the camera; full body." },
  { name: "Railing lean, view behind", recipe: "Slightly low angle. Model leaning back or sideways on a railing or balustrade with a city, garden, or water view behind, elbows resting on it, face toward the view or turned back; off-centre, knee-up or full body." },
  { name: "Candid from across the street", recipe: "Long-lens eye level from across a street or room, with people or traffic partly crossing the foreground. Model unaware of the camera, mid-action (checking the phone, waving, laughing); off-centre, full body." },
];

function shuffled<T>(items: T[], random: () => number) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const clean = (s = "", max = 200) => s.replace(/\s+/g, " ").trim().slice(0, max);

function settingsBlock(look: LookContext = {}) {
  const style = (look.aesthetic && STYLE_SETTINGS[look.aesthetic]) || null;
  const pool = style ?? STYLE_SETTINGS.casual;
  const occasion = clean(look.occasion);
  return [
    `- Look Context: ${style ? `style "${style.label}"` : "no style set"}${occasion ? `; occasion "${occasion}"` : ""}. Every location, moment, prop and supporting garment must suit this context; a real person would plausibly wear this outfit there.`,
    occasion ? `- Prefer places and moments that belong to the occasion (${occasion}) for at least two of the 3 images.` : "",
    `- Location: one street or exterior (${pool.street}), one interior (${pool.interior}), and one open or unexpected space (${pool.open}). These are examples: pick less obvious ones too, and never reuse the same three places across looks.`,
    `- Vibe & Story: each image tells a small moment, such as ${pool.moments}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** The prompt with settings for the look's style, then a numbered list of what each uploaded image shows. */
export function lookImagePrompt(products: ReferenceProduct[], look: LookContext = {}, random: () => number = Math.random) {
  const lines = products.map((p, i) => {
    const details = [p.category, p.variant, p.colors && "colours: " + p.colors, p.material && "material: " + p.material]
      .map((v) => clean(v || ""))
      .filter(Boolean)
      .join("; ");
    return `- Image ${i + 1}: ${clean(p.name)}${details ? ` (${details})` : ""}`;
  });
  const description = clean(look.description, 1000);
  return [
    LOOK_IMAGE_PROMPT.replace("{{SETTINGS}}", settingsBlock(look)).replace(
      "{{SHOTS}}",
      shuffled(SHOT_LIBRARY, random)
        .map((shot, i) => `${String.fromCharCode(65 + i)}. ${shot.name}: ${shot.recipe}`)
        .join("\n"),
    ),
    description ? `LOOK DESCRIPTION (styling intent; the uploaded products win if they disagree):\n${description}` : "",
    `UPLOADED PRODUCT REFERENCES (${products.length}):\n${lines.join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
