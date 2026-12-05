// Apelidos para a busca de heróis.
// Fontes combinadas em buildHeroAliases():
//  1. `aliases` do OpenDota (ex.: Anti-Mage → "am", "wei");
//  2. nome interno do jogo (ex.: Shadow Fiend → "nevermore", Zeus → "zuus");
//  3. sigla automática do nome (ex.: "Shadow Fiend" → "sf", "Queen of Pain" → "qop");
//  4. a lista abaixo, com apelidos da comunidade que o OpenDota não traz.

export const EXTRA_HERO_ALIASES: Record<string, string[]> = {
  abaddon: ["aba", "lord of avernus"],
  abyssal_underlord: ["underlord", "pit lord", "ul"],
  alchemist: ["alch", "alche", "razzil"],
  ancient_apparition: ["aa", "kaldr", "apparition"],
  antimage: ["am", "magina", "anti mage", "antimage"],
  arc_warden: ["arc", "aw", "zet"],
  axe: ["mogul khan"],
  bane: ["atropos"],
  batrider: ["bat", "jin'zakk"],
  beastmaster: ["beast", "rexxar", "bm"],
  bloodseeker: ["blood", "strygwyr", "bs"],
  bounty_hunter: ["bounty", "gondar", "bh"],
  brewmaster: ["brew", "panda", "mangix"],
  bristleback: ["bristle", "bb", "rigwarl"],
  broodmother: ["brood", "spider", "arachnia"],
  centaur: ["cent", "centaur", "bradwarden"],
  chaos_knight: ["chaos", "ck", "nessaj"],
  chen: ["holy knight"],
  clinkz: ["bone", "bone fletcher", "bf"],
  crystal_maiden: ["cm", "rylai", "maiden"],
  dark_seer: ["seer", "ds", "ish'kafel"],
  dark_willow: ["willow", "dw", "mireska"],
  dawnbreaker: ["dawn", "valora", "db"],
  dazzle: ["shadow priest"],
  death_prophet: ["dp", "krobelus", "prophet"],
  disruptor: ["thrall", "disrup"],
  doom_bringer: ["doom", "lucifer", "doom bringer"],
  dragon_knight: ["dk", "davion"],
  drow_ranger: ["drow", "traxex"],
  earth_spirit: ["earth", "es", "kaolin"],
  earthshaker: ["shaker", "es", "raigor"],
  elder_titan: ["et", "titan", "tauren chieftain"],
  ember_spirit: ["ember", "xin"],
  enchantress: ["ench", "aiushtha"],
  enigma: ["eni", "darchrow"],
  faceless_void: ["void", "fv", "darkterror"],
  furion: ["np", "furion", "prophet", "natures prophet"],
  grimstroke: ["grim", "gs"],
  gyrocopter: ["gyro", "aurel"],
  hoodwink: ["hood", "hw", "squirrel"],
  huskar: ["husk", "sacred warrior"],
  invoker: ["voker", "kael", "carl"],
  jakiro: ["thd", "jak", "twin headed dragon"],
  juggernaut: ["jugg", "jugger", "yurnero"],
  keeper_of_the_light: ["kotl", "keeper", "ezalor"],
  kunkka: ["kunka", "admiral"],
  legion_commander: ["lc", "legion", "tresdin"],
  leshrac: ["lesh", "ts", "tormented soul"],
  lich: ["ethreain"],
  life_stealer: ["ls", "naix", "lifestealer"],
  lina: ["slayer"],
  lion: ["demon witch"],
  lone_druid: ["ld", "druid", "sylla", "bear"],
  luna: ["moon rider"],
  lycan: ["lyc", "banehallow"],
  magnataur: ["mag", "magnus", "magnataur"],
  medusa: ["dusa", "gorgon"],
  meepo: ["meep", "geomancer"],
  mirana: ["potm", "princess"],
  monkey_king: ["mk", "monkey", "wukong"],
  morphling: ["morph"],
  naga_siren: ["naga", "slithice"],
  necrolyte: ["necro", "necrolyte", "rotund'jere"],
  nevermore: ["sf", "nevermore", "shadow fiend"],
  night_stalker: ["ns", "stalker", "balanar"],
  nyx_assassin: ["nyx", "na"],
  obsidian_destroyer: ["od", "obsidian", "outworld", "harbinger"],
  ogre_magi: ["ogre", "om"],
  omniknight: ["omni", "purist"],
  oracle: ["ora", "nerif"],
  pangolier: ["pango", "donte"],
  phantom_assassin: ["pa", "mortred"],
  phantom_lancer: ["pl", "azwraith"],
  phoenix: ["phx", "ph"],
  primal_beast: ["pb", "primal"],
  puck: ["fd", "faerie dragon"],
  pudge: ["butcher"],
  queenofpain: ["qop", "queen", "akasha"],
  rattletrap: ["clock", "cw", "rattletrap"],
  razor: ["lightning revenant"],
  riki: ["sa", "stealth assassin"],
  ringmaster: ["ring", "rm", "ringmaster"],
  rubick: ["rubi", "grand magus"],
  sand_king: ["sk", "sand", "crixalis"],
  shadow_demon: ["sd", "demon"],
  shadow_shaman: ["ss", "shaman", "rhasta"],
  shredder: ["timber", "timbersaw", "shredder", "rizzrack"],
  silencer: ["sil", "nortrom"],
  skeleton_king: ["wk", "sk", "skeleton king", "ostarion"],
  skywrath_mage: ["sky", "sm", "dragonus"],
  slardar: ["slar", "slithereen guard"],
  snapfire: ["snap", "mortimer"],
  sniper: ["kardel"],
  spectre: ["spec", "mercurial"],
  spirit_breaker: ["sb", "bara", "barathrum"],
  storm_spirit: ["storm", "ss", "raijin"],
  sven: ["rogue knight"],
  techies: ["squee", "spleen", "spoon"],
  templar_assassin: ["ta", "templar", "lanaya"],
  terrorblade: ["tb", "terror"],
  tidehunter: ["tide", "th", "leviathan"],
  tinker: ["boush"],
  tiny: ["stone giant"],
  treant: ["tree", "treant", "rooftrellen"],
  troll_warlord: ["troll", "jah'rakal"],
  tusk: ["ymir", "tuskarr"],
  undying: ["dirge"],
  ursa: ["ulfsaar"],
  vengefulspirit: ["venge", "vs", "shendelzare"],
  venomancer: ["veno", "lesale"],
  viper: ["netherdrake"],
  visage: ["necrolic"],
  void_spirit: ["void spirit", "vs", "inai"],
  warlock: ["wl", "demnok"],
  weaver: ["skitskurr"],
  windrunner: ["wr", "windrunner", "lyralei"],
  winter_wyvern: ["ww", "wyvern", "auroth"],
  wisp: ["io", "wisp"],
  witch_doctor: ["wd", "zharvakko"],
  zuus: ["zuus", "zeus"],
};

/** Normaliza texto para busca: minúsculo, sem acentos, sem espaços/pontuação. */
export function searchKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Sigla das palavras do nome ("Shadow Fiend" → "sf", "Keeper of the Light" → "kotl"). */
function acronym(name: string): string | null {
  const words = name.split(/[\s-]+/).filter(Boolean);
  if (words.length < 2) return null;
  return words.map((w) => w[0]).join("").toLowerCase();
}

/** Junta todas as fontes de apelidos, sem duplicatas. */
export function buildHeroAliases(shortName: string, localizedName: string, openDotaAliases: string[]): string[] {
  const all = [
    ...openDotaAliases,
    shortName,
    shortName.replace(/_/g, " "),
    acronym(localizedName),
    ...(EXTRA_HERO_ALIASES[shortName] ?? []),
  ].filter((a): a is string => !!a);
  const seen = new Set<string>([searchKey(localizedName)]);
  const out: string[] = [];
  for (const a of all) {
    const k = searchKey(a);
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(a.toLowerCase());
    }
  }
  return out;
}
