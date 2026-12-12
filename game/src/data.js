// Emberdeck content tables. Every name, creature and relic below is original to this game.
// Card effect DSL (interpreted in engine.js):
//   dmg n | aoe n | hits count dmg | block n | draw n | energy n | heal n | gold n
//   str n | dex n | weak n | vuln n | brine n (poison) | thorns n | regen n | frail n
//   exhaust (self) | ethereal | retain | innate | shuffleBurns n | discardRandom n
//   dmgPerBlock | dmgPerCardInHand n | blockPerCardInHand n | doubleStr | loseHp n
//   aoeWeak n | aoeVuln n | aoeBrine n | allBlock n | copyNext | scry n | upgradeHand
const C = (id, name, cost, type, rarity, hero, art, text, fx, up) =>
  ({ id, name, cost, type, rarity, hero, art, text, fx, up: up || {} });

export const HEROES = [
  {
    id: 'warden', name: 'Ash Warden', title: 'Keeper of the First Bell', glyph: '♜',
    hp: 86, energy: 3, gold: 99, color: '#ff9a3c', color2: '#7a2d12',
    blurb: 'Slow, immovable, and very angry. Builds Strength and Block until single blows end fights.',
    starter: ['strike', 'strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'bell_toll'],
    relic: 'ember_heart',
  },
  {
    id: 'oracle', name: 'Tide Oracle', title: 'Reader of Drowned Stars', glyph: '☾',
    hp: 72, energy: 3, gold: 99, color: '#39c2d7', color2: '#0d3d5c',
    blurb: 'Draws deep, scries the future, and lets Brine rot armored foes from the inside.',
    starter: ['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'undertow', 'undertow'],
    relic: 'drowned_astrolabe',
  },
  {
    id: 'duelist', name: 'Thorn Duelist', title: 'Last Fencer of the Briar Court', glyph: '✦',
    hp: 78, energy: 3, gold: 99, color: '#9fe870', color2: '#274d1d',
    blurb: 'A dozen small cuts. Dexterity, Thorns and cheap multi-hit attacks that scale with every point of Strength.',
    starter: ['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'briar_flick', 'briar_flick'],
    relic: 'briar_signet',
  },
];

// 78 collectible cards: 18 shared + 20 per hero. Rarities: common / uncommon / rare.
export const CARDS = [
  // ---- shared basics & colorless ----
  C('strike', 'Strike', 1, 'attack', 'basic', 'any', '⚔', 'Deal 6 damage.', [['dmg', 6]], { fx: [['dmg', 9]] }),
  C('guard', 'Guard', 1, 'skill', 'basic', 'any', '🛡', 'Gain 5 Block.', [['block', 5]], { fx: [['block', 8]] }),
  C('bell_toll', 'Bell Toll', 2, 'attack', 'basic', 'warden', '🔔', 'Deal 10 damage. Apply 1 Weak.', [['dmg', 10], ['weak', 1]], { fx: [['dmg', 14], ['weak', 1]] }),
  C('undertow', 'Undertow', 1, 'skill', 'basic', 'oracle', '🌊', 'Gain 4 Block. Draw 1 card.', [['block', 4], ['draw', 1]], { fx: [['block', 7], ['draw', 1]] }),
  C('briar_flick', 'Briar Flick', 0, 'attack', 'basic', 'duelist', '🌿', 'Deal 3 damage twice.', [['hits', 2, 3]], { fx: [['hits', 2, 5]] }),
  C('lantern_oil', 'Lantern Oil', 0, 'skill', 'common', 'any', '🏮', 'Gain 1 Energy. Exhaust.', [['energy', 1], ['exhaust']], { fx: [['energy', 2], ['exhaust']] }),
  C('field_dressing', 'Field Dressing', 1, 'skill', 'common', 'any', '🩹', 'Heal 6 HP. Exhaust.', [['heal', 6], ['exhaust']], { fx: [['heal', 10], ['exhaust']] }),
  C('smoke_bomb', 'Smoke Bomb', 1, 'skill', 'uncommon', 'any', '💨', 'Gain 9 Block. Draw 1 card. Exhaust.', [['block', 9], ['draw', 1], ['exhaust']], { cost: 0 }),
  C('gilded_strike', 'Gilded Strike', 1, 'attack', 'uncommon', 'any', '🪙', 'Deal 8 damage. Gain 12 Gold.', [['dmg', 8], ['gold', 12]], { fx: [['dmg', 12], ['gold', 18]] }),
  C('second_wind', 'Second Wind', 1, 'skill', 'uncommon', 'any', '🍃', 'Draw 2 cards. Discard 1 at random.', [['draw', 2], ['discardRandom', 1]], { fx: [['draw', 3], ['discardRandom', 1]] }),
  C('iron_stance', 'Iron Stance', 1, 'power', 'uncommon', 'any', '🧱', 'Gain 2 Thorns.', [['thorns', 2]], { fx: [['thorns', 3]] }),
  C('pilgrim_step', 'Pilgrim Step', 0, 'skill', 'common', 'any', '👣', 'Gain 3 Block. Draw 1 card. Exhaust.', [['block', 3], ['draw', 1], ['exhaust']], { fx: [['block', 6], ['draw', 1], ['exhaust']] }),
  C('scavengers_eye', "Scavenger's Eye", 1, 'skill', 'common', 'any', '👁', 'Scry 3. Draw 1 card.', [['scry', 3], ['draw', 1]], { fx: [['scry', 4], ['draw', 2]] }),
  C('blood_price', 'Blood Price', 0, 'skill', 'rare', 'any', '🩸', 'Lose 3 HP. Gain 2 Energy. Draw 2 cards.', [['loseHp', 3], ['energy', 2], ['draw', 2]], { fx: [['loseHp', 3], ['energy', 2], ['draw', 3]] }),
  C('echo_chamber', 'Echo Chamber', 2, 'power', 'rare', 'any', '🔊', 'Your next card this turn is played twice.', [['copyNext']], { cost: 1 }),
  C('masterwork', 'Masterwork', 1, 'skill', 'rare', 'any', '✨', 'Upgrade every card in your hand for this combat. Exhaust.', [['upgradeHand'], ['exhaust']], { cost: 0 }),
  C('cinder_curse', 'Cinder', 1, 'status', 'status', 'any', '🔥', 'Unplayable. At end of turn, take 2 damage.', [['unplayable']], {}),
  C('silt_curse', 'Silt', 1, 'status', 'status', 'any', '🟤', 'Unplayable. Ethereal.', [['unplayable'], ['ethereal']], {}),

  // ---- Ash Warden: Strength / Block / big single hits ----
  C('ember_arc', 'Ember Arc', 1, 'attack', 'common', 'warden', '🌋', 'Deal 7 damage to ALL enemies.', [['aoe', 7]], { fx: [['aoe', 10]] }),
  C('shoulder_check', 'Shoulder Check', 1, 'attack', 'common', 'warden', '💥', 'Deal 8 damage. Gain 4 Block.', [['dmg', 8], ['block', 4]], { fx: [['dmg', 11], ['block', 6]] }),
  C('stoke', 'Stoke the Furnace', 1, 'power', 'common', 'warden', '♨', 'Gain 2 Strength.', [['str', 2]], { fx: [['str', 3]] }),
  C('bulwark', 'Bulwark', 2, 'skill', 'common', 'warden', '🏰', 'Gain 13 Block.', [['block', 13]], { fx: [['block', 18]] }),
  C('headbutt', 'Bell-Ringer Headbutt', 1, 'attack', 'common', 'warden', '🤕', 'Deal 9 damage. Shuffle a Cinder into your draw pile.', [['dmg', 9], ['shuffleBurns', 1]], { fx: [['dmg', 13], ['shuffleBurns', 1]] }),
  C('kindling', 'Kindling', 0, 'skill', 'common', 'warden', '🪵', 'Gain 1 Strength. Exhaust.', [['str', 1], ['exhaust']], { fx: [['str', 2], ['exhaust']] }),
  C('anvil_drop', 'Anvil Drop', 2, 'attack', 'uncommon', 'warden', '⚒', 'Deal 16 damage. Apply 2 Vulnerable.', [['dmg', 16], ['vuln', 2]], { fx: [['dmg', 22], ['vuln', 2]] }),
  C('body_slam', 'Rampart Slam', 1, 'attack', 'uncommon', 'warden', '🧱', 'Deal damage equal to your Block.', [['dmgPerBlock']], { cost: 0 }),
  C('entrench', 'Entrench', 1, 'skill', 'uncommon', 'warden', '⛏', 'Double your Block.', [['doubleBlock']], { cost: 0 }),
  C('rage_of_ash', 'Rage of Ash', 1, 'power', 'uncommon', 'warden', '😤', 'Gain 1 Strength whenever you take damage.', [['rage', 1]], { fx: [['rage', 2]] }),
  C('flame_barrier', 'Flame Barrier', 2, 'skill', 'uncommon', 'warden', '🔥', 'Gain 12 Block and 3 Thorns.', [['block', 12], ['thorns', 3]], { fx: [['block', 16], ['thorns', 4]] }),
  C('heavy_blade', 'Cathedral Blade', 2, 'attack', 'uncommon', 'warden', '🗡', 'Deal 14 damage. Strength applies 3 times.', [['dmgStrX', 14, 3]], { fx: [['dmgStrX', 18, 3]] }),
  C('second_skin', 'Second Skin of Soot', 1, 'power', 'uncommon', 'warden', '🖤', 'Gain 3 Regeneration.', [['regen', 3]], { fx: [['regen', 5]] }),
  C('war_cry', 'War Cry of the Ninth', 0, 'skill', 'uncommon', 'warden', '📯', 'Draw 2 cards. Exhaust.', [['draw', 2], ['exhaust']], { fx: [['draw', 3], ['exhaust']] }),
  C('immolation', 'Immolation', 2, 'attack', 'rare', 'warden', '☄', 'Deal 21 damage to ALL enemies. Shuffle a Cinder into your discard.', [['aoe', 21], ['shuffleBurns', 1]], { fx: [['aoe', 28], ['shuffleBurns', 1]] }),
  C('demon_form', 'Heart of the Furnace', 3, 'power', 'rare', 'warden', '👹', 'At the start of your turn, gain 2 Strength.', [['furnace', 2]], { fx: [['furnace', 3]] }),
  C('limit_break', 'Break the Bell', 1, 'skill', 'rare', 'warden', '🔨', 'Double your Strength. Exhaust.', [['doubleStr'], ['exhaust']], { fx: [['doubleStr']] }),
  C('juggernaut', 'Juggernaut', 2, 'power', 'rare', 'warden', '🚂', 'Whenever you gain Block, deal 5 damage to a random enemy.', [['juggernaut', 5]], { fx: [['juggernaut', 8]] }),
  C('offering_pyre', 'Offering Pyre', 0, 'skill', 'rare', 'warden', '🕯', 'Lose 6 HP. Gain 2 Energy. Draw 3 cards. Exhaust.', [['loseHp', 6], ['energy', 2], ['draw', 3], ['exhaust']], { fx: [['loseHp', 6], ['energy', 2], ['draw', 5], ['exhaust']] }),
  C('final_toll', 'The Final Toll', 3, 'attack', 'rare', 'warden', '⛪', 'Deal 32 damage. If this kills, gain 1 Strength permanently this combat.', [['dmg', 32], ['killStr', 1]], { fx: [['dmg', 42], ['killStr', 2]] }),

  // ---- Tide Oracle: draw / scry / Brine (poison) ----
  C('brine_dart', 'Brine Dart', 1, 'attack', 'common', 'oracle', '💧', 'Deal 5 damage. Apply 3 Brine.', [['dmg', 5], ['brine', 3]], { fx: [['dmg', 7], ['brine', 5]] }),
  C('tide_shield', 'Tide Shield', 1, 'skill', 'common', 'oracle', '🌀', 'Gain 6 Block. Scry 2.', [['block', 6], ['scry', 2]], { fx: [['block', 9], ['scry', 3]] }),
  C('omen', 'Read the Omen', 0, 'skill', 'common', 'oracle', '🔮', 'Scry 3. Draw 1 card. Exhaust.', [['scry', 3], ['draw', 1], ['exhaust']], { fx: [['scry', 5], ['draw', 1], ['exhaust']] }),
  C('salt_wound', 'Salt the Wound', 1, 'skill', 'common', 'oracle', '🧂', 'Apply 2 Weak and 2 Vulnerable.', [['weak', 2], ['vuln', 2]], { fx: [['weak', 3], ['vuln', 3]] }),
  C('riptide', 'Riptide', 1, 'attack', 'common', 'oracle', '🌊', 'Deal 4 damage to ALL enemies. Apply 2 Brine to ALL.', [['aoe', 4], ['aoeBrine', 2]], { fx: [['aoe', 6], ['aoeBrine', 3]] }),
  C('deep_breath', 'Deep Breath', 0, 'skill', 'common', 'oracle', '🫧', 'Gain 1 Energy. Draw 1 card. Exhaust.', [['energy', 1], ['draw', 1], ['exhaust']], { fx: [['energy', 1], ['draw', 2], ['exhaust']] }),
  C('catalyst', 'Catalyst of Salt', 1, 'skill', 'uncommon', 'oracle', '⚗', 'Double the Brine on an enemy. Exhaust.', [['doubleBrine'], ['exhaust']], { fx: [['doubleBrine']] }),
  C('noxious_tide', 'Noxious Tide', 1, 'power', 'uncommon', 'oracle', '☣', 'At the start of your turn, apply 2 Brine to ALL enemies.', [['noxious', 2]], { fx: [['noxious', 3]] }),
  C('foresight', 'Foresight', 1, 'power', 'uncommon', 'oracle', '👁', 'At the start of your turn, Scry 3.', [['foresight', 3]], { fx: [['foresight', 4]] }),
  C('glass_dagger', 'Glass Dagger', 1, 'attack', 'uncommon', 'oracle', '🔪', 'Deal 9 damage. Draw 1 card.', [['dmg', 9], ['draw', 1]], { fx: [['dmg', 13], ['draw', 1]] }),
  C('blur', 'Blur of Spray', 1, 'skill', 'uncommon', 'oracle', '🌫', 'Gain 8 Block. Your Block is not removed next turn.', [['block', 8], ['blur', 1]], { fx: [['block', 11], ['blur', 1]] }),
  C('drown', 'Drown', 2, 'attack', 'uncommon', 'oracle', '🛟', 'Deal 12 damage. Apply 4 Brine.', [['dmg', 12], ['brine', 4]], { fx: [['dmg', 16], ['brine', 6]] }),
  C('well_laid', 'Well-Laid Plans', 1, 'power', 'uncommon', 'oracle', '🗂', 'Retain 1 extra card each turn.', [['retainBonus', 1]], { cost: 0 }),
  C('backflip', 'Backflip off the Pier', 1, 'skill', 'uncommon', 'oracle', '🤸', 'Gain 5 Block. Draw 2 cards.', [['block', 5], ['draw', 2]], { fx: [['block', 8], ['draw', 2]] }),
  C('corpse_tide', 'Corpse Tide', 2, 'skill', 'rare', 'oracle', '⚰', 'Apply Brine equal to an enemy\'s current Brine to ALL enemies. Exhaust.', [['corpseTide'], ['exhaust']], { cost: 1 }),
  C('wraith_form', 'Wraith of the Deep', 3, 'power', 'rare', 'oracle', '👻', 'Gain 2 Intangible. Lose 1 Dexterity each turn.', [['intangible', 2], ['wraith']], { fx: [['intangible', 3], ['wraith']] }),
  C('adrenaline', 'Adrenaline Surge', 0, 'skill', 'rare', 'oracle', '💉', 'Gain 1 Energy. Draw 2 cards. Exhaust.', [['energy', 1], ['draw', 2], ['exhaust']], { fx: [['energy', 2], ['draw', 2], ['exhaust']] }),
  C('storm_of_stars', 'Storm of Drowned Stars', 2, 'attack', 'rare', 'oracle', '🌠', 'Deal 7 damage to ALL enemies 3 times.', [['aoeHits', 3, 7]], { fx: [['aoeHits', 3, 10]] }),
  C('tools_of_tide', 'Tools of the Tide', 1, 'power', 'rare', 'oracle', '🧰', 'Draw 1 extra card at the start of your turn.', [['extraDraw', 1]], { cost: 0 }),
  C('grand_omen', 'The Grand Omen', 2, 'skill', 'rare', 'oracle', '🌑', 'Scry 5. Draw 3 cards. Gain 1 Energy.', [['scry', 5], ['draw', 3], ['energy', 1]], { fx: [['scry', 7], ['draw', 4], ['energy', 1]] }),

  // ---- Thorn Duelist: multi-hit / Dexterity / Thorns ----
  C('twin_thorns', 'Twin Thorns', 1, 'attack', 'common', 'duelist', '🌹', 'Deal 5 damage twice.', [['hits', 2, 5]], { fx: [['hits', 2, 7]] }),
  C('sidestep', 'Sidestep', 1, 'skill', 'common', 'duelist', '🩰', 'Gain 7 Block.', [['block', 7]], { fx: [['block', 10]] }),
  C('footwork', 'Footwork', 1, 'power', 'common', 'duelist', '👟', 'Gain 2 Dexterity.', [['dex', 2]], { fx: [['dex', 3]] }),
  C('thorn_coat', 'Coat of Thorns', 1, 'skill', 'common', 'duelist', '🦔', 'Gain 4 Block and 2 Thorns.', [['block', 4], ['thorns', 2]], { fx: [['block', 6], ['thorns', 3]] }),
  C('quick_cut', 'Quick Cut', 0, 'attack', 'common', 'duelist', '✂', 'Deal 4 damage. Draw 1 card.', [['dmg', 4], ['draw', 1]], { fx: [['dmg', 6], ['draw', 1]] }),
  C('fencer_stance', "Fencer's Stance", 0, 'skill', 'common', 'duelist', '🤺', 'Gain 1 Dexterity. Exhaust.', [['dex', 1], ['exhaust']], { fx: [['dex', 2], ['exhaust']] }),
  C('blade_dance', 'Blade Dance', 1, 'skill', 'uncommon', 'duelist', '💃', 'Add 3 Shivs to your hand. Exhaust.', [['shivs', 3], ['exhaust']], { fx: [['shivs', 4], ['exhaust']] }),
  C('shiv', 'Shiv', 0, 'attack', 'token', 'duelist', '📌', 'Deal 4 damage. Exhaust.', [['dmg', 4], ['exhaust']], { fx: [['dmg', 6], ['exhaust']] }),
  C('cloak_dagger', 'Cloak and Dagger', 1, 'skill', 'uncommon', 'duelist', '🧥', 'Gain 6 Block. Add a Shiv to your hand.', [['block', 6], ['shivs', 1]], { fx: [['block', 6], ['shivs', 2]] }),
  C('accuracy', 'Accuracy', 1, 'power', 'uncommon', 'duelist', '🎯', 'Shivs deal 4 more damage.', [['shivDmg', 4]], { fx: [['shivDmg', 6]] }),
  C('die_die_die', 'Thorn, Thorn, Thorn', 2, 'attack', 'uncommon', 'duelist', '🌵', 'Deal 13 damage to ALL enemies. Exhaust.', [['aoe', 13], ['exhaust']], { fx: [['aoe', 17], ['exhaust']] }),
  C('leg_sweep', 'Leg Sweep', 2, 'skill', 'uncommon', 'duelist', '🦵', 'Apply 2 Weak. Gain 11 Block.', [['weak', 2], ['block', 11]], { fx: [['weak', 3], ['block', 14]] }),
  C('envenom', 'Envenomed Thorns', 2, 'power', 'uncommon', 'duelist', '🐍', 'Whenever an attack deals unblocked damage, apply 1 Brine.', [['envenom', 1]], { cost: 1 }),
  C('piercing_wail', 'Piercing Wail', 1, 'skill', 'uncommon', 'duelist', '😱', 'ALL enemies lose 6 Strength this turn. Exhaust.', [['aoeStrDown', 6], ['exhaust']], { fx: [['aoeStrDown', 8], ['exhaust']] }),
  C('thousand_cuts', 'Thousand Cuts', 2, 'power', 'rare', 'duelist', '🌀', 'Whenever you play a card, deal 1 damage to ALL enemies.', [['thousandCuts', 1]], { fx: [['thousandCuts', 2]] }),
  C('after_image', 'After Image', 1, 'power', 'rare', 'duelist', '🪞', 'Whenever you play a card, gain 1 Block.', [['afterImage', 1]], { cost: 0 }),
  C('finisher', 'Finisher', 1, 'attack', 'rare', 'duelist', '🏁', 'Deal 6 damage for each Attack played this turn.', [['finisher', 6]], { fx: [['finisher', 8]] }),
  C('storm_of_steel', 'Storm of Steel', 1, 'skill', 'rare', 'duelist', '🌪', 'Discard your hand. Add a Shiv for each card discarded. Exhaust.', [['stormSteel'], ['exhaust']], { cost: 0 }),
  C('grand_finale', 'Grand Finale', 0, 'attack', 'rare', 'duelist', '🎭', 'Can only be played if your draw pile is empty. Deal 50 damage to ALL.', [['finale', 50]], { fx: [['finale', 60]] }),
  C('briar_crown', 'Crown of Briars', 2, 'power', 'rare', 'duelist', '👑', 'Gain 5 Thorns. Thorns also apply 1 Brine.', [['thorns', 5], ['thornBrine']], { fx: [['thorns', 7], ['thornBrine']] }),
];
export const CARD_BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));

// Enemies: moves cycle / weighted. move kinds: atk dmg hits | block n | buff str | debuff weak/vuln/frail | summon | heal
const E = (id, name, glyph, hp, tier, color, moves, flavor) =>
  ({ id, name, glyph, hp, tier, color, moves, flavor });

export const ENEMIES = [
  E('soot_imp', 'Soot Imp', '👺', [28, 34], 1, '#ff8a5c', [['atk', 6, 1], ['atk', 4, 2], ['buff', 2]], 'It nests in cold chimneys and steals warm memories.'),
  E('drowned_acolyte', 'Drowned Acolyte', '🧟', [34, 42], 1, '#5cc8ff', [['atk', 7, 1], ['debuff', 'weak', 1], ['atk', 5, 1]], 'Still mouthing the liturgy, three fathoms down.'),
  E('briar_hound', 'Briar Hound', '🐺', [30, 38], 1, '#a8e063', [['atk', 5, 2], ['atk', 9, 1]], 'The court kennels emptied years ago. The hounds stayed.'),
  E('candle_wraith', 'Candle Wraith', '🕯', [26, 32], 1, '#ffd166', [['atk', 8, 1], ['debuff', 'frail', 1], ['atk', 6, 1]], 'One candle for every name the flood took.'),
  E('rust_knight', 'Rust Knight', '♞', [46, 56], 1, '#c97b4a', [['atk', 10, 1], ['block', 12], ['atk', 7, 1]], 'His oath outlived his king, his castle, and most of him.'),
  E('tide_serpent', 'Tide Serpent', '🐍', [40, 48], 1, '#39c2d7', [['atk', 6, 2], ['debuff', 'vuln', 1], ['atk', 12, 1]], 'It sheds a skin of salt at every high tide.'),
  E('bell_golem', 'Bell Golem', '🔔', [58, 70], 2, '#e0b458', [['atk', 13, 1], ['block', 16], ['atk', 8, 2]], 'Cast from a bell that rang itself to pieces.'),
  E('ash_witch', 'Ash Witch', '🧙', [48, 58], 2, '#b388ff', [['debuff', 'weak', 2], ['atk', 11, 1], ['buff', 3]], 'She trades futures for firewood. Both burn well.'),
  E('mirror_duelist', 'Mirror Duelist', '🪞', [52, 62], 2, '#cfd8dc', [['atk', 6, 3], ['block', 10], ['atk', 15, 1]], 'It copies your stance a heartbeat too late.'),
  E('flood_priest', 'Flood Priest', '🌊', [55, 66], 2, '#4fc3f7', [['heal', 10], ['atk', 12, 1], ['debuff', 'vuln', 2]], 'Baptism, whether you asked or not.'),
  E('thorn_stag', 'Thorn Stag', '🦌', [60, 72], 2, '#81c784', [['atk', 9, 2], ['buff', 2], ['atk', 17, 1]], 'Antlers of briar, eyes of green glass.'),
  E('ember_colossus', 'Ember Colossus', '🌋', [78, 92], 2, '#ff7043', [['atk', 16, 1], ['atk', 7, 3], ['block', 20]], 'A kiln that learned to walk toward the sea.'),
  E('void_choir', 'Void Choir', '🎵', [66, 78], 3, '#9575cd', [['debuff', 'frail', 2], ['atk', 8, 3], ['buff', 3]], 'They harmonize in a key that unmakes doors.'),
  E('drowned_king_guard', "Drowned King's Guard", '👑', [84, 98], 3, '#64b5f6', [['atk', 18, 1], ['block', 18], ['atk', 10, 2]], 'Still at his post. The post is underwater.'),
  E('ash_dragon_whelp', 'Ash Dragon Whelp', '🐲', [72, 86], 3, '#ffab91', [['atk', 9, 3], ['atk', 20, 1], ['buff', 2]], 'Young, furious, and mostly smoke.'),
  E('star_eater', 'Star Eater', '🌌', [90, 106], 3, '#7986cb', [['atk', 14, 2], ['debuff', 'weak', 2], ['atk', 24, 1]], 'It came down with the drowned stars, hungry.'),
  // elites
  E('elite_bellkeeper', 'The Bellkeeper', '⛪', [110, 126], 'elite', '#ffb300', [['atk', 14, 1], ['summon', 'soot_imp'], ['atk', 9, 2], ['buff', 2]], 'He rings for the dead. Lately, for the living too.'),
  E('elite_tide_mother', 'Tide Mother', '🦑', [118, 134], 'elite', '#26a69a', [['atk', 8, 3], ['debuff', 'vuln', 2], ['heal', 14], ['atk', 18, 1]], 'Every undertow is her hand, reaching.'),
  E('elite_briar_queen', 'Briar Queen', '👸', [104, 120], 'elite', '#66bb6a', [['atk', 7, 4], ['block', 16], ['buff', 3], ['atk', 20, 1]], 'The court is thorns now. She prefers it.'),
  // bosses, one per act
  E('boss_ninth_bell', 'The Ninth Bell', '🔔', [190, 210], 'boss', '#ffd54f', [['atk', 16, 1], ['debuff', 'frail', 2], ['atk', 8, 3], ['buff', 3], ['atk', 24, 1]], 'When it tolls, a street somewhere forgets its name.'),
  E('boss_drowned_king', 'The Drowned King', '🤴', [240, 262], 'boss', '#4fc3f7', [['summon', 'drowned_acolyte'], ['atk', 18, 1], ['block', 24], ['atk', 11, 3], ['buff', 3]], 'He held his coronation at the bottom of the harbor.'),
  E('boss_ashen_god', 'The Ashen God', '☀', [300, 330], 'boss', '#ff7043', [['atk', 22, 1], ['debuff', 'weak', 2], ['atk', 12, 3], ['buff', 4], ['atk', 32, 1], ['heal', 20]], 'The first fire, and the last. It wants the bells silent.'),
];
export const ENEMY_BY_ID = Object.fromEntries(ENEMIES.map(e => [e.id, e]));

const R = (id, name, glyph, rarity, text) => ({ id, name, glyph, rarity, text });
export const RELICS = [
  R('ember_heart', 'Ember Heart', '❤', 'starter', 'Heal 6 HP after each combat.'),
  R('drowned_astrolabe', 'Drowned Astrolabe', '🧭', 'starter', 'Scry 2 at the start of each combat.'),
  R('briar_signet', 'Briar Signet', '💍', 'starter', 'Start each combat with 2 Thorns.'),
  R('brass_lantern', 'Brass Lantern', '🏮', 'common', 'Gain 1 Energy on the first turn of each combat.'),
  R('whetstone', 'Whetstone', '🪨', 'common', 'Start each combat with 1 Strength.'),
  R('silk_boots', 'Silk Boots', '🥾', 'common', 'Start each combat with 1 Dexterity.'),
  R('anchor_charm', 'Anchor Charm', '⚓', 'common', 'Start each combat with 10 Block.'),
  R('coin_purse', 'Bottomless Coin Purse', '👛', 'common', 'Gain 25% more Gold from combat.'),
  R('blood_vial', 'Blood Vial', '🧪', 'common', 'Heal 2 HP at the start of each combat.'),
  R('prayer_beads', 'Prayer Beads', '📿', 'common', 'Draw 1 extra card on the first turn.'),
  R('turtle_shell', 'Turtle Shell', '🐢', 'uncommon', 'If you end your turn with Block, gain 3 Block next turn.'),
  R('kunai', 'Kunai of the Court', '🗡', 'uncommon', 'Every 3 Attacks in a turn, gain 1 Dexterity.'),
  R('shuriken', 'Shuriken of Ash', '✴', 'uncommon', 'Every 3 Attacks in a turn, gain 1 Strength.'),
  R('mercury_hourglass', 'Mercury Hourglass', '⏳', 'uncommon', 'Deal 3 damage to ALL enemies at the start of your turn.'),
  R('bronze_scales', 'Bronze Scales', '🐉', 'uncommon', 'Start each combat with 3 Thorns.'),
  R('happy_flower', 'Happy Flower', '🌸', 'uncommon', 'Every 3 turns, gain 1 Energy.'),
  R('bag_of_marbles', 'Bag of Marbles', '🔵', 'uncommon', 'Apply 1 Vulnerable to ALL enemies at combat start.'),
  R('red_skull', 'Red Skull', '💀', 'uncommon', 'While at or below half HP, gain 3 Strength.'),
  R('ice_cream', 'Bottomless Ice Cream', '🍦', 'rare', 'Energy carries over between turns.'),
  R('dead_branch', 'Dead Branch', '🌿', 'rare', 'Whenever a card Exhausts, add a random card to your hand.'),
  R('tungsten_rod', 'Tungsten Rod', '🔩', 'rare', 'Reduce all HP loss by 1.'),
  R('fossilized_helix', 'Fossilized Helix', '🐚', 'rare', 'Prevent the first HP loss each combat.'),
  R('gambling_chip', 'Gambling Chip', '🎰', 'rare', 'At combat start, you may discard any cards and redraw.'),
  R('sundial', 'Sundial of the Flood', '☀', 'rare', 'Every 3 times you shuffle your draw pile, gain 2 Energy.'),
  R('calipers', 'Calipers', '📐', 'rare', 'Your Block is reduced by only 15 each turn instead of removed.'),
  R('lizard_tail', "Lizard's Tail", '🦎', 'rare', 'Once, when you would die, heal to 50% HP instead.'),
  R('sacred_bark', 'Sacred Bark', '🌳', 'boss', 'Potions are twice as effective.'),
  R('runic_pyramid', 'Runic Pyramid', '🔺', 'boss', 'You no longer discard your hand at end of turn.'),
  R('sozu', 'Sozu', '🎍', 'boss', 'Gain 1 Energy each turn. You cannot gain potions.'),
  R('ectoplasm', 'Ectoplasm', '👻', 'boss', 'Gain 1 Energy each turn. You cannot gain Gold.'),
  R('velvet_choker', 'Velvet Choker', '🎗', 'boss', 'Gain 1 Energy each turn. Play at most 6 cards per turn.'),
  R('fusion_hammer', 'Fusion Hammer', '🔨', 'boss', 'Gain 1 Energy each turn. You cannot Smith at rest sites.'),
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map(r => [r.id, r]));

const P = (id, name, glyph, rarity, text, fx) => ({ id, name, glyph, rarity, text, fx });
export const POTIONS = [
  P('fire_potion', 'Fire Potion', '🔥', 'common', 'Deal 20 damage to an enemy.', [['dmg', 20]]),
  P('block_potion', 'Block Potion', '🛡', 'common', 'Gain 12 Block.', [['block', 12]]),
  P('energy_potion', 'Energy Potion', '⚡', 'common', 'Gain 2 Energy.', [['energy', 2]]),
  P('swift_potion', 'Swift Potion', '🪶', 'common', 'Draw 3 cards.', [['draw', 3]]),
  P('strength_potion', 'Strength Potion', '💪', 'common', 'Gain 2 Strength.', [['str', 2]]),
  P('dexterity_potion', 'Dexterity Potion', '🤸', 'common', 'Gain 2 Dexterity.', [['dex', 2]]),
  P('weak_potion', 'Weak Potion', '🫠', 'common', 'Apply 3 Weak to an enemy.', [['weak', 3]]),
  P('fear_potion', 'Fear Potion', '😱', 'uncommon', 'Apply 3 Vulnerable to an enemy.', [['vuln', 3]]),
  P('brine_potion', 'Brine Potion', '🧂', 'uncommon', 'Apply 6 Brine to an enemy.', [['brine', 6]]),
  P('regen_potion', 'Regen Potion', '🌱', 'uncommon', 'Gain 5 Regeneration.', [['regen', 5]]),
  P('explosive_potion', 'Explosive Potion', '💣', 'uncommon', 'Deal 10 damage to ALL enemies.', [['aoe', 10]]),
  P('fairy_bottle', 'Fairy in a Bottle', '🧚', 'rare', 'When you would die, heal 30% HP. (Automatic)', [['fairy']]),
  P('duplication_potion', 'Duplication Potion', '🪞', 'rare', 'Your next card is played twice.', [['copyNext']]),
  P('fruit_juice', 'Fruit Juice', '🧃', 'rare', 'Gain 5 Max HP.', [['maxHp', 5]]),
];
export const POTION_BY_ID = Object.fromEntries(POTIONS.map(p => [p.id, p]));

// Events: choices resolve in engine.js by outcome key.
export const EVENTS = [
  { id: 'flooded_shrine', glyph: '⛩', name: 'The Flooded Shrine', text: 'A shrine stands knee-deep in black water. Coins glint below the surface, and something glints back.',
    choices: [
      { label: 'Pray', sub: 'Heal 12 HP', out: 'heal12' },
      { label: 'Dive for the coins', sub: 'Gain 60 Gold. Take 6 damage', out: 'dive' },
      { label: 'Leave an offering', sub: 'Lose 25 Gold. Gain a random relic', out: 'offering' },
    ] },
  { id: 'bell_foundry', glyph: '🏭', name: 'The Silent Foundry', text: 'A foundry where bells were cast from melted swords. The furnace is cold, but the molds remember.',
    choices: [
      { label: 'Recast a card', sub: 'Upgrade a random card', out: 'upgradeRandom' },
      { label: 'Melt a card down', sub: 'Remove a card from your deck', out: 'removeCard' },
      { label: 'Stoke the furnace', sub: 'Lose 8 HP. Gain 2 Strength next combat... permanently gain a Whetstone relic', out: 'foundry' },
    ] },
  { id: 'drowned_library', glyph: '📚', name: 'The Drowned Library', text: 'Books float spine-up like drowned birds. One is chained to a lectern, still dry, still whispering.',
    choices: [
      { label: 'Read the chained book', sub: 'Add a random Rare card. Take 5 damage', out: 'rareCard' },
      { label: 'Skim the floating books', sub: 'Add a random card', out: 'randomCard' },
      { label: 'Burn them for warmth', sub: 'Heal 8 HP', out: 'heal8' },
    ] },
  { id: 'thorn_garden', glyph: '🌹', name: 'The Thorn Garden', text: 'Roses grow through the ribs of a marble saint. The gardener is nowhere. The shears are right there.',
    choices: [
      { label: 'Cut a bouquet', sub: 'Gain a random potion and 30 Gold', out: 'bouquet' },
      { label: 'Eat a rosehip', sub: 'Gain 4 Max HP. Take 4 damage', out: 'rosehip' },
      { label: 'Prune the saint', sub: 'Remove a card. Gain 40 Gold', out: 'prune' },
    ] },
  { id: 'gamblers_den', glyph: '🎲', name: "The Gambler's Raft", text: 'A raft, a lantern, a man with too many teeth. "Double or nothing, bell-ringer. The river always collects."',
    choices: [
      { label: 'Bet 50 Gold', sub: '50%: win 100 Gold', out: 'gamble50' },
      { label: 'Bet your blood', sub: 'Lose 10 HP. Gain a random relic', out: 'bloodRelic' },
      { label: 'Walk away', sub: 'Nothing happens', out: 'nothing' },
    ] },
  { id: 'star_fall', glyph: '🌠', name: 'A Drowned Star', text: 'A star fell into the harbor last winter and never went out. It pulses in the shallows, warm as a heart.',
    choices: [
      { label: 'Touch it', sub: 'Gain 6 Max HP. Add a Cinder to your deck', out: 'starTouch' },
      { label: 'Chip off a shard', sub: 'Gain a random Rare card', out: 'rareCardFree' },
      { label: 'Bury it in silt', sub: 'Heal 15 HP', out: 'heal15' },
    ] },
  { id: 'mirror_hall', glyph: '🪞', name: 'The Mirror Hall', text: 'Every mirror shows you a half-second younger, making a different choice. One of them is smiling.',
    choices: [
      { label: 'Step through', sub: 'Duplicate a random card in your deck', out: 'duplicate' },
      { label: 'Shatter them all', sub: 'Gain 75 Gold. Take 7 damage', out: 'shatter' },
      { label: 'Look away', sub: 'Upgrade a random card', out: 'upgradeRandom' },
    ] },
  { id: 'old_bell_ringer', glyph: '👴', name: 'The Old Bell-Ringer', text: '"Ninth bell\'s cracked, child. Ring it true or break it clean — either way, climb." He offers his lunch and his advice.',
    choices: [
      { label: 'Share his lunch', sub: 'Heal 10 HP. Gain a potion', out: 'lunch' },
      { label: 'Take his advice', sub: 'Upgrade 2 random cards', out: 'upgrade2' },
      { label: 'Buy his rope', sub: 'Lose 40 Gold. Gain a random relic', out: 'buyRelic' },
    ] },
  { id: 'sunken_vault', glyph: '🏦', name: 'The Sunken Vault', text: 'A bank vault, door ajar, water to your waist. Ledgers float. Something heavy shifts in the dark at the back.',
    choices: [
      { label: 'Grab and run', sub: 'Gain 90 Gold', out: 'vault90' },
      { label: 'Open every box', sub: 'Gain 150 Gold and a relic. Fight an elite!', out: 'vaultElite' },
      { label: 'Close the door', sub: 'Gain 5 Max HP', out: 'maxHp5' },
    ] },
  { id: 'choir_rehearsal', glyph: '🎵', name: 'Choir Rehearsal', text: 'Translucent singers rehearse a hymn in a flooded chapel. The conductor beckons you to the empty chair.',
    choices: [
      { label: 'Sing', sub: 'Lose 6 HP. Add a random Rare card', out: 'sing' },
      { label: 'Listen', sub: 'Heal 6 HP. Upgrade a random card', out: 'listen' },
      { label: 'Conduct', sub: 'Gain a random relic. Add a Silt to your deck', out: 'conduct' },
    ] },
  { id: 'wishing_well', glyph: '🪙', name: 'The Wishing Well', text: 'The well is full to the brim with harbor water and other people\'s wishes, all of them small and green.',
    choices: [
      { label: 'Wish for strength', sub: 'Lose 30 Gold. Upgrade a random card', out: 'wishUpgrade' },
      { label: 'Wish for wealth', sub: 'Gain 60 Gold', out: 'gold60' },
      { label: 'Wish for health', sub: 'Heal 20 HP', out: 'heal20' },
    ] },
  { id: 'ash_caravan', glyph: '🐪', name: 'The Ash Caravan', text: 'Merchants who trade in memories. Yours, they say, smells of bells. They will pay well for the worst one.',
    choices: [
      { label: 'Sell a memory', sub: 'Remove a card. Gain 80 Gold', out: 'sellMemory' },
      { label: 'Buy a memory', sub: 'Lose 60 Gold. Add a random Rare card', out: 'buyMemory' },
      { label: 'Trade stories', sub: 'Gain a potion. Heal 5 HP', out: 'stories' },
    ] },
];

export const ACTS = [
  { name: 'Act I — The Flooded Streets', sky: ['#1a2340', '#3d2b52', '#8a4b2d'], boss: 'boss_ninth_bell', tiers: [1, 1, 2] },
  { name: 'Act II — The Drowned Court', sky: ['#06222e', '#0d3d5c', '#14666b'], boss: 'boss_drowned_king', tiers: [1, 2, 2] },
  { name: 'Act III — The Ashen Spire', sky: ['#2b0f14', '#571f1f', '#a34a24'], boss: 'boss_ashen_god', tiers: [2, 3, 3] },
];

export const ASCENSIONS = [
  'Base difficulty', 'Elites are more common', 'Enemies deal +1 damage', 'Elites have +15% HP',
  'Bosses have +12% HP', 'Heal 25% less at rest sites', 'Enemies have +10% HP', 'Start with a Cinder in your deck',
  'Potions drop 25% less often', 'Enemies deal +1 more damage', 'The Ashen God gains a second phase of Strength',
];

export const NODE_META = {
  battle: { glyph: '⚔', label: 'Battle' },
  elite: { glyph: '💀', label: 'Elite' },
  event: { glyph: '?', label: 'Event' },
  shop: { glyph: '🛒', label: 'Shop' },
  rest: { glyph: '🔥', label: 'Rest' },
  treasure: { glyph: '🎁', label: 'Treasure' },
  boss: { glyph: '👑', label: 'Boss' },
};
