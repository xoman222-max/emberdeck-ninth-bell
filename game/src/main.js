// Emberdeck — Ashes of the Ninth Bell. Rendering and input; rules live in engine.js, content in data.js.
import {
  createRun, enterNode, reachable, playCard, endTurn, usePotion, canPlay, needsTarget, cardDef,
  intentInfo, afterReward, restHeal, smith, resolveEvent, resolveScry, drawCards, gainGold,
  randomRelic, spawnEnemy, makeRng, hashSeed, loadMeta, freshMeta, recordRun, effectiveStr,
} from './engine.js';
import { HEROES, CARDS, CARD_BY_ID, RELIC_BY_ID, POTION_BY_ID, NODE_META, ACTS, ASCENSIONS } from './data.js';
import { sfx, settings, setVolume, startMusic, stopMusic } from './audio.js';

const app = document.getElementById('app');
const statusEl = document.getElementById('status');
let meta = loadMeta() || freshMeta();
let G = null;
let ui = {
  screen: 'title', heroId: 'warden', ascension: 0, seedText: '',
  selectedCard: null, selectedPotion: null, modal: null, toast: null, scryDiscard: new Set(), mulliganDiscard: new Set(),
};
const params = new URLSearchParams(location.search);

// ---------- scenery: layered SVG cathedral-city, act-tinted, plus rising embers ----------
function scenery(act = 0) {
  const [sky1, sky2, glow] = ACTS[act].sky;
  const spires = [];
  let seed = 7 + act * 13;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let layer = 0; layer < 3; layer++) {
    const base = 560 + layer * 55, dark = ['#141b33', '#0e1226', '#080a18'][layer];
    let d = `M0 720 L0 ${base}`;
    let x = 0;
    while (x < 1280) {
      const w = 60 + rnd() * 110, h = 90 + rnd() * (300 - layer * 60);
      d += ` L${x} ${base - h * 0.55} L${x + w / 2} ${base - h} L${x + w} ${base - h * 0.55} L${x + w} ${base}`;
      x += w + rnd() * 26;
    }
    d += ' L1280 720 Z';
    spires.push(`<path d="${d}" fill="${dark}" opacity="${0.75 + layer * 0.12}"/>`);
  }
  const windows = Array.from({ length: 90 }, () =>
    `<rect x="${(rnd() * 1260).toFixed(0)}" y="${(380 + rnd() * 300).toFixed(0)}" width="4" height="7" fill="#ffd98a" opacity="${(0.25 + rnd() * 0.65).toFixed(2)}"/>`).join('');
  const bells = [180, 640, 1090].map((x, i) => `
    <g transform="translate(${x} ${150 + i * 26})">
      <rect x="-3" y="-150" width="6" height="150" fill="#0a0d1e"/>
      <path d="M-34 44 Q-30 -6 0 -22 Q30 -6 34 44 L44 58 L-44 58 Z" fill="#1c1633" stroke="#a8843c" stroke-width="2.5"/>
      <circle cx="0" cy="70" r="10" fill="#a8843c"/>
    </g>`).join('');
  return `<div class="scenery"><svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sky1}"/><stop offset="0.55" stop-color="${sky2}"/><stop offset="1" stop-color="${glow}"/>
    </linearGradient></defs>
    <rect width="1280" height="720" fill="url(#sky)"/>
    <circle cx="1040" cy="118" r="58" fill="#f7ead0" opacity="0.92"/>
    <circle cx="1018" cy="104" r="52" fill="${sky1}" opacity="0.55"/>
    ${Array.from({ length: 70 }, () => `<circle cx="${(rnd() * 1280).toFixed(0)}" cy="${(rnd() * 330).toFixed(0)}" r="${(rnd() * 1.7 + 0.5).toFixed(1)}" fill="#fff" opacity="${(0.3 + rnd() * 0.7).toFixed(2)}"/>`).join('')}
    ${bells}${spires.join('')}${windows}
    <rect y="648" width="1280" height="72" fill="#060913" opacity="0.88"/>
    ${Array.from({ length: 46 }, () => `<rect x="${(rnd() * 1240).toFixed(0)}" y="${(656 + rnd() * 52).toFixed(0)}" width="${(18 + rnd() * 52).toFixed(0)}" height="2.4" fill="#ffd98a" opacity="${(0.1 + rnd() * 0.3).toFixed(2)}"/>`).join('')}
  </svg></div>
  <div class="embers">${Array.from({ length: 26 }, (_, i) => {
    const s = 3 + (i * 7) % 6;
    return `<span class="ember" style="left:${(i * 137) % 100}%;width:${s}px;height:${s}px;animation-duration:${7 + (i * 11) % 9}s;animation-delay:${-(i * 1.37) % 9}s"></span>`;
  }).join('')}</div>`;
}

