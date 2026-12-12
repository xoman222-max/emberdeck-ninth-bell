// Emberdeck engine: run state, map generation, combat resolution, rewards, shop, events.
// Rendering lives in main.js; the engine records a combat log and an fx queue for animation/sound.
import { CARDS, CARD_BY_ID, ENEMIES, ENEMY_BY_ID, RELICS, RELIC_BY_ID, POTIONS, POTION_BY_ID, EVENTS, ACTS, HEROES } from './data.js';

let uidCounter = 1;
export const uid = () => uidCounter++;

// Seeded RNG (mulberry32) so daily seeds and shared seeds reproduce the same run.
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: arr => arr[Math.floor(next() * arr.length)],
    chance: p => next() < p,
    shuffle: arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
    weighted: pairs => { let total = pairs.reduce((s, p) => s + p[1], 0), r = next() * total; for (const [v, w] of pairs) { r -= w; if (r <= 0) return v; } return pairs[pairs.length - 1][0]; },
  };
}
export const hashSeed = str => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export function cardDef(inst) {
  const base = CARD_BY_ID[inst.id];
  if (!inst.up) return base;
  return { ...base, name: base.name + '+', cost: base.up.cost ?? base.cost, fx: base.up.fx ?? base.fx };
}
export const hasRelic = (G, id) => G.relics.includes(id);

export function createRun(heroId, ascension, seedText) {
  const hero = HEROES.find(h => h.id === heroId);
  const seed = seedText ? hashSeed(seedText) : (Math.random() * 2 ** 31) >>> 0;
  const G = {
    hero, ascension, seed, seedText: seedText || String(seed),
    rng: makeRng(seed),
    hp: hero.hp, maxHp: hero.hp, gold: hero.gold,
    deck: hero.starter.map(id => ({ id, up: false, uid: uid() })),
    relics: [hero.relic], potions: [], potionSlots: 3,
    act: 0, floor: 0, map: null, pos: null, visited: new Set(),
    screen: 'map', combat: null, reward: null, shop: null, event: null, rest: null,
    removeCost: 75, shuffles: 0,
    stats: { kills: 0, elites: 0, bosses: 0, cardsPlayed: 0, damageDealt: 0, damageTaken: 0, goldEarned: 0, floors: 0, startTime: Date.now() },
    log: [], fx: [], over: null,
  };
  if (ascension >= 7) G.deck.push({ id: 'cinder_curse', up: false, uid: uid() });
  G.map = genMap(G);
  return G;
}

// Branching map: 15 rows + boss row, 4 columns, edges to the row above within one column.
export function genMap(G) {
  const rng = G.rng, rows = 15, cols = 4, nodes = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      let type;
      if (r === 0) type = 'battle';
      else if (r === 7) type = 'treasure';
      else if (r === rows - 1) type = 'rest';
      else {
        const eliteW = r < 4 ? 0 : (G.ascension >= 1 ? 14 : 9);
        type = rng.weighted([['battle', 46], ['event', 22], ['elite', eliteW], ['rest', 12], ['shop', 9], ['treasure', 3]]);
      }
      row.push({ row: r, col: c, type, x: c + rng.next() * 0.5 - 0.25, next: [], id: `${r}-${c}` });
    }
    nodes.push(row);
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) {
    const targets = new Set([Math.max(0, Math.min(cols - 1, c + rng.int(-1, 1)))]);
    if (rng.chance(0.55)) targets.add(Math.max(0, Math.min(cols - 1, c + rng.int(-1, 1))));
    nodes[r][c].next = [...targets].sort();
  }
  // Guarantee every node in row r+1 is reachable from some node in row r.
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) {
    if (!nodes[r].some(n => n.next.includes(c))) nodes[r][c].next.push(c);
  }
  const boss = { row: rows, col: 1.5, type: 'boss', x: 1.5, next: [], id: 'boss' };
  return { rows, cols, nodes, boss };
}

export function reachable(G) {
  if (!G.pos) return G.map.nodes[0];
  if (G.pos.row === G.map.rows - 1) return [G.map.boss];
  return G.pos.next.map(c => G.map.nodes[G.pos.row + 1][c]);
}

function enemyPool(G, tier) {
  return ENEMIES.filter(e => e.tier === tier);
}
export function spawnEnemy(G, id, hpScale = 1) {
  const def = ENEMY_BY_ID[id], rng = G.rng;
  let hp = rng.int(def.hp[0], def.hp[1]);
  hp = Math.round(hp * hpScale * (1 + G.act * 0.06) * (G.ascension >= 6 ? 1.1 : 1));
  if (def.tier === 'elite' && G.ascension >= 3) hp = Math.round(hp * 1.15);
  if (def.tier === 'boss' && G.ascension >= 4) hp = Math.round(hp * 1.12);
  const e = {
    uid: uid(), id, name: def.name, glyph: def.glyph, color: def.color, flavor: def.flavor, tier: def.tier,
    hp, maxHp: hp, block: 0, str: 0, weak: 0, vuln: 0, brine: 0, frail: 0,
    moveIdx: rng.int(0, def.moves.length - 1), intent: null, strDownTurn: 0,
  };
  e.intent = def.moves[e.moveIdx];
  return e;
}

