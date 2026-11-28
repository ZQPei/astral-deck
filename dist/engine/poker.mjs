import { HAND_TYPES } from './data.mjs';

/**
 * Evaluate 1-5 selected playing cards and return:
 * {
 *   handId: string,
 *   handName: string,
 *   scoringIds: string[],   // ONLY cards participating in the hand score (Balatro rules!)
 *   contains: Set<string>,  // e.g. Full House contains 'pair', 'three_kind', 'full_house'
 * }
 */
export function evaluatePokerHand(cards) {
  if (!Array.isArray(cards) || cards.length === 0) {
    return null;
  }
  const byRank = new Map();
  for (const card of cards) {
    const list = byRank.get(card.rank) || [];
    list.push(card);
    byRank.set(card.rank, list);
  }

  const groups = [...byRank.entries()]
    .map(([rank, list]) => ({ rank, list, count: list.length }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  const isFlush = cards.length === 5 && cards.every(c => c.suit === cards[0].suit);

  let isStraight = false;
  if (cards.length === 5 && byRank.size === 5) {
    const sorted = [...byRank.keys()].sort((a, b) => a - b);
    if (sorted[4] - sorted[0] === 4) {
      isStraight = true;
    } else if (
      sorted[0] === 2 && sorted[1] === 3 && sorted[2] === 4 && sorted[3] === 5 && sorted[4] === 14
    ) {
      // A-2-3-4-5 wheel straight
      isStraight = true;
    }
  }

  let handId = 'high_card';
  let scoringCards = [];
  const contains = new Set(['high_card']);

  if (isStraight && isFlush) {
    handId = 'straight_flush';
    scoringCards = cards;
    contains.add('straight');
    contains.add('flush');
    contains.add('straight_flush');
  } else if (groups[0].count >= 4) {
    handId = 'four_kind';
    scoringCards = groups[0].list.slice(0, 4);
    contains.add('pair');
    contains.add('three_kind');
    contains.add('four_kind');
  } else if (groups[0].count === 3 && groups[1]?.count === 2) {
    handId = 'full_house';
    scoringCards = [...groups[0].list, ...groups[1].list];
    contains.add('pair');
    contains.add('two_pair');
    contains.add('three_kind');
    contains.add('full_house');
  } else if (isFlush) {
    handId = 'flush';
    scoringCards = cards;
    contains.add('flush');
  } else if (isStraight) {
    handId = 'straight';
    scoringCards = cards;
    contains.add('straight');
  } else if (groups[0].count === 3) {
    handId = 'three_kind';
    scoringCards = groups[0].list;
    contains.add('pair');
    contains.add('three_kind');
  } else if (groups[0].count === 2 && groups[1]?.count === 2) {
    handId = 'two_pair';
    scoringCards = [...groups[0].list, ...groups[1].list];
    contains.add('pair');
    contains.add('two_pair');
  } else if (groups[0].count === 2) {
    handId = 'pair';
    scoringCards = groups[0].list;
    contains.add('pair');
  } else {
    handId = 'high_card';
    scoringCards = [groups[0].list[0]];
  }

  // Keep scoringIds in the original left-to-right played order!
  const scoringSet = new Set(scoringCards.map(c => c.id));
  const scoringIds = cards.filter(c => scoringSet.has(c.id)).map(c => c.id);

  return {
    handId,
    handName: HAND_TYPES[handId].name,
    scoringIds,
    contains,
  };
}
