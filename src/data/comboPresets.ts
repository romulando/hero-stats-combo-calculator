// Combos sugeridos para teste rápido ("ATTACK" = ataque básico).
export const ATTACK = "ATTACK";

export const COMBO_PRESETS: Record<string, string[]> = {
  lina: ["lina_light_strike_array", "lina_dragon_slave", "lina_laguna_blade", ATTACK],
  lion: ["lion_impale", "lion_voodoo", "lion_finger_of_death"],
  zuus: ["zuus_arc_lightning", "zuus_lightning_bolt", "zuus_static_field", "zuus_thundergods_wrath"],
  invoker: ["invoker_tornado", "invoker_emp", "invoker_chaos_meteor", "invoker_deafening_blast", "invoker_sun_strike"],
  skywrath_mage: ["skywrath_mage_ancient_seal", "skywrath_mage_concussive_shot", "skywrath_mage_arcane_bolt", "skywrath_mage_mystic_flare"],
  queenofpain: ["queenofpain_shadow_strike", "queenofpain_scream_of_pain", "queenofpain_sonic_wave"],
  nevermore: ["nevermore_shadowraze1", "nevermore_shadowraze2", "nevermore_shadowraze3", "nevermore_requiem"],
  crystal_maiden: ["crystal_maiden_frostbite", "crystal_maiden_crystal_nova", "crystal_maiden_freezing_field"],
  juggernaut: ["juggernaut_blade_fury", "juggernaut_omni_slash", ATTACK, ATTACK],
  antimage: ["antimage_blink", ATTACK, "antimage_mana_break", ATTACK, "antimage_mana_break", "antimage_mana_void"],
  tiny: ["tiny_avalanche", "tiny_toss", ATTACK, ATTACK],
  sven: ["sven_storm_bolt", "sven_gods_strength", ATTACK, ATTACK, ATTACK],
  alchemist: ["alchemist_unstable_concoction", ATTACK, ATTACK],
  mirana: ["mirana_arrow", "mirana_starfall", ATTACK],
};