// ---------- shared fragments ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function hpBar(hp, maxHp, block = 0) {
  const pct = Math.max(0, Math.min(100, hp / maxHp * 100));
  return `<div class="hp-bar"><div class="hp-fill" style="width:${pct}%"></div><div class="hp-text">${hp} / ${maxHp}${block ? ` · 🛡${block}` : ''}</div></div>`;
}
function topbar() {
  if (!G) return '';
  const relics = G.relics.map(id => { const r = RELIC_BY_ID[id]; return `<span class="relic" title="${esc(r.name)} — ${esc(r.text)}">${r.glyph}</span>`; }).join('');
  const potions = Array.from({ length: G.potionSlots }, (_, i) => {
    const id = G.potions[i];
    if (!id) return '<span class="potion empty" title="Empty potion slot">🧪</span>';
    const p = POTION_BY_ID[id];
    return `<button class="potion usable" data-action="potion" data-i="${i}" title="${esc(p.name)} — ${esc(p.text)} (click to use)">${p.glyph}</button>`;
  }).join('');
  return `<div class="topbar">
    <span class="hero-chip"><span class="glyph">${G.hero.glyph}</span>${esc(G.hero.name)}</span>
    <span class="hp-wrap">❤ ${hpBar(G.hp, G.maxHp)}</span>
    <span class="gold" title="Gold">🪙 ${G.gold}</span>
    <span class="floor-tag">${esc(ACTS[G.act].name.split('—')[0].trim())} · Floor ${G.floor}${G.ascension ? ` · Ascension ${G.ascension}` : ''}</span>
    <span class="relic-row">${relics}</span>
    <span class="spacer"></span>
    <span class="potion-row">${potions}</span>
    <button class="icon-btn" data-action="deck" title="View deck (D)">🂠 Deck ${G.deck.length}</button>
    <button class="icon-btn" data-action="help" title="Help (H)">? Help</button>
    <button class="icon-btn" data-action="settings" title="Settings">⚙</button>
  </div>`;
}
function cardHtml(inst, opts = {}) {
  const def = cardDef(inst);
  const playable = opts.inHand ? !canPlay(G, inst) : true;
  const rot = opts.rot || 0, lift = opts.lift || 0;
  return `<div class="card ${def.type} ${opts.static ? 'static' : ''} ${playable ? '' : 'unplayable'} ${ui.selectedCard === inst.uid ? 'selected' : ''}"
    ${opts.inHand ? `data-action="card" data-uid="${inst.uid}"` : ''} ${opts.pick ? `data-action="pick-card" data-uid="${inst.uid}"` : ''}
    style="transform: rotate(${rot}deg) translateY(${lift}px); z-index:${opts.z || 1}"
    title="${esc(def.name)} — ${esc(def.text)}">
    <span class="cost">${def.cost}</span>
    ${opts.key ? `<span class="key-hint">${opts.key}</span>` : ''}
    <div class="card-name">${esc(def.name)}</div>
    <div class="card-art">${def.art}</div>
    <div class="card-type">${def.type}</div>
    <div class="card-text">${esc(def.text)}</div>
    <div class="rarity-gem" style="color:${{ common: '#cbb98f', uncommon: '#7ec3e8', rare: '#ffd166', basic: '#9a9aa5', status: '#e05252', token: '#9fe870' }[def.rarity]}">◆ ${def.rarity}</div>
  </div>`;
}
function toast(msg) {
  ui.toast = msg;
  render();
  setTimeout(() => { if (ui.toast === msg) { ui.toast = null; render(); } }, 2400);
}

// ---------- title / hero select ----------
function titleScreen() {
  const heroes = HEROES.map(h => `
    <div class="hero-card ${ui.heroId === h.id ? 'selected' : ''}" data-action="hero" data-id="${h.id}" role="button" tabindex="0">
      <div class="portrait" style="color:${h.color}">${h.glyph}</div>
      <h3>${h.name}</h3><div class="hero-title">${h.title}</div>
      <p>${h.blurb}</p>
      <div class="stats"><span>❤ ${h.hp}</span><span>⚡ ${h.energy}</span><span>🪙 ${h.gold}</span></div>
      <div class="stats" style="color:#cbb98f;font-size:13.5px"><span>${RELIC_BY_ID[h.relic].glyph} ${RELIC_BY_ID[h.relic].name}</span></div>
    </div>`).join('');
  const saved = localStorage.getItem('emberdeck-run');
  return `<div class="scene">${scenery(0)}
    <div class="title-wrap">
      <div class="game-title">EMBERDECK</div>
      <div class="game-subtitle">ASHES OF THE NINTH BELL</div>
      <div class="title-tag">A roguelike deckbuilder — climb three flooded acts, forge a deck of ${CARDS.filter(c => ['common', 'uncommon', 'rare'].includes(c.rarity)).length} cards, and silence the Ashen God.</div>
      <div class="hero-row">${heroes}</div>
      <div class="title-controls">
        <span class="asc-picker"><button data-action="asc-down" title="Lower ascension">−</button>
          <span title="${esc(ASCENSIONS[ui.ascension])}">Ascension <b>${ui.ascension}</b></span>
          <button data-action="asc-up" title="Raise ascension (win to unlock more)">+</button></span>
        <input class="seed-input" id="seed-input" placeholder="Seed (optional)" value="${esc(ui.seedText)}" maxlength="24">
        <button class="ghost-btn" data-action="daily">📅 Daily seed</button>
        <button class="big-btn" data-action="start">🔔 Begin the Climb</button>
        ${saved ? '<button class="ghost-btn" data-action="continue">↻ Continue run</button>' : ''}
        <button class="ghost-btn" data-action="help">? How to play</button>
        <button class="ghost-btn" data-action="settings">⚙ Settings</button>
      </div>
      <div class="meta-line">${meta.runs ? `Runs ${meta.runs} · Victories ${meta.wins} · Best floor ${meta.bestFloor} · Highest ascension cleared ${meta.bestAscension < 0 ? '—' : meta.bestAscension} · Enemies destroyed ${meta.kills}` : 'Your first climb. The bells are waiting.'}
      ${ui.ascension > 0 ? `<br>Ascension ${ui.ascension}: ${esc(ASCENSIONS[ui.ascension])}` : ''}</div>
    </div>
  </div>`;
}

// ---------- map ----------
function mapScreen() {
  const { nodes, boss, rows } = G.map;
  const rowH = 35, boardH = (rows + 1) * rowH + 34;
  const pos = n => ({ x: 90 + n.x * 165, y: boardH - 30 - n.row * rowH });
  let edges = '';
  for (const row of nodes) for (const n of row) {
    const a = pos(n);
    const targets = n.row === rows - 1 ? [boss] : n.next.map(c => nodes[n.row + 1][c]);
    for (const t of targets) {
      const b = pos(t);
      const lit = G.visited.has(n.id + '@' + G.act) && (G.pos === n || G.visited.has(t.id + '@' + G.act));
      edges += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${lit ? '#ffd166' : '#5a4a7a'}" stroke-width="${lit ? 3.4 : 2.2}" stroke-dasharray="${lit ? '' : '5 6'}" opacity="0.85"/>`;
    }
  }
  const reach = new Set(reachable(G).map(n => n.id));
  const nodeHtml = [...nodes.flat(), boss].map(n => {
    const p = pos(n), metaN = NODE_META[n.type];
    const cls = ['map-node', n.type, reach.has(n.id) ? 'reachable' : '', G.pos === n ? 'current' : '',
      G.visited.has(n.id + '@' + G.act) && G.pos !== n ? 'visited' : ''].join(' ');
    return `<button class="${cls}" style="left:${p.x}px;top:${p.y}px" ${reach.has(n.id) ? `data-action="node" data-id="${n.id}"` : ''}
      title="${metaN.label}${n.type === 'boss' ? ` — ${esc(ACTS[G.act].name)}` : ''}">${metaN.glyph}</button>`;
  }).join('');
  return `<div class="scene">${scenery(G.act)}${topbar()}
    <div class="act-banner"><h2>${esc(ACTS[G.act].name)}</h2><p>Choose your path upward. The boss waits at the top 👑</p></div>
    <div class="map-wrap"><div class="map-board" style="height:${boardH}px;width:680px">
      <svg viewBox="0 0 680 ${boardH}">${edges}</svg>${nodeHtml}
    </div></div>
    <div class="map-legend">${Object.values(NODE_META).map(m => `${m.glyph} ${m.label}`).join('<br>')}</div>
  </div>`;
}

