import crypto from 'node:crypto';
import type {
  CombinedDetectedItem,
  CombinedProjectResult,
  ConfidenceLevel,
  DifficultyLevel,
  PlasticChatResponse,
  PlasticType,
  ProjectRecommendation,
  RecommendationCategory,
  RecyclingEligibility,
  ScanAnalysisResult,
} from '../src/types/replast.ts';

const SARVAM_ENDPOINT = 'https://api.sarvam.ai/v2/chat/completions';
const SARVAM_STT_ENDPOINT = 'https://api.sarvam.ai/speech-to-text';
const SARVAM_TTS_ENDPOINT = 'https://api.sarvam.ai/text-to-speech';
const SARVAM_MODEL = 'glm5.3-flash';
const SARVAM_STT_MODEL = 'saaras:v4';
const SARVAM_TTS_MODEL = 'bulbul:v3';
const REQUEST_TIMEOUT_MS = 65000;

const VALID_PLASTIC_TYPES: ReadonlySet<PlasticType> = new Set([
  'PET',
  'HDPE',
  'PVC',
  'LDPE',
  'PP',
  'PS',
  'OTHER',
  'UNKNOWN',
]);

const VALID_ELIGIBILITY: ReadonlySet<RecyclingEligibility> = new Set([
  'Commonly Curbside Recyclable',
  'Check Local Drop-Off',
  'Rarely Accepted Curbside',
  'Uncertain',
]);

const UNSAFE_THERMAL_CHEMICAL_PATTERN =
  /\b(melt(?:ing|ed|s)?|burn(?:ing|ed|t|s)?|incinerat(?:e|ing|ed)|torch(?:ing|ed)?|open flame|candle flame|heat\s*gun|soldering\s*iron|ironing\s*plastic|hot\s*knife|hot\s*wire|oven\s*bake|shrinking\s*in\s*oven|aceton(?:e)?|chloroform|methylene\s*chloride|chemical\s*(?:treat|dissolv|solvent|weld)|toxic\s*fumes)\b/i;

const UNSAFE_FOOD_CONTACT_PATTERN =
  /\b(boil(?:ing)?\s*(?:water|liquid)|hot\s*(?:coffee|tea|soup|oil|food)\s*(?:storage|cup|container)|baby\s*bottle|infant\s*feeding|microwave\s*(?:in|the)\s*(?:container|plastic)|reheat\s*food\s*in)\b/i;

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'your',
  'this',
  'that',
  'using',
  'made',
  'make',
  'clean',
  'plastic',
  'item',
  'container',
  'bottle',
  'project',
  'simple',
  'easy',
  'diy',
]);

