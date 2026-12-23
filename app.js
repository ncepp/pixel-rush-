(()=>{
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('arena');
const ctx = canvas.getContext('2d', { alpha: false });

const scoreEl = $('score');
const levelEl = $('level');
const bestEl = $('best');
const livesEl = $('lives');
const hint = $('hint');
const feedback = $('feedback');
const playBtn = $('play');
const shareBtn = $('share');
const sharePanel = $('share-panel');
const toast = $('toast');
const arena = canvas.parentElement;
const modeRibbon = $('mode-ribbon');
const comboEl = $('combo');
const bestComboEl = $('best-combo');
const perfectEl = $('perfect-count');
const backHomeBtn = $('back-home');

const W = 640;
const H = 180;
const STORE = 'pixelrush-v3';
const comboColors = ['#ff8c83', '#9a7cff', '#ffb347', '#35c9bd', '#ed6aa8'];

const modes = {
  classic: { name: 'CLASSIQUE', lives: 3, speed: 1, width: 1 },
  rush:    { name: 'RUSH',     lives: 1, speed: 1.55, width: 0.82 },
  endless: { name: 'ENDURANCE', lives: 5, speed: 0.82, width: 1.12 }
};

let state = 'ready';
let mode = 'classic';
let score = 0;
let level = 1;
let lives = 3;
let best = 0;
let bestScores = { classic: 0, rush: 0, endless: 0 };
let pos = 12;
let dir = 1;
let last = 0;
let raf = 0;
let combo = 0;
let bestCombo = 0;
let perfects = 0;
let target = { x: 270, w: 100 };
let soundOn = true;
let audio = null;
let dailyDone = false;
let toastTimer = 0;
let particles = [];
let hitFlash = 0; // 0 = none, >0 = intensity for visual

let stats = { games: 0, total: 0, perfects: 0 };
const today = new Date().toISOString().slice(0, 10);

// Load saved data
try {
  const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
  bestScores = { classic: 0, rush: 0, endless: 0, ...(saved.bestScores || {}) };
  if (!saved.bestScores) bestScores.classic = Number(saved.best) || 0;
  best = Number(bestScores.classic) || 0;
  stats = { ...stats, ...(saved.stats || {}) };
  dailyDone = saved.dailyDate === today && !!saved.dailyDone;
  soundOn = saved.soundOn !== false;
} catch (e) {}

function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify({
      best, bestScores, stats, dailyDate: today, dailyDone, soundOn
    }));
  } catch (e) {}
}

function beep(freq = 520, duration = 0.07, type = 'sine', volume = 0.035) {
  if (!soundOn) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = audio || new AC();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(volume, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + duration);
  } catch (e) {}
}

function vibrate(ms = 12) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {}
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function clearComboVisual() {
  document.body.classList.remove('combo-burst');
  document.body.removeAttribute('data-combo-tier');
  document.documentElement.style.removeProperty('--combo-color');
}

function comboColor() {
  return combo >= 5
    ? comboColors[(Math.floor(combo / 5) - 1) % comboColors.length]
    : '#b9ed65';
}

function comboMilestone() {
  const tier = Math.floor(combo / 5);
  document.body.dataset.comboTier = String(tier);
  document.documentElement.style.setProperty('--combo-color', comboColor());
  document.body.classList.remove('combo-burst');
  void document.body.offsetWidth;
  document.body.classList.add('combo-burst');
  setTimeout(() => document.body.classList.remove('combo-burst'), 850);
  showToast('COMBO ×' + combo + ' ! Continue la série !');
  beep(680 + tier * 90, 0.18, 'triangle', 0.06);
  vibrate([30, 40, 30]);
}

function saveBest() {
  best = Number(bestScores[mode]) || 0;
  if (score > best) {
    best = score;
    bestScores[mode] = score;
    bestEl.textContent = String(best);
    $('home-record').textContent = 'RECORD ' + modes[mode].name + ' : ' + best;
    persist();
    return true;
  }
  return false;
}