// ---------- combat ----------
function statusChips(list) {
  const chips = list.filter(([, v]) => v).map(([label, v, good]) =>
    `<span class="status ${good ? 'good' : 'bad'}">${label} ${v}</span>`).join('');
  return chips ? `<div class="status-row">${chips}</div>` : '';
}
function fighterHtml(e) {
  const intent = intentInfo(G, e);
  const passive = intent.glyph !== '⚔';
  const targeting = ui.selectedCard || ui.selectedPotion !== null;
  return `<div class="fighter ${e.dead ? 'dead' : ''} ${targeting && !e.dead ? 'targetable' : ''}" data-fighter="${e.uid}" data-action="enemy" data-uid="${e.uid}">
    ${e.dead ? '' : `<span class="intent ${passive ? 'passive' : ''}" title="Intent: what ${esc(e.name)} will do next">${intent.glyph} ${esc(intent.text)}</span>`}
    <div class="body" style="color:${e.color}">${e.glyph}</div>
    <div class="shadow"></div>
    ${e.block ? `<span class="block-chip">🛡${e.block}</span>` : ''}
    <div class="name">${esc(e.name)}${e.tier === 'elite' ? ' 💀' : e.tier === 'boss' ? ' 👑' : ''}</div>
    ${hpBar(Math.max(0, e.hp), e.maxHp)}
    ${statusChips([['💪 Str', e.str, e.str > 0], ['🫠 Weak', e.weak, false], ['💢 Vuln', e.vuln, false], ['🧂 Brine', e.brine, false]])}
    <div class="flavor">${esc(e.flavor)}</div>
  </div>`;
}
function combatScreen() {
  const C = G.combat;
  const heroStatuses = statusChips([
    ['💪 Str', effectiveStr(G), effectiveStr(G) > 0], ['🤸 Dex', C.dex, C.dex > 0], ['🌵 Thorns', C.thorns, true],
    ['🌱 Regen', C.regen, true], ['👻 Intangible', C.intangible, true], ['🫠 Weak', C.weak, false],
    ['💢 Vuln', C.vuln, false], ['🧱 Frail', C.frail, false],
    ...Object.entries(C.powers).filter(([k, v]) => typeof v === 'number' && v > 0).map(([k, v]) => [`✦ ${k}`, v, true]),
  ]);
  const n = C.hand.length;
  const hand = C.hand.map((inst, i) => {
    const mid = (n - 1) / 2;
    return cardHtml(inst, { inHand: true, rot: (i - mid) * 3.2, lift: Math.abs(i - mid) * 7, z: i + 1, key: i < 9 ? i + 1 : i === 9 ? 0 : '' });
  }).join('');
  const targeting = ui.selectedCard || ui.selectedPotion !== null;
  return `<div class="scene">${scenery(G.act)}${topbar()}
    ${targeting ? '<div class="target-hint">🎯 Choose a target — Esc to cancel</div>' : ''}
    <div class="combat-log">${G.log.slice(-9).map(l => `<div>${esc(l)}</div>`).join('')}</div>
    <div class="battlefield">
      <div class="hero-side">
        <div class="fighter hero" data-fighter="hero">
          <div class="body" style="color:${G.hero.color}">${G.hero.glyph}</div>
          <div class="shadow"></div>
          ${C.block ? `<span class="block-chip">🛡${C.block}</span>` : ''}
          <div class="name">${esc(G.hero.name)}</div>
          ${hpBar(G.hp, G.maxHp)}
          ${heroStatuses}
        </div>
      </div>
      <div class="enemy-side">${C.enemies.map(fighterHtml).join('')}</div>
    </div>
    <div class="hand-zone">
      <div class="energy-orb" title="Energy: spend it to play cards"><div><div class="num">${C.energy}/${C.maxEnergy}</div><div class="lbl">Energy</div></div></div>
      <button class="pile draw-pile" data-action="pile" data-pile="draw" title="Draw pile"><span class="pile-glyph">🂠</span>${C.draw.length} Draw</button>
      <div class="hand">${hand || '<div style="color:#cbb98f;font-style:italic;padding-bottom:60px">Your hand is empty.</div>'}</div>
      <button class="pile discard-pile" data-action="pile" data-pile="discard" title="Discard pile"><span class="pile-glyph">🗑</span>${C.discard.length} Discard</button>
      <button class="pile exhaust-pile" data-action="pile" data-pile="exhaust" title="Exhausted cards"><span class="pile-glyph">🔥</span>${C.exhaustPile.length} Exhaust</button>
      <div class="turn-tag">Turn ${C.turn} · ${C.kind === 'boss' ? '👑 Boss' : C.kind === 'elite' ? '💀 Elite' : '⚔ Battle'}${C.mulligan ? ' · <button class="ghost-btn" data-action="mulligan" style="padding:2px 10px;font-size:13px">🎰 Mulligan</button>' : ''}</div>
      <button class="end-turn" data-action="end-turn">End Turn ⏭</button>
    </div>
  </div>`;
}