export function startCombat(G, kind) {
  const rng = G.rng, act = ACTS[G.act];
  let enemies = [];
  if (kind === 'boss') enemies = [spawnEnemy(G, act.boss)];
  else if (kind === 'elite') enemies = [spawnEnemy(G, rng.pick(ENEMIES.filter(e => e.tier === 'elite')).id)];
  else {
    const tierCap = act.tiers[Math.min(2, Math.floor((G.pos?.row ?? 0) / 5))];
    const count = rng.weighted([[1, 55], [2, 35], [3, 10]]);
    for (let i = 0; i < count; i++) {
      const tier = Math.max(1, tierCap - (rng.chance(0.45) ? 1 : 0));
      enemies.push(spawnEnemy(G, rng.pick(enemyPool(G, tier)).id, count === 3 ? 0.72 : count === 2 ? 0.88 : 0.95));
    }
  }
  const draw = rng.shuffle(G.deck.map(c => ({ ...c })));
  const innate = draw.filter(c => CARD_BY_ID[c.id].fx.some(f => f[0] === 'innate'));
  const combat = {
    kind, enemies, hand: [], draw: draw.filter(c => !innate.includes(c)), discard: [], exhaustPile: [],
    energy: G.hero.energy, maxEnergy: G.hero.energy + (G.relics.some(r => ['sozu', 'ectoplasm', 'velvet_choker', 'fusion_hammer'].includes(r)) ? 1 : 0),
    block: 0, str: 0, dex: 0, thorns: 0, regen: 0, intangible: 0, weak: 0, vuln: 0, frail: 0,
    turn: 0, attacksThisTurn: 0, cardsThisTurn: 0, copyNext: false, retainBonus: 0,
    powers: {}, helixUsed: false, selected: null, over: false, scryPile: null, mulligan: false,
  };
  G.combat = combat;
  combat.hand.push(...innate);
  // Opening relics
  if (hasRelic(G, 'whetstone')) combat.str += 1;
  if (hasRelic(G, 'silk_boots')) combat.dex += 1;
  if (hasRelic(G, 'anchor_charm')) combat.block += 10;
  if (hasRelic(G, 'briar_signet')) combat.thorns += 2;
  if (hasRelic(G, 'bronze_scales')) combat.thorns += 3;
  if (hasRelic(G, 'blood_vial')) heal(G, 2);
  if (hasRelic(G, 'bag_of_marbles')) enemies.forEach(e => e.vuln += 1);
  if (hasRelic(G, 'gambling_chip')) combat.mulligan = true;
  log(G, `${kind === 'boss' ? '👑 BOSS — ' : kind === 'elite' ? '💀 ELITE — ' : ''}${enemies.map(e => e.name).join(' & ')} appear${enemies.length > 1 ? '' : 's'}!`);
  beginTurn(G, true);
  if (hasRelic(G, 'drowned_astrolabe')) scry(G, 2);
  G.screen = 'combat';
}

export function log(G, text) { G.log.push(text); if (G.log.length > 60) G.log.shift(); }
function fx(G, kind, target, amount, text) { G.fx.push({ kind, target, amount, text }); }

export function heal(G, n) {
  const before = G.hp;
  G.hp = Math.min(G.maxHp, G.hp + n);
  if (G.hp > before) fx(G, 'heal', 'hero', G.hp - before, `+${G.hp - before}`);
}
export function gainGold(G, n) {
  if (hasRelic(G, 'ectoplasm') && n > 0) return;
  G.gold += n; if (n > 0) G.stats.goldEarned += n;
}
export function loseHp(G, n, ignoreBlock = true) {
  const C = G.combat;
  if (n <= 0) return 0;
  if (C && C.intangible > 0) n = Math.min(n, 1);
  if (hasRelic(G, 'tungsten_rod')) n = Math.max(0, n - 1);
  if (C && hasRelic(G, 'fossilized_helix') && !C.helixUsed && n > 0) { C.helixUsed = true; log(G, '🐚 Fossilized Helix prevents the damage!'); return 0; }
  if (!ignoreBlock && C && C.block > 0) {
    const absorbed = Math.min(C.block, n);
    C.block -= absorbed; n -= absorbed;
    if (absorbed) fx(G, 'blockHit', 'hero', absorbed, `🛡${absorbed}`);
  }
  if (n <= 0) return 0;
  G.hp -= n; G.stats.damageTaken += n;
  fx(G, 'hurt', 'hero', n, `-${n}`);
  if (C && C.powers.rage) { C.str += C.powers.rage; log(G, `😤 Rage: +${C.powers.rage} Strength`); }
  if (G.hp <= 0) {
    const fairy = G.potions.findIndex(p => p === 'fairy_bottle');
    if (fairy >= 0) {
      G.potions.splice(fairy, 1);
      G.hp = Math.round(G.maxHp * (hasRelic(G, 'sacred_bark') ? 0.6 : 0.3));
      log(G, '🧚 The Fairy in a Bottle saves you!');
    } else if (hasRelic(G, 'lizard_tail') && !G.lizardUsed) {
      G.lizardUsed = true;
      G.hp = Math.round(G.maxHp * 0.5);
      log(G, "🦎 Lizard's Tail! You refuse to die.");
    } else {
      G.hp = 0; G.over = 'defeat';
      if (C) C.over = true;
    }
  }
  return n;
}

