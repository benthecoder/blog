import manifest from "@/public/data/art-quiz.json";

/**
 * The art quiz canon. `pnpm art:sync` ranks every attributed painting, print
 * and drawing on Wikidata by these inputs, applies the overrides below, and
 * writes public/data/art-quiz.json plus data/art-quiz-canon.csv (the ranked
 * list, with the reason any high scorer was left out).
 */

export type ArtSource = "met" | "aic" | "cma" | "commons";

export type ArtWork = {
  /** Wikidata item, e.g. "Q12418". */
  id: string;
  title: string;
  artist: string;
  date: string;
  movement: string;
  /** Where the work hangs, when Wikidata knows. */
  collection: string;
  /** Where the image came from, and the page that licenses it. */
  source: ArtSource;
  sourceUrl: string;
  image: string;
  /** Width over height of the image. */
  ratio: number;
};

export const artQuizWorks: ArtWork[] = manifest as ArtWork[];

export const ART_QUIZ_SCORING = {
  target: 1000,
  /** No artist gets more than this many works. */
  artistCap: 12,
  /** Works with fewer Wikipedia/Wikimedia sitelinks are not considered. */
  sitelinkFloor: 4,
  /** score = sitelinks + apBonus (on the AP list) + highlightBonus (museum highlight). */
  apBonus: 25,
  highlightBonus: 8,
  /** Public domain: the artist died in or before this year... */
  diedBy: 1955,
  /** ...and the work was made by this year, unless a museum releases it as CC0. */
  madeBy: 1930,
  /** An artist with a single work in the list needs at least this score;
   * otherwise their slot goes to an artist with more. Floored traditions are exempt. */
  singleWorkScore: 20,
  /** A Commons image must be at least this many pixels on its long side. */
  minCommonsPx: 1200,
} as const;

/**
 * The movements the setup screen offers, in the order it lists them. Each
 * artist belongs to exactly one.
 */
export const MOVEMENTS = [
  "Medieval",
  "Early Renaissance",
  "High Renaissance",
  "Northern Renaissance",
  "Baroque",
  "Dutch Golden Age",
  "Rococo",
  "Neoclassicism",
  "Romanticism",
  "Realism",
  "Impressionism",
  "Post-Impressionism",
  "Symbolism",
  "Early Modern",
  "Ukiyo-e",
  "Japanese painting",
  "Chinese painting",
  "West & South Asian",
] as const;

export type Movement = (typeof MOVEMENTS)[number];

/**
 * Traditions that sitelink counts underrate. Each is filled to at least this
 * many works from its own ranking before the rest of the list.
 */
export const MOVEMENT_FLOORS: Partial<Record<Movement, number>> = {
  Medieval: 15,
  "Ukiyo-e": 40,
  "Japanese painting": 25,
  "Chinese painting": 40,
  "West & South Asian": 25,
};

/**
 * An artist's Wikidata movements (P135), matched in order. The first rule
 * that matches any of their movement labels decides; artists with none fall
 * back to country and birth year in the sync script.
 */
export const MOVEMENT_RULES: readonly [RegExp, Movement][] = [
  [/ukiyo|utagawa|katsukawa|torii school/i, "Ukiyo-e"],
  [/ukiyo/i, "Ukiyo-e"],
  [
    /rinpa|kano school|tosa school|yamato-e|maruyama|nanga|zen/i,
    "Japanese painting",
  ],
  [
    /wu school|zhe school|literati|orthodox school|individualist|shanshui|chinese/i,
    "Chinese painting",
  ],
  [
    /persian|safavid|timurid|mughal|rajput|pahari|ottoman/i,
    "West & South Asian",
  ],
  [
    /post-impression|neo-impression|pointill|synthetism|cloisonn|nabis/i,
    "Post-Impressionism",
  ],
  [/impression/i, "Impressionism"],
  [
    /symbolis|art nouveau|secession|aesthetic movement|pre-raphael/i,
    "Symbolism",
  ],
  [
    /fauv|expressionis|cubis|futuris|de stijl|abstract|surreal|dada|bauhaus|suprematis|constructiv|orphism|blaue reiter|die brücke|modernism|precisionism|vorticism|rayonism/i,
    "Early Modern",
  ],
  [
    /realis|barbizon|academic|naturalism|hague school|peredvizhniki|ashcan|costumbrismo|biedermeier|tonalism|luminism/i,
    "Realism",
  ],
  [/romantic|hudson river|düsseldorf|nazarene|orientalism/i, "Romanticism"],
  [/neoclassic/i, "Neoclassicism"],
  [/rococo/i, "Rococo"],
  [/dutch golden age|utrecht caravagg/i, "Dutch Golden Age"],
  [/baroque|caravagg|tenebris|flemish baroque|bolognese/i, "Baroque"],
  [
    /northern renaissance|early netherlandish|flemish primitives|danube school|german renaissance/i,
    "Northern Renaissance",
  ],
  [
    /high renaissance|mannerism|venetian school|venetian painting/i,
    "High Renaissance",
  ],
  [/early renaissance|quattrocento|florentine/i, "Early Renaissance"],
  [
    /gothic|byzantine|proto-renaissance|sienese|romanesque|trecento/i,
    "Medieval",
  ],
];