// ---------- reward / shop / rest / event / over ----------
function rewardScreen() {
  const R = G.reward;
  const titles = { battle: '🏆 Victory!', elite: '💀 Elite Slain!', boss: '👑 Boss Silenced!', treasure: '🎁 Treasure!' };
  const items = [];
  if (R.gold) items.push(`<button class="reward-item" data-action="reward-gold" ${R.goldTaken ? 'disabled' : ''}><span class="r-glyph">🪙</span><span>${R.gold} Gold<small>${R.goldTaken ? 'Taken' : 'Click to take'}</small></span></button>`);
  if (R.potion) { const p = POTION_BY_ID[R.potion]; items.push(`<button class="reward-item" data-action="reward-potion" ${R.potionTaken ? 'disabled' : ''}><span class="r-glyph">${p.glyph}</span><span>${esc(p.name)}<small>${esc(p.text)}${G.potions.length >= G.potionSlots ? ' · Potion belt full!' : ''}</small></span></button>`); }
  if (R.relic) { const r = RELIC_BY_ID[R.relic]; items.push(`<button class="reward-item" data-action="reward-relic" ${R.relicTaken ? 'disabled' : ''}><span class="r-glyph">${r.glyph}</span><span>${esc(r.name)} <small style="display:inline">(${r.rarity} relic)</small><small>${esc(r.text)}</small></span></button>`); }
  const bossRelics = R.bossRelics?.length ? `<h3 style="text-align:center;color:#ffd98a;margin:14px 0 8px">Choose a boss relic</h3>
    <div class="reward-list">${R.bossRelics.map(id => { const r = RELIC_BY_ID[id]; return `<button class="reward-item" data-action="reward-boss-relic" data-id="${id}" ${R.bossRelicTaken ? 'disabled' : ''}><span class="r-glyph">${r.glyph}</span><span>${esc(r.name)}<small>${esc(r.text)}</small></span></button>`; }).join('')}</div>` : '';
  const cards = R.cards.length ? `<h3 style="text-align:center;color:#ffd98a;margin:14px 0 10px">${R.cardTaken ? 'Card added to your deck' : 'Choose a card for your deck'}</h3>
    <div class="card-row">${R.cards.map(c => cardHtml(c, { static: true, pick: !R.cardTaken })).join('')}</div>
    ${R.cardTaken ? '' : '<div style="text-align:center;margin-top:10px"><button class="ghost-btn" data-action="reward-skip-card">Skip card</button></div>'}` : '';
  return `<div class="scene">${scenery(G.act)}${topbar()}
    <div class="center-wrap"><div class="panel" style="width:min(860px,96vw)">
      <h2>${titles[R.kind]}</h2>
      <div class="sub">${R.kind === 'boss' ? (G.act >= 2 ? 'The Ashen God is silent. The bells ring true.' : 'The way up opens. You will heal on the stairs.') : 'Spoils of the climb — take what you need.'}</div>
      <div class="reward-list">${items.join('')}</div>
      ${bossRelics}${cards}
      <button class="big-btn" data-action="reward-done">${R.kind === 'boss' && G.act < 2 ? '⬆ Climb to the next act' : '🗺 Back to the map'}</button>
    </div></div>
  </div>`;
}
function shopScreen() {
  const S = G.shop;
  const slot = (inner, price, action, i, sold) => `<div class="shop-slot ${sold ? 'sold' : ''}">${inner}
    <button class="price-tag ${G.gold < price ? 'cant' : ''}" data-action="${action}" data-i="${i}" ${sold ? 'disabled' : ''}>${sold ? 'SOLD' : `🪙 ${price}`}</button></div>`;
  return `<div class="scene">${scenery(G.act)}${topbar()}
    <div class="center-wrap"><div class="panel" style="width:min(1020px,97vw)">
      <h2>🛒 The Drowned Merchant</h2>
      <div class="sub">"Everything must go. The tide insists." — You have 🪙 ${G.gold}</div>
      <div class="shop-grid">
        ${S.cards.map((c, i) => slot(cardHtml(c, { static: true }), c.price, 'buy-card', i, c.sold)).join('')}
      </div>
      <div class="reward-list">
        ${S.relics.map((r, i) => { const d = RELIC_BY_ID[r.id]; return `<button class="reward-item" data-action="buy-relic" data-i="${i}" ${r.sold || G.gold < r.price ? 'disabled' : ''}><span class="r-glyph">${d.glyph}</span><span>${esc(d.name)}<small>${esc(d.text)}</small></span><span style="margin-left:auto" class="gold">🪙 ${r.sold ? 'SOLD' : r.price}</span></button>`; }).join('')}
        ${S.potions.map((p, i) => { const d = POTION_BY_ID[p.id]; return `<button class="reward-item" data-action="buy-potion" data-i="${i}" ${p.sold || G.gold < p.price ? 'disabled' : ''}><span class="r-glyph">${d.glyph}</span><span>${esc(d.name)}<small>${esc(d.text)}</small></span><span style="margin-left:auto" class="gold">🪙 ${p.sold ? 'SOLD' : p.price}</span></button>`; }).join('')}
        <button class="reward-item" data-action="buy-remove" ${S.removeUsed || G.gold < G.removeCost ? 'disabled' : ''}><span class="r-glyph">✂</span><span>Card Removal Service<small>Remove a card from your deck, forever.</small></span><span style="margin-left:auto" class="gold">🪙 ${S.removeUsed ? 'USED' : G.removeCost}</span></button>
      </div>
      <button class="big-btn" data-action="leave">🗺 Leave the shop</button>
    </div></div>
  </div>`;
}
function restScreen() {
  const healAmt = Math.round(G.maxHp * (G.ascension >= 5 ? 0.26 : 0.35));
  const canSmith = !G.relics.includes('fusion_hammer');
  return `<div class="scene">${scenery(G.act)}${topbar()}
    <div class="center-wrap"><div class="panel" style="width:min(620px,95vw)">
      <div class="event-art">🔥</div>
      <h2>Rest Site</h2>
      <div class="sub">A dry ledge, a small fire, the sound of bells far above. Choose one.</div>
      <button class="big-btn" data-action="rest-heal">😴 Rest<small>Heal ${healAmt} HP (${G.hp} → ${Math.min(G.maxHp, G.hp + healAmt)})</small></button>
      <button class="big-btn" data-action="rest-smith" ${canSmith ? '' : 'disabled'}>🔨 Smith<small>${canSmith ? 'Upgrade a card in your deck' : 'Fusion Hammer: you cannot Smith'}</small></button>
      <button class="big-btn" data-action="rest-dig">⛏ Dig<small>Chance to find a relic in the rubble</small></button>
      <button class="big-btn" data-action="rest-lift">🏋 Lift<small>Gain 1 Strength in every combat (permanent relic: Whetstone)</small></button>
    </div></div>
  </div>`;
}
function eventScreen() {
  const E = G.event;
  return `<div class="scene">${scenery(G.act)}${topbar()}
    <div class="center-wrap"><div class="panel" style="width:min(680px,95vw)">
      <div class="event-art">${E.glyph}</div>
      <h2>${esc(E.name)}</h2>
      <div class="event-text">${esc(E.text)}</div>
      ${E.resolved ? `<div class="event-text" style="color:#ffd98a">${esc(E.resolved)}</div>
        <button class="big-btn" data-action="leave">🗺 Continue</button>`
      : E.choices.map((c, i) => `<button class="big-btn" data-action="event-choice" data-i="${i}">${esc(c.label)}<small>${esc(c.sub)}</small></button>`).join('')}
    </div></div>
  </div>`;
}
function overScreen() {
  const win = G.over === 'victory';
  const mins = Math.max(1, Math.round((Date.now() - G.stats.startTime) / 60000));
  const rows = [
    ['Hero', `${G.hero.glyph} ${G.hero.name}`], ['Ascension', G.ascension], ['Seed', G.seedText],
    ['Act reached', ['I', 'II', 'III'][G.act]], ['Floors climbed', G.stats.floors],
    ['Enemies destroyed', G.stats.kills], ['Elites slain', G.stats.elites], ['Bosses silenced', G.stats.bosses],
    ['Cards played', G.stats.cardsPlayed], ['Deck size', G.deck.length], ['Relics', G.relics.length],
    ['Damage dealt', G.stats.damageDealt], ['Damage taken', G.stats.damageTaken],
    ['Gold earned', G.stats.goldEarned], ['Time', `${mins} min`],
    ['Score', G.stats.floors * 10 + G.stats.kills * 5 + G.stats.elites * 40 + G.stats.bosses * 150 + (win ? 500 + G.ascension * 100 : 0)],
  ];
  return `<div class="scene">${scenery(win ? 0 : 2)}
    <div class="center-wrap"><div class="panel" style="width:min(640px,95vw)">
      <div class="${win ? 'victory-title' : 'defeat-title'}">${win ? '🔔 VICTORY' : '💀 THE BELLS FALL SILENT'}</div>
      <div class="sub">${win ? 'The Ninth Bell rings true over a waking city. You are the Emberdeck.' : `${esc(G.hero.name)} joins the drowned choir. The climb remembers you.`}</div>
      <table class="stats-table">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <button class="big-btn" data-action="again">🔔 Climb Again</button>
      <button class="ghost-btn" data-action="deck" style="width:100%">🂠 View final deck (${G.deck.length} cards)</button>
    </div></div>
  </div>`;
}