// Improved zone sizing – smoother difficulty curve
function zone() {
  const baseWidth = 100 - Math.pow(level - 1, 1.15) * 4.8;
  target.w = Math.max(20, baseWidth * modes[mode].width);
  target.x = 48 + Math.random() * (W - 96 - target.w);
}

// Particle system for Perfect hits
function spawnParticles(x, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 1.8 + Math.random() * 3.5;
    particles.push({
      x,
      y: 90,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      life: 1,
      color: comboColor(),
      size: 2.5 + Math.random() * 3
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt * 0.06;
    p.y += p.vy * dt * 0.06;
    p.vy += 0.12; // gravity
    p.life -= dt * 0.0018;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = '#fff9ef';
  ctx.fillRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = '#e7dfd2';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  const accent = comboColor();

  // Target zone
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = accent;
  ctx.fillRect(target.x, 35, target.w, 110);
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.fillRect(target.x, 35, 2, 110);
  ctx.fillRect(target.x + target.w - 2, 35, 2, 110);

  // Center line
  ctx.fillStyle = '#e9e2d7';
  ctx.fillRect(0, 87, W, 6);

  // Cursor bar
  ctx.fillStyle = accent;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;
  ctx.fillRect(pos - 3, 58, 6, 64);
  ctx.shadowBlur = 0;

  // Cursor head
  ctx.beginPath();
  ctx.arc(pos, 90, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#ff8c83';
  ctx.fill();

  // STOP label
  ctx.fillStyle = '#777b91';
  ctx.font = '10px monospace';
  ctx.fillText('STOP', target.x + target.w / 2 - 13, 25);

  // Particles
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Hit flash overlay
  if (hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 80, 80, ${hitFlash * 0.25})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function updateLives() {
  livesEl.replaceChildren();
  for (let i = 0; i < modes[mode].lives; i++) {
    const dot = document.createElement('i');
    if (i >= lives) dot.className = 'off';
    livesEl.appendChild(dot);
  }
  livesEl.setAttribute('aria-label', lives + ' vies restantes');
}

function chooseMode(next) {
  if (!modes[next] || state === 'running') return;
  mode = next;
  document.querySelectorAll('.mode-option').forEach(b =>
    b.classList.toggle('selected', b.dataset.mode === mode)
  );
  modeRibbon.firstChild.textContent = 'MODE ' + modes[mode].name + ' ';
  lives = modes[mode].lives;
  best = Number(bestScores[mode]) || 0;
  bestEl.textContent = String(best);
  $('home-record').textContent = 'RECORD ' + modes[mode].name + ' : ' + best;
  updateLives();
  draw();
}

function reset() {
  cancelAnimationFrame(raf);
  clearComboVisual();
  particles = [];
  hitFlash = 0;
  state = 'ready';
  score = 0;
  level = 1;
  lives = modes[mode].lives;
  pos = 12;
  dir = 1;
  combo = 0;
  bestCombo = 0;
  perfects = 0;
  scoreEl.textContent = '0';
  levelEl.textContent = '1';
  comboEl.textContent = 'COMBO ×1';
  bestComboEl.textContent = '0';
  perfectEl.textContent = '0';
  updateLives();
  zone();
  draw();
  sharePanel.hidden = true;
  hint.textContent = 'APPUIE POUR COMMENCER';
  feedback.textContent = 'Prêt à relever le défi ?';
  playBtn.hidden = false;
  playBtn.innerHTML = 'JOUER <span>↗</span>';
}

function start() {
  if (state === 'running') return;
  clearComboVisual();
  particles = [];
  hitFlash = 0;
  score = 0;
  level = 1;
  lives = modes[mode].lives;
  pos = 12;
  dir = 1;
  combo = 0;
  bestCombo = 0;
  perfects = 0;
  scoreEl.textContent = '0';
  levelEl.textContent = '1';
  comboEl.textContent = 'COMBO ×1';
  bestComboEl.textContent = '0';
  perfectEl.textContent = '0';
  updateLives();
  zone();
  sharePanel.hidden = true;
  state = 'running';
  hint.textContent = 'TAPE AU BON MOMENT';
  feedback.textContent = 'Concentre-toi…';
  playBtn.hidden = true;
  last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
  beep(440, 0.08);
  vibrate(8);
}

function loop(now) {
  if (state !== 'running') return;
  const dt = Math.min(40, Math.max(0, now - last));
  last = now;

  // Speed increases more smoothly
  const speed = (145 + level * 19.5) * modes[mode].speed;
  pos += dir * speed * dt / 1000;

  if (pos > W - 12) {
    pos = W - 12;
    dir = -1;
  } else if (pos < 12) {
    pos = 12;
    dir = 1;
  }

  updateParticles(dt);
  if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 0.004);

  draw();
  raf = requestAnimationFrame(loop);
}

function finish() {
  state = 'over';
  cancelAnimationFrame(raf);
  hint.textContent = 'PARTIE TERMINÉE';

  const newRecord = saveBest();
  feedback.textContent = 'Score : ' + score + ' · ' + (newRecord ? 'NOUVEAU RECORD !' : 'Bien tenté !');
  $('result-title').textContent = newRecord ? 'NOUVEAU RECORD !' : 'Tu peux faire mieux ?';
  $('result-detail').textContent = score + ' points · niveau ' + level + ' · ' + perfects + ' précision(s) parfaite(s).';

  const earned = [];
  if (score >= 100) earned.push('🔥 Premier centenaire');
  if (score >= 500) earned.push('⚡ Machine de guerre');
  if (score >= 1500) earned.push('👑 Légende');
  if (bestCombo >= 5) earned.push('🎯 Série de 5');
  if (bestCombo >= 10) earned.push('🔥 Série de 10');
  if (perfects >= 3) earned.push('💎 Œil de lynx');
  if (perfects >= 8) earned.push('👁️ Vision laser');

  $('achievement').textContent = earned.length
    ? 'BADGES : ' + earned.join(' · ')
    : 'Continue : tes premiers badges sont à portée !';

  stats.games++;
  stats.total += score;
  stats.perfects += perfects;

  const wasDone = dailyDone;
  if (score >= 500) dailyDone = true;
  if (!wasDone && dailyDone) showToast('Objectif du jour validé ! 🏆');

  persist();
  sharePanel.hidden = false;
  playBtn.hidden = false;
  playBtn.innerHTML = 'REJOUER <span>↻</span>';
}

function tap() {
  if (state === 'ready' || state === 'over') {
    start();
    return;
  }
  if (state !== 'running') return;

  const center = target.x + target.w / 2;
  const dist = Math.abs(pos - center);
  const half = target.w / 2;

  if (pos >= target.x && pos <= target.x + target.w) {
    // Hit!
    const perfect = dist <= target.w * 0.18;
    const nearPerfect = dist <= target.w * 0.32;

    combo++;
    bestCombo = Math.max(bestCombo, combo);
    if (combo % 5 === 0) comboMilestone();

    // Better scoring based on precision
    const multiplier = 1 + Math.floor(combo / 3) * 0.5;
    let base = Math.max(12, Math.round(110 - (dist / half) * 55));

    if (perfect) {
      base += 60;
      perfects++;
      spawnParticles(pos, 16);
      vibrate(18);
    } else if (nearPerfect) {
      base += 25;
      vibrate(10);
    } else {
      vibrate(6);
    }

    const points = Math.round(base * multiplier);
    score += points;
    level++;

    scoreEl.textContent = String(score);
    levelEl.textContent = String(level);
    comboEl.textContent = 'COMBO ×' + combo;
    bestComboEl.textContent = String(bestCombo);
    perfectEl.textContent = String(perfects);

    if (perfect) {
      feedback.textContent = '💎 PARFAIT ! +' + points + ' PTS';
      beep(880, 0.13, 'triangle', 0.055);
    } else if (nearPerfect) {
      feedback.textContent = '✨ PRESQUE ! +' + points + ' PTS';
      beep(720, 0.09, 'sine', 0.04);
    } else if (combo >= 3) {
      feedback.textContent = '🔥 COMBO ×' + multiplier + ' · +' + points + ' PTS';
      beep(560, 0.07, 'sine', 0.035);
    } else {
      feedback.textContent = 'BIEN JOUÉ ! +' + points + ' PTS';
      beep(520, 0.07, 'sine', 0.03);
    }

    if (score >= 500 && !dailyDone) {
      $('daily-mission').classList.add('mission-done');
    }

    zone();
  } else {
    // Miss
    lives--;
    combo = 0;
    clearComboVisual();
    comboEl.textContent = 'COMBO ×1';
    updateLives();

    hitFlash = 1;
    arena.classList.remove('hit-flash');
    void arena.offsetWidth;
    arena.classList.add('hit-flash');

    feedback.textContent = 'RATÉ ! Encore ' + lives + ' vie(s).';
    beep(150, 0.16, 'sawtooth', 0.045);
    vibrate([40, 30, 40]);

    if (lives <= 0) {
      finish();
      return;
    }
    zone();
  }

  draw();
}

// Generate a nice shareable score card
function generateScoreCard() {
  const card = document.createElement('canvas');
  card.width = 720;
  card.height = 900;
  const c = card.getContext('2d');

  // Background
  const grad = c.createLinearGradient(0, 0, 720, 900);
  grad.addColorStop(0, '#fff8ed');
  grad.addColorStop(0.5, '#f5f0ff');
  grad.addColorStop(1, '#fff0e8');
  c.fillStyle = grad;
  c.fillRect(0, 0, 720, 900);

  // Soft circles
  c.fillStyle = 'rgba(185, 237, 101, 0.15)';
  c.beginPath();
  c.arc(120, 160, 180, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255, 140, 131, 0.12)';
  c.beginPath();
  c.arc(600, 720, 220, 0, Math.PI * 2);
  c.fill();

  // Brand
  c.fillStyle = '#252b45';
  c.font = '900 28px Manrope, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('PIXEL RUSH', 360, 90);

  // Mode
  c.fillStyle = '#668d35';
  c.font = '700 16px "DM Mono", monospace';
  c.fillText('MODE ' + modes[mode].name, 360, 130);

  // Big score
  c.fillStyle = '#252b45';
  c.font = '900 96px Manrope, system-ui, sans-serif';
  c.fillText(String(score), 360, 280);

  c.fillStyle = '#777b91';
  c.font = '600 22px Manrope, system-ui, sans-serif';
  c.fillText('POINTS', 360, 320);

  // Stats boxes
  const boxY = 380;
  c.fillStyle = '#fffefa';
  c.strokeStyle = '#eadfce';
  c.lineWidth = 2;
  roundRect(c, 80, boxY, 160, 110, 16);
  roundRect(c, 280, boxY, 160, 110, 16);
  roundRect(c, 480, boxY, 160, 110, 16);

  c.fillStyle = '#777b91';
  c.font = '700 13px "DM Mono", monospace';
  c.fillText('NIVEAU', 160, boxY + 35);
  c.fillText('COMBO', 360, boxY + 35);
  c.fillText('PARFAITS', 560, boxY + 35);

  c.fillStyle = '#252b45';
  c.font = '900 36px Manrope, system-ui, sans-serif';
  c.fillText(String(level), 160, boxY + 80);
  c.fillText(String(bestCombo), 360, boxY + 80);
  c.fillText(String(perfects), 560, boxY + 80);

  // Challenge text
  c.fillStyle = '#252b45';
  c.font = '800 26px Manrope, system-ui, sans-serif';
  c.fillText('Tu peux faire mieux ?', 360, 560);

  c.fillStyle = '#777b91';
  c.font = '500 18px Manrope, system-ui, sans-serif';
  c.fillText('Un doigt. Des réflexes. Un record.', 360, 600);

  // CTA
  c.fillStyle = '#b9ed65';
  roundRect(c, 180, 680, 360, 70, 18, true);
  c.fillStyle = '#28331c';
  c.font = '900 22px Manrope, system-ui, sans-serif';
  c.fillText('JOUE MAINTENANT', 360, 725);

  // URL
  c.fillStyle = '#a09baa';
  c.font = '500 16px "DM Mono", monospace';
  c.fillText('ncepp.github.io', 360, 820);

  return card;
}

function roundRect(ctx, x, y, w, h, r, fill = false) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) ctx.fill();
  else ctx.stroke();
}

// Event listeners
backHomeBtn.addEventListener('click', () => {
  reset();
  document.body.classList.remove('game-active');
  document.body.removeAttribute('data-combo-tier');
  document.documentElement.style.removeProperty('--combo-color');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

$('home-play').addEventListener('click', () => {
  document.body.classList.add('game-active');
  window.scrollTo(0, 0);
});

document.querySelectorAll('.mode-option').forEach(b =>
  b.addEventListener('click', () => chooseMode(b.dataset.mode))
);

$('sound-toggle').addEventListener('click', () => {
  soundOn = !soundOn;
  $('sound-toggle').textContent = 'SON : ' + (soundOn ? 'ON' : 'OFF');
  $('sound-toggle').setAttribute('aria-pressed', String(soundOn));
  persist();
  if (soundOn) beep(660, 0.08);
});

$('sound-toggle').textContent = 'SON : ' + (soundOn ? 'ON' : 'OFF');
$('sound-toggle').setAttribute('aria-pressed', String(soundOn));

best = Number(bestScores[mode]) || 0;
$('home-record').textContent = 'RECORD ' + modes[mode].name + ' : ' + best;
bestEl.textContent = String(best);

if (dailyDone) {
  $('daily-mission').classList.add('mission-done');
  $('daily-mission').querySelector('strong').textContent = 'Objectif validé ! Reviens demain.';
}

playBtn.addEventListener('click', start);
arena.addEventListener('pointerdown', event => {
  event.preventDefault();
  tap();
});

shareBtn.addEventListener('click', async () => {
  const message = 'J’ai fait ' + score + ' points sur PIXEL RUSH ⚡ Mode ' + modes[mode].name + '. Tu peux faire mieux ? ' + location.href;

  // Try to share image first
  try {
    const card = generateScoreCard();
    const blob = await new Promise(resolve => card.toBlob(resolve, 'image/png'));
    const file = new File([blob], 'pixel-rush-score.png', { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'PIXEL RUSH',
        text: message,
        files: [file]
      });
      return;
    }
  } catch (e) {
    // fallback below
  }

  // Classic share
  if (navigator.share) {
    try {
      await navigator.share({ title: 'PIXEL RUSH', text: message });
    } catch (error) {
      if (error.name !== 'AbortError') showToast('Partage indisponible pour le moment.');
    }
  } else if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(message);
      showToast('Défi copié ! Envoie-le à tes amis.');
    } catch (error) {
      showToast('Impossible de copier le partage.');
    }
  } else {
    showToast(message);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'running') {
    state = 'paused';
    cancelAnimationFrame(raf);
    feedback.textContent = 'Partie en pause';
    hint.textContent = 'RETOURNE DANS LE JEU POUR REPRENDRE';
  } else if (!document.hidden && state === 'paused') {
    state = 'running';
    hint.textContent = 'TAPE AU BON MOMENT';
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
});

window.addEventListener('pagehide', () => cancelAnimationFrame(raf));

chooseMode('classic');
reset();
})();