/** Artist QID → movement, when the rules above get an artist wrong. */
export const ARTIST_MOVEMENTS: Record<string, Movement> = {};

/**
 * College Board AP Art History required works (2015 framework) that are 2D
 * works by a named artist. Matched to Wikidata by title and artist; `qid`
 * pins the item where the title alone is ambiguous.
 */
export const AP_ART_HISTORY: readonly {
  n: number;
  title: string;
  artist: string;
  qid?: string;
}[] = [
  { n: 63, title: "Lamentation", artist: "Giotto" },
  { n: 68, title: "Arnolfini Portrait", artist: "Jan van Eyck" },
  {
    n: 71,
    title: "Madonna and Child with Two Angels",
    artist: "Filippo Lippi",
  },
  { n: 72, title: "The Birth of Venus", artist: "Botticelli" },
  { n: 73, title: "The Last Supper", artist: "Leonardo da Vinci" },
  { n: 74, title: "Adam and Eve", artist: "Dürer" },
  { n: 75, title: "Sistine Chapel ceiling", artist: "Michelangelo" },
  { n: 76, title: "The School of Athens", artist: "Raphael" },
  { n: 77, title: "Isenheim Altarpiece", artist: "Grünewald" },
  { n: 78, title: "Entombment", artist: "Pontormo" },
  { n: 79, title: "Law and Grace", artist: "Cranach" },
  { n: 80, title: "Venus of Urbino", artist: "Titian" },
  { n: 83, title: "The Hunters in the Snow", artist: "Bruegel" },
  { n: 85, title: "The Calling of Saint Matthew", artist: "Caravaggio" },
  { n: 86, title: "Presentation of the Portrait", artist: "Rubens" },
  { n: 87, title: "Self-Portrait with Saskia", artist: "Rembrandt" },
  { n: 91, title: "Las Meninas", artist: "Velázquez" },
  { n: 92, title: "Woman Holding a Balance", artist: "Vermeer" },
  { n: 96, title: "Fruit and Insects", artist: "Ruysch" },
  { n: 98, title: "Marriage A-la-Mode", artist: "Hogarth" },
  { n: 99, title: "Juana Inés de la Cruz", artist: "Cabrera" },
  { n: 100, title: "A Philosopher Lecturing on the Orrery", artist: "Wright" },
  { n: 101, title: "The Swing", artist: "Fragonard" },
  { n: 103, title: "Oath of the Horatii", artist: "David" },
  { n: 105, title: "Self-Portrait in a Straw Hat", artist: "Vigée" },
  { n: 106, title: "Y no hai remedio", artist: "Goya" },
  { n: 107, title: "Grande Odalisque", artist: "Ingres" },
  { n: 108, title: "Liberty Leading the People", artist: "Delacroix" },
  { n: 109, title: "The Oxbow", artist: "Cole" },
  { n: 111, title: "The Slave Ship", artist: "Turner" },
  { n: 113, title: "The Stone Breakers", artist: "Courbet" },
  { n: 114, title: "Nadar", artist: "Daumier" },
  { n: 115, title: "Olympia", artist: "Manet" },
  { n: 116, title: "Gare Saint-Lazare", artist: "Monet" },
  { n: 118, title: "Valley of Mexico", artist: "Velasco" },
  { n: 120, title: "The Starry Night", artist: "van Gogh" },
  { n: 121, title: "The Coiffure", artist: "Cassatt" },
  { n: 122, title: "The Scream", artist: "Munch" },
  { n: 123, title: "Where Do We Come From", artist: "Gauguin" },
  { n: 125, title: "Mont Sainte-Victoire", artist: "Cézanne" },
  { n: 128, title: "The Kiss", artist: "Klimt" },
  { n: 131, title: "Goldfish", artist: "Matisse" },
  { n: 132, title: "Improvisation 28", artist: "Kandinsky" },
  { n: 133, title: "Self-Portrait as a Soldier", artist: "Kirchner" },
  { n: 134, title: "Memorial Sheet for Karl Liebknecht", artist: "Kollwitz" },
  {
    n: 136,
    title: "Composition with Red, Blue and Yellow",
    artist: "Mondrian",
  },
  { n: 190, title: "Court of Gayumars", artist: "Sultan Muhammad" },
  {
    n: 201,
    title: "Travelers among Mountains and Streams",
    artist: "Fan Kuan",
  },
  {
    n: 208,
    title: "Jahangir Preferring a Sufi Shaikh to Kings",
    artist: "Bichitr",
  },
  { n: 210, title: "Red and White Plum Blossoms", artist: "Kōrin" },
  { n: 211, title: "The Great Wave off Kanagawa", artist: "Hokusai" },
  { n: 220, title: "Tamati Waka Nene", artist: "Lindauer" },
];

