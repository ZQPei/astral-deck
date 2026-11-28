import {
  DECKS,
  ENHANCEMENTS,
  HAND_ORDER,
  HAND_TYPES,
  JOKERS,
  SUITS,
  rankLabel,
} from './engine/data.mjs';
import { evaluatePokerHand } from './engine/poker.mjs';
import {
  MAX_JOKERS,
  MAX_TAROTS,
  buyShopItem,
  createRun,
  dailySeedString,
  discardCards,
  enterBlind,
  enterEndless,
  handStats,
  leaveShop,
  playHand,
  reorderJoker,
  rerollShop,
  sellJoker,
  skipBlind,
  sortHand,
  useTarot,
} from './engine/game.mjs';

const appEl = document.querySelector('#app');
const modalEl = document.querySelector('#modal');
const toastEl = document.querySelector('#toast');
const soundBtn = document.querySelector('#sound-btn');
const handsBtn = document.querySelector('#hands-btn');
const recordsBtn = document.querySelector('#records-btn');
const themeBtn = document.querySelector('#theme-btn');
const brandHomeBtn = document.querySelector('#brand-home');

const SAVE_KEY = 'astral-deck.active-run.v1';
const PROFILE_KEY = 'astral-deck.profile.v1';
const THEME_KEY = 'play-hub-theme';

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, val) {
  try {
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function defaultProfile() {
  return {
    runsPlayed: 0,
    wins: 0,
    bestScore: 0,
    bestScoreHand: '',
    bestAnte: 0,
    discoveredJokers: [],
    history: [], // recent 30 runs
  };
}

const ui = {
  screen: 'home', // 'home' | 'run'
  selectedDeck: 'red',
  run: loadJson(SAVE_KEY, null),
  profile: { ...defaultProfile(), ...(loadJson(PROFILE_KEY, {}) || {}) },
  selectedCards: [], // card IDs
  selectedJokerUid: '',
  soundEnabled: true,
  // Scoring cascade animation state
  anim: null, // { breakdown, nextRun, stepIdx, timer }
};

// --- Synthesized Balatro-style Escalating Audio ---
let audioCtx = null;
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

function playTone(freq, duration = 0.08, type = 'triangle', vol = 0.14) {
  if (!ui.soundEnabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {}
}

function playStepSfx(index, isMultX) {
  const note = PENTATONIC[Math.min(PENTATONIC.length - 1, index)];
  playTone(isMultX ? note * 1.25 : note, isMultX ? 0.14 : 0.075, isMultX ? 'sawtooth' : 'triangle', isMultX ? 0.13 : 0.12);
}

function playBoomSfx() {
  playTone(523.25, 0.18, 'triangle', 0.14);
  setTimeout(() => playTone(659.25, 0.18, 'triangle', 0.14), 55);
  setTimeout(() => playTone(783.99, 0.28, 'triangle', 0.16), 110);
}

function updateSoundBtn() {
  soundBtn.textContent = ui.soundEnabled ? '音效:开' : '音效:关';
  soundBtn.setAttribute('aria-pressed', String(ui.soundEnabled));
}
soundBtn.addEventListener('click', () => {
  ui.soundEnabled = !ui.soundEnabled;
  updateSoundBtn();
  if (ui.soundEnabled) playTone(523.25, 0.08);
});
updateSoundBtn();

// --- Theme Sync ---
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
function isDarkTheme() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'dark') return true;
  if (explicit === 'light') return false;
  return systemDark.matches;
}
function updateThemeBtn() {
  const dark = isDarkTheme();
  themeBtn.textContent = dark ? '浅色' : '深色';
  themeBtn.setAttribute('aria-pressed', String(dark));
}
themeBtn.addEventListener('click', () => {
  const next = isDarkTheme() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  updateThemeBtn();
});
systemDark.addEventListener('change', updateThemeBtn);
updateThemeBtn();

let toastTimer = null;
function showToast(text, isError = false) {
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastEl.classList.toggle('error', isError);
  toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, isError ? 3200 : 2100);
}

// --- Persistence & Profile ---
function recordDiscoveredJokers(run) {
  if (!run) return;
  let changed = false;
  for (const j of run.jokers) {
    if (!ui.profile.discoveredJokers.includes(j.id)) {
      ui.profile.discoveredJokers.push(j.id);
      changed = true;
    }
  }
  if (run.bestHandScore > ui.profile.bestScore) {
    ui.profile.bestScore = run.bestHandScore;
    ui.profile.bestScoreHand = run.bestHandName;
    changed = true;
  }
  if (run.ante > ui.profile.bestAnte) {
    ui.profile.bestAnte = run.ante;
    changed = true;
  }
  if (changed) saveJson(PROFILE_KEY, ui.profile);
}