// ---------- modals ----------
function modalHtml() {
  if (!ui.modal) return '';
  const close = '<button class="big-btn" data-action="close-modal">Close (Esc)</button>';
  let body = '';
  if (ui.modal === 'deck' || ui.modal === 'pile') {
    const cards = ui.modal === 'deck' ? [...G.deck] : [...G.combat[ui.pile === 'draw' ? 'draw' : ui.pile === 'discard' ? 'discard' : 'exhaustPile']];
    cards.sort((a, b) => CARD_BY_ID[a.id].name.localeCompare(CARD_BY_ID[b.id].name));
    body = `<h2>${ui.modal === 'deck' ? `🂠 Your Deck (${cards.length})` : `${ui.pile} pile (${cards.length})`}</h2>
      <div class="sub">${ui.modal === 'pile' && ui.pile === 'draw' ? 'Shown in alphabetical order — the draw order stays secret.' : 'Click outside or press Esc to close.'}</div>
      <div class="deck-grid">${cards.map(c => cardHtml(c, { static: true })).join('') || '<p>Empty.</p>'}</div>${close}`;
  } else if (ui.modal === 'pick') {
    const pick = G.pendingPick;
    const cards = G.deck.filter(c => pick.kind === 'smith' ? !c.up && CARD_BY_ID[c.id].rarity !== 'status' : true);
    body = `<h2>${pick.kind === 'smith' ? '🔨 Choose a card to upgrade' : '✂ Choose a card to remove'}</h2>
      <div class="deck-grid">${cards.map(c => cardHtml(c, { static: true, pick: true })).join('')}</div>
      ${pick.kind === 'smith' ? '' : close}`;
  } else if (ui.modal === 'scry') {
    const pile = G.combat.scryPile || [];
    body = `<h2>🔮 Scry</h2><div class="sub">Click cards to discard them from the top of your draw pile, then confirm.</div>
      <div class="card-row">${pile.map(c => `<div style="opacity:${ui.scryDiscard.has(c.uid) ? 0.35 : 1}">${cardHtml(c, { static: true, pick: true })}</div>`).join('')}</div>
      <button class="big-btn" data-action="scry-confirm">Confirm (${ui.scryDiscard.size} discarded)</button>`;
  } else if (ui.modal === 'mulligan') {
    body = `<h2>🎰 Gambling Chip</h2><div class="sub">Click cards to discard, then redraw that many.</div>
      <div class="card-row">${G.combat.hand.map(c => `<div style="opacity:${ui.mulliganDiscard.has(c.uid) ? 0.35 : 1}">${cardHtml(c, { static: true, pick: true })}</div>`).join('')}</div>
      <button class="big-btn" data-action="mulligan-confirm">Redraw ${ui.mulliganDiscard.size} card${ui.mulliganDiscard.size === 1 ? '' : 's'}</button>`;
  } else if (ui.modal === 'help') {
    body = `<h2>🔔 How to Play</h2><div class="help-cols">
      <div><b>Goal.</b> Climb 3 acts of branching maps. Beat each act's boss 👑; silence the Ashen God to win. Death ends the run — but unlocks and records persist.</div>
      <div><b>Combat.</b> Each turn: ⚡ Energy refills, draw 5 cards. Play cards, then End Turn. Enemy <b>intent</b> badges show exactly what they will do next.</div>
      <div><b>Block 🛡</b> absorbs damage and expires next turn. <b>Weak 🫠</b> −25% attack damage. <b>Vulnerable 💢</b> +50% damage taken. <b>Brine 🧂</b> corrodes HP each turn, ignoring Block. <b>Frail 🧱</b> −25% Block gained.</div>
      <div><b>Deckbuilding.</b> After battles, add 1 of 3 cards (or skip — a lean deck is a strong deck). Elites 💀 drop relics. Rest 🔥 to heal or Smith (upgrade). Shops 🛒 sell cards, relics, potions and card removal.</div>
      <div><b>Keys.</b> <kbd>1</kbd>–<kbd>0</kbd> play a card · <kbd>Space</kbd> end turn · <kbd>D</kbd> deck · <kbd>H</kbd> help · <kbd>Esc</kbd> cancel/close. Click a card, then click its target.</div>
      <div><b>Ascension.</b> Win to unlock harder climbs (up to 10). <b>Seeds</b> reproduce a run exactly — share them, or take the Daily seed.</div>
      <div><b>Content.</b> 3 heroes · ${CARDS.filter(c => ['common', 'uncommon', 'rare'].includes(c.rarity)).length} collectible cards · 22 enemy kinds · 32 relics · 14 potions · 12 events · 3 bosses.</div>
      <div><b>Potions</b> 🧪 are free actions — click one in the top bar any time in combat. Fairy in a Bottle works on its own.</div>
    </div>${close}`;
  } else if (ui.modal === 'settings') {
    const row = (label, key) => `<div class="settings-row"><span>${label}</span><button class="toggle ${settings[key] ? 'on' : ''}" data-action="toggle" data-key="${key}" aria-label="${label}"></button></div>`;
    body = `<h2>⚙ Settings</h2>
      ${row('🔊 Sound effects', 'sound')}${row('🎵 Ambient bells (music)', 'music')}${row('📳 Screen shake', 'shake')}
      <div class="settings-row"><span>🔈 Volume</span><input type="range" id="vol" min="0" max="100" value="${Math.round(settings.volume * 100)}"></div>
      ${close}`;
  }
  return `<div class="modal-backdrop" data-action="backdrop"><div class="panel modal">${body}</div></div>`;
}