function damageEnemy(G, e, raw, opts = {}) {
  const C = G.combat;
  let dmg = raw;
  if (!opts.flat) {
    dmg += effectiveStr(G) * (opts.strX || 1);
    if (opts.shiv) dmg += C.powers.shivDmg || 0;
    if (C.weak > 0) dmg = Math.floor(dmg * 0.75);
  }
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  dmg = Math.max(0, dmg);
  let dealt = dmg;
  if (e.block > 0) { const absorbed = Math.min(e.block, dmg); e.block -= absorbed; dealt -= absorbed; }
  e.hp -= dealt;
  G.stats.damageDealt += dealt;
  fx(G, 'hit', e.uid, dealt, dealt > 0 ? `-${dealt}` : '🛡');
  if (dealt > 0 && C.powers.envenom && opts.fromAttack) e.brine += C.powers.envenom;
  if (e.hp <= 0 && !e.dead) {
    e.dead = true; G.stats.kills++;
    if (e.tier === 'elite') G.stats.elites++;
    if (e.tier === 'boss') G.stats.bosses++;
    log(G, `💀 ${e.name} is destroyed!`);
    fx(G, 'die', e.uid, 0, '💀');
    if (C.powers.corpseBrine) { /* handled by card */ }
  }
  return dealt;
}
const alive = G => G.combat.enemies.filter(e => !e.dead);

export function gainBlock(G, n) {
  const C = G.combat;
  let amt = n + C.dex;
  if (C.frail > 0) amt = Math.floor(amt * 0.75);
  C.block += Math.max(0, amt);
  fx(G, 'block', 'hero', amt, `🛡+${amt}`);
  if (C.powers.juggernaut && alive(G).length) {
    damageEnemy(G, G.rng.pick(alive(G)), C.powers.juggernaut, { flat: true });
  }
}

export function drawCards(G, n) {
  const C = G.combat;
  for (let i = 0; i < n; i++) {
    if (C.hand.length >= 10) { log(G, 'Hand is full!'); break; }
    if (!C.draw.length) {
      if (!C.discard.length) break;
      C.draw = G.rng.shuffle(C.discard); C.discard = [];
      G.shuffles++;
      if (hasRelic(G, 'sundial') && G.shuffles % 3 === 0) { C.energy += 2; log(G, '☀ Sundial: +2 Energy'); }
      log(G, '🔀 Shuffled discard into draw pile.');
    }
    C.hand.push(C.draw.pop());
  }
}
export function scry(G, n) {
  const C = G.combat;
  if (!C.draw.length) return;
  C.scryPile = C.draw.slice(-Math.min(n, C.draw.length)).reverse();
}
export function resolveScry(G, discardUids) {
  const C = G.combat;
  for (const u of discardUids) {
    const i = C.draw.findIndex(c => c.uid === u);
    if (i >= 0) C.discard.push(C.draw.splice(i, 1)[0]);
  }
  C.scryPile = null;
}

