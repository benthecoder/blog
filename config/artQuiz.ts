import manifest from "@/public/data/art-quiz.json";

export type ArtMuseum = "aic" | "met" | "cma";

export type ArtWork = {
  id: string;
  title: string;
  artist: string;
  date: string;
  museum: string;
  url: string;
  image: string;
};

export type ArtQuizArtist = {
  name: string;
  /** How the answer list names them: what people call them. */
  short: string;
  movement: string;
  picks: readonly `${ArtMuseum}:${string}`[];
};

// The answer list. Picks are museum object IDs, chosen by hand from
// `pnpm art:sync --discover <name>`; `pnpm art:sync` hydrates them into
// public/data/art-quiz.json. Every pick must be public domain (CC0).
export const ART_QUIZ_ARTISTS: readonly ArtQuizArtist[] = [
  {
    name: "Reza Abbasi",
    short: "Abbasi",
    movement: "Safavid painting",
    picks: ["met:451023", "cma:125567", "cma:124008"],
  },
  {
    name: "Bada Shanren",
    short: "Bada Shanren",
    movement: "Qing painting",
    picks: ["cma:130497", "cma:132908"],
  },
  {
    name: "Sandro Botticelli",
    short: "Botticelli",
    movement: "Early Renaissance",
    picks: ["met:435728", "met:459016", "aic:80526"],
  },
  {
    name: "Pieter Bruegel the Elder",
    short: "Bruegel",
    movement: "Northern Renaissance",
    picks: ["met:435809", "aic:25374"],
  },
  {
    name: "Gustave Caillebotte",
    short: "Caillebotte",
    movement: "Impressionism",
    picks: ["aic:20684", "aic:154121", "cma:91231"],
  },
  {
    name: "Canaletto",
    short: "Canaletto",
    movement: "Rococo",
    picks: ["met:435839", "aic:5292", "aic:5288"],
  },
  {
    name: "Caravaggio",
    short: "Caravaggio",
    movement: "Baroque",
    picks: ["met:435844", "cma:148758"],
  },
  {
    name: "Mary Cassatt",
    short: "Cassatt",
    movement: "Impressionism",
    picks: ["aic:111442", "aic:26650", "aic:13506"],
  },
  {
    name: "Paul Cézanne",
    short: "Cézanne",
    movement: "Post-Impressionism",
    picks: ["aic:111436", "met:435868", "aic:16487"],
  },
  {
    name: "Jean Siméon Chardin",
    short: "Chardin",
    movement: "Rococo",
    picks: ["met:435888", "aic:51577", "cma:147607"],
  },
  {
    name: "John Constable",
    short: "Constable",
    movement: "Romanticism",
    picks: ["aic:47582", "cma:147017", "aic:4758"],
  },
  {
    name: "Camille Corot",
    short: "Corot",
    movement: "Barbizon",
    picks: ["aic:81512", "met:435984", "met:459093"],
  },
  {
    name: "Gustave Courbet",
    short: "Courbet",
    movement: "Realism",
    picks: ["met:436002", "met:438820", "aic:3546"],
  },
  {
    name: "Jacques-Louis David",
    short: "David",
    movement: "Neoclassicism",
    picks: ["met:436105", "met:436106", "aic:27307"],
  },
  {
    name: "Edgar Degas",
    short: "Degas",
    movement: "Impressionism",
    picks: ["met:438817", "aic:14572", "met:436121"],
  },
  {
    name: "Eugène Delacroix",
    short: "Delacroix",
    movement: "Romanticism",
    picks: ["aic:110663", "met:438814", "met:336046"],
  },
  {
    name: "Albrecht Dürer",
    short: "Dürer",
    movement: "Northern Renaissance",
    picks: ["met:336222", "met:336228", "aic:23506"],
  },
  {
    name: "Jean-Honoré Fragonard",
    short: "Fragonard",
    movement: "Rococo",
    picks: ["aic:93900", "cma:122166", "aic:52736"],
  },
  {
    name: "Paul Gauguin",
    short: "Gauguin",
    movement: "Post-Impressionism",
    picks: ["aic:19339", "met:438821", "aic:27943"],
  },
  {
    name: "Vincent van Gogh",
    short: "Van Gogh",
    movement: "Post-Impressionism",
    picks: ["aic:28560", "met:436535", "met:436532"],
  },
  {
    name: "Francisco Goya",
    short: "Goya",
    movement: "Romanticism",
    picks: ["aic:111559", "met:436545", "met:334002"],
  },
  {
    name: "El Greco",
    short: "El Greco",
    movement: "Mannerism",
    picks: ["met:436575", "aic:87479", "met:436573"],
  },
  {
    name: "Frans Hals",
    short: "Hals",
    movement: "Dutch Golden Age",
    picks: ["met:436622", "aic:59894", "cma:160885"],
  },
  {
    name: "Vilhelm Hammershøi",
    short: "Hammershøi",
    movement: "Symbolism",
    picks: ["aic:270002", "cma:87891"],
  },
  {
    name: "Utagawa Hiroshige",
    short: "Hiroshige",
    movement: "Ukiyo-e",
    picks: ["aic:10926", "aic:4374", "cma:152431"],
  },
  {
    name: "Katsushika Hokusai",
    short: "Hokusai",
    movement: "Ukiyo-e",
    picks: ["aic:24645", "aic:21720", "cma:152435"],
  },
  {
    name: "Hans Holbein the Younger",
    short: "Holbein",
    movement: "Northern Renaissance",
    picks: ["met:459080", "met:436658", "aic:22220"],
  },
  {
    name: "Winslow Homer",
    short: "Homer",
    movement: "Realism",
    picks: ["met:11122", "aic:25865", "aic:44018"],
  },
  {
    name: "Jean-Auguste-Dominique Ingres",
    short: "Ingres",
    movement: "Neoclassicism",
    picks: ["met:459106", "aic:111317", "met:334710"],
  },
  {
    name: "Wassily Kandinsky",
    short: "Kandinsky",
    movement: "Expressionism",
    picks: ["aic:8991", "aic:129849", "aic:8987"],
  },
  {
    name: "Utagawa Kuniyoshi",
    short: "Kuniyoshi",
    movement: "Ukiyo-e",
    picks: ["aic:11229", "aic:13095", "aic:7691"],
  },
  {
    name: "Édouard Manet",
    short: "Manet",
    movement: "Realism",
    picks: ["met:436944", "met:436947", "aic:44892"],
  },
  {
    name: "Henri Matisse",
    short: "Matisse",
    movement: "Fauvism",
    picks: ["aic:27984", "aic:87045", "aic:64001"],
  },
  {
    name: "Jean-François Millet",
    short: "Millet",
    movement: "Barbizon",
    picks: ["met:437097", "aic:111648", "aic:4776"],
  },
  {
    name: "Piet Mondrian",
    short: "Mondrian",
    movement: "De Stijl",
    picks: ["aic:109819", "cma:143278", "aic:144467"],
  },
  {
    name: "Claude Monet",
    short: "Monet",
    movement: "Impressionism",
    picks: ["aic:64818", "aic:16568", "aic:16571"],
  },
  {
    name: "Berthe Morisot",
    short: "Morisot",
    movement: "Impressionism",
    picks: ["aic:11723", "aic:153798", "cma:128072"],
  },
  {
    name: "Edvard Munch",
    short: "Munch",
    movement: "Expressionism",
    picks: ["aic:154235", "aic:17229", "aic:111372"],
  },
  {
    name: "Camille Pissarro",
    short: "Pissarro",
    movement: "Impressionism",
    picks: ["met:437299", "aic:81551", "aic:110541"],
  },
  {
    name: "Nicolas Poussin",
    short: "Poussin",
    movement: "Classicism",
    picks: ["met:437326", "aic:5848", "cma:108555"],
  },
  {
    name: "Odilon Redon",
    short: "Redon",
    movement: "Symbolism",
    picks: ["aic:110982", "cma:154283", "aic:76395"],
  },
  {
    name: "Rembrandt van Rijn",
    short: "Rembrandt",
    movement: "Dutch Golden Age",
    picks: ["met:437394", "aic:95998", "met:437397"],
  },
  {
    name: "Pierre-Auguste Renoir",
    short: "Renoir",
    movement: "Impressionism",
    picks: ["aic:14655", "aic:81558", "met:459112"],
  },
  {
    name: "Henri Rousseau",
    short: "Rousseau",
    movement: "Naïve art",
    picks: ["met:438822", "cma:126769", "aic:68433"],
  },
  {
    name: "Peter Paul Rubens",
    short: "Rubens",
    movement: "Baroque",
    picks: ["aic:27310", "met:437532", "aic:8953"],
  },
  {
    name: "John Singer Sargent",
    short: "Sargent",
    movement: "Realism",
    picks: ["met:12127", "aic:69780", "met:12116"],
  },
  {
    name: "Georges Seurat",
    short: "Seurat",
    movement: "Pointillism",
    picks: ["aic:27992", "met:437654", "met:339751"],
  },
  {
    name: "Shitao",
    short: "Shitao",
    movement: "Qing painting",
    picks: ["cma:142579", "cma:130220", "cma:131335"],
  },
  {
    name: "Titian",
    short: "Titian",
    movement: "Venetian Renaissance",
    picks: ["met:437826", "aic:111872", "aic:110872"],
  },
  {
    name: "Henri de Toulouse-Lautrec",
    short: "Toulouse-Lautrec",
    movement: "Post-Impressionism",
    picks: ["aic:61128", "aic:16146", "met:333990"],
  },
  {
    name: "J. M. W. Turner",
    short: "Turner",
    movement: "Romanticism",
    picks: ["met:437854", "aic:109938", "cma:122351"],
  },
  {
    name: "Kitagawa Utamaro",
    short: "Utamaro",
    movement: "Ukiyo-e",
    picks: ["aic:13405", "aic:23868", "aic:19236"],
  },
  {
    name: "Diego Velázquez",
    short: "Velázquez",
    movement: "Baroque",
    picks: ["met:437869", "aic:21934", "cma:141549"],
  },
  {
    name: "Johannes Vermeer",
    short: "Vermeer",
    movement: "Dutch Golden Age",
    picks: ["met:437881", "met:437879"],
  },
  {
    name: "Élisabeth Vigée Le Brun",
    short: "Vigée Le Brun",
    movement: "Neoclassicism",
    picks: ["met:437900", "cma:169684"],
  },
  {
    name: "James McNeill Whistler",
    short: "Whistler",
    movement: "Aestheticism",
    picks: ["aic:56905", "aic:8958", "met:337702"],
  },
];

export const artQuizWorks: ArtWork[] = manifest;