function render() {
  const screen = !G ? 'title' : G.over && G.screen === 'over' ? 'over' : G.screen;
  app.innerHTML =
    (screen === 'title' ? titleScreen()
    : screen === 'map' ? mapScreen()
    : screen === 'combat' ? combatScreen()
    : screen === 'reward' ? rewardScreen()
    : screen === 'shop' ? shopScreen()
    : screen === 'rest' ? restScreen()
    : screen === 'event' ? eventScreen()
    : overScreen())
    + modalHtml()
    + (ui.toast ? `<div class="toast">${esc(ui.toast)}</div>` : '');
  const logEl = app.querySelector('.combat-log');
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
  if (G && G.combat?.scryPile && ui.modal !== 'scry' && G.screen === 'combat') { ui.modal = 'scry'; render(); return; }
  drainFx();
  saveRun();
  statusEl.textContent = G ? `${G.hero.name}, ${G.hp} of ${G.maxHp} HP, floor ${G.floor}, screen ${screen}` : 'Emberdeck title screen';
}

// Floating combat numbers + sound, from the engine fx queue.
function drainFx() {
  if (!G || !G.fx.length) return;
  const events = G.fx.splice(0);
  let delay = 0;
  for (const e of events) {
    const anchor = app.querySelector(`[data-fighter="${e.target}"]`) || app.querySelector('[data-fighter="hero"]');
    sfx(e.kind);
    if (anchor && e.text) {
      const span = document.createElement('span');
      span.className = 'float-num';
      span.textContent = e.text;
      span.style.color = { hit: '#ffd166', hurt: '#ff7a6b', heal: '#9fe870', block: '#7ec3e8', blockHit: '#7ec3e8', gold: '#ffd166', energy: '#ffb347', brine: '#7ee8d8', thorns: '#9fe870', debuff: '#d8b4fe', buff: '#c9f2ae' }[e.kind] || '#fff';
      span.style.left = `${38 + Math.random() * 26}%`;
      span.style.top = `${8 + delay * 4}%`;
      span.style.animationDelay = `${delay * 0.09}s`;
      anchor.appendChild(span);
      setTimeout(() => span.remove(), 1400 + delay * 90);
      delay++;
    }
    if ((e.kind === 'hurt' || (e.kind === 'hit' && e.amount >= 14)) && settings.shake) {
      const scene = app.querySelector('.scene');
      if (scene) { scene.classList.remove('shake'); void scene.offsetWidth; scene.classList.add('shake'); }
    }
    if (e.kind === 'die') {
      const el = app.querySelector(`[data-fighter="${e.target}"] .body`);
      if (el) el.classList.add('hit-flash');
    }
  }
}

// ---------- save / continue ----------
function saveRun() {
  if (!G || G.over || params.has('shot')) return;
  try {
    const { rng, fx, ...rest } = G;
    localStorage.setItem('emberdeck-run', JSON.stringify({ ...rest, visited: [...G.visited] }));
  } catch { /* storage full/blocked */ }
}
function loadRun() {
  try {
    const raw = localStorage.getItem('emberdeck-run');
    if (!raw) return false;
    G = JSON.parse(raw);
    G.visited = new Set(G.visited);
    G.rng = makeRng(hashSeed(G.seedText + ':' + G.floor + ':' + G.act));
    G.fx = [];
    return true;
  } catch { return false; }
}
function finishRunIfOver() {
  if (G && G.over && !G.recorded) {
    G.recorded = true;
    recordRun(meta, G);
    localStorage.removeItem('emberdeck-run');
    sfx(G.over === 'victory' ? 'victory' : 'defeat');
    if (G.over === 'defeat') G.screen = 'over';
  }
}