export class SarvamApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'SarvamApiError';
    this.status = status;
    this.code = code;
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function clampString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return fallback;
  }
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1)}…` : trimmed;
}

function sanitizeStringArray(
  value: unknown,
  fallback: string[],
  maxItems = 14,
  maxLen = 280,
): string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }
  const cleaned = value
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => clampString(entry, '', maxLen))
    .filter(
      (entry) =>
        entry.length > 0 &&
        !UNSAFE_THERMAL_CHEMICAL_PATTERN.test(entry) &&
        !UNSAFE_FOOD_CONTACT_PATTERN.test(entry),
    )
    .slice(0, maxItems);

  return cleaned.length > 0 ? cleaned : fallback;
}

function containsUnsafeInstructions(obj: Record<string, unknown>): boolean {
  const fieldsToCheck: unknown[] = [
    obj.project_name,
    obj.name,
    obj.description,
    obj.expected_result,
    obj.expectedResult,
    obj.step_by_step_instructions,
    obj.steps,
    obj.materials_required,
    obj.requiredMaterials,
  ];

  const combined = fieldsToCheck
    .map((v) => {
      if (typeof v === 'string') return v;
      if (Array.isArray(v)) return v.filter((x) => typeof x === 'string').join(' ');
      return '';
    })
    .join(' ');

  return (
    UNSAFE_THERMAL_CHEMICAL_PATTERN.test(combined) ||
    UNSAFE_FOOD_CONTACT_PATTERN.test(combined)
  );
}

function normalizePlasticType(value: unknown): PlasticType {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if (VALID_PLASTIC_TYPES.has(upper as PlasticType)) {
      return upper as PlasticType;
    }
    if (upper.includes('PET')) return 'PET';
    if (upper.includes('HDPE')) return 'HDPE';
    if (upper.includes('PVC')) return 'PVC';
    if (upper.includes('LDPE')) return 'LDPE';
    if (upper === 'PP' || upper.includes('POLYPROPYLENE')) return 'PP';
    if (upper === 'PS' || upper.includes('POLYSTYRENE') || upper.includes('STYROFOAM')) return 'PS';
    if (upper.includes('OTHER') || upper.includes('MIXED')) return 'OTHER';
  }
  return 'UNKNOWN';
}

function defaultResinCode(plasticType: PlasticType): string {
  switch (plasticType) {
    case 'PET':
      return '#1 PET';
    case 'HDPE':
      return '#2 HDPE';
    case 'PVC':
      return '#3 PVC';
    case 'LDPE':
      return '#4 LDPE';
    case 'PP':
      return '#5 PP';
    case 'PS':
      return '#6 PS';
    case 'OTHER':
      return '#7 Other';
    default:
      return 'Unknown';
  }
}

function normalizeConfidence(value: unknown): ConfidenceLevel {
  if (typeof value === 'string') {
    const formatted = value.trim().toLowerCase();
    if (formatted === 'high') return 'High';
    if (formatted === 'medium') return 'Medium';
    if (formatted === 'low') return 'Low';
    if (formatted === 'uncertain') return 'Uncertain';
  }
  return 'Uncertain';
}

function normalizeDifficulty(value: unknown): DifficultyLevel {
  if (typeof value === 'string') {
    const formatted = value.trim().toLowerCase();
    if (formatted === 'easy' || formatted.includes('beginner')) return 'Easy';
    if (formatted === 'medium' || formatted.includes('intermediate')) return 'Medium';
    if (formatted === 'hard' || formatted.includes('advanced')) return 'Hard';
  }
  return 'Easy';
}

function normalizeEligibility(value: unknown): RecyclingEligibility {
  if (typeof value === 'string' && VALID_ELIGIBILITY.has(value.trim() as RecyclingEligibility)) {
    return value.trim() as RecyclingEligibility;
  }
  return 'Uncertain';
}

function extractConceptTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  return new Set(tokens);
}

function areRecommendationsTooSimilar(a: ProjectRecommendation, b: ProjectRecommendation): boolean {
  const nameA = a.name.toLowerCase().trim();
  const nameB = b.name.toLowerCase().trim();
  if (nameA === nameB) return true;

  const tokensA = extractConceptTokens(a.name);
  const tokensB = extractConceptTokens(b.name);
  if (tokensA.size === 0 || tokensB.size === 0) return false;

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  const jaccard = overlap / (tokensA.size + tokensB.size - overlap);
  if (jaccard >= 0.55) return true;

  const descTokensA = extractConceptTokens(`${a.name} ${a.description}`);
  const descTokensB = extractConceptTokens(`${b.name} ${b.description}`);
  let descOverlap = 0;
  for (const t of descTokensA) {
    if (descTokensB.has(t)) descOverlap++;
  }
  const descJaccard = descOverlap / Math.max(1, descTokensA.size + descTokensB.size - descOverlap);
  return descJaccard >= 0.52;
}

function deduplicateRecommendations(
  items: ProjectRecommendation[],
  existingPool: ProjectRecommendation[] = [],
): ProjectRecommendation[] {
  const unique: ProjectRecommendation[] = [];
  for (const candidate of items) {
    const collides = [...existingPool, ...unique].some((prev) =>
      areRecommendationsTooSimilar(prev, candidate),
    );
    if (!collides) {
      unique.push(candidate);
    }
  }
  return unique;
}

function withMirrorFields(rec: ProjectRecommendation): ProjectRecommendation {
  return {
    ...rec,
    project_name: rec.name,
    materials_required: rec.requiredMaterials,
    estimated_time: rec.estimatedTime,
    step_by_step_instructions: rec.steps,
    safety_precautions: rec.safetyNotes,
    ...(rec.expectedResult ? { expected_result: rec.expectedResult } : {}),
    ...(rec.visualImagePrompt ? { visual_image_prompt: rec.visualImagePrompt } : {}),
  };
}

function sanitizeRecommendation(
  raw: unknown,
  category: RecommendationCategory,
  defaultPlasticTypes: string[],
  requireUpcycleDetail = false,
): ProjectRecommendation | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (containsUnsafeInstructions(obj)) {
    return null;
  }

  const name = clampString(obj.project_name ?? obj.name, '', 140);
  const description = clampString(obj.description, '', 900);
  if (!name || !description) {
    return null;
  }

  const materials = sanitizeStringArray(
    obj.materials_required ?? obj.requiredMaterials,
    ['Washed plastic item', 'Mild dish soap', 'Heavy-duty scissors'],
    14,
    140,
  );
  const steps = sanitizeStringArray(
    obj.step_by_step_instructions ?? obj.steps,
    [
      'Wash the item thoroughly with warm soapy water and air-dry completely.',
      'Measure and mark cutting or assembly lines carefully with a fine marker.',
      'Assemble or finish edges safely with tape or sandpaper.',
    ],
    14,
    280,
  );

  // Reject vague single-step filler for upcycling projects
  if (requireUpcycleDetail && steps.length < 3) {
    return null;
  }

  const estimatedTime = clampString(obj.estimated_time ?? obj.estimatedTime, '20 mins', 60);
  const safetyNotes = clampString(
    obj.safety_precautions ?? obj.safetyNotes,
    'Wash thoroughly before handling. Cut away from your hands and cover trimmed edges with cloth tape or sand smooth by hand—never burn, melt, or chemically treat plastic.',
    500,
  );
  const expectedResult = clampString(
    obj.expected_result ?? obj.expectedResult,
    '',
    350,
  );
  const visualImagePrompt = clampString(
    obj.visual_image_prompt ?? obj.visualImagePrompt,
    '',
    450,
  );

  const base: ProjectRecommendation = {
    id: makeId(category.toLowerCase()),
    name,
    category,
    description,
    difficulty: normalizeDifficulty(obj.difficulty),
    estimatedTime,
    requiredMaterials: materials,
    steps,
    safetyNotes,
    ...(expectedResult ? { expectedResult } : {}),
    ...(visualImagePrompt ? { visualImagePrompt } : {}),
    plasticTypes: Array.isArray(obj.plasticTypes)
      ? sanitizeStringArray(obj.plasticTypes, defaultPlasticTypes, 6, 30)
      : defaultPlasticTypes,
  };

  return withMirrorFields(base);
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall back to balanced-brace extraction if the model included surrounding prose.
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = cleaned.slice(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }

  throw new SarvamApiError(
    'The AI response could not be parsed as structured JSON. Please retry with a clearer photo.',
    502,
    'INVALID_AI_RESPONSE',
  );
}

function getSarvamApiKey(): string {
  const raw = process.env.SARVAM_API_KEY?.trim() || '';
  return raw.replace(/^["']|["']$/g, '').trim();
}

async function callSarvamChatCompletions(messages: unknown[]): Promise<string> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    throw new SarvamApiError(
      'SARVAM_API_KEY is not configured on the server. Add your Sarvam AI key in Settings → Secrets to run live waste analysis.',
      503,
      'MISSING_API_KEY',
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(SARVAM_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        model: SARVAM_MODEL,
        messages,
        temperature: 0.35,
        max_tokens: 6000,
        reasoning_effort: 'low',
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      if (response.status === 429) {
        throw new SarvamApiError(
          'Sarvam AI rate limit reached. Please wait a few seconds before scanning again.',
          429,
          'UPSTREAM_RATE_LIMIT',
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new SarvamApiError(
          'Sarvam AI rejected the server API key. Verify SARVAM_API_KEY in Settings → Secrets.',
          502,
          'UPSTREAM_AUTH_ERROR',
        );
      }
      throw new SarvamApiError(
        `Sarvam AI request failed (HTTP ${response.status}). ${errorText.slice(0, 180)}`.trim(),
        502,
        'UPSTREAM_ERROR',
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    };
    const content = payload.choices?.[0]?.message?.content;

    if (typeof content === 'string' && content.trim()) {
      return content;
    }
    if (Array.isArray(content)) {
      const text = content
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('\n')
        .trim();
      if (text) return text;
    }

    throw new SarvamApiError('Sarvam AI returned an empty response. Please try again.', 502, 'EMPTY_AI_RESPONSE');
  } catch (err) {
    if (err instanceof SarvamApiError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new SarvamApiError(
        'Analysis timed out waiting for Sarvam AI. Try a smaller or clearer image.',
        504,
        'UPSTREAM_TIMEOUT',
      );
    }
    throw new SarvamApiError(
      'Unable to reach Sarvam AI service right now. Please try again shortly.',
      502,
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeout);
  }
}

type ObjectMorphology = 'bottle' | 'handled_jug' | 'tub_jar' | 'tray_clamshell' | 'film_bag' | 'rigid_general';

function inferObjectMorphology(objectName: string, shape: string): ObjectMorphology {
  const combined = `${objectName} ${shape}`.toLowerCase();
  if (/\b(jug|detergent|milk\s*jug|bleach|handle|jerrycan|gallon)\b/.test(combined)) {
    return 'handled_jug';
  }
  if (/\b(bottle|flask|spray|dispenser|squeeze|shampoo)\b/.test(combined)) {
    return 'bottle';
  }
  if (/\b(bag|pouch|film|wrapper|wrap|sachet|mailer)\b/.test(combined)) {
    return 'film_bag';
  }
  if (/\b(clamshell|tray|blister|takeout|take-out|lid|plate)\b/.test(combined)) {
    return 'tray_clamshell';
  }
  if (/\b(tub|yogurt|jar|cup|bucket|pail|pot|bowl|canister)\b/.test(combined)) {
    return 'tub_jar';
  }
  return 'rigid_general';
}

function getMorphologyFallbackReuse(
  morphology: ObjectMorphology,
  objectName: string,
  plasticTags: string[],
): ProjectRecommendation[] {
  const templates: Record<ObjectMorphology, Array<Omit<ProjectRecommendation, 'id' | 'category'>>> = {
    bottle: [
      {
        name: `Measured Dry-Pantry Funnel & Pour Dispenser (${objectName})`,
        description: `Wash and air-dry the ${objectName} completely, then use its narrow screw-neck spout to store and cleanly pour non-food household dry goods like laundry scent beads, birdseed, or sidewalk salt.`,
        difficulty: 'Easy',
        estimatedTime: '5 mins',
        requiredMaterials: [objectName, 'Warm soapy water', 'Paper funnel', 'Permanent marker'],
        steps: [
          'Wash the interior twice with warm water and mild dish soap, then invert on a drying rack until bone-dry.',
          'Label the exterior clearly with contents and date using a permanent marker.',
          'Fill through a rolled paper funnel and seal tightly with the original screw cap.',
        ],
        safetyNotes: 'Never store edible grains, spices, or beverages in a bottle that originally held non-food chemicals.',
      },
      {
        name: `Refillable Plant Mist or Root-Watering Reservoir`,
        description: `Use the intact screw-neck geometry of the ${objectName} as a controlled watering bottle for indoor potted plants or patio seedlings.`,
        difficulty: 'Easy',
        estimatedTime: '5 mins',
        requiredMaterials: [objectName, 'Clean tap water', 'Optional watering-spike cap'],
        steps: [
          'Rinse the bottle thoroughly with clean water so no residue reaches plant roots.',
          'Fill with room-temperature water and fit a standard bottle-thread watering nozzle or loosen the cap slightly for slow pours.',
          'Aim the narrow neck directly under foliage to water soil without splashing leaves.',
        ],
        safetyNotes: 'Do not leave thin clear bottles sitting in intense direct sun where water could overheat roots.',
      },
    ],
    handled_jug: [
      {
        name: `Ergonomic Garage or Garden Carrying Caddy`,
        description: `Keep the molded side handle and rigid walls of the ${objectName} intact to store and carry non-food granules such as ice-melt salt, potting grit, or wild birdseed.`,
        difficulty: 'Easy',
        estimatedTime: '8 mins',
        requiredMaterials: [objectName, 'Warm water', 'Wide-mouth funnel', 'Waterproof label'],
        steps: [
          'Triple-rinse the jug until all original soap or liquid suds disappear, then drain completely overnight.',
          'Apply a clear waterproof label covering the old product text.',
          'Refill using a funnel and pour effortlessly using the built-in handle.',
        ],
        safetyNotes: 'Strictly for non-food outdoor or workshop materials; never use former detergent jugs for drinking water or pet food.',
      },
      {
        name: `Weighted Doorstop or Exercise Sand Kettle`,
        description: `Leverage the sturdy handle and broad stable base of the ${objectName} by filling it with dry play sand or gravel as a heavy patio umbrella anchor or doorstop.`,
        difficulty: 'Easy',
        estimatedTime: '10 mins',
        requiredMaterials: [objectName, 'Dry sand or fine pea gravel', 'Funnel', 'Duct tape'],
        steps: [
          'Dry the empty jug completely so added sand does not clump.',
          'Pour dry sand or gravel inside using a paper funnel until the jug reaches your desired weight.',
          'Screw the cap on tightly and wrap a strip of duct tape around the cap seam to prevent accidental opening.',
        ],
        safetyNotes: 'Check the handle for stress cracks before lifting heavy loads.',
      },
    ],
    tub_jar: [
      {
        name: `Snap-Lid Hardware & Fastener Organizer`,
        description: `Reuse the wide opening and tight-fitting lid of the ${objectName} to keep screws, washers, picture hooks, or sewing bobbins dust-free and stackable.`,
        difficulty: 'Easy',
        estimatedTime: '5 mins',
        requiredMaterials: [objectName, 'Dish soap', 'Masking tape label'],
        steps: [
          'Wash the tub and lid with warm soapy water and wipe completely dry.',
          'Place a strip of masking tape on the lid and side wall to label the contents.',
          'Fill with sorted hardware and stack tubs neatly inside a drawer or shelf.',
        ],
        safetyNotes: 'Dry thoroughly before storing metal screws or nails to prevent rust.',
      },
      {
        name: `Drip-Free Paint Brush Soaking & Mixing Cup`,
        description: `Use the rigid, wide-rimmed ${objectName} during home touch-up painting as a disposable-free water rinse cup or small latex paint decanting pot.`,
        difficulty: 'Easy',
        estimatedTime: '3 mins',
        requiredMaterials: [objectName, 'Masking tape'],
        steps: [
          'Rinse clean and dry the interior.',
          'Stretch a single strip of masking tape across one-third of the rim to act as a clean brush-wiping edge.',
          'Pour water or water-based craft paint inside, then wash out promptly before paint cures.',
        ],
        safetyNotes: 'Only use for water-based acrylic or latex paints—solvent-based thinners can soften or dissolve plastic.',
      },
    ],
    tray_clamshell: [
      {
        name: `Hinged Mini Seed-Starter Humidity Dome`,
        description: `Use the existing hinged lid and shallow base of the ${objectName} as a tabletop greenhouse tray for germinating basil, parsley, or flower seeds.`,
        difficulty: 'Easy',
        estimatedTime: '10 mins',
        requiredMaterials: [objectName, 'Damp seed-starting mix', 'Thumbtack', 'Seeds'],
        steps: [
          'Wash the clamshell in cool soapy water and wipe dry.',
          'Place the bottom tray on a wooden cutting board and press 4 small drainage pinholes in the base corners.',
          'Add 3 cm of damp potting mix, sow seeds lightly, close the hinged lid to trap humidity, and set on a shallow saucer.',
        ],
        safetyNotes: 'Brace against wood when poking drainage holes and keep away from high heat.',
      },
      {
        name: `Small-Parts Assembly & Puzzle Sorting Tray`,
        description: `Reuse the flat, raised-rim geometry of the ${objectName} to hold LEGO pieces, watch screws, or jewelry beads while working so parts never roll off the table.`,
        difficulty: 'Easy',
        estimatedTime: '3 mins',
        requiredMaterials: [objectName, 'Soft cloth', 'Optional felt scrap'],
        steps: [
          'Wash away any food oils or adhesive residue and dry with a lint-free cloth.',
          'Optionally lay a cut rectangle of scrap felt in the tray to keep tiny parts from sliding.',
          'Close the hinged lid if pausing mid-project to protect parts from dust.',
        ],
        safetyNotes: 'Check for sharp split corners before handing to young children.',
      },
    ],
    film_bag: [
      {
        name: `Reusable Cushioning & Fragile-Item Packing Wrap`,
        description: `Keep the clean, flexible ${objectName} folded in a closet drawer to pad fragile ceramics or fill shipping box voids without buying bubble wrap.`,
        difficulty: 'Easy',
        estimatedTime: '2 mins',
        requiredMaterials: [objectName],
        steps: [
          'Shake out crumbs or dust and verify the film is completely dry.',
          'Smooth flat and fold into a compact square for storage.',
          'Crumple or wrap snugly around glassware or boxed parcels when shipping or moving.',
        ],
        safetyNotes: 'Keep plastic bags and films safely out of reach of babies, toddlers, and pets.',
      },
      {
        name: `Wet-Umbrella or Muddy-Shoe Travel Sleeve`,
        description: `Repurpose the waterproof ${objectName} inside a backpack or car trunk to isolate wet rain gear, muddy trail shoes, or damp swimwear.`,
        difficulty: 'Easy',
        estimatedTime: '2 mins',
        requiredMaterials: [objectName, 'Rubber band or binder clip'],
        steps: [
          'Check the seams for holes and wipe the inside dry if needed.',
          'Slip wet or muddy items inside and fold the top edge over twice.',
          'Secure the folded cuff with a rubber band or binder clip.',
        ],
        safetyNotes: 'Air out damp bags promptly after returning home to avoid mildew.',
      },
    ],
    rigid_general: [
      {
        name: `Drawer Compartment Divider Bin`,
        description: `Place the clean ${objectName} directly inside a desk, bathroom, or utility drawer to corral loose batteries, tape rolls, or hair ties.`,
        difficulty: 'Easy',
        estimatedTime: '5 mins',
        requiredMaterials: [objectName, 'Non-slip shelf liner scrap'],
        steps: [
          'Wash thoroughly with dish soap and dry completely.',
          'Place a small square of shelf liner underneath if the container slides inside the drawer.',
          'Group similar small items inside so drawers stay organized.',
        ],
        safetyNotes: 'Do not use cracked or brittle pieces where sharp edges could snag fingers.',
      },
      {
        name: `Outdoor Garden Tool & Twine Catch-All`,
        description: `Keep the sturdy ${objectName} on a potting bench or shed shelf to hold plant tags, garden twine, and pruning clips upright and dry.`,
        difficulty: 'Easy',
        estimatedTime: '5 mins',
        requiredMaterials: [objectName, 'Permanent marker'],
        steps: [
          'Rinse clean and dry outdoors.',
          'Label the front with what tools belong inside.',
          'Store upright in a shaded shed or porch corner.',
        ],
        safetyNotes: 'Keep out of prolonged UV sunlight if the plastic is thin so it does not become brittle.',
      },
    ],
  };

  return templates[morphology].map((t) =>
    withMirrorFields({
      ...t,
      id: makeId('reuse'),
      category: 'Reuse',
      plasticTypes: plasticTags,
    }),
  );
}

function getMorphologyFallbackUpcycles(
  morphology: ObjectMorphology,
  objectName: string,
  plasticTags: string[],
): ProjectRecommendation[] {
  const templates: Record<ObjectMorphology, Array<Omit<ProjectRecommendation, 'id' | 'category'>>> = {
    bottle: [
      {
        name: `Inverted Capillary Self-Watering Herb Planter`,
        description: `Cut the ${objectName} around its waist and invert the neck into the lower reservoir with a cotton wick to hydrate kitchen basil or mint steadily.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Heavy-duty scissors', 'Cotton twine (20 cm)', 'Cloth masking tape', 'Potting mix & herb cutting'],
        steps: [
          'Wash and dry the bottle thoroughly, removing loose external labels.',
          'Mark a straight ring just above the halfway point and cut cleanly around the circumference with scissors.',
          'Fold cloth tape over the raw cut rim of the bottom reservoir so no sharp plastic edge is exposed.',
          'Poke a 5 mm hole in the screw cap on a wooden board, thread the cotton wick halfway through, and screw the cap onto the inverted top cone.',
          'Fill the bottom cup with water, seat the inverted cone inside, add moist potting soil, and plant your herb.',
        ],
        safetyNotes: 'Cut away from your fingers and tape the trimmed rim—never heat or melt edges to smooth them.',
        expectedResult: 'A two-part transparent tabletop planter with a visible water gauge that keeps soil evenly moist for 4–6 days.',
        visualImagePrompt: `Studio photo of a clear ${objectName} cut in half and inverted into a self-watering herb planter with a white cotton wick and fresh basil leaves on a sunlit wooden windowsill.`,
      },
      {
        name: `Hanging Wooden-Dowel Patio Bird Feeder`,
        description: `Convert the tall cylindrical body of the ${objectName} into a rain-shielded seed feeder with wooden chopstick perches and side feeding ports.`,
        difficulty: 'Easy',
        estimatedTime: '25 mins',
        requiredMaterials: [objectName, '2 wooden chopsticks or dowels', 'Jute twine', 'Scissors & craft knife', 'Cloth tape', 'Birdseed'],
        steps: [
          'Wash and dry the bottle completely so birdseed stays dry.',
          'Cut two opposite 8 mm holes 5 cm from the base and push a wooden dowel cleanly through as a perch; repeat 4 cm higher rotated 90 degrees.',
          'Cut 2.5 cm arch feeding windows 3 cm above each dowel end and tape the lower rim of each window.',
          'Tie jute twine snugly below the bottle neck collar for hanging.',
          'Pour birdseed in through a paper funnel, tighten the screw cap, and hang outdoors.',
        ],
        safetyNotes: 'Cover every cut feeding window edge with weather-resistant tape so birds are protected from sharp plastic.',
        expectedResult: 'A weather-tight hanging feeder dispensing seed onto two crossed wooden perches.',
        visualImagePrompt: `Outdoor garden photo of an upcycled ${objectName} bird feeder hanging from a leafy branch with crossed wooden dowel perches and wild birdseed inside.`,
      },
      {
        name: `Zippered Twin-Base Travel Toiletry Capsule`,
        description: `Join the sturdy domed bottom cups of two similar bottles with a glued fabric zipper or overlapping friction sleeve to store headphones, bandages, or travel toiletries.`,
        difficulty: 'Medium',
        estimatedTime: '30 mins',
        requiredMaterials: [objectName, 'Matching bottle base (optional) or original upper collar', '20 cm nylon zipper or wide elastic band', 'Craft glue (cold-setting)', 'Scissors'],
        steps: [
          'Wash and dry the bottle, then mark a neat cut line 7 cm above the base.',
          'Trim the upper neck piece 7 cm below the shoulder or pair with a second cut base of the same diameter.',
          'Lightly scuff the outer rim with fine sandpaper for better adhesion and tape the inner cut edge.',
          'Apply a thin bead of cold-setting craft glue along the outer rim and press the zipper fabric tape firmly around both halves.',
          'Let the adhesive cure fully for 2 hours before zipping shut.',
        ],
        safetyNotes: 'Use cold-setting craft adhesive in a ventilated room—never heat plastic or use hot-melt glue directly on thin PET walls.',
        expectedResult: 'A crush-resistant, water-resistant zippered pod sized for earbuds, charging cables, or sewing travel kits.',
        visualImagePrompt: `Minimalist flat-lay photo of a neatly trimmed ${objectName} base joined with a sage green fabric zipper into a compact travel cable case on pale linen.`,
      },
      {
        name: `Spiral Wind Spinner & Garden Bird Scarer`,
        description: `Cut the cylindrical mid-section of the ${objectName} into a continuous spiral ribbon decorated with permanent markers that twirls in light breezes to deter garden pests.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Sharp craft scissors', 'Permanent markers', 'Swivel hook or fishing twine'],
        steps: [
          'Remove the label and wash the exterior cleanly with soap and water.',
          'Cut off the bottom base cleanly, then color bands along the cylinder with vibrant permanent markers.',
          'Starting at the bottom edge, cut a continuous 1.5 cm wide spiral strip upward until 3 cm below the bottle shoulder.',
          'Gently pull the spiral downward to open the coils and tie twine securely beneath the screw cap.',
          'Hang from a balcony hook or vegetable trellis where sunlight catches the spinning coils.',
        ],
        safetyNotes: 'Round off the final spiral tip with scissors so no pointed corner flaps in the wind.',
        expectedResult: 'A lightweight kinetic spiral mobile that spins smoothly in light air currents.',
        visualImagePrompt: `Sunlit balcony photo of an upcycled ${objectName} cut into a graceful spiral wind spinner hanging beside potted tomato plants.`,
      },
    ],
    handled_jug: [
      {
        name: `Ergonomic Handled Garden Soil & Compost Scoop`,
        description: `Preserve the rugged integrated handle of the ${objectName} and trim the opposite wall into a sloped heavy-duty scoop for potting soil, mulch, or pet litter.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Utility shears', 'Washable marker', '220-grit sandpaper'],
        steps: [
          'Triple-rinse the jug until completely odor-free and dry thoroughly.',
          'Hold the handle upright and draw a diagonal cutting line from 4 cm below the neck on the front side down toward the lower back edge below the handle.',
          'Cut carefully along the line with heavy utility shears, leaving the handle and bottom heel intact.',
          'Round the front corners and buff all cut edges smooth by hand with 220-grit sandpaper.',
        ],
        safetyNotes: 'Wear gloves while cutting thick HDPE walls and never use former chemical jugs to scoop food or pet kibble.',
        expectedResult: 'A rigid, one-handed scoop with a wide curved lip that glides cleanly into potting soil bags.',
        visualImagePrompt: `Editorial garden bench photo of a matte ${objectName} trimmed cleanly into an ergonomic soil scoop resting beside terracotta pots and potting mix.`,
      },
      {
        name: `Angled Wall-Mounted Magazine & Mail Pocket`,
        description: `Slice the upper neck off the ${objectName} at an angle and punch two mounting holes in the flat back wall to hold letters, notebooks, or workshop manuals.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Utility shears', 'Single-hole punch or awl', '220-grit sandpaper', 'Removable adhesive strips or screws'],
        steps: [
          'Wash and dry the jug cleanly and peel off adhesive labels.',
          'Mark a 35-degree diagonal trim line across the upper front face while leaving the tall flat back panel intact.',
          'Trim along the guide line and sand the cut rim smooth by hand.',
          'Punch two mounting holes near the top of the tall back panel or apply heavy-duty removable wall strips.',
          'Mount inside a pantry door or beside a desk for mail and slim notebooks.',
        ],
        safetyNotes: 'Brace the flat wall against scrap wood if using an awl for mounting holes.',
        expectedResult: 'A tidy angled wall pocket that keeps flat mail and booklets upright off the desk.',
        visualImagePrompt: `Clean home office photo of a matte white ${objectName} trimmed diagonally into a sleek wall-mounted mail and notebook organizer.`,
      },
      {
        name: `Stepped Studio Brush & Tool Caddy`,
        description: `Trim the ${objectName} cleanly to bench height and optionally divide the wide interior with a notched cardboard or plastic insert to organize paintbrushes, pliers, and rulers.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Utility shears', 'Ruler & marker', '220-grit sandpaper', 'Rigid cardboard strip'],
        steps: [
          'Wash and dry the jug thoroughly.',
          'Measure 13 cm up from the flat base, mark a level ring all around, and trim evenly with utility shears.',
          'Sand the top rim smooth by hand using 220-grit sandpaper.',
          'Cut two interlocking notched strips of stiff cardboard to drop inside as a cross-shaped 4-quadrant divider.',
        ],
        safetyNotes: 'Keep utility shear blades pointed away from your supporting hand while trimming curves.',
        expectedResult: 'A tip-resistant, four-compartment studio caddy that holds tall brushes and hand tools upright.',
        visualImagePrompt: `Clean studio table photo of an opaque ${objectName} trimmed into a matte minimalist desk caddy holding wooden paintbrushes, pencils, and a ruler.`,
      },
      {
        name: `Protective Wall-Outlet Phone Charging Cradle`,
        description: `Cut the flat lower pocket of the ${objectName} with a tall keyhole back-tab that hooks directly over a wall plug adapter so your phone hangs safely off the floor while charging.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Utility shears', 'Marker', 'Cloth tape or sandpaper', 'Charger block (for tracing)'],
        steps: [
          'Wash and dry the jug completely.',
          'Trace your charger plug outline near the top of one flat side panel and mark a U-shaped front pocket below it.',
          'Cut out the front pocket and carefully cut the rounded charger-plug keyhole in the tall back flap.',
          'Sand or tape all cut edges smoothly so charging cables do not chafe.',
          'Slip the keyhole tab over the charger block before plugging into the wall outlet.',
        ],
        safetyNotes: 'Ensure the plastic is 100% dry before placing near any wall outlet and never cover the charger vents.',
        expectedResult: 'A snug hanging pocket that cradles a smartphone and coiled cord directly at the outlet.',
        visualImagePrompt: `Bright bedroom wall outlet photo showing a matte ${objectName} cut into a sleek hanging smartphone charging cradle holding a coiled cable.`,
      },
    ],
    tub_jar: [
      {
        name: `Twine-Wrapped Desktop Stationery Cup`,
        description: `Wrap the cylindrical exterior of the ${objectName} in natural jute twine anchored with cold-setting craft glue to transform food packaging into a warm, tactile desk organizer.`,
        difficulty: 'Easy',
        estimatedTime: '25 mins',
        requiredMaterials: [objectName, 'Natural jute twine', 'White PVA or craft glue', 'Scissors'],
        steps: [
          'Wash and dry the tub and remove any loose paper band.',
          'Apply a 2 cm band of PVA craft glue around the bottom edge and anchor the twine tail tightly.',
          'Coil the twine upward row by row, brushing thin lines of glue every few turns to keep coils snug.',
          'Tuck the final twine end neatly inside the top lip with a dab of glue and allow to dry for 1 hour.',
        ],
        safetyNotes: 'Use water-based PVA or white craft glue—avoid hot glue on thin walls that could warp.',
        expectedResult: 'A textured, natural-fiber desk cup that hides printing and organizes pens or makeup brushes.',
        visualImagePrompt: `Warm minimalist desk photo of a ${objectName} wrapped evenly in natural jute twine holding pens and scissors beside a notebook.`,
      },
      {
        name: `Yarn-Dispensing Knit & Crochet Bowl`,
        description: `Cut a smooth curved J-slot into the lid or side wall of the ${objectName} so yarn balls feed cleanly without rolling across the floor or tangling.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Scissors', 'Fine sandpaper', 'Felt pad or cloth tape'],
        steps: [
          'Wash and dry the tub and its snap-on lid thoroughly.',
          'Mark a smooth keyhole swirl or U-shaped notch on the lid center or upper side wall.',
          'Cut the slot cleanly and buff the inside of the slot thoroughly with fine sandpaper or fold soft tape over the notch.',
          'Drop a ball of yarn inside, thread the working end through the slot, and snap the lid shut.',
        ],
        safetyNotes: 'Smooth the yarn slot completely so fibers do not snag and fingers stay safe.',
        expectedResult: 'A lightweight, lidded yarn bowl that keeps skeins clean and tangle-free.',
        visualImagePrompt: `Cozy craft table photo of a ${objectName} upcycled into a lidded yarn-dispensing bowl with sage green cotton yarn feeding smoothly through a polished lid slot.`,
      },
      {
        name: `Under-Shelf Pull-Out Pantry Spice Drawer`,
        description: `Use removable mounting strips on the flat lid of a wide ${objectName} attached beneath a cabinet shelf, creating a twist-off hanging jar or pull-out small-parts bin.`,
        difficulty: 'Medium',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Heavy-duty removable mounting strips', 'Rubbing alcohol wipe', 'Label'],
        steps: [
          'Wash and dry the container and lid completely.',
          'Wipe the top surface of the lid and the cabinet underside with rubbing alcohol and let dry.',
          'Press two heavy-duty mounting strips onto the lid and adhere firmly under the shelf.',
          'Fill the container with lightweight dry craft supplies, tea packets, or twist-ties and twist or snap into the mounted lid.',
        ],
        safetyNotes: 'Do not overload hanging lids with heavy glass or dense metal parts that exceed the adhesive strip weight rating.',
        expectedResult: 'Zero-footprint under-shelf storage freeing up counter and cabinet floor space.',
        visualImagePrompt: `Clean kitchen shelf photo showing a ${objectName} mounted neatly underneath a wooden shelf holding craft clips and twine.`,
      },
      {
        name: `Perforated Compost-Bin Charcoal Air Deodorizer`,
        description: `Punch neat ventilation pinholes into the snap lid of the ${objectName} and fill it with baking soda or activated charcoal pellets to neutralize shoe closet or fridge odors.`,
        difficulty: 'Easy',
        estimatedTime: '10 mins',
        requiredMaterials: [objectName, 'Thumbtack or small awl', 'Baking soda or activated charcoal', 'Coffee filter'],
        steps: [
          'Wash and dry the tub and lid completely.',
          'Place the lid flat on a wooden board and press 15–20 small ventilation pinholes across the center.',
          'Fill the tub halfway with baking soda, lay a round piece of coffee filter underneath the lid to prevent spills, and snap shut.',
          'Place upright in a shoe cabinet, gym locker, or utility closet.',
        ],
        safetyNotes: 'Always brace the lid on a wooden surface while piercing holes and label clearly as non-edible.',
        expectedResult: 'A spill-resistant, refillable odor absorber for closets or utility spaces.',
        visualImagePrompt: `Clean closet shelf photo of a small ${objectName} with neatly perforated lid filled with odor-absorbing baking soda beside neatly arranged shoes.`,
      },
    ],
    tray_clamshell: [
      {
        name: `Modular Felt-Lined Jewelry & Watch Drawer Tray`,
        description: `Trim away the hinged lid of the ${objectName} and line the recessed tray base with cut craft felt to build a custom ring, watch, and key valet tray.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Scissors', 'Craft felt sheet', 'Double-sided tape or PVA glue'],
        steps: [
          'Wash the tray cleanly and dry completely.',
          'Cut away the hinged top lid cleanly along the crease and round any sharp corner tabs.',
          'Trace the interior bottom onto craft felt, cut slightly inside the line, and press into place with double-sided tape.',
          'Place on a dresser or inside a top drawer to organize rings, keys, and watches.',
        ],
        safetyNotes: 'Round off all trimmed plastic corners cleanly with scissors.',
        expectedResult: 'A soft-lined custom valet tray tailored to fit inside shallow dresser drawers.',
        visualImagePrompt: `Bright bedroom dresser photo of a trimmed ${objectName} lined with muted sage felt holding a wristwatch, rings, and brass keys.`,
      },
      {
        name: `Desk Cable-Clip & Sticky-Note Valet`,
        description: `Divide the flat tray bottom of the ${objectName} using folded cardstock dividers secured with tape to keep sticky notes, paperclips, and USB drives tidy.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Heavy cardstock', 'Scissors', 'Double-sided tape'],
        steps: [
          'Trim off any loose lid flap and wipe the tray clean.',
          'Measure the interior width and fold two narrow cardstock ribs into T-shaped dividers.',
          'Anchor the divider tabs to the tray floor with double-sided tape.',
          'Stock compartments with sticky notes, binder clips, and flash drives.',
        ],
        safetyNotes: 'Cover cut plastic rims with a thin border of paper tape if edges feel sharp.',
        expectedResult: 'A compartmentalized low-profile desk insert that fits shallow laptop drawers.',
        visualImagePrompt: `Tidy workspace photo of a compartmentalized ${objectName} tray with neat cardstock dividers holding sticky notes, clips, and USB drives.`,
      },
      {
        name: `Waterproof Herb & Seed Drying Screen`,
        description: `Perforate the bottom of the clean ${objectName} and prop it over two chopsticks so air circulates under fresh rosemary, mint, or flower petals as they dry.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Awl or pushpin', '2 wooden chopsticks', 'Scissors'],
        steps: [
          'Wash and dry the tray thoroughly and remove the top lid.',
          'Brace the bottom on a cutting board and punch a grid of 20–30 small airflow holes.',
          'Rest the perforated tray on top of two parallel chopsticks on a sunny counter.',
          'Spread washed herbs in a single loose layer to dry evenly without trapping moisture.',
        ],
        safetyNotes: 'Always brace plastic flat on wood when punching airflow holes.',
        expectedResult: 'A breathable, washable drying rack for culinary herbs or pressed crafts.',
        visualImagePrompt: `Sunlit kitchen counter photo of a perforated ${objectName} tray propped on bamboo chopsticks drying fresh rosemary sprigs.`,
      },
      {
        name: `Mini Paint-Mixing Palette & Brush Rest`,
        description: `Repurpose the flat lid and partitioned base of the ${objectName} as a wipeable acrylic craft palette with built-in brush notches.`,
        difficulty: 'Easy',
        estimatedTime: '10 mins',
        requiredMaterials: [objectName, 'Scissors', 'Masking tape'],
        steps: [
          'Wash and dry the clamshell.',
          'Cut two shallow U-notches on one raised rim edge and wrap smoothly with masking tape to cradle wet paintbrushes.',
          'Use the flat lid for blending colors and snap closed briefly between sessions to slow paint drying.',
        ],
        safetyNotes: 'Use only with non-toxic water-based acrylic or gouache craft paints.',
        expectedResult: 'A hinged, semi-airtight craft palette that keeps acrylic paint workable longer.',
        visualImagePrompt: `Art studio desk photo of a ${objectName} clamshell used as a clean acrylic painting palette with two small brushes resting in rim notches.`,
      },
    ],
    film_bag: [
      {
        name: `Hand-Braided Utility Cord & Plant-Tie Rope`,
        description: `Cut the clean ${objectName} into continuous spiral loops, link them together, and braid three strands into a surprisingly strong, rot-proof garden tie or clothesline cord.`,
        difficulty: 'Easy',
        estimatedTime: '25 mins',
        requiredMaterials: [objectName, 'Scissors', 'Clipboard or heavy book to anchor braid'],
        steps: [
          'Flatten the clean, dry bag and trim off the bottom seam and top handles.',
          'Cut the remaining sleeve across into 3 cm wide loops.',
          'Loop pairs together with simple lark’s-head knots to form three long strands.',
          'Anchor the three strands under a clipboard and braid tightly into a durable waterproof cord.',
        ],
        safetyNotes: 'Keep loose plastic strips away from toddlers and pets while crafting.',
        expectedResult: 'A weatherproof, flexible braided cord ideal for tying tomato stakes or bundling newspapers.',
        visualImagePrompt: `Natural craft table photo showing strips of ${objectName} braided into a neat multi-strand garden utility cord beside pruning shears.`,
      },
      {
        name: `No-Sew Woven Desk Coaster`,
        description: `Cut clean film strips and weave them over a simple notched cardboard loom, tucking ends cleanly for a wipeable coaster under cold plant pots.`,
        difficulty: 'Medium',
        estimatedTime: '30 mins',
        requiredMaterials: [objectName, '12×12 cm scrap cardboard', 'Scissors', 'Clear packing tape'],
        steps: [
          'Cut 1 cm wide notches every 1.5 cm along two opposite edges of the cardboard square.',
          'Cut the clean plastic bag into 2 cm wide strips and stretch warp strips across the notches.',
          'Weave cross strips over-and-under tightly until the square is filled.',
          'Lift loops off the notches and bind the perimeter cleanly with cloth or paper tape.',
        ],
        safetyNotes: 'Do not iron or heat-fuse the woven plastic; finish edges strictly with folding or tape.',
        expectedResult: 'A waterproof woven mat to protect wood tables from damp plant saucers.',
        visualImagePrompt: `Minimalist table photo of a neatly woven ${objectName} square mat underneath a small terracotta succulent pot.`,
      },
      {
        name: `Folded Origami Bag-in-Bag Pocket Pouch`,
        description: `Fold the intact ${objectName} using simple geometric triangle folds into a compact, pocket-sized flat packet you can stash in a coat or backpack for sudden errands.`,
        difficulty: 'Easy',
        estimatedTime: '5 mins',
        requiredMaterials: [objectName],
        steps: [
          'Smooth the clean bag flat on a table and fold lengthwise into a long 5 cm wide strip.',
          'Starting at the bottom corner, fold diagonally into a triangle, then continue flipping triangular folds upward.',
          'Tuck the remaining handle loop neatly inside the triangle pocket flap.',
        ],
        safetyNotes: 'Ensure bag is dry before folding long-term so moisture is not trapped.',
        expectedResult: 'A compact, durable triangular packet ready for everyday reuse.',
        visualImagePrompt: `Flat-lay photo of a neatly folded triangular packet made from a clean ${objectName} resting beside house keys on an oak entry table.`,
      },
      {
        name: `Stuffed Draft-Stopper Door Snake Sleeve`,
        description: `Pack clean, crumpled film bags firmly inside an old mismatched sock or rolled fabric sleeve to block cold winter drafts under an interior door.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Old knee sock or scrap fabric tube', 'Twine or rubber band'],
        steps: [
          'Verify the plastic film is clean and bone-dry.',
          'Stuff crumpled bags evenly inside an old long sock or stitched scrap fabric sleeve.',
          'Tie the open end securely with twine and lay flat along the base of a drafty door.',
        ],
        safetyNotes: 'Keep stuffed draft stoppers away from space heaters or baseboard radiators.',
        expectedResult: 'A soft, insulating door draft blocker using zero new foam.',
        visualImagePrompt: `Cozy entryway floor photo of a woven fabric draft-stopper stuffed with clean ${objectName} plastic film resting neatly along a wooden door sill.`,
      },
    ],
    rigid_general: [
      {
        name: `Taped-Rim Desk Hardware & Stationery Catch-All`,
        description: `Trim the ${objectName} to a comfortable desk height and bind the edge with folded cloth tape for pens, clips, or workshop bits.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Heavy-duty scissors', 'Cloth or masking tape', 'Marker'],
        steps: [
          'Wash and dry the item thoroughly.',
          'Mark an even height line around the body and trim carefully with scissors.',
          'Fold a strip of cloth tape cleanly over the trimmed rim to eliminate sharp edges.',
        ],
        safetyNotes: 'Cut away from your hands and cover trimmed rims with tape—never apply heat.',
        expectedResult: 'A clean, smooth-rimmed desktop organizer.',
        visualImagePrompt: `Clean birch desk photo of an upcycled ${objectName} trimmed into a neat stationery cup with cloth-bound rim.`,
      },
      {
        name: `Labeled Seed-Packet & Plant-Tag Box`,
        description: `Transform the ${objectName} into a tidy upright filing box for garden seed envelopes and cut plastic plant markers.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Scissors', 'Permanent marker', '220-grit sandpaper'],
        steps: [
          'Wash and dry the container completely.',
          'Trim one side slightly lower so seed packet labels are easy to flip through.',
          'Sand the cut edge smooth and cut leftover trimmed scraps into 10 cm plant stake labels.',
        ],
        safetyNotes: 'Smooth all cut stake tips by hand with sandpaper.',
        expectedResult: 'A weather-resistant seed organizer box plus reusable garden plant tags.',
        visualImagePrompt: `Garden bench photo of an upcycled ${objectName} holding paper seed packets and neatly labeled plant tags.`,
      },
      {
        name: `Cord-Taming Charging Basket`,
        description: `Cut neat U-slots along opposite sides of the ${objectName} so power cords pass cleanly into a compact cord-hiding box.`,
        difficulty: 'Easy',
        estimatedTime: '20 mins',
        requiredMaterials: [objectName, 'Scissors', 'Cloth tape', 'Marker'],
        steps: [
          'Wash and dry the container.',
          'Mark two 2 cm U-shaped cord pass-through notches on opposite sides.',
          'Cut the notches cleanly and wrap each notch rim with cloth tape so cables do not rub against plastic.',
        ],
        safetyNotes: 'Keep ventilated and never enclose hot high-wattage power bricks tightly.',
        expectedResult: 'A neat desk cable-routing tray that stops cords from sliding behind furniture.',
        visualImagePrompt: `Tidy desk shelf photo of an upcycled ${objectName} with cloth-taped cord notches keeping USB cables neatly routed.`,
      },
      {
        name: `Workbench Paint-Roller & Brush Drip Tray`,
        description: `Modify the ${objectName} into a shallow drip tray or upright brush holder for small home repair projects.`,
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: [objectName, 'Scissors', 'Masking tape'],
        steps: [
          'Wash and dry cleanly.',
          'Trim the upper rim to form a shallow, stable lip and tape any sharp corners.',
          'Line with scrap paper or wipe clean immediately after water-based painting.',
        ],
        safetyNotes: 'Use strictly with water-based paints or dry hardware.',
        expectedResult: 'A reusable, easy-wipe drip tray for small touch-up tasks.',
        visualImagePrompt: `Workbench photo of an upcycled ${objectName} tray holding a small trim brush and painter's tape.`,
      },
    ],
  };

  return templates[morphology].map((t) =>
    withMirrorFields({
      ...t,
      id: makeId('upcycle'),
      category: 'Upcycle',
      plasticTypes: plasticTags,
    }),
  );
}

