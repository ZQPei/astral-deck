export const SUITS = {
  spades: { id: 'spades', symbol: '♠', name: '黑桃', color: 'dark' },
  hearts: { id: 'hearts', symbol: '♥', name: '红桃', color: 'red' },
  clubs: { id: 'clubs', symbol: '♣', name: '梅花', color: 'dark' },
  diamonds: { id: 'diamonds', symbol: '♦', name: '方块', color: 'red' },
};
export const SUIT_LIST = ['spades', 'hearts', 'clubs', 'diamonds'];

export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // 11=J, 12=Q, 13=K, 14=A
export function rankLabel(rank) {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}
export function rankChips(rank) {
  if (rank === 14) return 11;
  if (rank >= 11) return 10;
  return rank;
}

export const ENHANCEMENTS = {
  none: { id: 'none', name: '普通', badge: '', desc: '' },
  bonus: { id: 'bonus', name: '奖励牌', badge: '+30筹', desc: '计分时额外 +30 筹码' },
  mult: { id: 'mult', name: '倍率牌', badge: '+4倍', desc: '计分时额外 +4 倍率' },
  glass: { id: 'glass', name: '玻璃牌', badge: '×2倍', desc: '计分时倍率 ×2，但有 25% 概率碎裂销毁' },
  steel: { id: 'steel', name: '钢铁牌', badge: '手牌×1.5', desc: '留在手牌中不打出时，结算倍率 ×1.5' },
};

export const HAND_TYPES = {
  straight_flush: { id: 'straight_flush', name: '同花顺', en: 'Straight Flush', baseChips: 100, baseMult: 8, addChips: 40, addMult: 4, planet: '海王星' },
  four_kind:      { id: 'four_kind',      name: '四条',   en: 'Four of a Kind', baseChips: 60,  baseMult: 7, addChips: 30, addMult: 3, planet: '火星' },
  full_house:     { id: 'full_house',     name: '葫芦',   en: 'Full House',     baseChips: 40,  baseMult: 4, addChips: 25, addMult: 2, planet: '地球' },
  flush:          { id: 'flush',          name: '同花',   en: 'Flush',          baseChips: 35,  baseMult: 4, addChips: 15, addMult: 2, planet: '木星' },
  straight:       { id: 'straight',       name: '顺子',   en: 'Straight',       baseChips: 30,  baseMult: 4, addChips: 30, addMult: 3, planet: '土星' },
  three_kind:     { id: 'three_kind',     name: '三条',   en: 'Three of a Kind',baseChips: 30,  baseMult: 3, addChips: 20, addMult: 2, planet: '金星' },
  two_pair:       { id: 'two_pair',       name: '两对',   en: 'Two Pair',       baseChips: 20,  baseMult: 2, addChips: 20, addMult: 1, planet: '天王星' },
  pair:           { id: 'pair',           name: '对子',   en: 'Pair',           baseChips: 10,  baseMult: 2, addChips: 15, addMult: 1, planet: '水星' },
  high_card:      { id: 'high_card',      name: '高牌',   en: 'High Card',      baseChips: 5,   baseMult: 1, addChips: 10, addMult: 1, planet: '冥王星' },
};
export const HAND_ORDER = [
  'straight_flush', 'four_kind', 'full_house', 'flush', 'straight',
  'three_kind', 'two_pair', 'pair', 'high_card',
];

export const DECKS = {
  red:   { id: 'red',   name: '绯红卡组', desc: '每关额外 +1 次弃牌机会，更容易凑出大同花/顺子。', hands: 4, discards: 4, money: 4, bonusJoker: false },
  blue:  { id: 'blue',  name: '苍蓝卡组', desc: '每关额外 +1 次出牌机会，更稳健也更容易赚剩牌奖金。', hands: 5, discards: 3, money: 4, bonusJoker: false },
  gold:  { id: 'gold',  name: '鎏金卡组', desc: '开局直接拥有 $14 资金，轻松吃满早期利息与商店发育。', hands: 4, discards: 3, money: 14, bonusJoker: false },
  ghost: { id: 'ghost', name: '星灵卡组', desc: '开局随机赠送 1 张强力稀有/罕见小丑牌，开局即构筑！', hands: 4, discards: 3, money: 4, bonusJoker: true },
};