// ---------- actions ----------
function afterAction() { finishRunIfOver(); render(); }
function tryPlay(inst, target) {
  const err = playCard(G, inst, target);
  if (err) { toast(`⚠ ${err}`); return; }
  ui.selectedCard = null;
  afterAction();
}
const actions = {
  hero: el => { ui.heroId = el.dataset.id; sfx('click'); render(); },
  'asc-up': () => { ui.ascension = Math.min(meta.unlockedAscension, ui.ascension + 1); if (ui.ascension >= meta.unlockedAscension) toast(`Win at Ascension ${meta.unlockedAscension} to unlock more`); render(); },
  'asc-down': () => { ui.ascension = Math.max(0, ui.ascension - 1); render(); },
  daily: () => { ui.seedText = 'daily-' + new Date().toISOString().slice(0, 10); render(); },
  start: () => {
    const seedInput = document.getElementById('seed-input');
    ui.seedText = seedInput ? seedInput.value.trim() : ui.seedText;
    G = createRun(ui.heroId, ui.ascension, ui.seedText || undefined);
    ui.selectedCard = null; ui.modal = null;
    sfx('bell'); startMusic(0);
    afterAction();
  },
  continue: () => { if (loadRun()) { startMusic(G.act); afterAction(); } else toast('No saved run'); },
  again: () => { G = null; ui.screen = 'title'; stopMusic(); render(); },
  node: el => {
    const node = el.dataset.id === 'boss' ? G.map.boss : G.map.nodes.flat().find(n => n.id === el.dataset.id);
    if (!node || !reachable(G).includes(node)) return;
    sfx('click');
    enterNode(G, node);
    afterAction();
  },
  card: el => {
    const inst = G.combat.hand.find(c => c.uid === Number(el.dataset.uid));
    if (!inst) return;
    const err = canPlay(G, inst);
    if (err) { toast(`⚠ ${err}`); return; }
    const def = cardDef(inst);
    const foes = G.combat.enemies.filter(e => !e.dead);
    if (needsTarget(def) && foes.length > 1) {
      ui.selectedCard = ui.selectedCard === inst.uid ? null : inst.uid;
      ui.selectedPotion = null;
      render();
    } else tryPlay(inst, foes[0]);
  },
  enemy: el => {
    const target = G.combat?.enemies.find(e => e.uid === Number(el.dataset.uid) && !e.dead);
    if (!target) return;
    if (ui.selectedCard) {
      const inst = G.combat.hand.find(c => c.uid === ui.selectedCard);
      if (inst) tryPlay(inst, target);
    } else if (ui.selectedPotion !== null) {
      const err = usePotion(G, ui.selectedPotion, target);
      ui.selectedPotion = null;
      if (err) toast(`⚠ ${err}`); else afterAction();
    }
  },
  potion: el => {
    const i = Number(el.dataset.i);
    if (!G.combat || G.screen !== 'combat') { toast('Potions are for combat'); return; }
    const def = POTION_BY_ID[G.potions[i]];
    const foes = G.combat.enemies.filter(e => !e.dead);
    if (def.fx.some(f => ['dmg', 'weak', 'vuln', 'brine'].includes(f[0])) && foes.length > 1) {
      ui.selectedPotion = ui.selectedPotion === i ? null : i;
      ui.selectedCard = null;
      render();
    } else {
      const err = usePotion(G, i, foes[0]);
      if (err) toast(`⚠ ${err}`); else afterAction();
    }
  },
  'end-turn': () => { ui.selectedCard = null; ui.selectedPotion = null; sfx('turn'); endTurn(G); afterAction(); },
  mulligan: () => { ui.modal = 'mulligan'; ui.mulliganDiscard = new Set(); render(); },
  'mulligan-confirm': () => {
    const C = G.combat;
    const n = ui.mulliganDiscard.size;
    C.hand = C.hand.filter(c => { if (ui.mulliganDiscard.has(c.uid)) { C.discard.push(c); return false; } return true; });
    drawCards(G, n);
    C.mulligan = false;
    ui.modal = null;
    afterAction();
  },
  'scry-confirm': () => { resolveScry(G, [...ui.scryDiscard]); ui.scryDiscard = new Set(); ui.modal = null; afterAction(); },
  'pick-card': el => {
    const uidN = Number(el.dataset.uid);
    if (ui.modal === 'scry') { ui.scryDiscard.has(uidN) ? ui.scryDiscard.delete(uidN) : ui.scryDiscard.add(uidN); render(); return; }
    if (ui.modal === 'mulligan') { ui.mulliganDiscard.has(uidN) ? ui.mulliganDiscard.delete(uidN) : ui.mulliganDiscard.add(uidN); render(); return; }
    if (G.screen === 'reward' && !G.reward.cardTaken) {
      const card = G.reward.cards.find(c => c.uid === uidN);
      if (card) { G.deck.push({ id: card.id, up: card.up, uid: card.uid }); G.reward.cardTaken = true; sfx('buff'); }
      afterAction(); return;
    }
    if (G.pendingPick) {
      const pick = G.pendingPick;
      if (pick.kind === 'smith') { smith(G, uidN); sfx('buff'); toast('🔨 Card upgraded!'); G.screen = 'map'; }
      else { G.deck = G.deck.filter(c => c.uid !== uidN); toast('✂ Card removed'); if (pick.then === 'shop') G.screen = 'shop'; else if (pick.then === 'event') { G.screen = 'event'; G.event.resolved = (G.event.resolved || '') + ' Card removed.'; } }
      G.pendingPick = null;
      ui.modal = null;
      afterAction();
    }
  },
  'reward-gold': () => { gainGold(G, G.reward.gold); G.reward.goldTaken = true; sfx('gold'); afterAction(); },
  'reward-potion': () => {
    if (G.potions.length >= G.potionSlots) { toast('🧪 Potion belt full — use or skip it'); return; }
    G.potions.push(G.reward.potion); G.reward.potionTaken = true; sfx('heal'); afterAction();
  },
  'reward-relic': () => { G.relics.push(G.reward.relic); G.reward.relicTaken = true; sfx('victory'); afterAction(); },
  'reward-boss-relic': el => { G.relics.push(el.dataset.id); G.reward.bossRelicTaken = true; sfx('victory'); afterAction(); },
  'reward-skip-card': () => { G.reward.cardTaken = true; afterAction(); },
  'reward-done': () => { afterReward(G); startMusic(G.act); afterAction(); },
  'buy-card': el => { const c = G.shop.cards[Number(el.dataset.i)]; if (G.gold < c.price) return toast('🪙 Not enough gold'); G.gold -= c.price; c.sold = true; G.deck.push({ id: c.id, up: c.up, uid: c.uid }); sfx('gold'); afterAction(); },
  'buy-relic': el => { const r = G.shop.relics[Number(el.dataset.i)]; if (G.gold < r.price) return toast('🪙 Not enough gold'); G.gold -= r.price; r.sold = true; G.relics.push(r.id); sfx('victory'); afterAction(); },
  'buy-potion': el => { const p = G.shop.potions[Number(el.dataset.i)]; if (G.gold < p.price) return toast('🪙 Not enough gold'); if (G.potions.length >= G.potionSlots) return toast('🧪 Potion belt full'); G.gold -= p.price; p.sold = true; G.potions.push(p.id); sfx('gold'); afterAction(); },
  'buy-remove': () => { if (G.gold < G.removeCost) return toast('🪙 Not enough gold'); G.gold -= G.removeCost; G.removeCost += 25; G.shop.removeUsed = true; G.pendingPick = { kind: 'remove', then: 'shop' }; ui.modal = 'pick'; afterAction(); },
  leave: () => { G.screen = 'map'; G.event = null; G.shop = null; afterAction(); },
  'rest-heal': () => { restHeal(G); sfx('heal'); G.screen = 'map'; afterAction(); },
  'rest-smith': () => { G.pendingPick = { kind: 'smith', then: 'map' }; ui.modal = 'pick'; render(); },
  'rest-dig': () => {
    if (G.rng.chance(0.55)) { const r = randomRelic(G); if (r) { G.relics.push(r); toast(`⛏ Found ${RELIC_BY_ID[r].glyph} ${RELIC_BY_ID[r].name}!`); } else { gainGold(G, 60); toast('⛏ Found 60 Gold'); } }
    else toast('⛏ Nothing but rubble and old bones.');
    G.screen = 'map'; afterAction();
  },
  'rest-lift': () => {
    if (!G.relics.includes('whetstone')) { G.relics.push('whetstone'); toast('🏋 Gained Whetstone: +1 Strength each combat'); }
    else { G.maxHp += 4; G.hp += 4; toast('🏋 +4 Max HP'); }
    G.screen = 'map'; afterAction();
  },
  'event-choice': el => {
    const choice = G.event.choices[Number(el.dataset.i)];
    const msg = resolveEvent(G, choice.out);
    if (G.screen === 'combat') { afterAction(); return; } // vault elite ambush
    G.event.resolved = msg;
    if (G.pendingPick) ui.modal = 'pick';
    sfx('click');
    afterAction();
  },
  deck: () => { if (G) { ui.modal = 'deck'; render(); } },
  pile: el => { ui.modal = 'pile'; ui.pile = el.dataset.pile; render(); },
  help: () => { ui.modal = 'help'; render(); },
  settings: () => { ui.modal = 'settings'; render(); },
  toggle: el => {
    const key = el.dataset.key;
    settings[key] = !settings[key];
    if (key === 'music') settings.music ? startMusic(G?.act || 0) : stopMusic();
    render();
  },
  'close-modal': () => { if (ui.modal !== 'scry' && ui.modal !== 'mulligan') { ui.modal = null; render(); } },
  backdrop: (el, ev) => { if (ev.target === el && ui.modal !== 'scry' && ui.modal !== 'mulligan' && ui.modal !== 'pick') { ui.modal = null; render(); } },
};
app.addEventListener('click', ev => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, ev);
});
app.addEventListener('input', ev => {
  if (ev.target.id === 'vol') setVolume(Number(ev.target.value) / 100);
  if (ev.target.id === 'seed-input') ui.seedText = ev.target.value;
});
document.addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  if (ev.key === 'Escape') {
    if (ui.modal && ui.modal !== 'scry' && ui.modal !== 'mulligan') { ui.modal = null; render(); }
    else if (ui.selectedCard || ui.selectedPotion !== null) { ui.selectedCard = null; ui.selectedPotion = null; render(); }
    return;
  }
  if (!G || ui.modal) return;
  if (ev.key === ' ' || ev.key === 'Enter') {
    if (G.screen === 'combat') { ev.preventDefault(); actions['end-turn'](); }
  } else if (/^[0-9]$/.test(ev.key) && G.screen === 'combat') {
    const i = ev.key === '0' ? 9 : Number(ev.key) - 1;
    const inst = G.combat.hand[i];
    if (inst) {
      const err = canPlay(G, inst);
      if (err) toast(`⚠ ${err}`);
      else {
        const foes = G.combat.enemies.filter(e => !e.dead);
        if (needsTarget(cardDef(inst)) && foes.length > 1) { ui.selectedCard = inst.uid; render(); }
        else tryPlay(inst, foes[0]);
      }
    }
  } else if (ev.key === 'd' || ev.key === 'D') actions.deck();
  else if (ev.key === 'h' || ev.key === 'H') actions.help();
});