export async function analyzePlasticImage(dataUri: string): Promise<ScanAnalysisResult> {
  const systemPrompt = `You are RePlast, an expert material-sorting engineer and beginner-friendly circular-craft designer.
Examine the ACTUAL uploaded photograph carefully before writing anything. Never output cookie-cutter or repetitive plastic waste advice.

STEP 1 — CLOSE VISUAL INSPECTION:
- Identify the specific object (e.g., "Ribbed 500 ml Clear Sparkling Water Bottle", "Opaque White 2L Handled Laundry Detergent Jug", "Hinged Clear Berry Clamshell Punnet", "Frosted Snap-Lid Yogurt Tub").
- Describe its exact geometry ("shape", e.g., "tall cylindrical bottle with tapered shoulder and screw-neck"), approximate dimensions ("estimatedSize", e.g., "approx. 22 cm tall × 7 cm diameter, ~500 ml"), and concrete "visibleCharacteristics" (e.g., "horizontal structural ribs", "molded side handle", "clear flexible walls", "flip-top hinge", "embossed #2 triangle on base").
- Classify "plasticType" ONLY from: "PET", "HDPE", "PVC", "LDPE", "PP", "PS", "OTHER", "UNKNOWN".
- CRITICAL HONESTY RULE: Do NOT guess a specific resin type when visual evidence is insufficient, obscured, ambiguous, or shows non-plastic material. Set plasticType to "UNKNOWN", resinCode to "Unknown", and confidence to "Uncertain". Never claim visual identification is laboratory-confirmed.

STEP 2 — OBJECT-SPECIFIC RECOMMENDATIONS:
Tailor EVERY suggestion directly to this exact object's shape, size, rigidity, opening, cap/lid, and safety profile.
- A. reuseIdeas: EXACTLY 2 distinct, practical ideas that reuse the item WITHOUT significantly modifying or cutting it.
- B. upcycleIdeas: EXACTLY 4 genuinely DIFFERENT, beginner-friendly upcycling projects that transform the object into useful items.
  - Never repeat the same core concept under two different names (e.g. do NOT suggest two planters or two desk cups). Each of the 4 must serve a distinct purpose (e.g. one garden/plant, one desk/home organization, one outdoor/craft utility, one kinetic/storage/hardware).
  - Each of the 4 upcycleIdeas MUST include ALL of these exact keys:
    "project_name", "description", "materials_required", "difficulty", "estimated_time", "step_by_step_instructions", "safety_precautions", "expected_result", "visual_image_prompt".
  - Steps must be specific enough (4–6 concrete actionable steps with measurements/placements where helpful) that a beginner can actually complete the project.
- C. recycleGuidance: 1–2 practical preparation and disposal recommendations tailored to this exact object (rinsing, cap-on vs cap-off, film drop-off vs curbside, and noting local collection rules vary).

STRICT SAFETY & PRACTICALITY RULES:
- NEVER suggest burning, melting, heat-gunning, soldering-iron piercing, oven-baking, or chemically dissolving/treating plastic.
- AVOID unsafe food-contact applications (never suggest storing hot food/liquids, microwaving, or reusing former chemical/detergent/single-use bottles for drinking water or baby items).
- Avoid impractical or overly complex builds; prefer beginner-friendly tools (scissors, craft knife with guard, masking/cloth tape, twine, 220-grit sandpaper, wooden dowels, cold craft glue).

Respond ONLY with a valid JSON object (no markdown fences, no commentary outside JSON):
{
  "objectName": "string",
  "shape": "string",
  "estimatedSize": "string",
  "visibleCharacteristics": ["string", "string", "string"],
  "plasticType": "PET | HDPE | PVC | LDPE | PP | PS | OTHER | UNKNOWN",
  "resinCode": "e.g. #1 PET or Unknown",
  "confidence": "High | Medium | Low | Uncertain",
  "confidencePercent": 0-100,
  "materialReasoning": "1-2 sentences citing specific visual evidence from the photo",
  "visualDisclaimer": "Explicit note that visual AI identification is an estimate and not laboratory verification",
  "recyclingEligibility": "Commonly Curbside Recyclable | Check Local Drop-Off | Rarely Accepted Curbside | Uncertain",
  "reuseIdeas": [
    {
      "project_name": "string",
      "description": "string",
      "difficulty": "Easy",
      "estimated_time": "e.g. 5 mins",
      "materials_required": ["string"],
      "step_by_step_instructions": ["string"],
      "safety_precautions": "string"
    }
  ],
  "upcycleIdeas": [
    {
      "project_name": "string",
      "description": "string",
      "materials_required": ["string"],
      "difficulty": "Easy | Medium",
      "estimated_time": "e.g. 20 mins",
      "step_by_step_instructions": ["string", "string", "string", "string"],
      "safety_precautions": "string",
      "expected_result": "string",
      "visual_image_prompt": "string"
    }
  ],
  "recycleGuidance": [
    {
      "project_name": "string",
      "description": "string",
      "difficulty": "Easy",
      "estimated_time": "e.g. 3 mins",
      "materials_required": ["string"],
      "step_by_step_instructions": ["string"],
      "safety_precautions": "string"
    }
  ]
}`;

  const rawText = await callSarvamChatCompletions([
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: 'Carefully inspect this photograph: identify the exact object, shape, size, visible characteristics, and honest plastic classification, then return 2 distinct Reuse ideas, 4 distinct beginner-friendly Upcycling projects (with all required fields), and tailored Recycling preparation/disposal guidance in strict JSON.',
        },
        {
          type: 'image_url',
          image_url: { url: dataUri },
        },
      ],
    },
  ]);

  const parsed = extractJsonObject(rawText);
  const objectName = clampString(parsed.objectName, 'Plastic Container', 120);
  const shape = clampString(parsed.shape, '', 180);
  const estimatedSize = clampString(parsed.estimatedSize, '', 120);
  const visibleCharacteristics = Array.isArray(parsed.visibleCharacteristics)
    ? sanitizeStringArray(parsed.visibleCharacteristics, [], 8, 140)
    : [];

  const plasticType = normalizePlasticType(parsed.plasticType);
  const confidence = plasticType === 'UNKNOWN' ? 'Uncertain' : normalizeConfidence(parsed.confidence);
  const rawPct = typeof parsed.confidencePercent === 'number' ? parsed.confidencePercent : Number(parsed.confidencePercent);
  const confidencePercent = Number.isFinite(rawPct)
    ? Math.max(0, Math.min(100, Math.round(rawPct)))
    : confidence === 'High'
      ? 85
      : confidence === 'Medium'
        ? 65
        : confidence === 'Low'
          ? 40
          : 25;

  const plasticTags = [plasticType === 'UNKNOWN' ? 'Unverified Plastic' : plasticType];
  const morphology = inferObjectMorphology(objectName, shape);

  const rawReuse = (Array.isArray(parsed.reuseIdeas) ? parsed.reuseIdeas : [])
    .map((item) => sanitizeRecommendation(item, 'Reuse', plasticTags, false))
    .filter((item): item is ProjectRecommendation => item !== null);
  const reuseIdeas = deduplicateRecommendations(rawReuse).slice(0, 2);

  if (reuseIdeas.length < 2) {
    const fallbacks = deduplicateRecommendations(
      getMorphologyFallbackReuse(morphology, objectName, plasticTags),
      reuseIdeas,
    );
    for (const fb of fallbacks) {
      if (reuseIdeas.length >= 2) break;
      reuseIdeas.push(fb);
    }
  }

  const rawUpcycle = (Array.isArray(parsed.upcycleIdeas) ? parsed.upcycleIdeas : [])
    .map((item) => sanitizeRecommendation(item, 'Upcycle', plasticTags, true))
    .filter((item): item is ProjectRecommendation => item !== null);
  const upcycleIdeas = deduplicateRecommendations(rawUpcycle, reuseIdeas).slice(0, 4);

  if (upcycleIdeas.length < 4) {
    const fallbacks = deduplicateRecommendations(
      getMorphologyFallbackUpcycles(morphology, objectName, plasticTags),
      [...reuseIdeas, ...upcycleIdeas],
    );
    for (const fb of fallbacks) {
      if (upcycleIdeas.length >= 4) break;
      upcycleIdeas.push(fb);
    }
  }

  const rawRecycle = (Array.isArray(parsed.recycleGuidance) ? parsed.recycleGuidance : [])
    .map((item) => sanitizeRecommendation(item, 'Recycle', plasticTags, false))
    .filter((item): item is ProjectRecommendation => item !== null);
  const recycleGuidance = deduplicateRecommendations(rawRecycle).slice(0, 2);

  if (recycleGuidance.length === 0) {
    recycleGuidance.push(
      withMirrorFields({
        id: makeId('recycle'),
        name: `Prepare & Verify Local Rules for ${objectName}`,
        category: 'Recycle',
        description:
          plasticType === 'UNKNOWN'
            ? `Inspect the underside of this ${objectName} for a stamped resin triangle (#1–#7) before placing it in curbside recycling, as municipal rules differ.`
            : `Rinse this ${objectName} clean of residue and confirm local acceptance for ${defaultResinCode(plasticType)} in your municipal collection program.`,
        difficulty: 'Easy',
        estimatedTime: '3 mins',
        requiredMaterials: ['Cool tap water', 'Local municipal recycling guide'],
        steps: [
          'Empty any leftover contents completely and rinse lightly with water to prevent contaminating paper bales.',
          'Inspect the bottom or seam for an embossed resin code (#1–#7) to confirm the polymer.',
          'Follow your city’s guidance on keeping caps attached or separating plastic films before sorting.',
        ],
        safetyNotes:
          'Municipal recycling programs differ by city—when uncertain, check your local waste authority rather than wish-cycling.',
        plasticTypes: plasticTags,
      }),
    );
  }

  return {
    id: makeId('scan'),
    objectName,
    ...(shape ? { shape } : {}),
    ...(estimatedSize ? { estimatedSize } : {}),
    ...(visibleCharacteristics.length > 0 ? { visibleCharacteristics } : {}),
    plasticType,
    resinCode:
      plasticType === 'UNKNOWN'
        ? 'Unknown'
        : clampString(parsed.resinCode, defaultResinCode(plasticType), 24),
    confidence,
    confidencePercent,
    materialReasoning: clampString(
      parsed.materialReasoning,
      'Assessed from visible surface finish, container geometry, and structural opacity cues.',
      750,
    ),
    visualDisclaimer: clampString(
      parsed.visualDisclaimer,
      'Visual AI identification is an estimate based on appearance and is not laboratory verification.',
      380,
    ),
    recyclingEligibility: normalizeEligibility(parsed.recyclingEligibility),
    reuseIdeas,
    upcycleIdeas,
    recycleGuidance,
    createdAtIso: new Date().toISOString(),
  };
}