/** Works to include whatever their score, as Wikidata QIDs. */
export const ADDS: readonly string[] = [];

/** Works Wikidata credits to several people, credited to the one the quiz
 * asks for: work QID → artist QID. */
export const CREDITS: Record<string, string> = {
  Q734834: "Q102272", // Ghent Altarpiece → Jan van Eyck (with Hubert)
  Q500812: "Q8459", // Sleeping Venus → Giorgione (finished by Titian)
  Q15008032: "Q17169", // The Feast of the Gods → Giovanni Bellini (finished by Titian)
  Q1215604: "Q23380", // The Source → Ingres (assistants painted the background)
  Q2666439: "Q193064", // Morning in a Pine Forest → Ivan Shishkin (bears by Savitsky)
  Q644936: "Q5599", // The Rape of the Daughters of Leucippus → Rubens (landscape by Wildens)
};

/** English titles to use instead of the Wikidata label, by work QID. */
export const TITLES: Record<string, string> = {
  Q311243: "Wanderer above the Sea of Fog",
  Q18222055: "Princesse de Broglie",
  Q19912372: "Comtesse de la Châtre",
  Q29383237: "Ink Landscapes with Poems",
  Q3937669: "Tommaso and Maria Portinari",
};

/** Nudity and erotica stay out. scripts/artQuiz/nsfw.ts applies both signals
 * to every candidate: Wikidata's depicts and genre, and the NudeNet detector. */
export const NSFW = {
  /** A depicts (P180) or genre (P136) label that matches means nudity. */
  subjects: /\bnud(e|ity)\b|naked|erotic|sexual|breast|genital|odalisque/i,
  /** NudeNet classes, flagged at or above these scores. The thresholds are
   * low on purpose: partial and painted nudity should trip them. */
  detector: {
    FEMALE_BREAST_EXPOSED: 0.15,
    FEMALE_GENITALIA_EXPOSED: 0.15,
    MALE_GENITALIA_EXPOSED: 0.15,
    BUTTOCKS_EXPOSED: 0.15,
    ANUS_EXPOSED: 0.15,
    FEMALE_GENITALIA_COVERED: 0.4,
  } as Record<string, number>,
};

/** Works the two signals miss, by work QID, with what they show. Reviewed by
 * eye on contact sheets of the survivors. */