export const ANTE_BASE_SCORES = [
  0,       // index 0 unused
  300,     // Ante 1
  800,     // Ante 2
  2000,    // Ante 3
  5000,    // Ante 4
  11000,   // Ante 5
  22000,   // Ante 6
  38000,   // Ante 7
  60000,   // Ante 8 (Win target!)
];

export function anteBaseScore(ante) {
  if (ante <= 8) return ANTE_BASE_SCORES[ante] || 300;
  // Endless exponential scaling Ante 9+
  const extra = ante - 8;
  return Math.round(60000 * Math.pow(2.4, extra) / 1000) * 1000;
}

export const BOSS_BLINDS = [
  { id: 'wall',      name: '星渊铁壁', mult: 3.0, desc: '目标达标分数大幅提高（3× 底注基数）' },
  { id: 'no_spades', name: '黑桃黯灭', mult: 2.0, debuffSuit: 'spades',   desc: '本关所有黑桃牌失效（不计分、不触发增强）' },
  { id: 'no_hearts', name: '红桃枯萎', mult: 2.0, debuffSuit: 'hearts',   desc: '本关所有红桃牌失效（不计分、不触发增强）' },
  { id: 'no_clubs',  name: '梅花凋零', mult: 2.0, debuffSuit: 'clubs',    desc: '本关所有梅花牌失效（不计分、不触发增强）' },
  { id: 'no_diams',  name: '方块失色', mult: 2.0, debuffSuit: 'diamonds', desc: '本关所有方块牌失效（不计分、不触发增强）' },
  { id: 'needle',    name: '一击必杀', mult: 1.0, handsOverride: 1,       desc: '本关只有 1 次出牌机会，但目标分降为 1× 基数' },
  { id: 'water',     name: '断水绝流', mult: 2.0, discardsOverride: 0,    desc: '本关拥有 0 次弃牌机会' },
  { id: 'manacle',   name: '沉重镣铐', mult: 2.0, handSizeDelta: -1,      desc: '本关手牌上限 -1' },
  { id: 'tooth',     name: '贪婪之牙', mult: 2.0, costPerCard: 1,         desc: '每打出一张牌扣除 $1' },
];

export const SKIP_TAGS = [
  { id: 'money',  name: '金库赏金', desc: '跳过本关，立即获得 $10' },
  { id: 'planet', name: '双星赐福', desc: '跳过本关，随机升级 2 个牌型等级' },
  { id: 'tarot',  name: '秘术补给', desc: '跳过本关，获得 1 张随机秘术牌与 $4' },
];