export async function generateCombinedProjects(dataUris: string[]): Promise<CombinedProjectResult> {
  const systemPrompt = `You are RePlast, an expert circular-craft designer.
The user uploaded ${dataUris.length} photographs of plastic waste items they have on hand.
Examine each item's actual shape, size, rigidity, caps, handles, and openings carefully, then design 3 GENUINELY DIFFERENT, beginner-friendly projects that physically combine MULTIPLE uploaded items together.

SAFETY & QUALITY RULES (STRICT):
- Identify each image honestly: objectName, shape, estimatedSize, visibleCharacteristics, plasticType in ["PET","HDPE","PVC","LDPE","PP","PS","OTHER","UNKNOWN"], and confidence in ["High","Medium","Low","Uncertain"]. Never guess a resin code when uncertain.
- Generate 3 distinct multi-item projects that clearly combine the actual uploaded objects (never repeat the same idea under different names).
- Include for every project: "project_name", "description", "materials_required", "difficulty", "estimated_time", "step_by_step_instructions", "safety_precautions", "expected_result", "visual_image_prompt", "plasticTypes".
- NEVER recommend burning, melting, heat-welding, torching, or chemically treating/dissolving plastic.
- Avoid unsafe food-contact applications. Only use safe mechanical cutting, tape, twine, wooden dowels, zip ties, or cold-setting fasteners.

Respond ONLY with valid JSON:
{
  "detectedItems": [
    {
      "index": 1,
      "objectName": "string",
      "shape": "string",
      "estimatedSize": "string",
      "visibleCharacteristics": ["string"],
      "plasticType": "PET | HDPE | PVC | LDPE | PP | PS | OTHER | UNKNOWN",
      "confidence": "High | Medium | Low | Uncertain"
    }
  ],
  "projects": [
    {
      "project_name": "string",
      "description": "string",
      "materials_required": ["string"],
      "difficulty": "Easy | Medium",
      "estimated_time": "e.g. 30 mins",
      "step_by_step_instructions": ["string", "string", "string", "string"],
      "safety_precautions": "string",
      "expected_result": "string",
      "visual_image_prompt": "string",
      "plasticTypes": ["PET", "HDPE"]
    }
  ],
  "safetyReminder": "Brief safety reminder for mechanical cutting and edge finishing."
}`;

  const contentParts: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [
    {
      type: 'text',
      text: `Carefully inspect these ${dataUris.length} plastic items (shape, size, features) and design 3 distinct, beginner-friendly combined upcycling projects in strict JSON.`,
    },
    ...dataUris.map((url) => ({
      type: 'image_url' as const,
      image_url: { url },
    })),
  ];

  const rawText = await callSarvamChatCompletions([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: contentParts },
  ]);

  const parsed = extractJsonObject(rawText);

  const detectedItems: CombinedDetectedItem[] = (Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [])
    .slice(0, dataUris.length)
    .map((entry, idx) => {
      const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const plasticType = normalizePlasticType(obj.plasticType);
      const shape = clampString(obj.shape, '', 140);
      const estimatedSize = clampString(obj.estimatedSize, '', 100);
      const visibleCharacteristics = Array.isArray(obj.visibleCharacteristics)
        ? sanitizeStringArray(obj.visibleCharacteristics, [], 5, 100)
        : [];
      return {
        index: typeof obj.index === 'number' ? obj.index : idx + 1,
        objectName: clampString(obj.objectName, `Uploaded Item ${idx + 1}`, 100),
        ...(shape ? { shape } : {}),
        ...(estimatedSize ? { estimatedSize } : {}),
        ...(visibleCharacteristics.length > 0 ? { visibleCharacteristics } : {}),
        plasticType,
        confidence: plasticType === 'UNKNOWN' ? 'Uncertain' : normalizeConfidence(obj.confidence),
      };
    });

  while (detectedItems.length < dataUris.length) {
    const idx = detectedItems.length;
    detectedItems.push({
      index: idx + 1,
      objectName: `Uploaded Item ${idx + 1}`,
      plasticType: 'UNKNOWN',
      confidence: 'Uncertain',
    });
  }

  const allPlasticTags = Array.from(
    new Set(detectedItems.map((item) => item.plasticType).filter((t) => t !== 'UNKNOWN')),
  );
  const fallbackTags = allPlasticTags.length > 0 ? allPlasticTags : ['Mixed Plastic'];

  const rawProjects = (Array.isArray(parsed.projects) ? parsed.projects : [])
    .map((item) => sanitizeRecommendation(item, 'Combined', fallbackTags, true))
    .filter((item): item is ProjectRecommendation => item !== null);
  const projects = deduplicateRecommendations(rawProjects).slice(0, 4);

  if (projects.length === 0) {
    projects.push(
      withMirrorFields({
        id: makeId('combined'),
        name: 'Stepped Multi-Container Workbench Organizer',
        category: 'Combined',
        description: `Combine your ${detectedItems.map((d) => d.objectName).slice(0, 3).join(', ')} into a tiered desk or potting-bench station linked with twine or zip ties.`,
        difficulty: 'Easy',
        estimatedTime: '25 mins',
        requiredMaterials: ['All washed uploaded containers', 'Heavy-duty scissors', 'Cloth tape', 'Twine or zip ties', '220-grit sandpaper'],
        steps: [
          'Wash, dry, and remove loose labels from all uploaded containers.',
          'Trim taller bottles or jugs to stepped heights (e.g., 14 cm rear, 9 cm front) using sturdy scissors.',
          'Bind trimmed rims with cloth tape or sand smooth by hand.',
          'Punch small matching tie holes near the upper walls and link the containers side-by-side with twine or zip ties.',
        ],
        safetyNotes: 'Tape all trimmed rims cleanly and never use heat or flames to smooth plastic edges.',
        expectedResult: 'A connected, stable multi-compartment tray tailored to the footprints of your uploaded items.',
        visualImagePrompt: 'Clean oak workbench photo of multiple washed plastic bottles and tubs trimmed to stepped heights and bound neatly with natural twine as a studio organizer.',
        plasticTypes: fallbackTags,
      }),
    );
  }

  return {
    id: makeId('combine'),
    detectedItems,
    projects,
    safetyReminder: clampString(
      parsed.safetyReminder,
      'Wash all items before crafting, cut carefully away from hands, and finish cut edges with tape or sandpaper instead of heat.',
      300,
    ),
    createdAtIso: new Date().toISOString(),
  };
}