function archiveCompletedRun(run, won) {
  if (!run || run._archived) return;
  run._archived = true;
  ui.profile.runsPlayed += 1;
  if (won) ui.profile.wins += 1;
  recordDiscoveredJokers(run);
  const now = new Date();
  const timeText = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  ui.profile.history.unshift({
    timeText,
    deckName: run.deckName,
    seedText: run.seedText,
    isDaily: run.isDaily,
    won,
    ante: run.ante,
    blindsCleared: run.blindsCleared,
    bestHandScore: run.bestHandScore,
    bestHandName: run.bestHandName,
    jokers: run.jokers.map(j => j.name),
  });
  if (ui.profile.history.length > 30) ui.profile.history.length = 30;
  saveJson(PROFILE_KEY, ui.profile);
}

function persistRun() {
  if (ui.run && ui.run.phase !== 'gameover') {
    recordDiscoveredJokers(ui.run);
    saveJson(SAVE_KEY, ui.run);
  } else {
    saveJson(SAVE_KEY, null);
  }
}

// --- Scoring Cascade Animation ---
function finishScoringAnimation() {
  if (!ui.anim) return;
  clearTimeout(ui.anim.timer);
  const nextRun = ui.anim.nextRun;
  const shattered = ui.anim.breakdown.shatteredIds;
  ui.anim = null;
  ui.run = nextRun;
  ui.selectedCards = [];
  if (ui.run.phase === 'victory') {
    playBoomSfx();
    archiveCompletedRun(ui.run, true);
  } else if (ui.run.phase === 'gameover') {
    archiveCompletedRun(ui.run, ui.run.endless);
  } else if (ui.run.phase === 'shop') {
    playBoomSfx();
  }
  if (shattered.length) showToast('🔮 玻璃牌发挥 ×2 威力后碎裂了！');
  persistRun();
  render();
}

function startScoringAnimation(breakdown, nextRun) {
  ui.anim = {
    breakdown,
    nextRun,
    stepIdx: 0,
    timer: null,
  };
  const tick = () => {
    if (!ui.anim) return;
    const step = ui.anim.breakdown.steps[ui.anim.stepIdx];
    if (step) {
      playStepSfx(ui.anim.stepIdx, Boolean(step.multX));
    }
    render();
    if (ui.anim.stepIdx + 1 < ui.anim.breakdown.steps.length) {
      ui.anim.stepIdx += 1;
      ui.anim.timer = setTimeout(tick, 145);
    } else {
      ui.anim.timer = setTimeout(() => {
        finishScoringAnimation();
      }, 480);
    }
  };
  tick();
}

