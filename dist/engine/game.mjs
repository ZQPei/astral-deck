import {
  BOSS_BLINDS,
  DECKS,
  ENHANCEMENTS,
  HAND_ORDER,
  HAND_TYPES,
  JOKERS,
  JOKER_MAP,
  RANKS,
  SKIP_TAGS,
  SUIT_LIST,
  SUITS,
  TAROTS,
  TAROT_MAP,
  anteBaseScore,
  rankChips,
  rankLabel,
} from './data.mjs';
import { evaluatePokerHand } from './poker.mjs';

export const MAX_JOKERS = 5;
export const MAX_TAROTS = 2;

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

export function dailySeedString(now = Date.now()) {
  const bj = new Date(now + 8 * 60 * 60 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bj.getUTCDate()).padStart(2, '0');
  return `DAILY-${y}${m}${d}`;
}

function nextRand(state) {
  let a = (state.rng + 0x6d2b79f5) | 0;
  state.rng = a >>> 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pickRandom(state, items) {
  return items[Math.floor(nextRand(state) * items.length)];
}

function shuffleInPlace(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createStandardDeck() {
  const cards = [];
  let seq = 1;
  for (const suit of SUIT_LIST) {
    for (const rank of RANKS) {
      cards.push({
        id: 'c' + (seq++),
        suit,
        rank,
        enhancement: 'none',
      });
    }
  }
  return cards;
}

export function handStats(state, handId) {
  const base = HAND_TYPES[handId];
  const level = state.handLevels[handId] || 1;
  return {
    level,
    chips: base.baseChips + (level - 1) * base.addChips,
    mult: base.baseMult + (level - 1) * base.addMult,
  };
}

function makeJokerInstance(jokerId, seq) {
  const def = JOKER_MAP[jokerId];
  return {
    uid: 'j' + seq,
    id: def.id,
    name: def.name,
    rarity: def.rarity,
    cost: def.cost,
    sellValue: Math.max(1, Math.floor(def.cost / 2)),
    icon: def.icon,
    desc: def.desc,
    // Dynamic scaling state
    bonusMult: 0,
    xMult: 1,
  };
}

function pickShopJokerDef(state, ownedIds, allowRare = true) {
  const roll = nextRand(state);
  let rarity = 'common';
  if (allowRare && roll > 0.84) rarity = 'rare';
  else if (roll > 0.54) rarity = 'uncommon';

  let pool = JOKERS.filter(j => j.rarity === rarity && !ownedIds.has(j.id));
  if (!pool.length) pool = JOKERS.filter(j => !ownedIds.has(j.id));
  if (!pool.length) pool = JOKERS;
  return pickRandom(state, pool);
}

function createBlindsForAnte(state, ante) {
  const base = anteBaseScore(ante);
  const bossPool = BOSS_BLINDS.filter(b => !state.seenBosses.includes(b.id));
  const boss = pickRandom(state, bossPool.length ? bossPool : BOSS_BLINDS);
  state.seenBosses.push(boss.id);
  if (state.seenBosses.length >= BOSS_BLINDS.length) state.seenBosses = [boss.id];

  const skipSmall = pickRandom(state, SKIP_TAGS);
  const skipBig = pickRandom(state, SKIP_TAGS.filter(t => t.id !== skipSmall.id));

  return [
    {
      index: 0,
      kind: 'small',
      name: '小盲注',
      targetScore: Math.round(base * 1.0),
      reward: 3,
      skipTag: skipSmall,
      boss: null,
      status: 'current', // 'current' | 'defeated' | 'skipped' | 'upcoming'
    },
    {
      index: 1,
      kind: 'big',
      name: '大盲注',
      targetScore: Math.round(base * 1.5),
      reward: 4,
      skipTag: skipBig,
      boss: null,
      status: 'upcoming',
    },
    {
      index: 2,
      kind: 'boss',
      name: `Boss · ${boss.name}`,
      targetScore: Math.round(base * boss.mult),
      reward: 5,
      skipTag: null,
      boss,
      status: 'upcoming',
    },
  ];
}

function effectiveHandSize(state, boss = null) {
  let size = state.baseHandSize;
  for (const j of state.jokers) {
    if (j.id === 'juggler') size += 1;
  }
  if (boss?.handSizeDelta) size += boss.handSizeDelta;
  return Math.max(4, size);
}

function effectiveDiscards(state, boss = null) {
  if (boss?.discardsOverride !== undefined) return boss.discardsOverride;
  let d = state.baseDiscards;
  for (const j of state.jokers) {
    if (j.id === 'juggler') d += 1;
  }
  return d;
}

function effectiveHands(state, boss = null) {
  if (boss?.handsOverride !== undefined) return boss.handsOverride;
  return state.baseHands;
}

function drawUpToHandSize(state) {
  const boss = state.blinds[state.blindIndex]?.boss || null;
  const maxHand = effectiveHandSize(state, boss);
  while (state.hand.length < maxHand && state.drawPile.length > 0) {
    state.hand.push(state.drawPile.pop());
  }
}

export function sortHand(hand, mode = 'rank') {
  const suitOrder = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
  return [...hand].sort((a, b) => {
    if (mode === 'suit') {
      return suitOrder[a.suit] - suitOrder[b.suit] || b.rank - a.rank;
    }
    return b.rank - a.rank || suitOrder[a.suit] - suitOrder[b.suit];
  });
}

function generateShopItems(state) {
  const items = [];
  const ownedJokerIds = new Set(state.jokers.map(j => j.id));
  const pickedShopJokers = new Set(ownedJokerIds);

  // 2 Jokers
  for (let i = 0; i < 2; i++) {
    const def = pickShopJokerDef(state, pickedShopJokers, true);
    pickedShopJokers.add(def.id);
    items.push({
      uid: 'shop-' + (state.nextUid++),
      kind: 'joker',
      id: def.id,
      name: def.name,
      rarity: def.rarity,
      icon: def.icon,
      cost: def.cost,
      desc: def.desc,
      sold: false,
    });
  }

  // 1 Planet card
  const handId = pickRandom(state, HAND_ORDER);
  const handDef = HAND_TYPES[handId];
  items.push({
    uid: 'shop-' + (state.nextUid++),
    kind: 'planet',
    id: handId,
    name: `${handDef.planet}（${handDef.name}）`,
    rarity: 'planet',
    icon: '🪐',
    cost: 3,
    desc: `永久升级「${handDef.name}」：+${handDef.addChips} 筹码，+${handDef.addMult} 倍率`,
    sold: false,
  });

  // 1 Tarot card
  const tarot = pickRandom(state, TAROTS);
  items.push({
    uid: 'shop-' + (state.nextUid++),
    kind: 'tarot',
    id: tarot.id,
    name: `秘术 · ${tarot.name}`,
    rarity: 'tarot',
    icon: tarot.icon,
    cost: tarot.cost,
    desc: tarot.desc,
    sold: false,
  });

  return items;
}

export function createRun({ deckId = 'red', seedText = '', isDaily = false } = {}) {
  const deckDef = DECKS[deckId] || DECKS.red;
  const resolvedSeedText = seedText || (isDaily ? dailySeedString() : Math.random().toString(36).slice(2, 10).toUpperCase());

  const state = {
    version: 1,
    deckId: deckDef.id,
    deckName: deckDef.name,
    seedText: resolvedSeedText,
    isDaily: Boolean(isDaily),
    rng: hashSeed(resolvedSeedText),
    nextUid: 100,
    startedAt: Date.now(),
    phase: 'blind_select', // 'blind_select' | 'playing' | 'shop' | 'victory' | 'gameover'
    ante: 1,
    endless: false,
    blindIndex: 0,
    seenBosses: [],
    blinds: [],
    money: deckDef.money,
    baseHands: deckDef.hands,
    baseDiscards: deckDef.discards,
    baseHandSize: 8,
    handsLeft: deckDef.hands,
    discardsLeft: deckDef.discards,
    roundScore: 0,
    deck: createStandardDeck(),
    drawPile: [],
    hand: [],
    jokers: [],
    tarots: [],
    handLevels: Object.fromEntries(HAND_ORDER.map(id => [id, 1])),
    handPlayCounts: Object.fromEntries(HAND_ORDER.map(id => [id, 0])),
    shop: { items: [], rerollCost: 5 },
    lastCashout: null,
    sortMode: 'rank',
    // Run statistics
    bestHandScore: 0,
    bestHandName: '',
    handsPlayedTotal: 0,
    blindsCleared: 0,
    lastEvent: `选择盲注迎战，开启第 1 轮底注！`,
  };

  if (deckDef.bonusJoker) {
    const goodPool = JOKERS.filter(j => j.rarity === 'uncommon' || j.rarity === 'rare');
    const chosen = pickRandom(state, goodPool);
    state.jokers.push(makeJokerInstance(chosen.id, state.nextUid++));
  }

  state.blinds = createBlindsForAnte(state, 1);
  return state;
}

export function enterBlind(prevState) {
  const state = structuredClone(prevState);
  if (state.phase !== 'blind_select') return state;
  const blind = state.blinds[state.blindIndex];
  if (!blind) return state;

  state.phase = 'playing';
  state.roundScore = 0;
  state.handsLeft = effectiveHands(state, blind.boss);
  state.discardsLeft = effectiveDiscards(state, blind.boss);
  state.drawPile = shuffleInPlace(state, state.deck.map(c => ({ ...c })));
  state.hand = [];
  drawUpToHandSize(state);
  state.hand = sortHand(state.hand, state.sortMode);
  state.lastEvent = `迎战「${blind.name}」，达标分数：${blind.targetScore.toLocaleString()}！`;
  return state;
}

export function skipBlind(prevState) {
  const state = structuredClone(prevState);
  if (state.phase !== 'blind_select') return state;
  const blind = state.blinds[state.blindIndex];
  if (!blind || blind.kind === 'boss') return state;

  blind.status = 'skipped';
  const tag = blind.skipTag;
  let rewardMsg = '';
  if (tag?.id === 'money') {
    state.money += 10;
    rewardMsg = '获得跳过赏金 +$10！';
  } else if (tag?.id === 'planet') {
    const h1 = pickRandom(state, HAND_ORDER);
    const h2 = pickRandom(state, HAND_ORDER.filter(x => x !== h1));
    state.handLevels[h1] = (state.handLevels[h1] || 1) + 1;
    state.handLevels[h2] = (state.handLevels[h2] || 1) + 1;
    rewardMsg = `双星赐福：「${HAND_TYPES[h1].name}」与「${HAND_TYPES[h2].name}」各升 1 级！`;
  } else if (tag?.id === 'tarot') {
    state.money += 4;
    if (state.tarots.length < MAX_TAROTS) {
      const t = pickRandom(state, TAROTS);
      state.tarots.push({ uid: 't' + (state.nextUid++), ...t });
      rewardMsg = `秘术补给：获得「${t.name}」与 +$4！`;
    } else {
      state.money += 3;
      rewardMsg = '秘术槽已满，改为获得 +$7！';
    }
  }

  state.blindIndex += 1;
  if (state.blinds[state.blindIndex]) {
    state.blinds[state.blindIndex].status = 'current';
  }
  state.lastEvent = `跳过「${blind.name}」——${rewardMsg}`;
  return state;
}

export function discardCards(prevState, cardIds) {
  const state = structuredClone(prevState);
  if (state.phase !== 'playing') return { state, error: '当前不能弃牌。' };
  if (state.discardsLeft <= 0) return { state, error: '本关已没有剩余弃牌次数。' };
  const uniqueIds = [...new Set(cardIds)];
  if (uniqueIds.length < 1 || uniqueIds.length > 5) {
    return { state, error: '每次请选择 1 至 5 张牌弃掉。' };
  }

  const removeSet = new Set(uniqueIds);
  state.hand = state.hand.filter(c => !removeSet.has(c.id));
  state.discardsLeft -= 1;

  // Green Joker loses 1 mult on discard
  for (const j of state.jokers) {
    if (j.id === 'green_joker' && j.bonusMult > 0) {
      j.bonusMult = Math.max(0, j.bonusMult - 1);
    }
  }

  drawUpToHandSize(state);
  state.hand = sortHand(state.hand, state.sortMode);
  state.lastEvent = `弃掉了 ${uniqueIds.length} 张手牌并补牌（剩余弃牌 ${state.discardsLeft} 次）。`;
  return { state };
}

export function playHand(prevState, cardIds) {
  const state = structuredClone(prevState);
  if (state.phase !== 'playing') return { state, error: '当前不在出牌阶段。' };
  if (state.handsLeft <= 0) return { state, error: '已无剩余出牌次数。' };

  const selectedSet = new Set(cardIds);
  // Keep hand visual order left-to-right!
  const playedCards = state.hand.filter(c => selectedSet.has(c.id));
  if (playedCards.length < 1 || playedCards.length > 5) {
    return { state, error: '请选择 1 至 5 张牌打出。' };
  }

  const evalRes = evaluatePokerHand(playedCards);
  const blind = state.blinds[state.blindIndex];
  const boss = blind.boss;

  // Boss: The Tooth deducts $1 per played card
  if (boss?.costPerCard) {
    state.money = Math.max(0, state.money - playedCards.length * boss.costPerCard);
  }

  // Remove played cards from hand
  state.hand = state.hand.filter(c => !selectedSet.has(c.id));
  state.handsLeft -= 1;
  state.handsPlayedTotal += 1;
  state.handPlayCounts[evalRes.handId] = (state.handPlayCounts[evalRes.handId] || 0) + 1;

  // Green Joker scales +2 mult on play
  for (const j of state.jokers) {
    if (j.id === 'green_joker') j.bonusMult += 2;
  }

  // --- Scoring Pipeline ---
  const base = handStats(state, evalRes.handId);
  let chips = base.chips;
  let mult = base.mult;
  const steps = [
    {
      sourceType: 'hand',
      sourceId: evalRes.handId,
      label: `${evalRes.handName} Lv.${base.level}`,
      deltaChips: chips,
      deltaMult: mult,
      multX: null,
      chipsAfter: chips,
      multAfter: mult,
    },
  ];

  const scoringSet = new Set(evalRes.scoringIds);
  const scoringCards = playedCards.filter(c => scoringSet.has(c.id));
  const hasHangingChad = state.jokers.some(j => j.id === 'hanging_chad');
  const shatteredIds = [];

  const scoreSingleCard = (card, triggerLabelSuffix = '') => {
    const cardText = `${SUITS[card.suit].symbol}${rankLabel(card.rank)}`;
    if (boss?.debuffSuit && card.suit === boss.debuffSuit) {
      steps.push({
        sourceType: 'card',
        sourceId: card.id,
        label: `${cardText}（Boss 削弱失效）`,
        deltaChips: 0,
        deltaMult: 0,
        multX: null,
        chipsAfter: chips,
        multAfter: mult,
      });
      return;
    }

    const rc = rankChips(card.rank);
    chips += rc;
    steps.push({
      sourceType: 'card',
      sourceId: card.id,
      label: `${cardText}${triggerLabelSuffix}`,
      deltaChips: rc,
      deltaMult: 0,
      multX: null,
      chipsAfter: chips,
      multAfter: mult,
    });

    if (card.enhancement === 'bonus') {
      chips += 30;
      steps.push({ sourceType: 'card', sourceId: card.id, label: `${cardText} 奖励`, deltaChips: 30, deltaMult: 0, multX: null, chipsAfter: chips, multAfter: mult });
    } else if (card.enhancement === 'mult') {
      mult += 4;
      steps.push({ sourceType: 'card', sourceId: card.id, label: `${cardText} 倍率`, deltaChips: 0, deltaMult: 4, multX: null, chipsAfter: chips, multAfter: mult });
    } else if (card.enhancement === 'glass') {
      mult = +(mult * 2).toFixed(2);
      steps.push({ sourceType: 'card', sourceId: card.id, label: `${cardText} 玻璃`, deltaChips: 0, deltaMult: 0, multX: 2, chipsAfter: chips, multAfter: mult });
    }

    // Per-card Joker triggers
    for (const j of state.jokers) {
      if (j.id === 'greedy' && card.suit === 'diamonds') {
        mult += 3;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 3, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'lusty' && card.suit === 'hearts') {
        mult += 3;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 3, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'wrathful' && card.suit === 'spades') {
        mult += 3;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 3, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'glutton' && card.suit === 'clubs') {
        mult += 3;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 3, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'odd_todd' && [3, 5, 7, 9, 14].includes(card.rank)) {
        chips += 31;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 31, deltaMult: 0, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'even_steven' && [2, 4, 6, 8, 10].includes(card.rank)) {
        mult += 4;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 4, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'scholar' && card.rank === 14) {
        chips += 20;
        mult += 4;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 20, deltaMult: 4, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'fibonacci' && [2, 3, 5, 8, 14].includes(card.rank)) {
        mult += 8;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 8, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'royal_mask' && [11, 12, 13].includes(card.rank)) {
        mult += 5;
        steps.push({ sourceType: 'joker', sourceId: j.uid, label: j.name, deltaChips: 0, deltaMult: 5, multX: null, chipsAfter: chips, multAfter: mult });
      } else if (j.id === 'vampire' && card.enhancement !== 'none') {
        j.xMult = +(j.xMult + 0.25).toFixed(2);
      }
    }
  };

  // Trigger scoring cards left-to-right
  for (let i = 0; i < scoringCards.length; i++) {
    const card = scoringCards[i];
    scoreSingleCard(card);
    if (i === 0 && hasHangingChad) {
      scoreSingleCard(card, ' (重演①)');
      scoreSingleCard(card, ' (重演②)');
    }
    if (card.enhancement === 'glass' && (!boss?.debuffSuit || card.suit !== boss.debuffSuit)) {
      if (nextRand(state) < 0.25) shatteredIds.push(card.id);
    }
  }

  // Trigger held-in-hand cards (Steel & Baron K)
  const hasBaron = state.jokers.some(j => j.id === 'baron');
  for (const hc of state.hand) {
    if (boss?.debuffSuit && hc.suit === boss.debuffSuit) continue;
    const label = `${SUITS[hc.suit].symbol}${rankLabel(hc.rank)}`;
    if (hc.enhancement === 'steel') {
      mult = +(mult * 1.5).toFixed(2);
      steps.push({ sourceType: 'held', sourceId: hc.id, label: `手牌钢铁 ${label}`, deltaChips: 0, deltaMult: 0, multX: 1.5, chipsAfter: chips, multAfter: mult });
    }
    if (hasBaron && hc.rank === 13) {
      mult = +(mult * 1.5).toFixed(2);
      steps.push({ sourceType: 'held', sourceId: hc.id, label: `钢铁男爵 ${label}`, deltaChips: 0, deltaMult: 0, multX: 1.5, chipsAfter: chips, multAfter: mult });
    }
  }

  // Trigger independent Jokers left-to-right (Order matters!)
  for (const j of state.jokers) {
    let addC = 0;
    let addM = 0;
    let mulX = null;

    switch (j.id) {
      case 'joker': addM = 4; break;
      case 'jolly': if (evalRes.contains.has('pair')) addM = 8; break;
      case 'zany': if (evalRes.contains.has('three_kind')) addM = 12; break;
      case 'mad': if (evalRes.contains.has('two_pair')) addM = 10; break;
      case 'crazy': if (evalRes.contains.has('straight')) addM = 12; break;
      case 'droll': if (evalRes.contains.has('flush')) addM = 10; break;
      case 'blue_chip': addC = 60; break;
      case 'half_joker': if (playedCards.length <= 3) addM = 20; break;
      case 'banner': if (state.discardsLeft > 0) addC = state.discardsLeft * 30; break;
      case 'green_joker': if (j.bonusMult > 0) addM = j.bonusMult; break;
      case 'supernova': addM = (state.handPlayCounts[evalRes.handId] || 1) * 2; break;
      case 'forge': if (j.bonusMult > 0) addM = j.bonusMult; break;
      case 'banker': {
        const stacks = Math.floor(state.money / 5);
        if (stacks > 0) addM = stacks * 3;
        break;
      }
      case 'duo': if (evalRes.contains.has('pair')) mulX = 2; break;
      case 'trio': if (evalRes.contains.has('three_kind')) mulX = 3; break;
      case 'tribe': if (evalRes.contains.has('flush')) mulX = 2.5; break;
      case 'order': if (evalRes.contains.has('straight')) mulX = 3; break;
      case 'acrobat': if (state.handsLeft === 0) mulX = 3; break;
      case 'vampire': if (j.xMult > 1) mulX = j.xMult; break;
    }

    if (addC || addM || mulX) {
      chips += addC;
      mult += addM;
      if (mulX) mult = +(mult * mulX).toFixed(2);
      steps.push({
        sourceType: 'joker',
        sourceId: j.uid,
        label: j.name,
        deltaChips: addC,
        deltaMult: addM,
        multX: mulX,
        chipsAfter: chips,
        multAfter: mult,
      });
    }
  }

  const finalScore = Math.round(chips * mult);
  state.roundScore += finalScore;
  if (finalScore > state.bestHandScore) {
    state.bestHandScore = finalScore;
    state.bestHandName = evalRes.handName;
  }

  // Permanently destroy shattered Glass cards from master deck
  if (shatteredIds.length > 0) {
    const shatterSet = new Set(shatteredIds);
    state.deck = state.deck.filter(c => !shatterSet.has(c.id));
  }

  // Check Blind Clear / Loss
  if (state.roundScore >= blind.targetScore) {
    blind.status = 'defeated';
    state.blindsCleared += 1;
    const baseReward = blind.reward;
    const handsBonus = state.handsLeft;
    const interest = Math.min(5, Math.floor(state.money / 5));
    const minerBonus = state.jokers.filter(j => j.id === 'miner').length * 4;
    const totalEarned = baseReward + handsBonus + interest + minerBonus;
    state.money += totalEarned;
    state.lastCashout = { blindName: blind.name, baseReward, handsBonus, interest, minerBonus, totalEarned };

    if (state.ante === 8 && state.blindIndex === 2 && !state.endless) {
      state.phase = 'victory';
      state.lastEvent = `🏆 轰出 ${finalScore.toLocaleString()} 分击溃终局 Boss！通关 Ante 8！`;
    } else {
      state.phase = 'shop';
      state.shop = { items: generateShopItems(state), rerollCost: 5 };
      state.lastEvent = `🎉 击破「${blind.name}」！获得奖金 +$${totalEarned}，欢迎进入星渊商店。`;
    }
  } else if (state.handsLeft <= 0) {
    state.phase = 'gameover';
    state.lastEvent = `本手得分 ${finalScore.toLocaleString()}，总分 ${state.roundScore.toLocaleString()} 未达标（目标 ${blind.targetScore.toLocaleString()}），星渊旅途止步于 Ante ${state.ante}。`;
  } else {
    drawUpToHandSize(state);
    state.hand = sortHand(state.hand, state.sortMode);
    state.lastEvent = `打出「${evalRes.handName}」得分 ${finalScore.toLocaleString()}（${Math.round(chips)} × ${mult}）${shatteredIds.length ? ' · 玻璃牌碎裂！' : ''}`;
  }

  return {
    state,
    breakdown: {
      handId: evalRes.handId,
      handName: evalRes.handName,
      playedCards,
      scoringIds: evalRes.scoringIds,
      steps,
      finalChips: Math.round(chips),
      finalMult: mult,
      finalScore,
      shatteredIds,
    },
  };
}

export function useTarot(prevState, tarotUid, selectedCardIds = []) {
  const state = structuredClone(prevState);
  const idx = state.tarots.findIndex(t => t.uid === tarotUid);
  if (idx < 0) return { state, error: '未找到该秘术牌。' };
  const tarot = state.tarots[idx];

  if (tarot.id === 'hermit') {
    const gain = Math.min(20, state.money);
    state.money += gain;
    state.tarots.splice(idx, 1);
    state.lastEvent = `发动秘术「隐者」，资金翻倍获得 +$${gain}！`;
    return { state };
  }

  if (state.phase !== 'playing') {
    return { state, error: '此秘术牌需要在对局出牌阶段选中手牌后使用。' };
  }

  const chosen = state.hand.filter(c => selectedCardIds.includes(c.id));
  if (chosen.length < tarot.minSelect || chosen.length > tarot.maxSelect) {
    return {
      state,
      error: `「${tarot.name}」需要选中 ${tarot.minSelect === tarot.maxSelect ? tarot.minSelect : `${tarot.minSelect}–${tarot.maxSelect}`} 张手牌。`,
    };
  }

  const updateBoth = (cardId, fn) => {
    const hc = state.hand.find(c => c.id === cardId);
    const dc = state.deck.find(c => c.id === cardId);
    if (hc) fn(hc);
    if (dc) fn(dc);
  };

  if (tarot.id === 'magician') {
    for (const c of chosen) updateBoth(c.id, x => { x.enhancement = 'bonus'; });
  } else if (tarot.id === 'empress') {
    for (const c of chosen) updateBoth(c.id, x => { x.enhancement = 'mult'; });
  } else if (tarot.id === 'justice') {
    updateBoth(chosen[0].id, x => { x.enhancement = 'glass'; });
  } else if (tarot.id === 'chariot') {
    updateBoth(chosen[0].id, x => { x.enhancement = 'steel'; });
  } else if (['sun', 'star', 'moon', 'world'].includes(tarot.id)) {
    const suitMap = { sun: 'hearts', star: 'diamonds', moon: 'clubs', world: 'spades' };
    const nextSuit = suitMap[tarot.id];
    for (const c of chosen) updateBoth(c.id, x => { x.suit = nextSuit; });
  } else if (tarot.id === 'strength') {
    for (const c of chosen) {
      updateBoth(c.id, x => { x.rank = x.rank >= 14 ? 2 : x.rank + 1; });
    }
  } else if (tarot.id === 'hanged') {
    const killSet = new Set(chosen.map(c => c.id));
    state.hand = state.hand.filter(c => !killSet.has(c.id));
    state.deck = state.deck.filter(c => !killSet.has(c.id));
  } else if (tarot.id === 'death') {
    const left = chosen[0];
    const right = chosen[1];
    updateBoth(left.id, x => {
      x.suit = right.suit;
      x.rank = right.rank;
      x.enhancement = right.enhancement;
    });
  }

  state.tarots.splice(idx, 1);
  state.hand = sortHand(state.hand, state.sortMode);
  state.lastEvent = `发动秘术「${tarot.name}」，成功改造牌库！`;
  return { state };
}

function bumpForgeJokers(state) {
  for (const j of state.jokers) {
    if (j.id === 'forge') j.bonusMult += 2;
  }
}

export function buyShopItem(prevState, itemUid) {
  const state = structuredClone(prevState);
  if (state.phase !== 'shop') return { state, error: '当前不在商店阶段。' };
  const item = state.shop.items.find(x => x.uid === itemUid);
  if (!item || item.sold) return { state, error: '该商品已售罄。' };
  if (state.money < item.cost) return { state, error: `资金不足（需要 $${item.cost}）。` };

  if (item.kind === 'joker') {
    if (state.jokers.length >= MAX_JOKERS) {
      return { state, error: `小丑牌槽位已满（最多 ${MAX_JOKERS} 张），请先出售一张。` };
    }
    state.money -= item.cost;
    item.sold = true;
    state.jokers.push(makeJokerInstance(item.id, state.nextUid++));
    bumpForgeJokers(state);
    state.lastEvent = `购入小丑牌「${item.name}」！`;
  } else if (item.kind === 'planet') {
    state.money -= item.cost;
    item.sold = true;
    state.handLevels[item.id] = (state.handLevels[item.id] || 1) + 1;
    bumpForgeJokers(state);
    const lvl = state.handLevels[item.id];
    state.lastEvent = `星象升阶：「${HAND_TYPES[item.id].name}」升至 Lv.${lvl}！`;
  } else if (item.kind === 'tarot') {
    if (state.tarots.length >= MAX_TAROTS) {
      return { state, error: `秘术槽已满（最多持有 ${MAX_TAROTS} 张）。` };
    }
    state.money -= item.cost;
    item.sold = true;
    const def = TAROT_MAP[item.id];
    state.tarots.push({ uid: 't' + (state.nextUid++), ...def });
    bumpForgeJokers(state);
    state.lastEvent = `购入秘术牌「${def.name}」（可在下关出牌时使用）！`;
  }
  return { state };
}

export function rerollShop(prevState) {
  const state = structuredClone(prevState);
  if (state.phase !== 'shop') return { state, error: '当前不在商店阶段。' };
  if (state.money < state.shop.rerollCost) {
    return { state, error: `刷新商店需要 $${state.shop.rerollCost}。` };
  }
  state.money -= state.shop.rerollCost;
  state.shop.rerollCost += 1;
  state.shop.items = generateShopItems(state);
  bumpForgeJokers(state);
  state.lastEvent = '已刷新星渊商店货架！';
  return { state };
}

export function sellJoker(prevState, jokerUid) {
  const state = structuredClone(prevState);
  const idx = state.jokers.findIndex(j => j.uid === jokerUid);
  if (idx < 0) return { state, error: '未找到该小丑牌。' };
  const [removed] = state.jokers.splice(idx, 1);
  state.money += removed.sellValue;
  state.lastEvent = `出售「${removed.name}」回收 +$${removed.sellValue}。`;
  return { state };
}

export function reorderJoker(prevState, jokerUid, delta) {
  const state = structuredClone(prevState);
  const idx = state.jokers.findIndex(j => j.uid === jokerUid);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= state.jokers.length) return state;
  [state.jokers[idx], state.jokers[target]] = [state.jokers[target], state.jokers[idx]];
  return state;
}

export function leaveShop(prevState) {
  const state = structuredClone(prevState);
  if (state.phase !== 'shop') return state;

  if (state.blindIndex < 2) {
    state.blindIndex += 1;
    state.blinds[state.blindIndex].status = 'current';
  } else {
    state.ante += 1;
    state.blindIndex = 0;
    state.blinds = createBlindsForAnte(state, state.ante);
  }
  state.phase = 'blind_select';
  state.lastCashout = null;
  state.lastEvent = `准备进入 Ante ${state.ante} · ${state.blinds[state.blindIndex].name}！`;
  return state;
}

export function enterEndless(prevState) {
  const state = structuredClone(prevState);
  if (state.phase !== 'victory') return state;
  state.endless = true;
  state.phase = 'shop';
  state.shop = { items: generateShopItems(state), rerollCost: 5 };
  state.lastEvent = '进入无尽星渊模式！去冲击百万单手极限吧！';
  return state;
}