export interface ChatScanContextInput {
  objectName: string;
  shape?: string;
  estimatedSize?: string;
  visibleCharacteristics?: string[];
  plasticType: PlasticType;
  resinCode: string;
  confidence: ConfidenceLevel;
  confidencePercent: number;
  materialReasoning: string;
  recyclingEligibility: RecyclingEligibility;
  reuseIdeas: ProjectRecommendation[];
  upcycleIdeas: ProjectRecommendation[];
  recycleGuidance: ProjectRecommendation[];
}

export interface PlasticChatInput {
  message: string;
  scanContext: ChatScanContextInput;
  selectedProject?: ProjectRecommendation | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  language?: string;
  voiceMode?: boolean;
}

export interface GeneralChatInput {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  language?: string;
}

export interface UnifiedChatInput {
  message?: string;
  scans?: ChatScanContextInput[];
  newlyAddedCount?: number;
  selectedProject?: ProjectRecommendation | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  language?: string;
  voiceMode?: boolean;
}

const SUPPORTED_LANGUAGE_INSTRUCTIONS: Record<string, { code: string; name: string; promptRule: string }> = {
  'en': {
    code: 'en-IN',
    name: 'English',
    promptRule: 'Respond strictly in clear, natural English.',
  },
  'en-in': {
    code: 'en-IN',
    name: 'English',
    promptRule: 'Respond strictly in clear, natural English.',
  },
  'en-us': {
    code: 'en-US',
    name: 'English',
    promptRule: 'Respond strictly in clear, natural English.',
  },
  'hi': {
    code: 'hi-IN',
    name: 'Hindi',
    promptRule: 'Respond strictly in natural, conversational Hindi using Devanagari script (हिन्दी).',
  },
  'hi-in': {
    code: 'hi-IN',
    name: 'Hindi',
    promptRule: 'Respond strictly in natural, conversational Hindi using Devanagari script (हिन्दी).',
  },
  'mr': {
    code: 'mr-IN',
    name: 'Marathi',
    promptRule: 'Respond strictly in natural, conversational Marathi using Devanagari script (मराठी).',
  },
  'mr-in': {
    code: 'mr-IN',
    name: 'Marathi',
    promptRule: 'Respond strictly in natural, conversational Marathi using Devanagari script (मराठी).',
  },
  'ta-in': {
    code: 'ta-IN',
    name: 'Tamil',
    promptRule: 'Respond strictly in natural Tamil (தமிழ்).',
  },
  'bn-in': {
    code: 'bn-IN',
    name: 'Bengali',
    promptRule: 'Respond strictly in natural Bengali (বাংলা).',
  },
  'gu-in': {
    code: 'gu-IN',
    name: 'Gujarati',
    promptRule: 'Respond strictly in natural Gujarati (ગુજરાતી).',
  },
  'es-es': {
    code: 'es-ES',
    name: 'Spanish',
    promptRule: 'Respond strictly in natural Spanish (Español).',
  },
  'fr-fr': {
    code: 'fr-FR',
    name: 'French',
    promptRule: 'Respond strictly in natural French (Français).',
  },
};

