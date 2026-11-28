import type {
  CommunityChallenge,
  DiscoverProject,
  ProjectRecommendation,
  ScanAnalysisResult,
} from '../types/replast';

export const HERO_CRAFT_IMAGE = '/src/assets/images/hero_replast_craft_1795805298136.jpg';

export const FEATURED_PROJECTS: DiscoverProject[] = [
  {
    id: 'feat_self_watering_planter',
    name: 'Self-Watering Countertop Herb Planter',
    category: 'Upcycle',
    discoverCategory: 'Gardening',
    trending: true,
    description:
      'Turn a clear 1.5L PET beverage bottle into a capillary-wicking herb planter that keeps basil and mint evenly hydrated for days.',
    difficulty: 'Easy',
    estimatedTime: '20 mins',
    requiredMaterials: [
      '1 clean clear PET bottle (1L–2L)',
      'Cotton twine or strip of old cotton T-shirt (20 cm)',
      'Heavy-duty craft scissors',
      'Masking or cloth tape for rim finishing',
      'Potting soil and fresh herb cutting',
    ],
    steps: [
      'Wash the bottle thoroughly with warm soapy water, peel off external labels, and dry completely.',
      'Measure roughly halfway up the cylinder and cut cleanly around the circumference using sturdy scissors.',
      'Bind the cut rim of the bottom reservoir half with folded cloth or masking tape so there are no sharp edges.',
      'Make a small drainage hole in the bottle cap, thread the cotton wick halfway through, and screw the cap loosely onto the inverted top funnel.',
      'Fill the bottom half with water, invert the top funnel into the reservoir, add potting mix, and plant your herb.',
    ],
    safetyNotes:
      'Cut slowly away from your fingers and cover trimmed plastic edges with tape. Never heat or melt bottle edges to smooth them.',
    expectedResult: 'A clean transparent herb planter that self-waters for 4 to 6 days.',
    plasticTypes: ['PET'],
    imageUrl: '/src/assets/images/project_self_watering_planter_1795805298658.jpg',
  },
  {
    id: 'feat_hdpe_desk_caddy',
    name: 'Modular HDPE Desk & Studio Caddy',
    category: 'Upcycle',
    discoverCategory: 'Study accessories',
    trending: true,
    description:
      'Transform opaque laundry or milk jugs into nested matte desk organizers for pens, brushes, scissors, and workshop hardware.',
    difficulty: 'Easy',
    estimatedTime: '25 mins',
    requiredMaterials: [
      '2 clean HDPE jugs (opaque white, sage, or neutral)',
      'Washable marker and straight ruler',
      'Heavy-duty utility shears',
      'Fine 220-grit sandpaper',
      'Double-sided mounting tape or twine',
    ],
    steps: [
      'Rinse jugs repeatedly until zero detergent or milk residue remains, then air-dry overnight.',
      'Mark stepped heights (e.g., 14 cm for tall brushes, 9 cm for clips) cleanly around each jug.',
      'Trim along your guide lines with utility shears, rounding corners gently so no sharp points remain.',
      'Buff cut edges lightly by hand with 220-grit sandpaper for a smooth matte rim.',
      'Cluster containers together on a tray or bind side-by-side with natural twine.',
    ],
    safetyNotes:
      'Wear eye protection when trimming thick HDPE walls, work over a stable bench, and sand edges manually—never apply heat guns or flame.',
    expectedResult: 'A tip-resistant multi-compartment caddy for pencils, brushes, and rulers.',
    plasticTypes: ['HDPE'],
    imageUrl: '/src/assets/images/project_organizer_caddy_1795805299779.jpg',
  },
  {
    id: 'feat_backyard_bird_feeder',
    name: 'Wooden-Perch Garden Bird Feeder',
    category: 'Upcycle',
    discoverCategory: 'Gardening',
    trending: true,
    description:
      'Build a weather-resistant hanging seed dispenser from a clear bottle and two wooden dowels or bamboo skewers.',
    difficulty: 'Medium',
    estimatedTime: '30 mins',
    requiredMaterials: [
      '1 clean clear PET bottle with cap',
      '2 smooth wooden dowels or chopsticks',
      'Natural jute twine',
      'Craft knife with safety guard & scissors',
      'Wild birdseed',
    ],
    steps: [
      'Wash and dry the bottle thoroughly so seeds remain dry and mold-free.',
      'Cut two small pairs of opposite 8 mm perch holes near the lower third and slide wooden dowels cleanly through.',
      'Cut two quarter-sized feeding windows 3 cm above each dowel perch, taping the window rim cleanly.',
      'Tie two lengths of jute twine securely around the bottle neck below the screw cap for balanced hanging.',
      'Fill with birdseed using a paper funnel, screw the cap tight to keep rain out, and hang from a shaded branch.',
    ],
    safetyNotes:
      'Ensure feeding window edges are covered with weather-resistant cloth tape so birds cannot scrape against sharp plastic.',
    expectedResult: 'A weather-shielded hanging feeder with crossed wooden perches.',
    plasticTypes: ['PET'],
    imageUrl: '/src/assets/images/project_bird_feeder_1795805299807.jpg',
  },
  {
    id: 'feat_drip_irrigator',
    name: 'Slow-Release Tomato Drip Irrigator',
    category: 'Reuse',
    discoverCategory: 'Beginner projects',
    trending: false,
    description:
      'Repurpose a clean beverage bottle into a root-zone drip stake that waters patio planters steadily during warm afternoons.',
    difficulty: 'Easy',
    estimatedTime: '10 mins',
    requiredMaterials: [
      '1 clean plastic bottle with screw cap',
      'Thumbtack or fine awl',
      'Scissors',
    ],
    steps: [
      'Rinse the bottle cleanly with plain water.',
      'Carefully pierce two pinholes in the screw cap using a thumbtack on a wooden cutting board.',
      'Cut a small vent flap or trim the base slightly so air enters as water drains.',
      'Fill with water, screw on the perforated cap, and press the neck 6 cm into moist soil beside your plant.',
    ],
    safetyNotes:
      'Always brace the cap flat against a wooden block when making pinholes—never hold the cap in your palm.',
    expectedResult: 'A slow-drip watering spike delivering steady moisture to plant roots.',
    plasticTypes: ['PET', 'HDPE'],
    imageUrl: '/src/assets/images/project_drip_irrigator_1795805301218.jpg',
  },
];