function applyFx(G, fxList, target, cardInst) {
  const C = G.combat;
  const tgt = target && !target.dead ? target : alive(G)[0];
  for (const [kind, a, b] of fxList) {
    switch (kind) {
      case 'dmg': if (tgt) damageEnemy(G, tgt, a, { fromAttack: true, shiv: cardInst?.id === 'shiv' }); break;
      case 'dmgStrX': if (tgt) damageEnemy(G, tgt, a, { fromAttack: true, strX: b }); break;
      case 'hits': for (let i = 0; i < a && tgt && !tgt.dead; i++) damageEnemy(G, tgt, b, { fromAttack: true }); break;
      case 'aoe': for (const e of [...alive(G)]) damageEnemy(G, e, a, { fromAttack: true }); break;
      case 'aoeHits': for (let i = 0; i < a; i++) for (const e of [...alive(G)]) damageEnemy(G, e, b, { fromAttack: true }); break;
      case 'dmgPerBlock': if (tgt) damageEnemy(G, tgt, C.block, { flat: true, fromAttack: true }); break;
      case 'finisher': if (tgt) damageEnemy(G, tgt, a * Math.max(1, C.attacksThisTurn), { flat: true, fromAttack: true }); break;
      case 'finale': for (const e of [...alive(G)]) damageEnemy(G, e, a, { flat: true, fromAttack: true }); break;
      case 'killStr': if (tgt && tgt.dead) C.str += a; break;
      case 'block': gainBlock(G, a); break;
      case 'doubleBlock': C.block *= 2; fx(G, 'block', 'hero', C.block, `🛡${C.block}`); break;
      case 'draw': drawCards(G, a); break;
      case 'energy': C.energy += a; fx(G, 'energy', 'hero', a, `⚡+${a}`); break;
      case 'heal': heal(G, a); break;
      case 'gold': gainGold(G, a); fx(G, 'gold', 'hero', a, `🪙+${a}`); break;
      case 'maxHp': G.maxHp += a; heal(G, a); break;
      case 'str': C.str += a; fx(G, 'buff', 'hero', a, `💪+${a}`); break;
      case 'dex': C.dex += a; fx(G, 'buff', 'hero', a, `🤸+${a}`); break;
      case 'doubleStr': C.str *= 2; fx(G, 'buff', 'hero', C.str, `💪${C.str}`); break;
      case 'thorns': C.thorns += a; break;
      case 'regen': C.regen += a; break;
      case 'intangible': C.intangible += a; break;
      case 'weak': if (tgt) { tgt.weak += a; fx(G, 'debuff', tgt.uid, a, `🫠${a}`); } break;
      case 'vuln': if (tgt) { tgt.vuln += a; fx(G, 'debuff', tgt.uid, a, `💢${a}`); } break;
      case 'brine': if (tgt) { tgt.brine += a; fx(G, 'debuff', tgt.uid, a, `🧂${a}`); } break;
      case 'aoeWeak': alive(G).forEach(e => e.weak += a); break;
      case 'aoeVuln': alive(G).forEach(e => e.vuln += a); break;
      case 'aoeBrine': alive(G).forEach(e => e.brine += a); break;
      case 'aoeStrDown': alive(G).forEach(e => { e.str -= a; e.strDownTurn += a; }); break;
      case 'doubleBrine': if (tgt) tgt.brine *= 2; break;
      case 'corpseTide': if (tgt) { const n = tgt.brine; alive(G).forEach(e => { if (e !== tgt) e.brine += n; }); } break;
      case 'loseHp': loseHp(G, a); break;
      case 'scry': scry(G, a); break;
      case 'copyNext': C.copyNext = true; break;
      case 'upgradeHand': C.hand.forEach(c => c.up = true); log(G, '✨ Every card in hand upgraded!'); break;
      case 'shuffleBurns': for (let i = 0; i < a; i++) C.draw.splice(G.rng.int(0, C.draw.length), 0, { id: 'cinder_curse', up: false, uid: uid() }); break;
      case 'discardRandom': for (let i = 0; i < a && C.hand.length; i++) C.discard.push(C.hand.splice(G.rng.int(0, C.hand.length - 1), 1)[0]); break;
      case 'shivs': for (let i = 0; i < a; i++) if (C.hand.length < 10) C.hand.push({ id: 'shiv', up: cardInst?.up || false, uid: uid() }); break;
      case 'stormSteel': { const n = C.hand.length; C.discard.push(...C.hand); C.hand = []; for (let i = 0; i < n; i++) if (C.hand.length < 10) C.hand.push({ id: 'shiv', up: false, uid: uid() }); break; }
      case 'blur': C.powers.blur = (C.powers.blur || 0) + a; break;
      case 'retainBonus': C.retainBonus += a; break;
      case 'rage': case 'furnace': case 'juggernaut': case 'noxious': case 'foresight':
      case 'extraDraw': case 'shivDmg': case 'envenom': case 'thousandCuts': case 'afterImage':
        C.powers[kind] = (C.powers[kind] || 0) + a; break;
      case 'wraith': C.powers.wraith = true; break;
      case 'thornBrine': C.powers.thornBrine = true; break;
      case 'exhaust': case 'ethereal': case 'retain': case 'innate': case 'unplayable': break; // flags, handled by caller
      default: log(G, `(?${kind})`);
    }
    if (C.over) return;
  }
}

export function canPlay(G, inst) {
  const C = G.combat, def = cardDef(inst);
  if (def.fx.some(f => f[0] === 'unplayable')) return 'Unplayable';
  if (def.id === 'grand_finale' && C.draw.length > 0) return 'Draw pile must be empty';
  if (hasRelic(G, 'velvet_choker') && C.cardsThisTurn >= 6) return 'Velvet Choker: 6 cards max';
  if (def.cost > C.energy) return 'Not enough Energy';
  return null;
}
export const needsTarget = def => def.fx.some(f => ['dmg', 'hits', 'dmgStrX', 'weak', 'vuln', 'brine', 'doubleBrine', 'corpseTide', 'dmgPerBlock', 'finisher', 'killStr'].includes(f[0]));

export function playCard(G, inst, target) {
  const C = G.combat, def = cardDef(inst);
  const err = canPlay(G, inst);
  if (err) return err;
  const i = C.hand.findIndex(c => c.uid === inst.uid);
  if (i < 0) return 'Card not in hand';
  C.hand.splice(i, 1);
  C.energy -= def.cost;
  C.cardsThisTurn++;
  if (def.type === 'attack') C.attacksThisTurn++;
  G.stats.cardsPlayed++;
  log(G, `${def.art} You play ${def.name}.`);
  fx(G, 'play', 'hero', 0, def.art);
  const copies = C.copyNext ? 2 : 1;
  C.copyNext = false;
  for (let k = 0; k < copies; k++) applyFx(G, def.fx, target, inst);
  if (C.powers.thousandCuts) for (const e of [...alive(G)]) damageEnemy(G, e, C.powers.thousandCuts, { flat: true });
  if (C.powers.afterImage) gainBlock(G, C.powers.afterImage);
  if (def.type === 'attack') {
    if (hasRelic(G, 'kunai') && C.attacksThisTurn % 3 === 0) { C.dex += 1; log(G, '🗡 Kunai: +1 Dexterity'); }
    if (hasRelic(G, 'shuriken') && C.attacksThisTurn % 3 === 0) { C.str += 1; log(G, '✴ Shuriken: +1 Strength'); }
  }
  const exhausts = def.fx.some(f => f[0] === 'exhaust') || def.type === 'power';
  if (exhausts) {
    C.exhaustPile.push(inst);
    if (hasRelic(G, 'dead_branch') && C.hand.length < 10) {
      const pool = CARDS.filter(c => (c.hero === G.hero.id || c.hero === 'any') && !['basic', 'status', 'token'].includes(c.rarity));
      C.hand.push({ id: G.rng.pick(pool).id, up: false, uid: uid() });
      log(G, '🌿 Dead Branch grows a new card!');
    }
  } else C.discard.push(inst);
  checkCombatEnd(G);
  return null;
}