// ---------- screenshot staging (?shot=...): real game states, staged deterministically ----------
function stageShot(kind) {
  const seed = params.get('seed') || 'emberdeck';
  if (kind === 'title') { ui.heroId = 'oracle'; render(); return; }
  G = createRun('warden', 0, seed);
  if (kind === 'map') {
    // Walk a plausible path up the map so visited/reachable states show.
    let node = G.map.nodes[0][1];
    for (let r = 0; r < 6; r++) {
      G.visited.add(node.id + '@0');
      G.pos = node; G.floor++;
      node = G.map.nodes[r + 1][node.next[0]];
    }
    G.hp = 64; G.gold = 187;
    G.relics.push('brass_lantern', 'kunai');
    G.potions.push('fire_potion', 'swift_potion');
    G.screen = 'map';
  } else if (kind === 'combat' || kind === 'boss') {
    G.floor = kind === 'boss' ? 15 : 9;
    G.hp = 58; G.gold = 213;
    G.relics.push('brass_lantern', 'kunai', 'bronze_scales');
    G.potions.push('fire_potion', 'energy_potion');
    G.deck.push(...['ember_arc', 'stoke', 'anvil_drop', 'flame_barrier', 'war_cry', 'heavy_blade'].map(id => ({ id, up: false, uid: 9000 + id.length })));
    enterNode(G, kind === 'boss' ? G.map.boss : { ...G.map.nodes[8][1], type: 'elite' });
    const C = G.combat;
    if (kind === 'combat') {
      C.enemies = [spawnEnemy(G, 'bell_golem'), spawnEnemy(G, 'ash_witch')];
      C.enemies[0].hp = 47; C.enemies[0].vuln = 2; C.enemies[0].intent = ['atk', 13, 1];
      C.enemies[1].hp = 39; C.enemies[1].brine = 4; C.enemies[1].intent = ['debuff', 'weak', 2];
    } else {
      C.enemies[0].hp = 142; C.enemies[0].vuln = 1; C.enemies[0].str = 3; C.enemies[0].intent = ['atk', 8, 3];
    }
    C.hand = ['ember_arc', 'stoke', 'bulwark', 'strike', 'lantern_oil', 'body_slam'].map((id, i) => ({ id, up: id === 'strike', uid: 8000 + i }));
    C.energy = 3; C.block = 12; C.str = 2; C.thorns = 3; C.turn = 3;
    G.log = ['🔔 The bells toll somewhere above.', '♨ You play Stoke the Furnace. +2 Strength', '🛡 You gain 12 Block.', kind === 'boss' ? '👑 The Ninth Bell intends to attack for 9 ×3.' : '🔔 Bell Golem intends to attack for 11.'];
  } else if (kind === 'reward') {
    G.floor = 10; G.hp = 49; G.gold = 96;
    G.relics.push('brass_lantern');
    G.potions.push('block_potion');
    enterNode(G, { ...G.map.nodes[9][2], type: 'elite' });
    G.combat.enemies.forEach(e => { e.hp = 0; e.dead = true; });
    G.combat.over = true;
    // Build the elite reward directly through the same shape makeReward produces.
    G.reward = {
      kind: 'elite', gold: 57, goldTaken: false,
      cards: [{ id: 'immolation', up: false, uid: 7001 }, { id: 'entrench', up: true, uid: 7002 }, { id: 'juggernaut', up: false, uid: 7003 }],
      cardTaken: false, potion: 'duplication_potion', relic: 'dead_branch', bossRelics: null,
    };
    G.screen = 'reward';
  }
  render();
}

if (params.has('shot')) stageShot(params.get('shot'));
else render();