export const DISCOVER_PROJECTS: DiscoverProject[] = [
  ...FEATURED_PROJECTS,
  {
    id: 'disc_study_pen_holder',
    name: 'Cloth-Bound Desk Pen & Ruler Cup',
    category: 'Upcycle',
    discoverCategory: 'Study accessories',
    trending: true,
    description:
      'Trim an opaque shampoo or lotion bottle to 13 cm and wrap the upper seam with natural woven cloth tape for a calm minimalist study cup.',
    difficulty: 'Easy',
    estimatedTime: '15 mins',
    requiredMaterials: [
      '1 opaque HDPE bottle (350–500 ml)',
      'Natural woven cloth or masking tape',
      'Sharp utility scissors',
      '220-grit sandpaper',
    ],
    steps: [
      'Wash the bottle thoroughly with warm soapy water and let dry completely.',
      'Mark a level horizontal cut line 13 cm above the base and trim evenly with scissors.',
      'Buff the trimmed rim smooth by hand with 220-grit sandpaper.',
      'Wrap a neat 2.5 cm band of woven cloth tape just below or folded over the upper rim for clean grip and finish.',
    ],
    safetyNotes: 'Cut away from your fingers and smooth edges mechanically without heat.',
    expectedResult: 'A sturdy, weighted study cup sized for pens, wooden rulers, and shears.',
    plasticTypes: ['HDPE'],
    imageUrl: '/src/assets/images/discover_study_organizer_1795807765366.jpg',
  },
  {
    id: 'disc_home_pantry_trays',
    name: 'Modular Drawer & Pantry Sorting Bins',
    category: 'Upcycle',
    discoverCategory: 'Home organization',
    trending: true,
    description:
      'Pair clean yogurt tubs with trimmed rigid detergent bases inside a shallow wooden tray to organize twine, clips, clothespins, and craft tools.',
    difficulty: 'Easy',
    estimatedTime: '20 mins',
    requiredMaterials: [
      '2–3 clean yogurt tubs (#5 PP) & 1 trimmed rectangular HDPE jug',
      'Heavy-duty scissors',
      '220-grit sandpaper',
      'Drawer or shallow tray',
    ],
    steps: [
      'Wash all tubs and jugs with dish soap, remove paper sleeves, and dry thoroughly.',
      'Trim taller jugs down to 10 cm so all bins share a clean uniform drawer height.',
      'Sand cut rims smooth by hand until comfortable to touch.',
      'Arrange smaller #5 tubs in front and deeper trimmed bins behind for effortless sorting.',
    ],
    safetyNotes: 'Never use former chemical or detergent containers to store unwrapped food items.',
    expectedResult: 'Custom modular bins that keep kitchen, utility, and craft drawers clutter-free.',
    plasticTypes: ['PP', 'HDPE'],
    imageUrl: '/src/assets/images/discover_home_pantry_1795807765797.jpg',
  },
  {
    id: 'disc_creative_twine_vessel',
    name: 'Jute-Wrapped Botanical & Tool Vessel',
    category: 'Upcycle',
    discoverCategory: 'Creative DIY',
    trending: true,
    description:
      'Coil natural jute twine around a washed plastic food tub using cold PVA craft glue to turn everyday packaging into a warm woven centerpiece.',
    difficulty: 'Easy',
    estimatedTime: '25 mins',
    requiredMaterials: [
      '1 tall clean yogurt or deli tub (#5 PP)',
      'Natural jute twine (4–6 m)',
      'White PVA craft glue',
      'Scissors',
    ],
    steps: [
      'Wash and dry the container cleanly and peel away loose labels.',
      'Brush a 2 cm strip of PVA glue around the base and press the twine end firmly into place.',
      'Coil twine upward row by row, applying thin glue lines every 3–4 turns so coils sit tightly together.',
      'Tuck the top twine end neatly under the rim with a dab of glue and cure for 1 hour before filling.',
    ],
    safetyNotes: 'Use cold water-based craft glue rather than hot glue on thin plastic walls.',
    expectedResult: 'A tactile woven vessel ideal for dried botanicals, scissors, or paintbrushes.',
    plasticTypes: ['PP'],
    imageUrl: '/src/assets/images/discover_creative_diy_1795807765624.jpg',
  },
  {
    id: 'disc_beginner_hardware_jar',
    name: 'Snap-Lid Drawer Hardware Keeper',
    category: 'Reuse',
    discoverCategory: 'Beginner projects',
    trending: false,
    description:
      'Zero-cutting starter reuse: wash and label snap-lid deli or yogurt tubs to organize screws, picture hooks, batteries, and spare buttons.',
    difficulty: 'Easy',
    estimatedTime: '5 mins',
    requiredMaterials: [
      '1–2 clean snap-lid #5 PP tubs',
      'Masking tape & marker',
    ],
    steps: [
      'Wash the tub and matching lid with warm soapy water and dry completely to prevent rust.',
      'Place a masking tape label on both the lid and front wall.',
      'Sort loose fasteners inside and stack tubs neatly on a shelf or inside a drawer.',
    ],
    safetyNotes: 'Verify containers are completely dry before storing metal screws or batteries.',
    expectedResult: 'Dust-free stackable storage in under five minutes with zero tools required.',
    plasticTypes: ['PP'],
    imageUrl: '/src/assets/images/discover_home_pantry_1795807765797.jpg',
  },
  {
    id: 'disc_study_cable_valet',
    name: 'Notched Charging Cord Desk Valet',
    category: 'Upcycle',
    discoverCategory: 'Study accessories',
    trending: false,
    description:
      'Cut two smooth cloth-taped U-slots in a clean rectangular bottle base to route USB charging cables neatly on your study desk.',
    difficulty: 'Easy',
    estimatedTime: '15 mins',
    requiredMaterials: [
      '1 flat-sided clean plastic container',
      'Scissors',
      'Cloth or paper tape',
    ],
    steps: [
      'Wash and dry the container thoroughly and trim down to 7 cm tall.',
      'Cut two 2 cm wide U-shaped notches on opposite walls for power cords.',
      'Fold cloth tape cleanly over all cut rims and notch edges so cables never rub raw plastic.',
      'Route phone and laptop cords through the notches and store wall adapters inside.',
    ],
    safetyNotes: 'Keep open-topped for airflow and never enclose hot high-wattage laptop bricks tightly.',
    expectedResult: 'A clean desktop tray keeping study cables anchored and tangle-free.',
    plasticTypes: ['HDPE', 'PET'],
    imageUrl: '/src/assets/images/hero_replast_craft_1795805298136.jpg',
  },
];