// --- Modals ---
function openHandsModal() {
  const r = ui.run;
  const rows = HAND_ORDER.map(id => {
    const def = HAND_TYPES[id];
    const st = r ? handStats(r, id) : { level: 1, chips: def.baseChips, mult: def.baseMult };
    const played = r ? (r.handPlayCounts[id] || 0) : 0;
    return `<tr>
      <td><strong>${esc(def.name)}</strong> <span class="muted small">${esc(def.planet)}</span></td>
      <td><span class="tag gold">Lv.${st.level}</span></td>
      <td><span class="tag chips">${st.chips}</span> × <span class="tag mult">${st.mult}</span></td>
      <td>+${def.addChips} / +${def.addMult}</td>
      <td>${played}</td>
    </tr>`;
  }).join('');

  modalEl.innerHTML = `
    <div class="modal-header">
      <h2 id="modal-title">牌型等级与基础倍率表</h2>
      <button type="button" class="btn btn-sm" data-modal-close>关闭</button>
    </div>
    <p class="muted small" style="margin: 0 0 0.75rem;">
      在商店购买对应<strong>星象牌（Planet）</strong>可永久提升该牌型等级。只有构成牌型的牌会参与计分！
    </p>
    <div class="table-scroll">
      <table class="data-table">
        <thead><tr><th>牌型</th><th>等级</th><th>基础 筹码×倍率</th><th>每级成长</th><th>本局打出</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
  modalEl.showModal();
}

function openDeckModal() {
  const r = ui.run;
  if (!r) return;
  const inDraw = new Set(r.drawPile.map(c => c.id));
  const bySuit = Object.keys(SUITS).map(suit => {
    const cards = r.deck
      .filter(c => c.suit === suit)
      .sort((a, b) => b.rank - a.rank);
    const chips = cards
      .map(c => {
        const enh = c.enhancement !== 'none' ? `(${ENHANCEMENTS[c.enhancement].name.slice(0, 2)})` : '';
        const dim = inDraw.has(c.id) ? '' : 'opacity:0.38;';
        return `<span class="tag" style="${dim}">${rankLabel(c.rank)}${enh}</span>`;
      })
      .join(' ');
    return `<div style="margin-bottom:0.65rem;"><strong>${SUITS[suit].symbol} ${SUITS[suit].name}（剩余 ${cards.filter(c => inDraw.has(c.id)).length}/${cards.length}）</strong><div class="btn-row" style="margin-top:0.35rem;">${chips}</div></div>`;
  }).join('');

  modalEl.innerHTML = `
    <div class="modal-header">
      <h2 id="modal-title">牌库一览（总计 ${r.deck.length} 张 · 牌堆余 ${r.drawPile.length} 张）</h2>
      <button type="button" class="btn btn-sm" data-modal-close>关闭</button>
    </div>
    <p class="muted small" style="margin:0 0 0.8rem;">高亮为仍在抽牌堆中的牌，半透明为本关已摸出或已打出的牌。</p>
    ${bySuit}
  `;
  modalEl.showModal();
}

function openRecordsModal(tab = 'history') {
  const p = ui.profile;
  const tabs = `
    <div class="modal-tabs">
      <button type="button" class="modal-tab ${tab === 'history' ? 'active' : ''}" data-rec-tab="history">历史战绩</button>
      <button type="button" class="modal-tab ${tab === 'jokers' ? 'active' : ''}" data-rec-tab="jokers">小丑图鉴 (${p.discoveredJokers.length}/${JOKERS.length})</button>
    </div>
  `;

  let body = '';
  if (tab === 'jokers') {
    const cards = JOKERS.map(j => {
      const seen = p.discoveredJokers.includes(j.id);
      const rarLabel = j.rarity === 'rare' ? '稀有' : j.rarity === 'uncommon' ? '罕见' : '普通';
      const rarTone = j.rarity === 'rare' ? 'rare' : j.rarity === 'uncommon' ? 'chips' : 'emerald';
      return `
        <div class="joker-card rarity-${j.rarity}" style="max-width:none; ${seen ? '' : 'opacity:0.55;'}">
          <div class="joker-head">
            <span>${j.icon} ${esc(j.name)}</span>
            <span class="tag ${rarTone}">${rarLabel} · $${j.cost}</span>
          </div>
          <div class="joker-desc">${esc(j.desc)}</div>
        </div>
      `;
    }).join('');
    body = `<div class="deck-grid">${cards}</div>`;
  } else {
    const rows = p.history.length
      ? p.history
          .map(
            h => `<tr>
              <td>${esc(h.timeText)}${h.isDaily ? ' <span class="tag gold">每日</span>' : ''}</td>
              <td>${esc(h.deckName)}</td>
              <td>${h.won ? '<span class="tag emerald">通关</span>' : '<span class="tag mult">止步</span>'} Ante ${h.ante}</td>
              <td><strong>${h.bestHandScore.toLocaleString()}</strong> <span class="muted small">${esc(h.bestHandName)}</span></td>
              <td class="small muted">${esc(h.jokers.join('、') || '无')}</td>
            </tr>`,
          )
          .join('')
      : `<tr><td colspan="5" class="muted">暂无完赛记录，快去开启你的第一局星渊之旅吧！</td></tr>`;

    body = `
      <div class="hud-stats" style="margin-bottom:0.9rem;">
        <div class="stat-box"><span>总开局</span><strong>${p.runsPlayed}</strong></div>
        <div class="stat-box"><span>通关次数</span><strong style="color:var(--emerald);">${p.wins}</strong></div>
        <div class="stat-box"><span>最高单手分</span><strong style="color:var(--gold);">${p.bestScore.toLocaleString()}</strong></div>
        <div class="stat-box"><span>最高底注</span><strong>Ante ${p.bestAnte}</strong></div>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>时间</th><th>卡组</th><th>结局</th><th>最高单手</th><th>终局小丑</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  modalEl.innerHTML = `
    <div class="modal-header">
      <h2 id="modal-title">星渊牌局 · 战绩与图鉴</h2>
      <button type="button" class="btn btn-sm" data-modal-close>关闭</button>
    </div>
    ${tabs}
    ${body}
  `;
  if (!modalEl.open) modalEl.showModal();
}

