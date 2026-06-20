// ============================================================
// Sensory Playground — Main Application
// ============================================================

// Polyfill CanvasRenderingContext2D.roundRect for older Safari/browsers
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
    const r = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
    const [tl = 0, tr = 0, br = 0, bl = 0] = r;
    this.moveTo(x + tl, y);
    this.lineTo(x + w - tr, y);
    this.quadraticCurveTo(x + w, y, x + w, y + tr);
    this.lineTo(x + w, y + h - br);
    this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    this.lineTo(x + bl, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - bl);
    this.lineTo(x, y + tl);
    this.quadraticCurveTo(x, y, x + tl, y);
    this.closePath();
    return this;
  };
}


// ---- Experience definitions ----
const EXPERIENCES = [
  { name: 'Color\nRipples', icon: '💧', Class: ColorRipples },
  { name: 'Piano', icon: '🎹', Class: PianoExperience },
  { name: 'Particle\nStorm', icon: '⚡', Class: ParticleStorm },
  { name: 'Kaleido-\nscope', icon: '🔮', Class: Kaleidoscope },
  { name: 'Sound\nBubbles', icon: '🫧', Class: SoundBubbles },
  { name: 'Aurora\nWaves', icon: '🌌', Class: AuroraWaves },
  { name: 'Crystal\nChimes', icon: '💎', Class: CrystalChimes },
  { name: 'Galaxy\nSwirl', icon: '🌀', Class: GalaxySwirl },
  { name: 'Paint\nSplash', icon: '🎨', Class: PaintSplash },
  { name: 'Drum\nPads', icon: '🥁', Class: DrumPads },
  { name: 'Rainbow\nRain', icon: '🌈', Class: RainbowRain },
  { name: 'Lava\nLamp', icon: '🫠', Class: LavaLamp },
];

// ---- State ----
const audio = new AudioEngine();
let currentExperience = null;
let animFrameId = null;
let lastFrameTime = 0;
let dpr = 1;

// ---- DOM elements ----
const gridView = document.getElementById('grid-view');
const expView = document.getElementById('experience-view');
const canvas = document.getElementById('experience-canvas');
const ctx = canvas.getContext('2d');
const backBtn = document.getElementById('back-btn');
const grid = document.getElementById('experience-grid');

// ---- Build the grid ----
function buildGrid() {
  EXPERIENCES.forEach((exp, idx) => {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.dataset.idx = idx;

    const icon = document.createElement('div');
    icon.className = 'tile-icon';
    icon.textContent = exp.icon;

    const label = document.createElement('div');
    label.className = 'tile-label';
    label.textContent = exp.name.replace('\n', ' ');

    tile.appendChild(icon);
    tile.appendChild(label);

    tile.addEventListener('click', () => openExperience(idx));
    // Also handle touchend to avoid delay
    tile.addEventListener('touchend', (e) => {
      e.preventDefault();
      openExperience(idx);
    });

    grid.appendChild(tile);
  });
}

// ---- Canvas sizing ----
function resizeCanvas() {
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
}

// ---- Open an experience ----
async function openExperience(idx) {
  // Lazily init audio on first experience open (required for iOS)
  await audio.init();

  gridView.classList.add('hidden');
  expView.classList.remove('hidden');

  resizeCanvas();

  const exp = EXPERIENCES[idx];
  currentExperience = new exp.Class(ctx, canvas, audio);

  // Clear canvas with experience-specific background
  if (currentExperience.clear) {
    currentExperience.clear();
  } else {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  lastFrameTime = performance.now();
  startRenderLoop();
}

// ---- Close experience ----
function closeExperience() {
  stopRenderLoop();

  if (currentExperience && currentExperience.clear) {
    currentExperience.clear();
  }
  currentExperience = null;

  expView.classList.add('hidden');
  gridView.classList.remove('hidden');
}

// ---- Render loop ----
function startRenderLoop() {
  function frame(now) {
    if (!currentExperience) return;

    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    currentExperience.render(dt);
    animFrameId = requestAnimationFrame(frame);
  }
  animFrameId = requestAnimationFrame(frame);
}

function stopRenderLoop() {
  if (animFrameId) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }
}

// ---- Touch/Mouse handling for experiences ----
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  if (e.touches) {
    return Array.from(e.touches).map(t => ({
      x: (t.clientX - rect.left) * dpr,
      y: (t.clientY - rect.top) * dpr,
      id: t.identifier,
    }));
  }
  return [{
    x: (e.clientX - rect.left) * dpr,
    y: (e.clientY - rect.top) * dpr,
    id: 0,
  }];
}

let mouseDown = false;

canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (!currentExperience) return;

  for (const touch of e.changedTouches) {
    const rect = canvas.getBoundingClientRect();
    const x = (touch.clientX - rect.left) * dpr;
    const y = (touch.clientY - rect.top) * dpr;

    if (currentExperience.onTouch) {
      currentExperience.onTouch(x, y, touch.identifier);
    }
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (!currentExperience) return;

  for (const touch of e.changedTouches) {
    const rect = canvas.getBoundingClientRect();
    const x = (touch.clientX - rect.left) * dpr;
    const y = (touch.clientY - rect.top) * dpr;

    if (currentExperience.onMove) {
      currentExperience.onMove(x, y, touch.identifier);
    }
  }
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  e.preventDefault();
  if (!currentExperience) return;

  for (const touch of e.changedTouches) {
    if (currentExperience.onRelease) {
      currentExperience.onRelease(touch.identifier);
    }
  }
}, { passive: false });

canvas.addEventListener('touchcancel', (e) => {
  e.preventDefault();
  if (!currentExperience) return;

  for (const touch of e.changedTouches) {
    if (currentExperience.onRelease) {
      currentExperience.onRelease(touch.identifier);
    }
  }
}, { passive: false });

// Mouse support for desktop testing
canvas.addEventListener('mousedown', (e) => {
  if (!currentExperience) return;
  mouseDown = true;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * dpr;
  const y = (e.clientY - rect.top) * dpr;
  if (currentExperience.onTouch) currentExperience.onTouch(x, y, 0);
});

canvas.addEventListener('mousemove', (e) => {
  if (!currentExperience || !mouseDown) return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * dpr;
  const y = (e.clientY - rect.top) * dpr;
  if (currentExperience.onMove) currentExperience.onMove(x, y, 0);
});

window.addEventListener('mouseup', () => {
  if (!currentExperience) return;
  if (mouseDown && currentExperience.onRelease) {
    currentExperience.onRelease(0);
  }
  mouseDown = false;
});

// ---- Back button ----
backBtn.addEventListener('click', closeExperience);
backBtn.addEventListener('touchend', (e) => {
  e.preventDefault();
  e.stopPropagation();
  closeExperience();
});

// ---- Resize handling ----
window.addEventListener('resize', () => {
  if (currentExperience) {
    resizeCanvas();
    if (currentExperience.clear) currentExperience.clear();
  }
});

// Re-unlock audio on visibility change (iOS suspends audio context)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    audio.resume();
  }
});

// ---- Init ----
buildGrid();