export const DAILY_ECO_TIPS: Array<{ title: string; tip: string; tag: string }> = [
  {
    title: 'Keep caps attached on rinsed bottles',
    tip: 'Most modern sorting facilities prefer plastic caps screwed back onto empty #1 PET and #2 HDPE bottles so small caps do not fall through sorting screens.',
    tag: 'Sorting Tip',
  },
  {
    title: 'Skip the bin for grocery film & mailers',
    tip: 'Soft #4 LDPE film bags jam rotating curbside sorting gears. Keep them clean, dry, and bundled for participating store film drop-off bins.',
    tag: 'Film Diversion',
  },
  {
    title: 'Cold mechanical finishing stays safe',
    tip: 'Always smooth cut plastic edges with 220-grit sandpaper or folded cloth tape—never melt or burn edges, which releases harmful fumes.',
    tag: 'Safe Crafting',
  },
  {
    title: 'Separate former chemical jugs from food',
    tip: 'Detergent and shampoo #2 HDPE jugs make rugged garden scoops and desk caddies, but should never be reused for drinking water or pet food.',
    tag: 'Reuse Safety',
  },
];

export function getDailyEcoTip(): { title: string; tip: string; tag: string } {
  const now = new Date();
  const dayIndex = Math.floor(now.getTime() / (1000 * 60 * 60 * 24));
  return DAILY_ECO_TIPS[dayIndex % DAILY_ECO_TIPS.length];
}