// --- Renderers ---
function renderHome() {
  const hasActiveRun = ui.run && ui.run.phase !== 'gameover';
  const todaySeed = dailySeedString();
  const deckCards = Object.values(DECKS)
    .map(
      d => `
        <button type="button" class="deck-opt ${ui.selectedDeck === d.id ? 'active' : ''}" data-action="pick-deck" data-id="${d.id}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>${esc(d.name)}</strong>
            <span class="tag gold">${d.hands}出 / ${d.discards}弃 / $${d.money}</span>
          </div>
          <span class="muted small">${esc(d.desc)}</span>
        </button>
      `,
    )
    .join('');

  appEl.innerHTML = `
    <section class="hero">
      <div class="hero-badge">BALATRO-LIKE · ROGUELIKE DECKBUILDER</div>
      <h1>星渊牌局 · Astral Deck</h1>
      <p>用「筹码 × 倍率」引爆连锁得分！收集 32 张星灵小丑牌、升级星象牌型、用秘术重塑 52 张牌库，突破 8 轮盲注直冲无尽星渊。</p>
    </section>

    ${
      hasActiveRun
        ? `<div class="banner gold">
            <span>检测到未完成的牌局：<strong>${esc(ui.run.deckName)}</strong> · Ante ${ui.run.ante} · $${ui.run.money}（最高单手 ${ui.run.bestHandScore.toLocaleString()}）</span>
            <button type="button" class="btn btn-sm btn-gold" data-action="continue-run">继续本局 →</button>
          </div>`
        : ''
    }

    <section class="card form-stack">
      <h2 class="card-title" style="margin-bottom:0;">
        <span>选择起始卡组</span>
        <span class="muted small">历史最高单手：<strong>${ui.profile.bestScore.toLocaleString()}</strong></span>
      </h2>
      <div class="deck-grid">${deckCards}</div>
      <div class="btn-row-2">
        <button type="button" class="btn btn-chips" data-action="new-run">开始新牌局</button>
        <button type="button" class="btn btn-gold" data-action="daily-run">今日每日挑战 (${esc(todaySeed.slice(6))})</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">玩法速览</h2>
      <p class="muted small" style="margin:0;">
        • <strong>计分公式</strong>：每手得分 = <span class="tag chips">筹码</span> × <span class="tag mult">倍率</span>。选中 1–5 张牌可实时预览牌型。<br>
        • <strong>小丑顺序很重要</strong>：小丑牌从左到右依次触发，把 <strong>+倍率</strong> 排在左边、<strong>×倍率</strong>（乘区）排在右边，轻松轰出几万到百万分！<br>
        • <strong>利息经济</strong>：过关时每持有 $5 额外赚 $1 利息（存到 $25 吃满每关 +$5 利息）。
      </p>
    </section>
  `;
}

function renderJokersAndTarots(r) {
  const pulseId = ui.anim ? ui.anim.breakdown.steps[ui.anim.stepIdx]?.sourceId : '';
  const jokersHtml = r.jokers.length
    ? r.jokers
        .map(j => {
          const isSel = ui.selectedJokerUid === j.uid;
          const isPulse = pulseId === j.uid;
          let extra = '';
          if (j.id === 'green_joker' || j.id === 'forge') extra = `<span class="tag mult">当前 +${j.bonusMult}倍</span>`;
          else if (j.id === 'vampire') extra = `<span class="tag rare">当前 ×${j.xMult}</span>`;
          else if (j.id === 'banker') extra = `<span class="tag gold">当前 +${Math.floor(r.money / 5) * 3}倍</span>`;
          return `
            <button type="button" class="joker-card rarity-${j.rarity} ${isSel ? 'selected' : ''} ${isPulse ? 'pulse' : ''}" data-action="select-joker" data-uid="${j.uid}">
              <div class="joker-head"><span>${j.icon} ${esc(j.name)}</span></div>
              <div class="joker-desc">${esc(j.desc)}</div>
              ${extra ? `<div>${extra}</div>` : ''}
            </button>
          `;
        })
        .join('')
    : '<span class="muted small">尚未装备小丑牌（过关后在星渊商店购买，最多 5 张）。</span>';

  const selJokerIdx = r.jokers.findIndex(j => j.uid === ui.selectedJokerUid);
  const selJoker = selJokerIdx >= 0 ? r.jokers[selJokerIdx] : null;
  const jokerBar = selJoker && !ui.anim
    ? `
      <div class="banner" style="margin-top:0.55rem;">
        <span class="small">已选 <strong>${esc(selJoker.name)}</strong>（小丑从左到右触发，把 ×倍率 放右边！）</span>
        <div class="btn-row">
          <button type="button" class="btn btn-sm" data-action="move-joker" data-uid="${selJoker.uid}" data-delta="-1" ${selJokerIdx === 0 ? 'disabled' : ''}>← 左移</button>
          <button type="button" class="btn btn-sm" data-action="move-joker" data-uid="${selJoker.uid}" data-delta="1" ${selJokerIdx === r.jokers.length - 1 ? 'disabled' : ''}>右移 →</button>
          <button type="button" class="btn btn-sm btn-mult" data-action="sell-joker" data-uid="${selJoker.uid}">出售 +$${selJoker.sellValue}</button>
        </div>
      </div>
    `
    : '';

  const tarotsHtml = r.tarots.length
    ? r.tarots
        .map(t => `
          <button type="button" class="tarot-card" data-action="use-tarot" data-uid="${t.uid}" ${ui.anim ? 'disabled' : ''}>
            <div class="joker-head"><span>${t.icon} ${esc(t.name)}</span><span class="tag rare">使用</span></div>
            <div class="joker-desc">${esc(t.desc)}</div>
          </button>
        `)
        .join('')
    : '<span class="muted small">空槽位（可在商店购买秘术牌改造手牌）。</span>';

  return `
    <div class="slots-row">
      <section class="card" style="padding:0.8rem;">
        <div class="card-title" style="margin-bottom:0.45rem; font-size:0.92rem;">
          <span>小丑牌槽（${r.jokers.length} / ${MAX_JOKERS}）</span>
          <span class="muted small">点击小丑可调整顺序或出售</span>
        </div>
        <div class="slot-tray">${jokersHtml}</div>
        ${jokerBar}
      </section>
      <section class="card" style="padding:0.8rem;">
        <div class="card-title" style="margin-bottom:0.45rem; font-size:0.92rem;">
          <span>秘术消耗品（${r.tarots.length} / ${MAX_TAROTS}）</span>
        </div>
        <div class="slot-tray">${tarotsHtml}</div>
      </section>
    </div>
  `;
}