export function usePotion(G, index, target) {
  const C = G.combat;
  const id = G.potions[index];
  if (!id || !C) return 'No potion';
  const def = POTION_BY_ID[id];
  if (def.fx.some(f => f[0] === 'fairy')) return 'The Fairy works on its own';
  G.potions.splice(index, 1);
  const mult = hasRelic(G, 'sacred_bark') ? 2 : 1;
  const scaled = def.fx.map(([k, a, b]) => [k, a !== undefined ? a * mult : a, b]);
  log(G, `${def.glyph} You drink ${def.name}.`);
  applyFx(G, scaled, target, null);
  checkCombatEnd(G);
  return null;
}

export function intentInfo(G, e) {
  const C = G.combat, move = e.intent;
  if (!move) return { glyph: '…', text: '' };
  const ascBonus = (G.ascension >= 2 ? 1 : 0) + (G.ascension >= 9 ? 1 : 0);
  switch (move[0]) {
    case 'atk': {
      let dmg = Math.round((move[1] + e.str + ascBonus) * (0.82 + G.act * 0.14));
      if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
      return { glyph: '⚔', text: move[2] > 1 ? `${dmg}×${move[2]}` : `${dmg}`, dmg, hits: move[2] };
    }
    case 'block': return { glyph: '🛡', text: `${move[1]}` };
    case 'buff': return { glyph: '💪', text: `+${move[1]} Str` };
    case 'debuff': return { glyph: move[1] === 'weak' ? '🫠' : move[1] === 'vuln' ? '💢' : '🧱', text: `${move[1]} ${move[2]}` };
    case 'summon': return { glyph: '➕', text: 'Summon' };
    case 'heal': return { glyph: '💚', text: `Heal ${move[1]}` };
    default: return { glyph: '?', text: '' };
  }
}

export function endTurn(G) {
  const C = G.combat;
  if (C.over) return;
  // Cinders burn, ethereal cards exhaust, hand discards (unless retained / pyramid)
  for (const c of [...C.hand]) if (c.id === 'cinder_curse') { log(G, '🔥 A Cinder burns you for 2.'); loseHp(G, 2); }
  if (C.over) return;
  const retained = [];
  const keep = hasRelic(G, 'runic_pyramid') ? C.hand.length : C.retainBonus;
  for (const c of C.hand) {
    const def = cardDef(c);
    if (def.fx.some(f => f[0] === 'ethereal')) C.exhaustPile.push(c);
    else if (def.fx.some(f => f[0] === 'retain') || retained.length < keep) retained.push(c);
    else C.discard.push(c);
  }
  C.hand = retained;
  enemyTurn(G);
  if (!C.over) beginTurn(G, false);
}

function enemyTurn(G) {
  const C = G.combat;
  for (const e of [...alive(G)]) {
    if (C.over) return;
    // Brine ticks at the start of the enemy's turn, ignoring Block
    if (e.brine > 0) {
      e.hp -= e.brine;
      fx(G, 'brine', e.uid, e.brine, `🧂-${e.brine}`);
      log(G, `🧂 Brine corrodes ${e.name} for ${e.brine}.`);
      e.brine = Math.max(0, e.brine - 1);
      if (e.hp <= 0 && !e.dead) { e.dead = true; G.stats.kills++; log(G, `💀 ${e.name} dissolves!`); continue; }
    }
    e.block = 0;
    const move = e.intent, def = ENEMY_BY_ID[e.id];
    const ascBonus = (G.ascension >= 2 ? 1 : 0) + (G.ascension >= 9 ? 1 : 0);
    if (move[0] === 'atk') {
      let dmg = Math.round((move[1] + e.str + ascBonus) * (0.82 + G.act * 0.14));
      if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
      if (C.vuln > 0) dmg = Math.floor(dmg * 1.5);
      log(G, `${e.glyph} ${e.name} attacks for ${dmg}${move[2] > 1 ? ` ×${move[2]}` : ''}.`);
      for (let i = 0; i < move[2]; i++) {
        const before = G.hp;
        loseHp(G, dmg, false);
        if (G.hp < before && C.thorns > 0 && !e.dead) {
          e.hp -= C.thorns;
          fx(G, 'thorns', e.uid, C.thorns, `🌵-${C.thorns}`);
          if (C.powers.thornBrine) e.brine += 1;
          if (e.hp <= 0 && !e.dead) { e.dead = true; G.stats.kills++; log(G, `💀 ${e.name} dies on your thorns!`); }
        }
        if (C.over) return;
      }
    } else if (move[0] === 'block') { e.block += move[1]; log(G, `${e.glyph} ${e.name} gains ${move[1]} Block.`); }
    else if (move[0] === 'buff') { e.str += move[1]; log(G, `${e.glyph} ${e.name} gains ${move[1]} Strength.`); }
    else if (move[0] === 'debuff') { C[move[1]] += move[2]; log(G, `${e.glyph} ${e.name} applies ${move[2]} ${move[1]} to you.`); }
    else if (move[0] === 'heal') { e.hp = Math.min(e.maxHp, e.hp + move[1]); log(G, `${e.glyph} ${e.name} heals ${move[1]}.`); }
    else if (move[0] === 'summon' && alive(G).length < 4) {
      const minion = spawnEnemy(G, move[1], 0.7);
      C.enemies.push(minion);
      log(G, `${e.glyph} ${e.name} summons a ${minion.name}!`);
    }
    if (e.strDownTurn) { e.str += e.strDownTurn; e.strDownTurn = 0; }
    e.weak = Math.max(0, e.weak - 1);
    e.vuln = Math.max(0, e.vuln - 1);
    e.moveIdx = (e.moveIdx + 1) % def.moves.length;
    e.intent = def.moves[e.moveIdx];
  }
  checkCombatEnd(G);
}