export const SAMPLE_RECENT_SCANS: ScanAnalysisResult[] = [
  {
    id: 'sample_scan_pet_bottle',
    objectName: 'Clear Sparkling Water Bottle (1L)',
    shape: 'Tall cylindrical bottle with ribbed waist and screw neck',
    estimatedSize: '26 cm tall × 8 cm diameter',
    visibleCharacteristics: ['Clear transparent PET wall', '5-petal base', 'Threaded screw neck'],
    plasticType: 'PET',
    resinCode: '#1 PET',
    confidence: 'High',
    confidencePercent: 91,
    materialReasoning:
      'Transparent cylindrical body, molded petaloid base, and ribbed neck ring strongly indicate polyethylene terephthalate (#1 PET).',
    visualDisclaimer:
      'Sample demonstration record. Visual identification is an estimate and not a substitute for stamped resin codes or lab testing.',
    recyclingEligibility: 'Commonly Curbside Recyclable',
    reuseIdeas: [
      {
        id: 'sample_reuse_drip',
        name: 'Slow-Release Garden Drip Bottle',
        category: 'Reuse',
        description: 'Perforate the cap to irrigate potted herbs and tomatoes slowly over 2–3 days.',
        difficulty: 'Easy',
        estimatedTime: '10 mins',
        requiredMaterials: ['Clean bottle', 'Pin or thumbtack'],
        steps: [
          'Rinse bottle thoroughly with water.',
          'Brace cap on wood and pierce two tiny pinholes.',
          'Fill with water and invert neck-first into damp soil.',
        ],
        safetyNotes: 'Avoid reusing single-use PET bottles for hot liquids or prolonged sun-heated drinking water.',
        plasticTypes: ['PET'],
        imageUrl: '/src/assets/images/project_drip_irrigator_1795805301218.jpg',
      },
    ],
    upcycleIdeas: [FEATURED_PROJECTS[0], FEATURED_PROJECTS[2]],
    recycleGuidance: [
      {
        id: 'sample_recycle_pet',
        name: 'Rinse, Flatten & Curbside Sort (#1 PET)',
        category: 'Recycle',
        description: 'Empty liquid, rinse briefly, and check whether your local program accepts caps screwed back on.',
        difficulty: 'Easy',
        estimatedTime: '2 mins',
        requiredMaterials: ['Tap water'],
        steps: [
          'Empty and lightly rinse to remove sugary residue.',
          'Check local guidelines: most programs accept PET #1 bottles with caps re-attached.',
          'Place clean bottle loose (not bagged) in curbside recycling.',
        ],
        safetyNotes: 'Local collection rules vary by city—verify cap and label rules with your municipality.',
        plasticTypes: ['PET'],
      },
    ],
    createdAtIso: '2026-11-26T16:15:00.000Z',
    imageUrl: '/src/assets/images/project_self_watering_planter_1795805298658.jpg',
  },
  {
    id: 'sample_scan_hdpe_jug',
    objectName: 'Matte Detergent Jug (2L)',
    shape: 'Rectangular blow-molded jug with integrated side handle',
    estimatedSize: '28 cm tall × 14 cm wide',
    visibleCharacteristics: ['Opaque matte walls', 'Molded grip handle', 'Wide threaded cap'],
    plasticType: 'HDPE',
    resinCode: '#2 HDPE',
    confidence: 'High',
    confidencePercent: 87,
    materialReasoning:
      'Thick opaque blow-molded walls with an integrated side handle and matte finish are characteristic of #2 HDPE.',
    visualDisclaimer:
      'Sample demonstration record. Visual identification is an estimate and not a substitute for stamped resin codes or lab testing.',
    recyclingEligibility: 'Commonly Curbside Recyclable',
    reuseIdeas: [
      {
        id: 'sample_reuse_scoop',
        name: 'Garden Soil & Compost Scoop',
        category: 'Reuse',
        description: 'Keep the built-in handle intact and trim the lower side to form a durable potting scoop.',
        difficulty: 'Easy',
        estimatedTime: '15 mins',
        requiredMaterials: ['Washed HDPE jug', 'Utility shears', '220-grit sandpaper'],
        steps: [
          'Wash thoroughly multiple times until soap scent is gone.',
          'Trace a diagonal scoop line opposite the handle.',
          'Cut cleanly and sand cut edge smooth by hand.',
        ],
        safetyNotes: 'Never use chemical or detergent jugs to store food, pet kibble, or drinking water.',
        plasticTypes: ['HDPE'],
      },
    ],
    upcycleIdeas: [FEATURED_PROJECTS[1]],
    recycleGuidance: [
      {
        id: 'sample_recycle_hdpe',
        name: 'Triple-Rinse Detergent Jug (#2 HDPE)',
        category: 'Recycle',
        description: 'Suds contaminate paper bales in sorting facilities—rinse clean before placing in rigid plastics recycling.',
        difficulty: 'Easy',
        estimatedTime: '3 mins',
        requiredMaterials: ['Water'],
        steps: [
          'Drain remaining detergent into your next laundry load.',
          'Swish warm water inside and drain completely.',
          'Leave cap on if your local recycler requests it, then place in curbside bin.',
        ],
        safetyNotes: 'Verify local rules; a few municipalities exclude motor oil or hazardous chemical HDPE bottles.',
        plasticTypes: ['HDPE'],
      },
    ],
    createdAtIso: '2026-11-25T11:30:00.000Z',
    imageUrl: '/src/assets/images/project_organizer_caddy_1795805299779.jpg',
  },
];

