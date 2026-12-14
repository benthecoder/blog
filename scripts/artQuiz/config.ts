/**
 * Sync-only curation inputs for `pnpm art:sync`. Never imported by client code.
 */

export type ArtSource = "met" | "aic" | "cma" | "commons";

export const SOURCE_LABEL: Record<ArtSource, string> = {
  met: "the Met",
  aic: "Art Institute of Chicago",
  cma: "Cleveland Museum of Art",
  commons: "Wikimedia Commons",
};

export const ART_QUIZ_SCORING = {
  target: 1000,
  /** No artist gets more than this many works. */
  artistCap: 8,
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

/** Handscrolls in these traditions read right to left, so they open at the right. */
export const READS_RIGHT_TO_LEFT: readonly Movement[] = [
  "Ukiyo-e",
  "Japanese painting",
  "Chinese painting",
];

/** Where a handscroll's painted section begins, as a fraction of the image
 * width from the end it is read from. Frontispiece calligraphy, colophons and
 * seals sit before it and often name the artist, so a pan opens past them.
 * Checked by eye against each scroll; 0 means it opens on painting. */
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
  // Explicit / full-frontal nudes and erotica excluded from the art quiz
  // (audited via Wikidata P180 depicts tags across the full deck).
  Q334138: "explicit nude (Courbet, L'Origine du monde)",
  Q2717022: "explicit shunga (Hokusai, The Dream of the Fisherman's Wife)",
  Q16950902: "explicit nude (Goodridge, Beauty Revealed)",
  Q152867: "explicit nude (Goya, La maja desnuda)",
  Q500812: "explicit nude (Giorgione, Sleeping Venus)",
  Q326503: "explicit nude (Courbet, The Sleepers)",
  Q1283024: "explicit nude (Bouguereau, The Birth of Venus)",
  Q3555076: "explicit nude (Bouguereau, Nymphs and Satyr)",
  Q5962062: "explicit nude (Bouguereau, Dawn)",
  Q8030760: "explicit nude (Courbet, Woman with a Parrot)",
  Q1215604: "explicit nude (Ingres, The Source)",
  Q2027662: "explicit nude (Ingres, The Turkish Bath)",
  Q1212861: "explicit nude (Cabanel, The Birth of Venus)",
  Q1445107: "explicit nude (Klimt, Danaë)",
  Q2294441: "explicit nude (Rembrandt, Danaë)",
  Q3701418: "explicit nude (Gentileschi, Danaë)",
  Q1408753: "explicit nude (Correggio, Danaë)",
  Q3829339: "explicit nude (Correggio, Leda and the Swan)",
  Q3234845: "explicit nude (Seurat, The Models)",
  Q3877556: "explicit nude (Modigliani, Nu couché)",
  Q3879285: "explicit nude (Modigliani, Nude Sitting on a Divan)",
  Q3879280: "explicit nude (Modigliani, Female Nude)",
  Q2921123: "explicit nude (Modigliani, Seated Nude)",
  Q3224275: "explicit nude (Gérôme, The Slave Market)",
  Q6543739: "explicit nude (Gérôme, Phryne before the Areopagus)",
  Q17275221: "explicit nude (Gérôme, Truth Coming Out of Her Well)",
  Q18783512: "explicit nude (Boucher, Brown Odalisque)",
  Q3556817: "explicit nude (Boucher, Diana leaving her Bath)",
  Q3227830: "explicit nude (Boucher, The Triumph of Venus)",
  Q2268524: "explicit nude (Rubens, The Three Graces)",
  Q644936: "explicit nude (Rubens, The Rape of the Daughters of Leucippus)",
  Q3978274: "explicit nude (Gentileschi, Susanna and the Elders)",
  Q3978277: "explicit nude (Tintoretto, Susanna and the Elders)",
  Q2393412: "explicit nude (Tintoretto, Venus and Mars Surprised by Vulcan)",
  Q19911452: "explicit nude (Cranach, The Judgment of Paris)",
  Q3235872: "explicit nude (Cranach, The Three Graces)",
  Q2805058: "explicit nude (Cranach, Cupid Complaining to Venus)",
  Q3605055: "explicit nude (Cranach, Adam and Eve)",
  Q2528177: "explicit nude (Titian, Diana and Actaeon)",
  Q18685536: "explicit nude (Leighton, The Bath of Psyche)",
  Q18685555: "explicit nude (Leighton, Perseus and Andromeda)",
  Q609572: "explicit nude (Gauguin, Manaò tupapaú)",
  Q6745929: "explicit nude (Fortuny, The Odalisque)",
  Q2501284: "explicit nude (Renoir, Les Grandes Baigneuses)",
  Q2270938: "explicit nude (Cézanne, The Large Bathers)",
  Q2360329: "explicit nude (Raphael, Three Graces)",
  Q4442468: "explicit nude (Bazille, La Toilette)",
};