export const TAROTS = [
  { id: 'magician', name: '炼金术',   icon: '💎', cost: 3, minSelect: 1, maxSelect: 2, desc: '将最多 2 张选中手牌增强为「奖励牌」（计分 +30 筹码）' },
  { id: 'empress',  name: '女皇',     icon: '👑', cost: 3, minSelect: 1, maxSelect: 2, desc: '将最多 2 张选中手牌增强为「倍率牌」（计分 +4 倍率）' },
  { id: 'justice',  name: '正义',     icon: '🔮', cost: 4, minSelect: 1, maxSelect: 1, desc: '将 1 张选中手牌增强为「玻璃牌」（计分 ×2 倍率，25% 碎裂）' },
  { id: 'chariot',  name: '战车',     icon: '🛡️', cost: 4, minSelect: 1, maxSelect: 1, desc: '将 1 张选中手牌增强为「钢铁牌」（留在手牌中 ×1.5 倍率）' },
  { id: 'sun',      name: '太阳',     icon: '♥️', cost: 3, minSelect: 1, maxSelect: 3, desc: '将最多 3 张选中手牌的花色转为红桃 ♥' },
  { id: 'star',     name: '星辰',     icon: '♦️', cost: 3, minSelect: 1, maxSelect: 3, desc: '将最多 3 张选中手牌的花色转为方块 ♦' },
  { id: 'moon',     name: '月亮',     icon: '♣️', cost: 3, minSelect: 1, maxSelect: 3, desc: '将最多 3 张选中手牌的花色转为梅花 ♣' },
  { id: 'world',    name: '世界',     icon: '♠️', cost: 3, minSelect: 1, maxSelect: 3, desc: '将最多 3 张选中手牌的花色转为黑桃 ♠' },
  { id: 'strength', name: '力量',     icon: '⚡', cost: 3, minSelect: 1, maxSelect: 2, desc: '将最多 2 张选中手牌的点数 +1（如 K→A）' },
  { id: 'hanged',   name: '倒吊人',   icon: '✂️', cost: 3, minSelect: 1, maxSelect: 2, desc: '永久销毁最多 2 张选中手牌，压缩牌库提纯' },
  { id: 'death',    name: '死神',     icon: '🪞', cost: 4, minSelect: 2, maxSelect: 2, desc: '选中 2 张手牌，将左侧牌完全复制变成右侧牌（含增强）' },
  { id: 'hermit',   name: '隐者',     icon: '💰', cost: 4, minSelect: 0, maxSelect: 0, desc: '无需选牌，立即使当前金币翻倍（最多 +$20）' },
];