export interface ResinGuideEntry {
  code: number;
  shortName: string;
  fullName: string;
  commonItems: string[];
  recyclability: 'High (Widely Accepted)' | 'Moderate (Check Local Program)' | 'Low (Specialized Only)';
  preparation: string;
  reuseTip: string;
  caution: string;
}

export const RESIN_GUIDE_DATA: ResinGuideEntry[] = [
  {
    code: 1,
    shortName: 'PET / PETE',
    fullName: 'Polyethylene Terephthalate',
    commonItems: ['Water & soda bottles', 'Salad dressing bottles', 'Clear berry clamshells'],
    recyclability: 'High (Widely Accepted)',
    preparation: 'Empty, rinse lightly, keep caps on if locally accepted. Clamshells may have separate rules from bottles.',
    reuseTip: 'Best reused for cold non-food crafts like herb planters, bird feeders, or drip irrigators.',
    caution: 'Do not refill single-use PET bottles repeatedly with hot liquids.',
  },
  {
    code: 2,
    shortName: 'HDPE',
    fullName: 'High-Density Polyethylene',
    commonItems: ['Milk & juice jugs', 'Shampoo & detergent bottles', 'Cereal box liners (film)'],
    recyclability: 'High (Widely Accepted)',
    preparation: 'Rinse out soap or dairy completely so residue does not spoil paper streams.',
    reuseTip: 'Thick rigid walls make sturdy garden scoops, tool caddies, and desk organizers.',
    caution: 'Never repurpose former detergent or chemical jugs for food or drinking water.',
  },
  {
    code: 3,
    shortName: 'PVC',
    fullName: 'Polyvinyl Chloride',
    commonItems: ['Plumbing pipes', 'Clear blister packaging', 'Vinyl shower curtains'],
    recyclability: 'Low (Specialized Only)',
    preparation: 'Rarely accepted in household curbside bins. Check municipal hazardous/construction drop-offs.',
    reuseTip: 'Rigid PVC offcuts can serve as outdoor tool sleeves or plant trellises without cutting/heating.',
    caution: 'Never cut with hot tools or burn PVC; it releases hazardous chlorine compounds.',
  },
  {
    code: 4,
    shortName: 'LDPE',
    fullName: 'Low-Density Polyethylene',
    commonItems: ['Grocery & produce bags', 'Bread bags', 'Bubble wrap & shipping mailers'],
    recyclability: 'Moderate (Check Local Program)',
    preparation: 'Keep out of curbside single-stream bins (tangles sorting machinery). Use clean dry store drop-off bins.',
    reuseTip: 'Reuse clean mailers for shipping, or braid clean strips into durable utility cord.',
    caution: 'Only drop off completely clean, dry plastic film free of paper shipping labels.',
  },
  {
    code: 5,
    shortName: 'PP',
    fullName: 'Polypropylene',
    commonItems: ['Yogurt tubs', 'Takeout containers', 'Bottle caps & prescription vials'],
    recyclability: 'Moderate (Check Local Program)',
    preparation: 'Wash food oils off thoroughly. Many curbside programs now accept clean #5 tubs.',
    reuseTip: 'Durable, snap-lid #5 tubs are ideal for leftover dry storage, hardware sorting, or seed starting.',
    caution: 'Avoid microwaving scratched or warped takeout tubs.',
  },
  {
    code: 6,
    shortName: 'PS',
    fullName: 'Polystyrene',
    commonItems: ['Foam takeout clamshells', 'Rigid disposable cups', 'Packaging peanuts'],
    recyclability: 'Low (Specialized Only)',
    preparation: 'Foam PS is almost never accepted curbside. Look for dedicated EPS foam drop-off events or reuse packing peanuts.',
    reuseTip: 'Clean rigid PS cups can hold paintbrushes during crafts; foam blocks cushion fragile shipments.',
    caution: 'Brittle and breaks into microplastics outdoors—never use foam as garden mulch or planter filler.',
  },
  {
    code: 7,
    shortName: 'OTHER',
    fullName: 'Polycarbonate, Bioplastics (PLA) & Multi-Layer',
    commonItems: ['Multi-layer snack pouches', '5-gallon water jugs', 'Compostable-labeled cups'],
    recyclability: 'Low (Specialized Only)',
    preparation: 'Composite pouches cannot be curbside recycled. Check store-brand mail-back programs or compost rules for certified PLA.',
    reuseTip: 'Sturdy multi-gallon jugs work well as emergency water storage for gardens.',
    caution: 'Do not mix PLA "compostable" cups into standard PET recycling—it contaminates the melt stream.',
  },
];