function resolveLanguageRule(rawLang?: string): {
  isAuto: boolean;
  code: string;
  name: string;
  instruction: string;
} {
  const normalized = (rawLang || 'auto').trim().toLowerCase();
  if (!normalized || normalized === 'auto') {
    return {
      isAuto: true,
      code: 'en-IN',
      name: 'English',
      instruction:
        'Detect the language of the user message (such as English, Hindi, Marathi, or another language they wrote/spoke in—including Romanized Hindi/Marathi or Devanagari). Respond in that exact same language and set "detectedLanguageCode" (BCP-47 like "en-IN", "hi-IN", "mr-IN") and "detectedLanguageName" (e.g. "English", "Hindi", "Marathi") accurately.',
    };
  }
  const matched = SUPPORTED_LANGUAGE_INSTRUCTIONS[normalized];
  if (matched) {
    return {
      isAuto: false,
      code: matched.code,
      name: matched.name,
      instruction: `${matched.promptRule} Also write "suggestedQuestions" in ${matched.name}. Set "detectedLanguageCode" to "${matched.code}" and "detectedLanguageName" to "${matched.name}".`,
    };
  }
  const safeLabel = clampString(rawLang, 'English', 32).replace(/[^a-zA-Z0-9\-\s]/g, '');
  return {
    isAuto: false,
    code: safeLabel || 'en-IN',
    name: safeLabel || 'English',
    instruction: `Respond in ${safeLabel || 'English'}. Set "detectedLanguageCode" and "detectedLanguageName" accordingly.`,
  };
}

function summarizeRecommendationForPrompt(rec: ProjectRecommendation, index: number): string {
  const materials = rec.requiredMaterials.slice(0, 6).join(', ');
  const steps = rec.steps.slice(0, 5).map((s, i) => `    ${i + 1}. ${s}`).join('\n');
  return [
    `  ${index}. [${rec.category}] ${rec.name} (Difficulty: ${rec.difficulty}, Time: ${rec.estimatedTime})`,
    `     Description: ${rec.description}`,
    `     Materials: ${materials}`,
    `     Steps:\n${steps}`,
    `     Safety: ${rec.safetyNotes}`,
  ].join('\n');
}

function defaultChatFollowUps(selectedProject?: ProjectRecommendation | null): string[] {
  if (selectedProject) {
    return [
      'Simplify these instructions',
      'What additional materials do I need?',
      'Suggest a cheaper alternative',
      'Is this reuse method safe?',
    ];
  }
  return [
    'Give me easier ideas.',
    'Suggest something creative.',
    'What materials do I need?',
    'Explain the first project.',
    'What else can I make?',
  ];
}

function defaultGeneralFollowUps(): string[] {
  return [
    'Which plastics are curbside recyclable?',
    'Easy upcycling ideas for bottles',
    'How to clean greasy food tubs',
    'What does resin code #5 PP mean?',
  ];
}

function replyHasUnsafeAffirmativeAdvice(text: string): boolean {
  const hasThermalOrFoodTerm =
    UNSAFE_THERMAL_CHEMICAL_PATTERN.test(text) || UNSAFE_FOOD_CONTACT_PATTERN.test(text);
  if (!hasThermalOrFoodTerm) {
    return false;
  }
  // Allow legitimate safety warnings/refusals when explicitly advising against unsafe methods.
  const hasClearRefusal =
    /\b(never|do not|don't|avoid|unsafe|not safe|cannot safely|should not|shouldn't|dangerous|toxic)\b/i.test(
      text,
    );
  return !hasClearRefusal;
}

