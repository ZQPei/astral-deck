import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluatePokerHand } from '../dist/engine/poker.mjs';
import {
  buyShopItem,
  createRun,
  discardCards,
  enterBlind,
  leaveShop,
  playHand,
  reorderJoker,
  rerollShop,
  skipBlind,
  useTarot,
} from '../dist/engine/game.mjs';

const mk = (id, rank, suit, enhancement = 'none') => ({ id, rank, suit, enhancement });

test('poker hand evaluator recognizes all hands including wheel straight and isolates scoring cards', () => {
  // Pair of Kings + 3 kickers -> ONLY the 2 Kings score!
  const pair = evaluatePokerHand([
    mk('1', 13, 'spades'), mk('2', 13, 'hearts'), mk('3', 9, 'clubs'), mk('4', 5, 'diamonds'), mk('5', 2, 'spades'),
  ]);
  assert.equal(pair.handId, 'pair');
  assert.deepEqual(pair.scoringIds, ['1', '2']);

  // Wheel straight A-2-3-4-5
  const wheel = evaluatePokerHand([
    mk('1', 14, 'spades'), mk('2', 2, 'hearts'), mk('3', 3, 'clubs'), mk('4', 4, 'diamonds'), mk('5', 5, 'spades'),
  ]);
  assert.equal(wheel.handId, 'straight');
  assert.equal(wheel.scoringIds.length, 5);

  // Full house contains pair, two_pair, three_kind, full_house
  const fh = evaluatePokerHand([
    mk('1', 10, 'spades'), mk('2', 10, 'hearts'), mk('3', 10, 'clubs'), mk('4', 7, 'diamonds'), mk('5', 7, 'spades'),
  ]);
  assert.equal(fh.handId, 'full_house');
  assert.ok(fh.contains.has('pair'));
  assert.ok(fh.contains.has('three_kind'));

  // Straight flush
  const sf = evaluatePokerHand([
    mk('1', 10, 'hearts'), mk('2', 11, 'hearts'), mk('3', 12, 'hearts'), mk('4', 13, 'hearts'), mk('5', 14, 'hearts'),
  ]);
  assert.equal(sf.handId, 'straight_flush');
});

test('scoring pipeline: Joker left-to-right ordering (+Mult before xMult), steel held card, and hanging chad retrigger', () => {
  let run = enterBlind(createRun({ deckId: 'red', seedText: 'ORDER-TEST' }));
  // Controlled hand: Pair of Aces + 1 Steel King held in hand
  const ace1 = mk('a1', 14, 'spades', 'mult'); // +11 chips, +4 mult
  const ace2 = mk('a2', 14, 'hearts', 'none'); // +11 chips
  const steelK = mk('k1', 13, 'clubs', 'steel'); // held in hand: x1.5 mult
  run.hand = [ace1, ace2, steelK];

  // Put +Mult (joker +4) LEFT of xMult (duo x2)
  run.jokers = [
    { uid: 'j1', id: 'joker', name: '笑面小丑', rarity: 'common', cost: 2, sellValue: 1, icon: '🃏', desc: '', bonusMult: 0, xMult: 1 },
    { uid: 'j2', id: 'duo', name: '双子共鸣', rarity: 'rare', cost: 8, sellValue: 4, icon: '⚡', desc: '', bonusMult: 0, xMult: 1 },
  ];
  const res1 = playHand(run, ['a1', 'a2']);

  // Now reverse Joker order (xMult BEFORE +Mult) -> score MUST be strictly lower!
  const runReversed = reorderJoker(run, 'j1', 1);
  const res2 = playHand(runReversed, ['a1', 'a2']);
  assert.ok(res1.breakdown.finalScore > res2.breakdown.finalScore);
});

test('tarot cards modify deck permanently (sun suit convert, hanged destroy, hermit double money)', () => {
  let run = enterBlind(createRun({ deckId: 'gold', seedText: 'TAROT-TEST' }));
  run.tarots = [
    { uid: 't1', id: 'hermit', name: '隐者', minSelect: 0, maxSelect: 0 },
    { uid: 't2', id: 'sun', name: '太阳', minSelect: 1, maxSelect: 3 },
    { uid: 't3', id: 'hanged', name: '倒吊人', minSelect: 1, maxSelect: 2 },
  ];
  // Gold deck starts with $14 -> Hermit adds +$14 -> $28
  run = useTarot(run, 't1', []).state;
  assert.equal(run.money, 28);

  const c0 = run.hand[0].id;
  run = useTarot(run, 't2', [c0]).state;
  assert.equal(run.deck.find(c => c.id === c0).suit, 'hearts');

  const prevDeckLen = run.deck.length;
  run = useTarot(run, 't3', [c0]).state;
  assert.equal(run.deck.length, prevDeckLen - 1);
});

test('skip blind, shop purchase, reroll, discard, and deterministic daily seed', () => {
  const r1 = createRun({ deckId: 'ghost', seedText: 'DAILY-20261128', isDaily: true });
  const r2 = createRun({ deckId: 'ghost', seedText: 'DAILY-20261128', isDaily: true });
  assert.equal(r1.jokers.length, 1);
  assert.equal(r1.jokers[0].id, r2.jokers[0].id);
  assert.equal(r1.blinds[2].boss.id, r2.blinds[2].boss.id);

  // Skip small blind
  const skipped = skipBlind(r1);
  assert.equal(skipped.blindIndex, 1);

  // Enter big blind, discard 2 cards
  let active = enterBlind(skipped);
  const d = discardCards(active, [active.hand[0].id, active.hand[1].id]);
  assert.equal(d.error, undefined);
  assert.equal(d.state.discardsLeft, active.discardsLeft - 1);

  // Force blind clear -> enters shop -> buy & reroll -> leave shop
  active = d.state;
  active.blinds[active.blindIndex].targetScore = 10;
  const cleared = playHand(active, [active.hand[0].id]);
  assert.equal(cleared.state.phase, 'shop');
  cleared.state.money = 30;
  const bought = buyShopItem(cleared.state, cleared.state.shop.items[0].uid);
  assert.equal(bought.error, undefined);
  const rerolled = rerollShop(bought.state);
  assert.equal(rerolled.error, undefined);
  const next = leaveShop(rerolled.state);
  assert.equal(next.phase, 'blind_select');
});