function beginTurn(G, first) {
  const C = G.combat;
  C.turn++;
  C.attacksThisTurn = 0; C.cardsThisTurn = 0;
  if (!first) {
    if (C.powers.blur > 0) { C.powers.blur--; log(G, '🌫 Blur keeps your Block.'); }
    else if (hasRelic(G, 'calipers')) C.block = Math.max(0, C.block - 15);
    else {
      if (hasRelic(G, 'turtle_shell') && C.block > 0) C.powers.turtle = 3;
      C.block = 0;
    }
    if (C.powers.turtle) { C.block += C.powers.turtle; C.powers.turtle = 0; }
    C.weak = Math.max(0, C.weak - 1);
    C.vuln = Math.max(0, C.vuln - 1);
    C.frail = Math.max(0, C.frail - 1);
    C.intangible = Math.max(0, C.intangible - 1);
    if (C.regen > 0) { heal(G, C.regen); C.regen = Math.max(0, C.regen - 1); }
    if (C.powers.furnace) C.str += C.powers.furnace;
    if (C.powers.noxious) alive(G).forEach(e => e.brine += C.powers.noxious);
    if (C.powers.wraith) C.dex -= 1;
    if (hasRelic(G, 'mercury_hourglass')) for (const e of [...alive(G)]) damageEnemy(G, e, 3, { flat: true });
    if (hasRelic(G, 'happy_flower') && C.turn % 3 === 0) C.energy += 1;
    if (C.powers.foresight) scry(G, C.powers.foresight);
  }
  const carry = hasRelic(G, 'ice_cream') ? C.energy : 0;
  C.energy = C.maxEnergy + carry + (first && hasRelic(G, 'brass_lantern') ? 1 : 0);
  const drawN = 5 + (first && hasRelic(G, 'prayer_beads') ? 1 : 0) + (C.powers.extraDraw || 0);
  drawCards(G, drawN - (first ? C.hand.length : 0));
  if (hasRelic(G, 'red_skull')) C.powers.redSkull = G.hp <= G.maxHp / 2;
  checkCombatEnd(G);
}
export const effectiveStr = G => G.combat.str + (G.combat.powers.redSkull ? 3 : 0);

function checkCombatEnd(G) {
  const C = G.combat;
  if (!C || C.over) return;
  if (G.over === 'defeat') { C.over = true; return; }
  if (alive(G).length === 0) {
    C.over = true;
    if (hasRelic(G, 'ember_heart')) heal(G, 6);
    makeReward(G, C.kind);
  }
}

export function randomCardOffer(G, count, rarityBoost = 0) {
  const pool = CARDS.filter(c => (c.hero === G.hero.id || c.hero === 'any') && ['common', 'uncommon', 'rare'].includes(c.rarity));
  const offers = [];
  while (offers.length < count) {
    const rarity = G.rng.weighted([['common', 60], ['uncommon', 32 + rarityBoost], ['rare', 8 + rarityBoost]]);
    const cand = pool.filter(c => c.rarity === rarity && !offers.some(o => o.id === c.id));
    if (!cand.length) continue;
    const card = G.rng.pick(cand);
    offers.push({ id: card.id, up: G.act >= 1 && G.rng.chance(0.25), uid: uid() });
  }
  return offers;
}
export function randomRelic(G, rarities = ['common', 'uncommon', 'rare']) {
  const pool = RELICS.filter(r => rarities.includes(r.rarity) && !G.relics.includes(r.id));
  return pool.length ? G.rng.pick(pool).id : null;
}
export function randomPotion(G) {
  if (hasRelic(G, 'sozu')) return null;
  const rarity = G.rng.weighted([['common', 65], ['uncommon', 25], ['rare', 10]]);
  return G.rng.pick(POTIONS.filter(p => p.rarity === rarity)).id;
}

function makeReward(G, kind) {
  const rng = G.rng;
  let gold = kind === 'boss' ? rng.int(90, 120) : kind === 'elite' ? rng.int(45, 65) : rng.int(14, 28);
  if (hasRelic(G, 'coin_purse')) gold = Math.round(gold * 1.25);
  const potionChance = (kind === 'battle' ? 0.4 : 0.65) * (G.ascension >= 8 ? 0.75 : 1);
  G.reward = {
    kind, gold, goldTaken: false,
    cards: randomCardOffer(G, 3, kind === 'elite' ? 8 : kind === 'boss' ? 14 : 0),
    cardTaken: false,
    potion: rng.chance(potionChance) ? randomPotion(G) : null,
    relic: kind === 'elite' ? randomRelic(G) : null,
    bossRelics: kind === 'boss' ? [randomRelic(G, ['boss']), randomRelic(G, ['boss']), randomRelic(G, ['boss'])].filter((v, i, a) => v && a.indexOf(v) === i) : null,
  };
  log(G, kind === 'boss' ? '👑 The boss falls silent. The way up opens.' : '🏆 Victory!');
  G.screen = 'reward';
}