export const BLOCKLIST: Record<string, string> = {
  Q500242: "nude Adam",
  Q567861: "nude figures throughout",
  Q549847: "sheer gowns on the Graces and Flora",
  Q1150997: "nude giant",
  Q701035: "nude resurrected and damned",
  Q2324643: "bare breast",
  Q247282: "nearly nude smiths",
  Q123935: "bare-chested Bacchus",
  Q1090837: "half-dressed bathers",
  Q1169199: "nude resurrected and damned",
  Q536024: "woman in her underwear",
  Q4373363: "bare breasts",
  Q1387483: "nude damned on the inner panels",
  Q5906548: "nude Hercules",
  Q20828882: "nude bathers",
  Q20184292: "nude bathers",
  Q3930498: "nude Ganymede",
  Q2091114: "bare buttocks",
  Q2254945: "nude Paris",
  Q283665: "nude figures",
  Q3296800: "nude Venus",
  Q7539742: "bare-chested sleepers",
  Q6122115: "nude Saturn",
  Q17353990: "reclining semi-nude woman",
  Q961661: "nude Hercules and Vice",
  Q5906551: "Hercules in a loincloth",
  Q24843240: "nude Hercules",
  Q20268114: "bare back at the toilette",
  Q1103170: "bared chest",
  Q18685555: "nude Andromeda",
  Q3612413: "nude figures",
  Q3842735: "nude Saint Sebastian",
  Q3223807: "nude damned",
  Q321303: "nude figures throughout",
  Q212616: "nude bodies",
  Q783215: "bare-chested youth",
  Q734834: "nude Adam and Eve panels",
  Q574004: "nude damned",
  Q2255224: "nude figures",
  Q2273890: "nude slave",
  Q1195238: "bared bosoms and putti",
  Q3202169: "semi-nude figures",
  Q3210841: "bare-chested Seneca",
  Q1247103: "nude figures",
  Q846213: "sheer dress",
  Q39537: "sheer dress",
  Q3766163: "low-cut chemise at the toilette",
  Q6470337: "chemise off the shoulder",
  Q684689: "nude figures",
  Q19883512: "bare breast",
  Q3696827: "nude God from behind",
  Q6059617: "semi-nude Pandora",
  Q5996597: "nude figures among the crowd",
  Q18208719: "semi-nude sleeping women",
  Q2811576: "patient's bare breast",
  Q16826765: "brothel scene",
  Q18578012: "nude wrestlers",
  Q1393851: "nude figures",
  Q20185213: "nude Adam and Eve",
  Q3707697: "nude figures",
  Q3960488: "nude Silenus",
  Q124694135: "shunga lovers",
  Q97382298: "bare-breasted pearl diver",
  Q2413789: "nude Venus and satyrs",
  Q3687201: "nude Venus",
  Q3275305: "nude Saint John",
  Q3228069: "lovers' bedroom scene",
  Q617629: "nude soldiers",
  Q611583: "nude Pax",
  Q835699: "nude resurrected and damned",
  Q1214779: "bare-backed mermaid",
  Q7764509: "bare-chested siren",
  Q5701552: "nude Marsyas",
  Q5817081: "nude Narcissus",
  Q17491284: "nude corpse",
  Q18420689: "nude Venus",
  Q2843410: "nude Nereids",
  Q6046671: "woman in a chemise after an assault",
  Q59167417: "nearly nude grooms",
  Q18889374: "the aftermath of a tryst, bodice open",
  Q29530: "bare breast",
  Q546297: "near-nude dead Christ",
  Q2293936: "bare shoulder and chest",
  Q685916: "nearly nude saint",
  Q3221342: "near-nude crucified figure fills the frame",
  Q2632688: "loincloth Christ, a man undressing",
  Q4157667: "bare-chested demon",
  Q2528741: "near-nude crucified figure fills the frame",
  Q4448822: "bare shoulders, covered by hair",
  Q4310527: "near-nude corpse",
  Q19911450: "nude giant",
  Q1091213: "near-nude corpse",
  Q3220286: "loincloth Christ",
  Q5651584: "bare-chested rowers",
  Q3221348: "near-nude Christ",
  Q1752990: "bare-chested Socrates",
  Q745098: "nearly nude angel",
  Q3224378: "nude infants",
  Q2247406: "half-nude Holofernes",
  Q3769169: "half-nude Holofernes",
  Q728027: "loincloth martyr",
  Q3850306: "half-nude martyrs",
  Q1213936: "bare thigh on the operating table",
  Q949567: "bare-chested Christ",
  Q2610936: "bare shoulder",
  Q2727560: "bare-chested saint",
  Q3948607: "bare-chested Samson",
};

/** Works wider than this ratio get a pannable frame and a larger image. */
export const WIDE_RATIO = 2.5;

/** Handscrolls in these traditions read right to left, so they open at the right. */
export const READS_RIGHT_TO_LEFT: readonly string[] = [
  "Ukiyo-e",
  "Japanese painting",
  "Chinese painting",
];

/** Where a handscroll's painted section begins, as a fraction of the image
 * width from the end it is read from. Frontispiece calligraphy, colophons and
 * seals sit before it and often name the artist, so a pan opens past them.
 * Checked by eye against each scroll; 0 means it opens on painting. Any wide
 * scroll missing here opens in the middle. */
export const PAN_START: Record<string, number> = {
  Q113180355: 0.145,
  Q121363572: 0.165,
  Q121408309: 0.11,
  Q121543807: 0.01,
  Q15938102: 0.05,
  Q4997694: 0.04,
  Q59168132: 0.2,
  Q59198712: 0.255,
  Q59208406: 0.19,
  Q60992034: 0.065,
  Q706846: 0.05,
  Q7194972: 0.04,
  Q838214: 0.01,
  Q107045345: 0,
  Q28096812: 0,
  Q20982926: 0,
  Q736832: 0,
  Q29383336: 0,
};

/** Works to leave out whatever their score, with the reason. */
export const CUTS: Record<string, string> = {
  Q4478998: "Wikidata's image is a gallery photo of a study, not the painting",
};