function renderHud(r) {
  const blind = r.blinds[r.blindIndex] || r.blinds[0];
  const pct = blind ? Math.min(100, Math.round((r.roundScore / blind.targetScore) * 100)) : 0;

  // Formula box values (either live scoring animation OR selected hand preview!)
  let handTitle = '选择 1–5 张手牌';
  let handLv = '';
  let dispChips = 0;
  let dispMult = 0;
  let popText = '';
  let isScoring = false;

  if (ui.anim) {
    isScoring = true;
    const step = ui.anim.breakdown.steps[ui.anim.stepIdx];
    handTitle = ui.anim.breakdown.handName;
    dispChips = Math.round(step.chipsAfter);
    dispMult = step.multAfter;
    const parts = [];
    if (step.deltaChips) parts.push(`+${step.deltaChips} 筹码`);
    if (step.deltaMult) parts.push(`+${step.deltaMult} 倍率`);
    if (step.multX) parts.push(`×${step.multX} 倍率！`);
    popText = `${step.label}${parts.length ? ' → ' + parts.join(' ') : ''}（点击此处跳过动画）`;
  } else if (r.phase === 'playing' && ui.selectedCards.length > 0) {
    const picked = r.hand.filter(c => ui.selectedCards.includes(c.id));
    const ev = evaluatePokerHand(picked);
    if (ev) {
      const st = handStats(r, ev.handId);
      handTitle = ev.handName;
      handLv = `Lv.${st.level}`;
      dispChips = st.chips;
      dispMult = st.mult;
      popText = `基础分 ${(st.chips * st.mult).toLocaleString()}（未含单牌与小丑加成）`;
    }
  } else {
    popText = r.lastEvent;
  }

  return `
    <section class="card" style="padding: 0.85rem;">
      <div class="hud-grid">
        <div class="score-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem;">
            <strong>Ante ${r.ante}${r.endless ? ' (无尽)' : ' / 8'} · ${esc(blind?.name || '')}</strong>
            ${blind?.boss ? `<span class="tag mult">${esc(blind.boss.desc)}</span>` : `<span class="tag gold">${esc(r.deckName)}</span>`}
          </div>
          ${
            r.phase === 'playing'
              ? `<div>
                  <div style="display:flex; justify-content:space-between; font-size:0.86rem; margin-bottom:0.25rem;">
                    <span>本关得分：<strong>${r.roundScore.toLocaleString()}</strong></span>
                    <span style="color:var(--mult);">目标：<strong>${blind.targetScore.toLocaleString()}</strong></span>
                  </div>
                  <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;"></div></div>
                </div>`
              : `<div class="muted small">种子：${esc(r.seedText)} · 本局最高单手：<strong>${r.bestHandScore.toLocaleString()}</strong></div>`
          }
          <div class="hud-stats">
            <div class="stat-box hands"><span>出牌</span><strong>${r.handsLeft}</strong></div>
            <div class="stat-box discards"><span>弃牌</span><strong>${r.discardsLeft}</strong></div>
            <div class="stat-box money"><span>金币</span><strong>$${r.money}</strong></div>
            <div class="stat-box"><span>利息</span><strong>+$${Math.min(5, Math.floor(r.money / 5))}</strong></div>
          </div>
        </div>

        <div class="formula-panel ${isScoring ? 'scoring' : ''}" ${isScoring ? 'data-action="skip-anim" style="cursor:pointer;"' : ''}>
          <div class="formula-hand-title">
            <span>${esc(handTitle)}</span>
            ${handLv ? `<span class="tag gold">${handLv}</span>` : ''}
          </div>
          <div class="formula-eq">
            <div class="eq-pill chips">${dispChips.toLocaleString()}</div>
            <div class="eq-x">×</div>
            <div class="eq-pill mult">${dispMult}</div>
          </div>
          <div class="formula-pop">${esc(popText)}</div>
        </div>
      </div>
    </section>
  `;
}