export function enterNode(G, node) {
  G.pos = node;
  G.visited.add(node.id + '@' + G.act);
  G.floor++;
  G.stats.floors++;
  switch (node.type) {
    case 'battle': startCombat(G, 'battle'); break;
    case 'elite': startCombat(G, 'elite'); break;
    case 'boss': startCombat(G, 'boss'); break;
    case 'treasure': {
      const relic = randomRelic(G);
      G.reward = { kind: 'treasure', gold: G.rng.int(25, 45), goldTaken: false, cards: [], cardTaken: true, potion: G.rng.chance(0.5) ? randomPotion(G) : null, relic, bossRelics: null };
      G.screen = 'reward';
      break;
    }
    case 'shop': G.shop = makeShop(G); G.screen = 'shop'; break;
    case 'rest': G.screen = 'rest'; break;
    case 'event': G.event = { ...G.rng.pick(EVENTS), resolved: null }; G.screen = 'event'; break;
  }
}

export function afterReward(G) {
  const kind = G.reward?.kind;
  G.reward = null;
  if (kind === 'boss') {
    if (G.act >= 2) { G.over = 'victory'; G.screen = 'over'; return; }
    G.act++;
    G.pos = null;
    G.map = genMap(G);
    heal(G, Math.round(G.maxHp * 0.35));
    log(G, `🌅 ${ACTS[G.act].name}. You rest on the stairs and climb.`);
  }
  G.screen = 'map';
}

export function makeShop(G) {
  const rng = G.rng;
  const price = base => Math.round(base * rng.next() * 0.2 + base * 0.9);
  return {
    cards: randomCardOffer(G, 5, 4).map(c => ({ ...c, price: price(CARD_BY_ID[c.id].rarity === 'rare' ? 160 : CARD_BY_ID[c.id].rarity === 'uncommon' ? 90 : 55), sold: false })),
    relics: [randomRelic(G), randomRelic(G)].filter(Boolean).map(id => ({ id, price: price(160), sold: false })),
    potions: [randomPotion(G), randomPotion(G), randomPotion(G)].filter(Boolean).map(id => ({ id, price: price(POTION_BY_ID[id].rarity === 'rare' ? 95 : 55), sold: false })),
    removeUsed: false,
  };
}

export function restHeal(G) {
  const frac = G.ascension >= 5 ? 0.26 : 0.35;
  heal(G, Math.round(G.maxHp * frac));
}
export function smith(G, deckUid) {
  const card = G.deck.find(c => c.uid === deckUid);
  if (card && !card.up) { card.up = true; return true; }
  return false;
}