export const JOKERS = [
  // Common (+Mult / +Chips / Suit / Rank)
  { id: 'joker',       name: '笑面小丑',   rarity: 'common',   cost: 2, icon: '🃏', desc: '固定提供 +4 倍率' },
  { id: 'greedy',      name: '贪婪小丑',   rarity: 'common',   cost: 4, icon: '♦️', desc: '每张计分的方块 ♦ 牌 +3 倍率' },
  { id: 'lusty',       name: '炽热小丑',   rarity: 'common',   cost: 4, icon: '♥️', desc: '每张计分的红桃 ♥ 牌 +3 倍率' },
  { id: 'wrathful',    name: '暴怒小丑',   rarity: 'common',   cost: 4, icon: '♠️', desc: '每张计分的黑桃 ♠ 牌 +3 倍率' },
  { id: 'glutton',     name: '贪食小丑',   rarity: 'common',   cost: 4, icon: '♣️', desc: '每张计分的梅花 ♣ 牌 +3 倍率' },
  { id: 'jolly',       name: '欢愉小丑',   rarity: 'common',   cost: 3, icon: '👯', desc: '打出牌型包含对子时，+8 倍率' },
  { id: 'zany',        name: '狂热小丑',   rarity: 'common',   cost: 4, icon: '🔥', desc: '打出牌型包含三条时，+12 倍率' },
  { id: 'mad',         name: '双生小丑',   rarity: 'common',   cost: 4, icon: '🎭', desc: '打出牌型包含两对时，+10 倍率' },
  { id: 'crazy',       name: '顺行小丑',   rarity: 'common',   cost: 4, icon: '🌈', desc: '打出牌型包含顺子时，+12 倍率' },
  { id: 'droll',       name: '花色小丑',   rarity: 'common',   cost: 4, icon: '🌺', desc: '打出牌型包含同花时，+10 倍率' },
  { id: 'blue_chip',   name: '星辰筹码',   rarity: 'common',   cost: 4, icon: '🔵', desc: '固定提供 +60 筹码' },
  { id: 'odd_todd',    name: '奇数狂热',   rarity: 'common',   cost: 4, icon: '1️⃣', desc: '每张计分的奇数牌（A/3/5/7/9）+31 筹码' },
  { id: 'even_steven', name: '偶数优雅',   rarity: 'common',   cost: 4, icon: '2️⃣', desc: '每张计分的偶数牌（2/4/6/8/10）+4 倍率' },
  { id: 'scholar',     name: '星渊学者',   rarity: 'common',   cost: 4, icon: '🎓', desc: '每张计分的 A 牌提供 +20 筹码 与 +4 倍率' },
  { id: 'half_joker',  name: '半手奇袭',   rarity: 'common',   cost: 5, icon: '✂️', desc: '本次出牌 ≤ 3 张时，+20 倍率' },
  { id: 'banner',      name: '残旗军徽',   rarity: 'common',   cost: 5, icon: '🚩', desc: '每剩余 1 次弃牌机会，提供 +30 筹码' },
  { id: 'miner',       name: '星金矿工',   rarity: 'common',   cost: 5, icon: '⛏️', desc: '每次通过盲注额外获得 +$4 金币' },

  // Uncommon (Scaling / Synergies / Utility)
  { id: 'fibonacci',   name: '黄金螺旋',   rarity: 'uncommon', cost: 6, icon: '🐚', desc: '每张计分的 A/2/3/5/8 牌提供 +8 倍率' },
  { id: 'royal_mask',  name: '皇室面具',   rarity: 'uncommon', cost: 6, icon: '👑', desc: '每张计分的人头牌（J/Q/K）提供 +5 倍率' },
  { id: 'green_joker', name: '翠绿成长',   rarity: 'uncommon', cost: 6, icon: '🌿', desc: '每次出牌永久 +2 倍率，弃牌 -1 倍率（最低 0）' },
  { id: 'supernova',   name: '超新星',     rarity: 'uncommon', cost: 6, icon: '✨', desc: '按本局已打出该牌型的累计次数，每次 +2 倍率' },
  { id: 'forge',       name: '星炉锻造',   rarity: 'uncommon', cost: 6, icon: '🔨', desc: '在商店每刷新或购买 1 次，永久 +2 倍率' },
  { id: 'banker',      name: '鎏金银行家', rarity: 'uncommon', cost: 6, icon: '🏦', desc: '当前每持有 $5，提供 +3 倍率' },
  { id: 'juggler',     name: '手牌扩容',   rarity: 'uncommon', cost: 5, icon: '🤲', desc: '手牌上限永久 +1，弃牌次数 +1' },
  { id: 'hanging_chad',name: '宇宙重演',   rarity: 'uncommon', cost: 6, icon: '🔁', desc: '将打出的第 1 张计分牌额外重新触发 2 次！' },

  // Rare (Core ×Mult Explosions!)
  { id: 'duo',         name: '双子共鸣',   rarity: 'rare',     cost: 8, icon: '⚡', desc: '打出牌型包含对子时，总倍率 ×2' },
  { id: 'trio',        name: '三体引力',   rarity: 'rare',     cost: 8, icon: '☄️', desc: '打出牌型包含三条时，总倍率 ×3' },
  { id: 'tribe',       name: '星河同花',   rarity: 'rare',     cost: 8, icon: '🌌', desc: '打出牌型包含同花时，总倍率 ×2.5' },
  { id: 'order',       name: '星轨顺流',   rarity: 'rare',     cost: 8, icon: '🪐', desc: '打出牌型包含顺子时，总倍率 ×3' },
  { id: 'acrobat',     name: '绝境飞人',   rarity: 'rare',     cost: 7, icon: '🎪', desc: '本关最后 1 次出牌时，总倍率 ×3' },
  { id: 'baron',       name: '钢铁男爵',   rarity: 'rare',     cost: 8, icon: '⚔️', desc: '留在手牌中的每张 K 牌，使总倍率 ×1.5' },
  { id: 'vampire',     name: '星噬血族',   rarity: 'rare',     cost: 8, icon: '🦇', desc: '每计分 1 张增强牌（奖励/倍率/玻璃/钢铁），永久获得 +0.25 乘区倍率' },
];

export const JOKER_MAP = Object.fromEntries(JOKERS.map(j => [j.id, j]));
export const TAROT_MAP = Object.fromEntries(TAROTS.map(t => [t.id, t]));