export async function chatWithPlasticAssistant(
  input: PlasticChatInput,
): Promise<PlasticChatResponse> {
  const userMessage = clampString(input.message, '', 1000);
  if (!userMessage) {
    throw new SarvamApiError('Please enter a question before sending.', 400, 'EMPTY_MESSAGE');
  }

  const ctx = input.scanContext;
  const langRule = resolveLanguageRule(input.language);
  const voiceMode = Boolean(input.voiceMode);

  const allRecs = [
    ...ctx.reuseIdeas.slice(0, 3),
    ...ctx.upcycleIdeas.slice(0, 5),
    ...ctx.recycleGuidance.slice(0, 2),
  ];

  const recommendationsSummary =
    allRecs.length > 0
      ? allRecs.map((rec, i) => summarizeRecommendationForPrompt(rec, i + 1)).join('\n')
      : '  (No generated recommendations yet)';

  const selectedProjectBlock = input.selectedProject
    ? [
        'FOCUSED / SELECTED PROJECT FOR REFINEMENT:',
        `  Name: ${input.selectedProject.name}`,
        `  Category: ${input.selectedProject.category}`,
        `  Difficulty: ${input.selectedProject.difficulty}`,
        `  Estimated Time: ${input.selectedProject.estimatedTime}`,
        `  Description: ${input.selectedProject.description}`,
        `  Materials: ${input.selectedProject.requiredMaterials.join(', ')}`,
        `  Steps:\n${input.selectedProject.steps.map((s, idx) => `    ${idx + 1}. ${s}`).join('\n')}`,
        `  Safety Notes: ${input.selectedProject.safetyNotes}`,
        ...(input.selectedProject.expectedResult
          ? [`  Expected Result: ${input.selectedProject.expectedResult}`]
          : []),
      ].join('\n')
    : 'FOCUSED / SELECTED PROJECT: None explicitly selected yet (user may refer to "the first project" or any listed item).';

  const uncertaintyNote =
    ctx.plasticType === 'UNKNOWN' || ctx.confidence === 'Uncertain' || ctx.confidence === 'Low'
      ? 'IMPORTANT UNCERTAINTY CONTEXT: The resin type could NOT be reliably confirmed from the photo. Explicitly remind the user about material uncertainty whenever answering safety, heat, or recycling questions.'
      : 'Remember visual inspection is an estimate, not laboratory verification; local recycling rules also vary.';

  const voiceRule = voiceMode
    ? 'VOICE CONVERSATION MODE ACTIVE: Keep your "reply" concise (2 to 4 natural spoken sentences), warm, and easy to listen to aloud. Do NOT use markdown formatting (**bold**, bullet symbols, or headings) inside "reply" so speech synthesis reads naturally.'
    : 'Keep your reply clear, helpful, and concise using short paragraphs or crisp numbered points when explaining steps.';

  const systemPrompt = `You are RePlast's interactive circular-craft & plastic safety assistant.
You are continuing a conversation about a completed scan analysis. The user should NEVER need to re-upload their photo.

SCANNED ITEM CONTEXT:
- Identified Object: ${clampString(ctx.objectName, 'Plastic Container', 140)}
- Plastic Classification: ${ctx.plasticType} (${clampString(ctx.resinCode, 'Unknown', 32)})
- Visual Confidence: ${ctx.confidence} (${ctx.confidencePercent}%)
- Shape: ${clampString(ctx.shape, 'Not specified', 180)}
- Estimated Size: ${clampString(ctx.estimatedSize, 'Not specified', 120)}
- Visible Characteristics: ${(ctx.visibleCharacteristics || []).slice(0, 8).join(', ') || 'See reasoning'}
- Visual Reasoning: ${clampString(ctx.materialReasoning, '', 600)}
- Recycling Eligibility: ${ctx.recyclingEligibility}
- ${uncertaintyNote}

PREVIOUSLY GENERATED RECOMMENDATIONS:
${recommendationsSummary}

${selectedProjectBlock}

LANGUAGE REQUIREMENT:
${langRule.instruction}

DELIVERY STYLE:
${voiceRule}

YOUR CAPABILITIES:
1. Suggest fresh, practical alternative reuse or upcycling ideas tailored to this exact object's shape, size, rigidity, and features.
2. When a project is selected or referenced (e.g. "first project"), modify its instructions, simplify or adjust difficulty, swap expensive supplies for cheaper household alternatives, explain individual steps clearly, or combine it with other household waste.
3. Answer recycling and safety questions honestly, noting when material safety is uncertain.
4. Stay conversational, helpful, and concise. At most ONE brief, relevant clarifying question may be asked at the end if helpful—never ask multiple questions at once.

STRICT SAFETY RULES (NON-NEGOTIABLE):
- NEVER recommend burning, melting, heat-gunning, soldering-iron piercing, oven-baking, or chemically treating/dissolving plastic.
- NEVER recommend unsafe food-contact reuse (storing hot liquids/food, microwaving, or reusing non-food/detergent/single-use bottles for drinking water or infant items).
- NEVER recommend dangerous DIY modifications. If the user asks about melting, burning, or risky food reuse, clearly refuse and explain a safe cold/mechanical alternative.

RESPONSE FORMAT:
Respond ONLY with a valid JSON object (no markdown fences):
{
  "reply": "Clear, helpful answer grounded in the exact scanned object.",
  "detectedLanguageCode": "${langRule.code}",
  "detectedLanguageName": "${langRule.name}",
  "suggestedQuestions": ["3 to 4 short clickable next questions under 60 chars each"],
  "refinedProject": null
}
If the user explicitly asks to create a new project idea, simplify/rewrite a project, adjust its difficulty, or swap materials for a modified build, you MAY set "refinedProject" to an updated project object (otherwise leave it null):
{
  "project_name": "string",
  "category": "Reuse | Upcycle | Recycle",
  "description": "string",
  "difficulty": "Easy | Medium | Hard",
  "estimated_time": "string",
  "materials_required": ["string"],
  "step_by_step_instructions": ["string", "string", "string"],
  "safety_precautions": "string",
  "expected_result": "string"
}`;

  const safeHistory = (Array.isArray(input.history) ? input.history : [])
    .filter(
      (msg): msg is { role: 'user' | 'assistant'; content: string } =>
        Boolean(msg) &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0,
    )
    .slice(-10)
    .map((msg) => ({
      role: msg.role,
      content: clampString(msg.content, '', 1200),
    }));

  const rawText = await callSarvamChatCompletions([
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: userMessage },
  ]);

  let replyText = '';
  let suggestedQuestions: string[] = [];
  let refinedProject: ProjectRecommendation | undefined;
  let detectedLanguageCode = langRule.code;
  let detectedLanguageName = langRule.name;

  try {
    const parsed = extractJsonObject(rawText);
    replyText = clampString(parsed.reply ?? parsed.answer ?? parsed.message, '', 3200);
    if (typeof parsed.detectedLanguageCode === 'string' && parsed.detectedLanguageCode.trim()) {
      detectedLanguageCode = clampString(parsed.detectedLanguageCode, langRule.code, 20);
    }
    if (typeof parsed.detectedLanguageName === 'string' && parsed.detectedLanguageName.trim()) {
      detectedLanguageName = clampString(parsed.detectedLanguageName, langRule.name, 40);
    }
    if (Array.isArray(parsed.suggestedQuestions)) {
      suggestedQuestions = sanitizeStringArray(parsed.suggestedQuestions, [], 4, 80);
    }

    if (parsed.refinedProject && typeof parsed.refinedProject === 'object') {
      const rpObj = parsed.refinedProject as Record<string, unknown>;
      const rawCat = typeof rpObj.category === 'string' ? rpObj.category.trim() : '';
      const category: RecommendationCategory =
        rawCat === 'Reuse' || rawCat === 'Recycle' || rawCat === 'Upcycle'
          ? rawCat
          : input.selectedProject?.category || 'Upcycle';
      const plasticTags = [ctx.plasticType === 'UNKNOWN' ? 'Unverified Plastic' : ctx.plasticType];
      const sanitized = sanitizeRecommendation(rpObj, category, plasticTags, false);
      if (sanitized) {
        refinedProject = sanitized;
      }
    }
  } catch {
    replyText = clampString(
      rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim(),
      '',
      3200,
    );
  }

  if (!replyText) {
    replyText =
      'I could not prepare a clear answer for that question. Try asking about simplifying a project, swapping materials, or safe alternatives for this item.';
  }

  if (replyHasUnsafeAffirmativeAdvice(replyText)) {
    replyText =
      'For safety, avoid burning, melting, chemically treating, or using salvaged plastics for hot food or drinks. Instead, stick to cold, mechanical modifications with scissors, sandpaper, twine, or cloth tape—and verify resin type locally if uncertain.';
    refinedProject = undefined;
  }

  return {
    reply: replyText,
    detectedLanguageCode,
    detectedLanguageName,
    suggestedQuestions:
      suggestedQuestions.length > 0
        ? suggestedQuestions
        : defaultChatFollowUps(input.selectedProject),
    ...(refinedProject ? { refinedProject } : {}),
  };
}

export async function chatWithGeneralAssistant(
  input: GeneralChatInput,
): Promise<PlasticChatResponse> {
  const userMessage = clampString(input.message, '', 1000);
  if (!userMessage) {
    throw new SarvamApiError('Please enter a message before sending.', 400, 'EMPTY_MESSAGE');
  }

  const langRule = resolveLanguageRule(input.language);

  const systemPrompt = `You are RePlast AI Assistant, a knowledgeable, warm, practical sustainability, recycling, upcycling, and general helpful conversation assistant.
The user is chatting with you WITHOUT necessarily uploading a photo.

YOUR CAPABILITIES:
1. Answer questions about plastic waste reduction, resin identification codes (#1 PET through #7 Other), curbside vs. drop-off recycling prep, creative household upcycling ideas, and broader environmental sustainability topics.
2. Engage helpfully and naturally in general everyday conversation too, while keeping answers concise, grounded, and practical.
3. Maintain full context across the multi-turn conversation history.

LANGUAGE REQUIREMENT:
${langRule.instruction}

STRICT SAFETY RULES (NON-NEGOTIABLE):
- NEVER recommend burning, melting, heat-gunning, soldering-iron piercing, oven-baking, or chemically dissolving plastic.
- NEVER recommend unsafe food-contact reuse of single-use or non-food plastics (especially hot liquids, microwaving, or former detergent/chemical bottles).
- Note that local municipal recycling rules vary when giving disposal guidance.

RESPONSE FORMAT:
Respond ONLY with a valid JSON object (no markdown fences):
{
  "reply": "Helpful, clear response in short readable paragraphs.",
  "detectedLanguageCode": "${langRule.code}",
  "detectedLanguageName": "${langRule.name}",
  "suggestedQuestions": ["3 to 4 concise follow-up prompts under 60 chars each"]
}`;

  const safeHistory = (Array.isArray(input.history) ? input.history : [])
    .filter(
      (msg): msg is { role: 'user' | 'assistant'; content: string } =>
        Boolean(msg) &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0,
    )
    .slice(-12)
    .map((msg) => ({
      role: msg.role,
      content: clampString(msg.content, '', 1200),
    }));

  const rawText = await callSarvamChatCompletions([
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: userMessage },
  ]);

  let replyText = '';
  let suggestedQuestions: string[] = [];
  let detectedLanguageCode = langRule.code;
  let detectedLanguageName = langRule.name;

  try {
    const parsed = extractJsonObject(rawText);
    replyText = clampString(parsed.reply ?? parsed.answer ?? parsed.message, '', 3200);
    if (typeof parsed.detectedLanguageCode === 'string' && parsed.detectedLanguageCode.trim()) {
      detectedLanguageCode = clampString(parsed.detectedLanguageCode, langRule.code, 20);
    }
    if (typeof parsed.detectedLanguageName === 'string' && parsed.detectedLanguageName.trim()) {
      detectedLanguageName = clampString(parsed.detectedLanguageName, langRule.name, 40);
    }
    if (Array.isArray(parsed.suggestedQuestions)) {
      suggestedQuestions = sanitizeStringArray(parsed.suggestedQuestions, [], 4, 80);
    }
  } catch {
    replyText = clampString(
      rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim(),
      '',
      3200,
    );
  }

  if (!replyText) {
    replyText =
      'I could not prepare a clear answer right now. Feel free to ask about recycling rules, plastic types, upcycling projects, or sustainability tips.';
  }

  if (replyHasUnsafeAffirmativeAdvice(replyText)) {
    replyText =
      'For safety, avoid burning, melting, chemically treating, or using salvaged plastics with hot food or drinks. Stick to cold mechanical crafts (cutting, sanding, weaving, or taping) and check local municipal guidelines for disposal.';
  }

  return {
    reply: replyText,
    detectedLanguageCode,
    detectedLanguageName,
    suggestedQuestions:
      suggestedQuestions.length > 0 ? suggestedQuestions : defaultGeneralFollowUps(),
  };
}

function summarizeScanForUnifiedPrompt(scan: ChatScanContextInput, index: number, isNewlyAdded: boolean): string {
  const recs = [
    ...scan.reuseIdeas.slice(0, 2),
    ...scan.upcycleIdeas.slice(0, 4),
    ...scan.recycleGuidance.slice(0, 1),
  ];
  const recLines =
    recs.length > 0
      ? recs.map((r, i) => summarizeRecommendationForPrompt(r, i + 1)).join('\n')
      : '  (No generated recommendations)';
  const uncertaintyNote =
    scan.plasticType === 'UNKNOWN' || scan.confidence === 'Uncertain' || scan.confidence === 'Low'
      ? 'Material uncertain from visual photo—flag safety and local resin checks.'
      : 'Visual identification is an estimate; verify resin symbol locally.';

  return [
    `=== IMAGE ${index} ${isNewlyAdded ? '(JUST UPLOADED IN THIS TURN)' : '(EARLIER IN CONVERSATION)'} ===`,
    `- Identified Object: ${clampString(scan.objectName, 'Plastic Item', 140)}`,
    `- Plastic Classification: ${scan.plasticType} (${clampString(scan.resinCode, 'Unknown', 32)})`,
    `- Visual Confidence: ${scan.confidence} (${scan.confidencePercent}%)`,
    `- Shape: ${clampString(scan.shape, 'Not specified', 180)}`,
    `- Estimated Size: ${clampString(scan.estimatedSize, 'Not specified', 120)}`,
    `- Visible Characteristics: ${(scan.visibleCharacteristics || []).slice(0, 8).join(', ') || 'See reasoning'}`,
    `- Visual Reasoning: ${clampString(scan.materialReasoning, '', 500)}`,
    `- Recycling Eligibility: ${scan.recyclingEligibility}`,
    `- Note: ${uncertaintyNote}`,
    `RECOMMENDATIONS FOR IMAGE ${index}:`,
    recLines,
  ].join('\n');
}