// Event outcomes; returns a message. Some open a card-picker via G.pendingPick.
export function resolveEvent(G, out) {
  const rng = G.rng;
  const addCard = (id, up = false) => G.deck.push({ id, up, uid: uid() });
  const gainRelic = () => { const r = randomRelic(G); if (r) { G.relics.push(r); return `Gained relic: ${RELIC_BY_ID[r].glyph} ${RELIC_BY_ID[r].name}.`; } gainGold(G, 50); return 'No relic remained; gained 50 Gold instead.'; };
  const gainPotion = () => { const p = randomPotion(G); if (p && G.potions.length < G.potionSlots) { G.potions.push(p); return `Gained potion: ${POTION_BY_ID[p].name}.`; } return 'Your potion belt is full.'; };
  const upgradeRandom = n => {
    const pool = G.deck.filter(c => !c.up && CARD_BY_ID[c.id].rarity !== 'status');
    let done = 0;
    while (pool.length && done < n) { const c = pool.splice(rng.int(0, pool.length - 1), 1)[0]; c.up = true; done++; }
    return done ? `Upgraded ${done} card${done > 1 ? 's' : ''}.` : 'Nothing left to upgrade.';
  };
  switch (out) {
    case 'heal12': heal(G, 12); return 'The water is cold and kind. Healed 12 HP.';
    case 'heal8': heal(G, 8); return 'Warmth, at last. Healed 8 HP.';
    case 'heal15': heal(G, 15); return 'The silt settles. Healed 15 HP.';
    case 'heal20': heal(G, 20); return 'Your wish comes true. Healed 20 HP.';
    case 'dive': gainGold(G, 60); loseHp(G, 6); return 'Coins — and teeth. +60 Gold, -6 HP.';
    case 'offering': if (G.gold < 25) return 'You cannot afford the offering.'; G.gold -= 25; return gainRelic();
    case 'upgradeRandom': return upgradeRandom(1);
    case 'upgrade2': return upgradeRandom(2);
    case 'removeCard': G.pendingPick = { kind: 'remove', then: 'event' }; return 'Choose a card to remove.';
    case 'foundry': loseHp(G, 8); if (!hasRelic(G, 'whetstone')) G.relics.push('whetstone'); else gainGold(G, 60); return 'The furnace wakes. -8 HP, gained Whetstone.';
    case 'rareCard': { const c = randomCardOffer(G, 1, 90)[0]; addCard(c.id, c.up); loseHp(G, 5); return `Learned ${CARD_BY_ID[c.id].name}. -5 HP.`; }
    case 'rareCardFree': { const c = randomCardOffer(G, 1, 90)[0]; addCard(c.id, c.up); return `Gained ${CARD_BY_ID[c.id].name}.`; }
    case 'randomCard': { const c = randomCardOffer(G, 1)[0]; addCard(c.id, c.up); return `Gained ${CARD_BY_ID[c.id].name}.`; }
    case 'bouquet': gainGold(G, 30); return `+30 Gold. ${gainPotion()}`;
    case 'rosehip': G.maxHp += 4; heal(G, 4); loseHp(G, 4); return '+4 Max HP, -4 HP. It tastes of iron and summer.';
    case 'prune': gainGold(G, 40); G.pendingPick = { kind: 'remove', then: 'event' }; return '+40 Gold. Choose a card to remove.';
    case 'gamble50': if (G.gold < 50) return 'You cannot cover the bet.'; G.gold -= 50; if (rng.chance(0.5)) { gainGold(G, 100); return 'The river smiles. +100 Gold!'; } return 'The river collects. -50 Gold.';
    case 'bloodRelic': loseHp(G, 10); return `-10 HP. ${gainRelic()}`;
    case 'starTouch': G.maxHp += 6; heal(G, 6); addCard('cinder_curse'); return '+6 Max HP. A Cinder joins your deck.';
    case 'duplicate': { const c = rng.pick(G.deck.filter(x => CARD_BY_ID[x.id].rarity !== 'status')); addCard(c.id, c.up); return `Duplicated ${CARD_BY_ID[c.id].name}.`; }
    case 'shatter': gainGold(G, 75); loseHp(G, 7); return '+75 Gold, -7 HP. Seven years, give or take.';
    case 'lunch': heal(G, 10); return `Healed 10 HP. ${gainPotion()}`;
    case 'buyRelic': if (G.gold < 40) return 'You cannot afford it.'; G.gold -= 40; return gainRelic();
    case 'vault90': gainGold(G, 90); return '+90 Gold. You do not look back.';
    case 'vaultElite': gainGold(G, 150); G.event = { ...G.event, resolved: `+150 Gold. ${gainRelic()} Something heavy stands up…` }; startCombat(G, 'elite'); return G.event.resolved;
    case 'maxHp5': G.maxHp += 5; heal(G, 5); return '+5 Max HP.';
    case 'sing': { const c = randomCardOffer(G, 1, 90)[0]; addCard(c.id, c.up); loseHp(G, 6); return `Your voice joins the choir. Learned ${CARD_BY_ID[c.id].name}, -6 HP.`; }
    case 'listen': heal(G, 6); return `Healed 6 HP. ${upgradeRandom(1)}`;
    case 'conduct': addCard('silt_curse'); return `${gainRelic()} A Silt joins your deck.`;
    case 'wishUpgrade': if (G.gold < 30) return 'You cannot afford the wish.'; G.gold -= 30; return upgradeRandom(1);
    case 'gold60': gainGold(G, 60); return '+60 Gold.';
    case 'sellMemory': gainGold(G, 80); G.pendingPick = { kind: 'remove', then: 'event' }; return '+80 Gold. Choose a memory (card) to sell.';
    case 'buyMemory': if (G.gold < 60) return 'You cannot afford it.'; G.gold -= 60; { const c = randomCardOffer(G, 1, 90)[0]; addCard(c.id, c.up); return `Remembered ${CARD_BY_ID[c.id].name}.`; }
    case 'stories': heal(G, 5); return `Healed 5 HP. ${gainPotion()}`;
    case 'nothing': return 'You walk away. The river shrugs.';
    default: return 'Nothing happens.';
  }
}

// Meta progression persisted between runs (unlocks, records, stats).
export function loadMeta() {
  try { return JSON.parse(localStorage.getItem('emberdeck-meta')) || null; } catch { return null; }
}
export function saveMeta(meta) {
  try { localStorage.setItem('emberdeck-meta', JSON.stringify(meta)); } catch { /* private mode */ }
}
export function freshMeta() {
  return { runs: 0, wins: 0, bestFloor: 0, bestAscension: -1, unlockedAscension: 0, kills: 0, cardsPlayed: 0, heroesWon: {}, lastSeed: '' };
}
export function recordRun(meta, G) {
  meta.runs++;
  meta.kills += G.stats.kills;
  meta.cardsPlayed += G.stats.cardsPlayed;
  meta.bestFloor = Math.max(meta.bestFloor, G.stats.floors + G.act * 15);
  if (G.over === 'victory') {
    meta.wins++;
    meta.heroesWon[G.hero.id] = (meta.heroesWon[G.hero.id] || 0) + 1;
    meta.bestAscension = Math.max(meta.bestAscension, G.ascension);
    meta.unlockedAscension = Math.min(10, Math.max(meta.unlockedAscension, G.ascension + 1));
  }
  saveMeta(meta);
}
export { CARD_BY_ID, ENEMY_BY_ID, RELIC_BY_ID, POTION_BY_ID, ACTS };