export const SAMPLE_CHALLENGES: CommunityChallenge[] = [
  {
    id: 'challenge_7day_bottle_audit',
    title: 'Zero-Wish-Cycle Week',
    summary: 'Scan 5 household plastic items this week, check their resin codes, and properly prepare each item before sorting or reusing.',
    targetLabel: '5 items scanned & sorted',
    targetCount: 5,
    ecoPointsReward: 150,
    timeframe: '7-day sprint',
    participantsCount: 412,
    category: 'Sorting Accuracy',
  },
  {
    id: 'challenge_herb_window',
    title: 'Windowsill Herb Revival',
    summary: 'Upcycle at least 2 clear PET bottles into self-watering kitchen herb planters using cotton wicks.',
    targetLabel: '2 planters built',
    targetCount: 2,
    ecoPointsReward: 200,
    timeframe: 'Monthly build',
    participantsCount: 289,
    category: 'Home Upcycling',
  },
  {
    id: 'challenge_film_drop',
    title: 'Clean Film Collection Drive',
    summary: 'Keep #4 LDPE bags and mailers out of curbside bins—collect one dry bundle for a local grocery store film drop-off.',
    targetLabel: '1 clean bundle dropped off',
    targetCount: 1,
    ecoPointsReward: 120,
    timeframe: 'Ongoing',
    participantsCount: 634,
    category: 'Film Diversion',
  },
];