export async function chatWithUnifiedAssistant(
  input: UnifiedChatInput,
): Promise<PlasticChatResponse> {
  const scans = Array.isArray(input.scans) ? input.scans.slice(-8) : [];
  const newlyAddedCount = Math.max(0, Math.min(scans.length, input.newlyAddedCount || 0));
  const rawMessage = clampString(input.message, '', 1000);

  if (!rawMessage && newlyAddedCount === 0) {
    throw new SarvamApiError('Please enter a message or attach an image.', 400, 'EMPTY_MESSAGE');
  }

  const effectiveUserMessage =
    rawMessage ||
    (newlyAddedCount === 1
      ? 'I just attached an image of a plastic item. Identify what it is, note its likely plastic material and recycling guidance, and highlight the top reuse or upcycling ideas.'
      : `I just attached ${newlyAddedCount} new images. Identify each item, distinguish them clearly, and highlight the top reuse, upcycling, or combined ideas.`);

  const langRule = resolveLanguageRule(input.language);
  const voiceMode = Boolean(input.voiceMode);

  const voiceRule = voiceMode
    ? 'VOICE CONVERSATION MODE ACTIVE: Keep your "reply" concise (2 to 4 natural spoken sentences), warm, and easy to listen to aloud. Do NOT use markdown formatting (**bold**, bullet symbols, or headings) inside "reply" so speech synthesis reads naturally.'
    : 'Keep your reply clear, helpful, and concise using short paragraphs or crisp numbered points when explaining steps.';

  const scanContextBlock =
    scans.length > 0
      ? scans
          .map((scan, idx) => {
            const isNewlyAdded = idx >= scans.length - newlyAddedCount;
            return summarizeScanForUnifiedPrompt(scan, idx + 1, isNewlyAdded);
          })
          .join('\n\n')
      : 'NO IMAGES ATTACHED YET: You are in an open sustainability, recycling, upcycling, and general helpful conversation. Invite the user to attach or capture a photo anytime if they want visual plastic identification.';

  const selectedProjectBlock = input.selectedProject
    ? [
        'FOCUSED / SELECTED PROJECT FOR REFINEMENT:',
        `  Name: ${input.selectedProject.name}`,
        `  Category: ${input.selectedProject.category}`,
        `  Difficulty: ${input.selectedProject.difficulty}`,
        `  Estimated Time: ${input.selectedProject.estimatedTime}`,
        `  Description: ${input.selectedProject.description}`,
        `  Materials: ${input.selectedProject.requiredMaterials.join(', ')}`,
        `  Steps:\n${input.selectedProject.steps.map((s, idx) => `    ${idx + 1}. ${s}`).join('\n')}`,
        `  Safety Notes: ${input.selectedProject.safetyNotes}`,
      ].join('\n')
    : 'FOCUSED / SELECTED PROJECT: None explicitly selected.';

  const systemPrompt = `You are RePlast AI Assistant — one unified, intelligent, warm plastic waste, circular craft, recycling, and everyday sustainability assistant.
Users can chat with you via text OR voice, and can attach 1 or multiple plastic item images at ANY point in this ongoing conversation without resetting history.

ATTACHED / ANALYZED ITEMS IN THIS CONVERSATION (${scans.length} total):
${scanContextBlock}

${selectedProjectBlock}

LANGUAGE REQUIREMENT:
${langRule.instruction}

DELIVERY STYLE:
${voiceRule}

YOUR CAPABILITIES:
1. If images are in the conversation, ground answers in those specific items—and when multiple images exist (Image 1, Image 2, etc.), clearly distinguish between them and suggest how they could be used separately or combined safely.
2. When new image(s) were just uploaded in this turn, acknowledge what you found, highlight the top practical reuse/upcycling/recycling guidance, and stay natural and concise.
3. If no images are attached, answer sustainability, resin code (#1–#7), recycling prep, DIY craft, or everyday questions helpfully.
4. When modifying or simplifying a project, you may return "refinedProject" so the user can open a full step-by-step guide.
5. Maintain full context across earlier turns and switch seamlessly between general questions, image follow-ups, and voice/text modes.

STRICT SAFETY RULES (NON-NEGOTIABLE):
- NEVER recommend burning, melting, heat-gunning, soldering-iron piercing, oven-baking, or chemically treating/dissolving plastic.
- NEVER recommend unsafe food-contact reuse (hot liquids/food, microwaving, or reusing non-food/detergent/single-use bottles for drinking water or infant items).
- Flag resin uncertainty honestly when confidence is Low or Uncertain, and note local municipal recycling rules vary.

RESPONSE FORMAT:
Respond ONLY with a valid JSON object (no markdown fences):
{
  "reply": "Clear, helpful answer.",
  "detectedLanguageCode": "${langRule.code}",
  "detectedLanguageName": "${langRule.name}",
  "suggestedQuestions": ["3 to 4 short clickable follow-up questions under 60 chars each"],
  "refinedProject": null
}
If the user explicitly asks for a new custom/combined project or simplified/modified project build, you MAY set "refinedProject" to:
{
  "project_name": "string",
  "category": "Reuse | Upcycle | Recycle | Combined",
  "description": "string",
  "difficulty": "Easy | Medium | Hard",
  "estimated_time": "string",
  "materials_required": ["string"],
  "step_by_step_instructions": ["string", "string", "string"],
  "safety_precautions": "string",
  "expected_result": "string"
}`;

  const safeHistory = (Array.isArray(input.history) ? input.history : [])
    .filter(
      (msg): msg is { role: 'user' | 'assistant'; content: string } =>
        Boolean(msg) &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0,
    )
    .slice(-12)
    .map((msg) => ({
      role: msg.role,
      content: clampString(msg.content, '', 1200),
    }));

  const rawText = await callSarvamChatCompletions([
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: effectiveUserMessage },
  ]);

  let replyText = '';
  let suggestedQuestions: string[] = [];
  let refinedProject: ProjectRecommendation | undefined;
  let detectedLanguageCode = langRule.code;
  let detectedLanguageName = langRule.name;

  try {
    const parsed = extractJsonObject(rawText);
    replyText = clampString(parsed.reply ?? parsed.answer ?? parsed.message, '', 3200);
    if (typeof parsed.detectedLanguageCode === 'string' && parsed.detectedLanguageCode.trim()) {
      detectedLanguageCode = clampString(parsed.detectedLanguageCode, langRule.code, 20);
    }
    if (typeof parsed.detectedLanguageName === 'string' && parsed.detectedLanguageName.trim()) {
      detectedLanguageName = clampString(parsed.detectedLanguageName, langRule.name, 40);
    }
    if (Array.isArray(parsed.suggestedQuestions)) {
      suggestedQuestions = sanitizeStringArray(parsed.suggestedQuestions, [], 4, 80);
    }
    if (parsed.refinedProject && typeof parsed.refinedProject === 'object') {
      const rpObj = parsed.refinedProject as Record<string, unknown>;
      const rawCat = typeof rpObj.category === 'string' ? rpObj.category.trim() : '';
      const category: RecommendationCategory =
        rawCat === 'Reuse' || rawCat === 'Recycle' || rawCat === 'Upcycle' || rawCat === 'Combined'
          ? rawCat
          : input.selectedProject?.category || 'Upcycle';
      const latestScan = scans[scans.length - 1];
      const plasticTags = latestScan
        ? [latestScan.plasticType === 'UNKNOWN' ? 'Unverified Plastic' : latestScan.plasticType]
        : ['Household Plastic'];
      const sanitized = sanitizeRecommendation(rpObj, category, plasticTags, false);
      if (sanitized) {
        refinedProject = sanitized;
      }
    }
  } catch {
    replyText = clampString(
      rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim(),
      '',
      3200,
    );
  }

  if (!replyText) {
    replyText = scans.length > 0
      ? 'I examined your attached plastic item(s). Ask if you would like simpler DIY steps, material swaps, or local recycling prep.'
      : 'Feel free to ask about recycling rules, plastic types, upcycling projects, or attach a photo anytime.';
  }

  if (replyHasUnsafeAffirmativeAdvice(replyText)) {
    replyText =
      'For safety, avoid burning, melting, chemically treating, or using salvaged plastics with hot food or drinks. Stick to cold mechanical crafts (cutting, sanding, weaving, or taping) and check local municipal guidelines for disposal.';
    refinedProject = undefined;
  }

  return {
    reply: replyText,
    detectedLanguageCode,
    detectedLanguageName,
    suggestedQuestions:
      suggestedQuestions.length > 0
        ? suggestedQuestions
        : scans.length > 0
          ? defaultChatFollowUps(input.selectedProject)
          : defaultGeneralFollowUps(),
    ...(refinedProject ? { refinedProject } : {}),
  };
}

const SARVAM_VOICE_LANG_MAP: Record<string, string> = {
  'en': 'en-IN',
  'en-in': 'en-IN',
  'en-us': 'en-IN',
  'hi': 'hi-IN',
  'hi-in': 'hi-IN',
  'mr': 'mr-IN',
  'mr-in': 'mr-IN',
  'ta-in': 'ta-IN',
  'bn-in': 'bn-IN',
  'gu-in': 'gu-IN',
};

function normalizeSarvamVoiceLang(rawLang?: string): string {
  const normalized = (rawLang || 'auto').trim().toLowerCase();
  if (!normalized || normalized === 'auto' || normalized === 'unknown') {
    return 'unknown';
  }
  return SARVAM_VOICE_LANG_MAP[normalized] || 'en-IN';
}

export async function transcribeAudioWithSarvam(input: {
  buffer: Buffer;
  mimetype: string;
  originalname?: string;
  language?: string;
}): Promise<{
  transcript: string;
  languageCode: string;
  languageProbability: number | null;
}> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    throw new SarvamApiError(
      'SARVAM_API_KEY is not configured on the server. Add your Sarvam AI key in .env to use voice transcription.',
      503,
      'MISSING_API_KEY',
    );
  }

  const languageCode = normalizeSarvamVoiceLang(input.language);
  const ext = input.mimetype.includes('mp4') || input.mimetype.includes('m4a')
    ? 'm4a'
    : input.mimetype.includes('ogg')
      ? 'ogg'
      : input.mimetype.includes('wav')
        ? 'wav'
        : 'webm';
  const filename = input.originalname || `voice-input.${ext}`;

  const formData = new FormData();
  const audioBytes = new Uint8Array(input.buffer);
  const blob = new Blob([audioBytes], { type: input.mimetype || 'audio/webm' });
  formData.append('file', blob, filename);
  formData.append('model', SARVAM_STT_MODEL);
  formData.append('language_code', languageCode);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(SARVAM_STT_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      if (response.status === 429) {
        throw new SarvamApiError(
          'Sarvam AI speech-to-text rate limit reached. Please wait a few seconds.',
          429,
          'UPSTREAM_RATE_LIMIT',
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new SarvamApiError(
          'Sarvam AI rejected the server API key for speech-to-text. Verify SARVAM_API_KEY in .env.',
          502,
          'UPSTREAM_AUTH_ERROR',
        );
      }
      throw new SarvamApiError(
        `Sarvam STT failed (HTTP ${response.status}). ${errorText.slice(0, 180)}`.trim(),
        502,
        'STT_UPSTREAM_ERROR',
      );
    }

    const payload = (await response.json()) as {
      transcript?: string;
      language_code?: string | null;
      language_probability?: number | null;
    };

    const transcript = typeof payload.transcript === 'string' ? payload.transcript.trim() : '';
    const resolvedLang =
      typeof payload.language_code === 'string' && payload.language_code.trim()
        ? payload.language_code.trim()
        : languageCode === 'unknown'
          ? 'en-IN'
          : languageCode;

    return {
      transcript,
      languageCode: resolvedLang,
      languageProbability:
        typeof payload.language_probability === 'number' ? payload.language_probability : null,
    };
  } catch (err) {
    if (err instanceof SarvamApiError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new SarvamApiError(
        'Speech transcription timed out waiting for Sarvam AI.',
        504,
        'UPSTREAM_TIMEOUT',
      );
    }
    throw new SarvamApiError(
      'Unable to reach Sarvam AI speech-to-text service right now.',
      502,
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function synthesizeSpeechWithSarvam(input: {
  text: string;
  languageCode?: string;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  languageCode: string;
}> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    throw new SarvamApiError(
      'SARVAM_API_KEY is not configured on the server. Add your Sarvam AI key in .env to enable voice replies.',
      503,
      'MISSING_API_KEY',
    );
  }

  const cleanText = clampString(input.text, '', 2400);
  if (!cleanText) {
    throw new SarvamApiError('Text is required for speech synthesis.', 400, 'EMPTY_TTS_TEXT');
  }

  const mapped = normalizeSarvamVoiceLang(input.languageCode);
  const targetLang = mapped === 'unknown' ? 'en-IN' : mapped;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(SARVAM_TTS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        text: cleanText,
        language_code: targetLang,
        model: SARVAM_TTS_MODEL,
        speaker: 'priya',
        pace: 1.0,
        speech_sample_rate: 22050,
        enable_preprocessing: true,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      if (response.status === 429) {
        throw new SarvamApiError(
          'Sarvam AI text-to-speech rate limit reached. Please wait a few seconds.',
          429,
          'UPSTREAM_RATE_LIMIT',
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new SarvamApiError(
          'Sarvam AI rejected the server API key for text-to-speech. Verify SARVAM_API_KEY in .env.',
          502,
          'UPSTREAM_AUTH_ERROR',
        );
      }
      throw new SarvamApiError(
        `Sarvam TTS failed (HTTP ${response.status}). ${errorText.slice(0, 180)}`.trim(),
        502,
        'TTS_UPSTREAM_ERROR',
      );
    }

    const payload = (await response.json()) as {
      audios?: string[];
    };
    const audioBase64 = Array.isArray(payload.audios) && typeof payload.audios[0] === 'string'
      ? payload.audios[0].trim()
      : '';

    if (!audioBase64) {
      throw new SarvamApiError(
        'Sarvam AI text-to-speech returned empty audio.',
        502,
        'EMPTY_TTS_AUDIO',
      );
    }

    return {
      audioBase64,
      mimeType: 'audio/wav',
      languageCode: targetLang,
    };
  } catch (err) {
    if (err instanceof SarvamApiError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new SarvamApiError(
        'Voice synthesis timed out waiting for Sarvam AI.',
        504,
        'UPSTREAM_TIMEOUT',
      );
    }
    throw new SarvamApiError(
      'Unable to reach Sarvam AI text-to-speech service right now.',
      502,
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeout);
  }
}