function renderBlindSelect(r) {
  const cards = r.blinds
    .map(b => {
      const isCur = b.status === 'current';
      const isDone = b.status === 'defeated' || b.status === 'skipped';
      const statusText = b.status === 'defeated' ? '已击破' : b.status === 'skipped' ? '已跳过' : isCur ? '当前盲注' : '待解锁';
      return `
        <div class="blind-card ${b.kind} ${isCur ? 'current' : ''} ${isDone ? 'done' : ''}">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
              <strong>${esc(b.name)}</strong>
              <span class="tag ${isCur ? 'gold' : ''}">${statusText}</span>
            </div>
            <div class="muted small" style="margin-top:0.35rem;">达标分数</div>
            <div class="blind-target">${b.targetScore.toLocaleString()}</div>
            <div class="muted small">过关赏金：<strong>$${b.reward}</strong>${b.boss ? `<br><span style="color:var(--mult);">Boss 词条：${esc(b.boss.desc)}</span>` : ''}</div>
          </div>
          ${
            isCur
              ? `<div class="form-stack" style="gap:0.45rem;">
                  <button type="button" class="btn btn-chips btn-block" data-action="enter-blind">迎战此盲注</button>
                  ${
                    b.skipTag
                      ? `<button type="button" class="btn btn-sm btn-ghost btn-block" data-action="skip-blind" title="${esc(b.skipTag.desc)}">跳过：${esc(b.skipTag.name)} (${esc(b.skipTag.desc.replace('跳过本关，', ''))})</button>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `
    <section class="card form-stack">
      <h2 class="card-title" style="margin-bottom:0;">
        <span>Ante ${r.ante} · 选择盲注</span>
        <span class="muted small">击破 Ante 8 Boss 即可通关</span>
      </h2>
      <div class="blinds-grid">${cards}</div>
    </section>
  `;
}

function renderPlayingTable(r) {
  const blind = r.blinds[r.blindIndex];
  const boss = blind?.boss;
  const pulseId = ui.anim ? ui.anim.breakdown.steps[ui.anim.stepIdx]?.sourceId : '';

  // During animation, show played cards above hand so player sees each card pulse!
  const playedStrip = ui.anim
    ? `
      <div style="text-align:center;">
        <div class="muted small" style="margin-bottom:0.35rem;">出牌连锁计分中…（点击上方计分板可立即跳过）</div>
        <div class="hand-tray" style="min-height: 98px; padding-top:0.2rem;">
          ${ui.anim.breakdown.playedCards
            .map(c => {
              const s = SUITS[c.suit];
              const isPulse = pulseId === c.id;
              const isScoring = ui.anim.breakdown.scoringIds.includes(c.id);
              const enh = ENHANCEMENTS[c.enhancement];
              return `
                <div class="pcard suit-${s.color} enh-${c.enhancement} ${isPulse ? 'pulse' : ''}" style="${isScoring ? '' : 'opacity:0.48;'}">
                  <span class="pcard-top">${rankLabel(c.rank)}${s.symbol}</span>
                  <span class="pcard-mid">${s.symbol}</span>
                  <span class="pcard-enh">${enh.badge || '+' + (c.rank === 14 ? 11 : Math.min(10, c.rank))}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    : '';

  const handCards = r.hand
    .map(c => {
      const s = SUITS[c.suit];
      const isSel = ui.selectedCards.includes(c.id);
      const isDebuffed = boss?.debuffSuit === c.suit;
      const isPulse = pulseId === c.id;
      const enh = ENHANCEMENTS[c.enhancement];
      return `
        <button type="button" class="pcard suit-${s.color} enh-${c.enhancement} ${isSel ? 'selected' : ''} ${isDebuffed ? 'debuffed' : ''} ${isPulse ? 'pulse' : ''}" data-action="toggle-card" data-id="${c.id}" ${ui.anim ? 'disabled' : ''}>
          <span class="pcard-top">${rankLabel(c.rank)}${s.symbol}</span>
          <span class="pcard-mid">${isDebuffed ? '✕' : s.symbol}</span>
          <span class="pcard-enh">${isDebuffed ? '失效' : (enh.badge || '+' + (c.rank === 14 ? 11 : Math.min(10, c.rank)))}</span>
        </button>
      `;
    })
    .join('');

  const selCount = ui.selectedCards.length;

  return `
    <section class="felt-table">
      ${playedStrip}
      <div class="hand-tray">${handCards}</div>
      <div class="btn-row-2">
        <button type="button" class="btn btn-chips" data-action="play-hand" ${selCount < 1 || ui.anim ? 'disabled' : ''}>
          出牌计分 ${selCount ? `(${selCount} 张)` : ''}
        </button>
        <button type="button" class="btn btn-mult" data-action="discard-hand" ${selCount < 1 || r.discardsLeft <= 0 || ui.anim ? 'disabled' : ''}>
          弃牌换牌 ${selCount ? `(${selCount} 张)` : ''}
        </button>
      </div>
      <div class="btn-row" style="justify-content: space-between;">
        <div class="btn-row">
          <button type="button" class="btn btn-sm" data-action="sort-hand" data-mode="rank" ${ui.anim ? 'disabled' : ''}>按点数排序</button>
          <button type="button" class="btn btn-sm" data-action="sort-hand" data-mode="suit" ${ui.anim ? 'disabled' : ''}>按花色排序</button>
          ${selCount ? `<button type="button" class="btn btn-sm btn-ghost" data-action="clear-sel">取消选中</button>` : ''}
        </div>
        <button type="button" class="btn btn-sm" data-action="view-deck">牌库余 ${r.drawPile.length}/${r.deck.length}</button>
      </div>
    </section>
  `;
}

function renderShop(r) {
  const c = r.lastCashout;
  const cashBanner = c
    ? `<div class="banner emerald">
        <span>🎉 击破「${esc(c.blindName)}」赏金明细：基础 $${c.baseReward} + 剩牌 $${c.handsBonus} + 利息 $${c.interest}${c.minerBonus ? ` + 矿工 $${c.minerBonus}` : ''} = <strong>+$${c.totalEarned}</strong></span>
      </div>`
    : '';

  const itemsHtml = r.shop.items
    .map(item => {
      const canBuy = !item.sold && r.money >= item.cost;
      const badgeTone = item.kind === 'planet' ? 'chips' : item.kind === 'tarot' ? 'rare' : item.rarity === 'rare' ? 'rare' : item.rarity === 'uncommon' ? 'chips' : 'emerald';
      const typeText = item.kind === 'planet' ? '星象升级' : item.kind === 'tarot' ? '秘术消耗' : (item.rarity === 'rare' ? '稀有小丑' : item.rarity === 'uncommon' ? '罕见小丑' : '普通小丑');
      return `
        <div class="shop-item ${item.sold ? 'sold' : ''}">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.35rem; margin-bottom:0.3rem;">
              <strong>${item.icon} ${esc(item.name)}</strong>
              <span class="tag ${badgeTone}">${typeText}</span>
            </div>
            <div class="muted small">${esc(item.desc)}</div>
          </div>
          <button type="button" class="btn btn-sm ${canBuy ? 'btn-gold' : ''}" data-action="buy-item" data-uid="${item.uid}" ${canBuy ? '' : 'disabled'}>
            ${item.sold ? '已售罄' : `购买 $${item.cost}`}
          </button>
        </div>
      `;
    })
    .join('');

  return `
    ${cashBanner}
    <section class="card form-stack">
      <div class="card-title" style="margin-bottom:0;">
        <span>🛒 星渊商店</span>
        <div class="btn-row">
          <button type="button" class="btn btn-sm" data-action="reroll-shop" ${r.money < r.shop.rerollCost ? 'disabled' : ''}>刷新货架 ($${r.shop.rerollCost})</button>
          <button type="button" class="btn btn-sm btn-emerald" data-action="leave-shop">下一关 →</button>
        </div>
      </div>
      <div class="shop-grid">${itemsHtml}</div>
    </section>
  `;
}

function renderEndScreen(r) {
  const isWin = r.phase === 'victory';
  return `
    <section class="card form-stack">
      <div class="banner ${isWin ? 'emerald' : 'mult'}">
        <div>
          <strong style="font-size:1.18rem;">${isWin ? '🏆 恭喜通关 Ante 8 · 星渊征服者！' : `💀 止步于 Ante ${r.ante} · 星渊吞噬`}</strong>
          <div class="small" style="margin-top:0.25rem;">${esc(r.lastEvent)}</div>
        </div>
      </div>
      <div class="hud-stats">
        <div class="stat-box"><span>卡组</span><strong>${esc(r.deckName)}</strong></div>
        <div class="stat-box"><span>通过盲注</span><strong>${r.blindsCleared} 关</strong></div>
        <div class="stat-box"><span>最高单手</span><strong style="color:var(--gold);">${r.bestHandScore.toLocaleString()}</strong></div>
        <div class="stat-box"><span>总出牌</span><strong>${r.handsPlayedTotal} 手</strong></div>
      </div>
      <div class="btn-row">
        ${isWin ? '<button type="button" class="btn btn-gold" style="flex:1;" data-action="enter-endless">🔥 进入无尽星渊（Ante 9+）</button>' : ''}
        <button type="button" class="btn btn-chips" style="flex:1;" data-action="new-run">再来一局</button>
        <button type="button" class="btn" data-action="go-home">返回首页</button>
      </div>
    </section>
  `;
}

function renderRun() {
  const r = ui.run;
  let mainSection = '';
  if (r.phase === 'blind_select') mainSection = renderBlindSelect(r);
  else if (r.phase === 'playing') mainSection = renderPlayingTable(r);
  else if (r.phase === 'shop') mainSection = renderShop(r);
  else mainSection = renderEndScreen(r);

  appEl.innerHTML = `
    ${renderHud(r)}
    ${renderJokersAndTarots(r)}
    ${mainSection}
  `;
}

function render() {
  if (ui.screen === 'run' && ui.run) renderRun();
  else renderHome();
}

// --- Events ---
brandHomeBtn.addEventListener('click', () => {
  if (ui.anim) finishScoringAnimation();
  ui.screen = 'home';
  render();
});

handsBtn.addEventListener('click', openHandsModal);
recordsBtn.addEventListener('click', () => openRecordsModal('history'));

modalEl.addEventListener('click', event => {
  if (event.target === modalEl || event.target.closest('[data-modal-close]')) {
    modalEl.close();
    return;
  }
  const tab = event.target.closest('[data-rec-tab]');
  if (tab) openRecordsModal(tab.dataset.recTab);
});

document.addEventListener('click', event => {
  const btn = event.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;

  switch (action) {
    case 'pick-deck':
      ui.selectedDeck = btn.dataset.id;
      render();
      break;

    case 'continue-run':
      if (ui.run) { ui.screen = 'run'; render(); }
      break;

    case 'new-run':
      ui.run = createRun({ deckId: ui.selectedDeck, isDaily: false });
      ui.selectedCards = [];
      ui.selectedJokerUid = '';
      ui.screen = 'run';
      persistRun();
      render();
      break;

    case 'daily-run':
      ui.run = createRun({ deckId: ui.selectedDeck, seedText: dailySeedString(), isDaily: true });
      ui.selectedCards = [];
      ui.selectedJokerUid = '';
      ui.screen = 'run';
      persistRun();
      showToast(`已开启今日每日挑战 (${ui.run.seedText})`);
      render();
      break;

    case 'go-home':
      ui.screen = 'home';
      render();
      break;

    case 'enter-blind':
      ui.run = enterBlind(ui.run);
      ui.selectedCards = [];
      playTone(392, 0.08);
      persistRun();
      render();
      break;

    case 'skip-blind':
      ui.run = skipBlind(ui.run);
      playTone(523.25, 0.09);
      persistRun();
      render();
      break;

    case 'toggle-card': {
      const id = btn.dataset.id;
      const idx = ui.selectedCards.indexOf(id);
      if (idx >= 0) {
        ui.selectedCards.splice(idx, 1);
        playTone(300, 0.04, 'sine', 0.08);
      } else if (ui.selectedCards.length >= 5) {
        showToast('每次最多选择 5 张牌。');
        return;
      } else {
        ui.selectedCards.push(id);
        playTone(440 + ui.selectedCards.length * 40, 0.04, 'sine', 0.09);
      }
      render();
      break;
    }

    case 'clear-sel':
      ui.selectedCards = [];
      render();
      break;

    case 'sort-hand':
      ui.run.sortMode = btn.dataset.mode;
      ui.run.hand = sortHand(ui.run.hand, ui.run.sortMode);
      persistRun();
      render();
      break;

    case 'view-deck':
      openDeckModal();
      break;

    case 'discard-hand': {
      const res = discardCards(ui.run, ui.selectedCards);
      if (res.error) { showToast(res.error, true); return; }
      ui.run = res.state;
      ui.selectedCards = [];
      playTone(220, 0.07);
      persistRun();
      render();
      break;
    }

    case 'play-hand': {
      const res = playHand(ui.run, ui.selectedCards);
      if (res.error) { showToast(res.error, true); return; }
      startScoringAnimation(res.breakdown, res.state);
      break;
    }

    case 'skip-anim':
      finishScoringAnimation();
      break;

    case 'select-joker':
      ui.selectedJokerUid = ui.selectedJokerUid === btn.dataset.uid ? '' : btn.dataset.uid;
      render();
      break;

    case 'move-joker':
      ui.run = reorderJoker(ui.run, btn.dataset.uid, Number(btn.dataset.delta));
      persistRun();
      render();
      break;

    case 'sell-joker': {
      const res = sellJoker(ui.run, btn.dataset.uid);
      if (res.error) { showToast(res.error, true); return; }
      ui.run = res.state;
      ui.selectedJokerUid = '';
      playTone(587.33, 0.08);
      persistRun();
      render();
      break;
    }

    case 'use-tarot': {
      const res = useTarot(ui.run, btn.dataset.uid, ui.selectedCards);
      if (res.error) { showToast(res.error, true); return; }
      ui.run = res.state;
      ui.selectedCards = [];
      playBoomSfx();
      showToast(ui.run.lastEvent);
      persistRun();
      render();
      break;
    }

    case 'buy-item': {
      const res = buyShopItem(ui.run, btn.dataset.uid);
      if (res.error) { showToast(res.error, true); return; }
      ui.run = res.state;
      playTone(659.25, 0.09);
      persistRun();
      render();
      break;
    }

    case 'reroll-shop': {
      const res = rerollShop(ui.run);
      if (res.error) { showToast(res.error, true); return; }
      ui.run = res.state;
      playTone(349.23, 0.06);
      persistRun();
      render();
      break;
    }

    case 'leave-shop':
      ui.run = leaveShop(ui.run);
      ui.selectedJokerUid = '';
      persistRun();
      render();
      break;

    case 'enter-endless':
      ui.run = enterEndless(ui.run);
      persistRun();
      render();
      break;
  }
});

render();
