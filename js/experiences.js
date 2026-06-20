// ============================================================
// 12 Sensory Experiences — each renders on a fullscreen canvas
// and responds to touch, motion, and produces sound
// ============================================================


// ---- Helpers ----
function hsl(h, s, l, a = 1) {
  return `hsla(${h}, ${s}%, ${l}%, ${a})`;
}

function dist(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ============================================================
// 0. COLOR RIPPLES — touch creates expanding colorful ripples
// ============================================================
class ColorRipples {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.ripples = [];
    this.hueBase = 0;
  }

  onTouch(x, y) {
    this.hueBase = (this.hueBase + 35) % 360;
    this.ripples.push({
      x, y, radius: 5, maxRadius: Math.max(this.canvas.width, this.canvas.height) * 0.6,
      hue: this.hueBase, opacity: 0.8, lineWidth: 4,
    });
    this.audio.playRipple(0.5 + Math.random() * 1.0);
  }

  onMove(x, y) {
    if (Math.random() < 0.3) {
      this.ripples.push({
        x, y, radius: 3, maxRadius: 200 + Math.random() * 200,
        hue: (this.hueBase + Math.random() * 60) % 360, opacity: 0.5, lineWidth: 2,
      });
    }
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = 'rgba(5, 5, 20, 0.08)';
    ctx.fillRect(0, 0, w, h);

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += dt * 250;
      r.opacity *= 0.985;
      r.lineWidth *= 0.998;

      if (r.opacity < 0.01 || r.radius > r.maxRadius) {
        this.ripples.splice(i, 1);
        continue;
      }

      const progress = r.radius / r.maxRadius;

      // Outer ring
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = hsl(r.hue, 80, 60, r.opacity);
      ctx.lineWidth = r.lineWidth * (1 - progress) + 1;
      ctx.stroke();

      // Inner shimmer ring
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * 0.7, 0, Math.PI * 2);
      ctx.strokeStyle = hsl(r.hue + 30, 70, 70, r.opacity * 0.4);
      ctx.lineWidth = r.lineWidth * 0.4;
      ctx.stroke();

      // Glow fill
      const grad = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.radius);
      grad.addColorStop(0, hsl(r.hue, 80, 60, r.opacity * 0.15));
      grad.addColorStop(0.6, hsl(r.hue + 20, 60, 50, r.opacity * 0.05));
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  clear() {
    const ctx = this.ctx;
    ctx.fillStyle = '#050514';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

// ============================================================
// 1. PIANO — multi-touch piano with colored keys
// ============================================================
class PianoExperience {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.activeTouches = new Map(); // touchId -> noteName
    this.mouseNote = null;
    this.mouseDown = false;
    this.pressedKeys = new Set();
    this.particles = [];
  }

  _getKeyLayout() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const keys = [];
    const whiteW = w / WHITE_NOTES.length;
    const whiteH = h * 0.92;
    const blackW = whiteW * 0.6;
    const blackH = h * 0.55;

    // White keys
    WHITE_NOTES.forEach((note, i) => {
      keys.push({
        note, type: 'white',
        x: i * whiteW, y: h - whiteH,
        w: whiteW - 2, h: whiteH,
      });
    });

    // Black keys
    const blackPattern = { 'C#': 0.5, 'D#': 1.5, 'F#': 3.5, 'G#': 4.5, 'A#': 5.5 };
    BLACK_NOTES.forEach(note => {
      const name = note.replace(/\d/, '');
      const octave = parseInt(note.slice(-1));
      const offset = (octave - 3) * 7;
      const pos = offset + blackPattern[name];
      keys.push({
        note, type: 'black',
        x: pos * whiteW - blackW / 2 + whiteW / 2,
        y: h - whiteH,
        w: blackW, h: blackH,
      });
    });

    return keys;
  }

  _noteAt(x, y) {
    const keys = this._getKeyLayout();
    // Check black keys first (they overlap)
    for (const k of keys.filter(k => k.type === 'black')) {
      if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) return k.note;
    }
    for (const k of keys.filter(k => k.type === 'white')) {
      if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) return k.note;
    }
    return null;
  }

  _noteColor(note) {
    const colors = {
      'C': '#FF6B6B', 'D': '#FFA06B', 'E': '#FFD93D', 'F': '#6BCB77',
      'G': '#4FC3F7', 'A': '#7C83E8', 'B': '#B983FF',
    };
    const name = note.replace(/[#\d]/g, '');
    return colors[name] || '#fff';
  }

  _spawnParticles(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 100 + Math.random() * 200;
      this.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 100,
        life: 1, color, size: 3 + Math.random() * 4,
      });
    }
  }

  onTouch(x, y, id = 0) {
    const note = this._noteAt(x, y);
    if (note) {
      this.audio.noteOn(note);
      this.pressedKeys.add(note);
      this.activeTouches.set(id, note);
      this._spawnParticles(x, y, this._noteColor(note));
    }
  }

  onMove(x, y, id = 0) {
    const note = this._noteAt(x, y);
    const current = this.activeTouches.get(id);
    if (note === current) return;

    if (current) {
      this.audio.noteOff(current);
      this.pressedKeys.delete(current);
    }
    if (note) {
      this.audio.noteOn(note);
      this.pressedKeys.add(note);
      this.activeTouches.set(id, note);
      this._spawnParticles(x, y, this._noteColor(note));
    } else {
      this.activeTouches.delete(id);
    }
  }

  onRelease(id = 0) {
    const note = this.activeTouches.get(id);
    if (note) {
      this.audio.noteOff(note);
      this.pressedKeys.delete(note);
      this.activeTouches.delete(id);
    }
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const keys = this._getKeyLayout();

    // Background
    ctx.fillStyle = '#0f0f2a';
    ctx.fillRect(0, 0, w, h);

    // Draw white keys
    for (const k of keys.filter(k => k.type === 'white')) {
      const pressed = this.pressedKeys.has(k.note);
      const color = this._noteColor(k.note);

      if (pressed) {
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
      } else {
        const grad = ctx.createLinearGradient(k.x, k.y, k.x, k.y + k.h);
        grad.addColorStop(0, color + '40');
        grad.addColorStop(1, color + '20');
        ctx.fillStyle = grad;
        ctx.shadowBlur = 0;
      }

      ctx.beginPath();
      ctx.roundRect(k.x, k.y, k.w, k.h, [0, 0, 8, 8]);
      ctx.fill();

      ctx.strokeStyle = pressed ? color : 'rgba(255,255,255,0.15)';
      ctx.lineWidth = pressed ? 2 : 1;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Label
      ctx.fillStyle = pressed ? '#fff' : 'rgba(255,255,255,0.5)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(k.note.replace(/\d/, ''), k.x + k.w / 2, k.y + k.h - 14);
    }

    // Draw black keys
    for (const k of keys.filter(k => k.type === 'black')) {
      const pressed = this.pressedKeys.has(k.note);
      const color = this._noteColor(k.note);

      if (pressed) {
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 15;
      } else {
        ctx.fillStyle = '#1a1a30';
        ctx.shadowBlur = 0;
      }

      ctx.beginPath();
      ctx.roundRect(k.x, k.y, k.w, k.h, [0, 0, 6, 6]);
      ctx.fill();

      ctx.strokeStyle = pressed ? color : 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 400 * dt; // gravity
      p.life -= dt * 1.5;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = p.color + Math.floor(p.life * 200).toString(16).padStart(2, '0');
      ctx.fill();
    }
  }

  clear() {
    // Release all notes
    for (const note of this.pressedKeys) {
      this.audio.noteOff(note);
    }
    this.pressedKeys.clear();
    this.activeTouches.clear();
  }
}

// ============================================================
// 2. PARTICLE STORM — swirling particles follow touch
// ============================================================
class ParticleStorm {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.particles = [];
    this.attractors = [];
    this.time = 0;
    this._initParticles();
  }

  _initParticles() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    for (let i = 0; i < 300; i++) {
      this.particles.push({
        x: Math.random() * w, y: Math.random() * h,
        vx: 0, vy: 0,
        baseHue: (i / 300) * 360,
        size: 1.5 + Math.random() * 3,
        trail: [],
      });
    }
  }

  onTouch(x, y) {
    this.attractors.push({ x, y, strength: 1, age: 0 });
    this.audio.playTone(200 + Math.random() * 400, 0.5, 0.12);
  }

  onMove(x, y) {
    if (this.attractors.length > 0) {
      this.attractors[this.attractors.length - 1].x = x;
      this.attractors[this.attractors.length - 1].y = y;
    }
  }

  onRelease() {
    if (this.attractors.length > 0) {
      this.attractors[this.attractors.length - 1].strength = 0;
    }
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.time += dt;

    // Gentle fade — slow trail decay avoids flashing
    ctx.fillStyle = 'rgba(5, 5, 20, 0.06)';
    ctx.fillRect(0, 0, w, h);

    // Remove dead attractors
    for (let i = this.attractors.length - 1; i >= 0; i--) {
      const a = this.attractors[i];
      a.age += dt;
      if (a.strength <= 0) {
        a.age += dt * 3;
        if (a.age > 2) this.attractors.splice(i, 1);
      }
    }

    // Global hue drifts very slowly — uniform, no flashing
    const globalHueShift = this.time * 8;

    for (const p of this.particles) {
      // Attract toward touch points
      for (const a of this.attractors) {
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const d = Math.sqrt(dx * dx + dy * dy) + 1;
        const force = (a.strength * 800) / (d + 50);
        p.vx += (dx / d) * force * dt;
        p.vy += (dy / d) * force * dt;

        // Swirl
        const swirl = force * 0.6;
        p.vx += (-dy / d) * swirl * dt;
        p.vy += (dx / d) * swirl * dt;
      }

      // Ambient drift
      p.vx += Math.sin(this.time * 0.5 + p.y * 0.005) * 20 * dt;
      p.vy += Math.cos(this.time * 0.4 + p.x * 0.005) * 20 * dt;

      // Friction
      p.vx *= 0.97;
      p.vy *= 0.97;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Wrap
      if (p.x < 0) p.x += w;
      if (p.x > w) p.x -= w;
      if (p.y < 0) p.y += h;
      if (p.y > h) p.y -= h;

      // Trail
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 12) p.trail.shift();

      // Stable color — slow global drift, no speed-based flashing
      const particleHue = (p.baseHue + globalHueShift) % 360;

      // Draw trail with gradual fade
      if (p.trail.length > 1) {
        for (let i = 1; i < p.trail.length; i++) {
          const alpha = (i / p.trail.length) * 0.25;
          ctx.beginPath();
          ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
          ctx.strokeStyle = hsl(particleHue, 55, 55, alpha);
          ctx.lineWidth = p.size * 0.5;
          ctx.stroke();
        }
      }

      // Draw particle — fixed soft brightness, no speed-driven spikes
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = hsl(particleHue, 55, 58, 0.7);
      ctx.fill();
    }
  }

  clear() {}
}

// ============================================================
// 3. KALEIDOSCOPE — mirrored drawing creates symmetric patterns
// ============================================================
class Kaleidoscope {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.segments = 8;
    this.points = [];
    this.hue = 0;
    this.lastPoint = null;
    this.autoHue = 0;
  }

  onTouch(x, y) {
    this.lastPoint = { x, y };
    this.hue = (this.hue + 20) % 360;
    this.audio.playChime();
  }

  onMove(x, y) {
    if (this.lastPoint) {
      this.points.push({ x1: this.lastPoint.x, y1: this.lastPoint.y, x2: x, y2: y, hue: this.hue });
      this.lastPoint = { x, y };
      this.hue = (this.hue + 2) % 360;
    }
  }

  onRelease() {
    this.lastPoint = null;
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    this.autoHue += dt * 10;

    // Slow fade for trail effect
    ctx.fillStyle = 'rgba(5, 5, 15, 0.02)';
    ctx.fillRect(0, 0, w, h);

    // Draw mirrored segments
    while (this.points.length > 0) {
      const p = this.points.shift();

      for (let s = 0; s < this.segments; s++) {
        const angle = (Math.PI * 2 * s) / this.segments;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        // Original
        const rx1 = p.x1 - cx, ry1 = p.y1 - cy;
        const rx2 = p.x2 - cx, ry2 = p.y2 - cy;

        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx2, ry2);
        ctx.strokeStyle = hsl(p.hue + s * 15, 80, 60, 0.7);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Mirror
        ctx.beginPath();
        ctx.moveTo(-rx1, ry1);
        ctx.lineTo(-rx2, ry2);
        ctx.strokeStyle = hsl(p.hue + s * 15 + 30, 70, 65, 0.5);
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  clear() {
    const ctx = this.ctx;
    ctx.fillStyle = '#05050f';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

// ============================================================
// 4. SOUND BUBBLES — floating bubbles pop on touch
// ============================================================
class SoundBubbles {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.bubbles = [];
    this.pops = [];
    this.time = 0;
    this._spawnBubbles(20);
  }

  _spawnBubbles(count) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    for (let i = 0; i < count; i++) {
      this.bubbles.push({
        x: Math.random() * w,
        y: h + Math.random() * 200,
        radius: 20 + Math.random() * 40,
        vy: -(30 + Math.random() * 60),
        vx: (Math.random() - 0.5) * 30,
        hue: Math.random() * 360,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 1 + Math.random() * 2,
      });
    }
  }

  onTouch(x, y) {
    // Pop nearby bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      if (dist(x, y, b.x, b.y) < b.radius + 20) {
        this.audio.playBubble(b.radius / 60);
        this.pops.push({ x: b.x, y: b.y, radius: b.radius, hue: b.hue, life: 1 });
        this.bubbles.splice(i, 1);
      }
    }
  }

  onMove(x, y) {
    this.onTouch(x, y);
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.time += dt;

    ctx.fillStyle = 'rgba(5, 15, 25, 0.15)';
    ctx.fillRect(0, 0, w, h);

    // Spawn new bubbles periodically
    if (this.bubbles.length < 25 && Math.random() < dt * 3) {
      this._spawnBubbles(1);
    }

    // Update and draw bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt;
      b.x += b.vx * dt + Math.sin(b.wobble) * 0.5;
      b.wobble += b.wobbleSpeed * dt;

      // Remove if off screen
      if (b.y < -b.radius * 2) {
        this.bubbles.splice(i, 1);
        continue;
      }

      // Draw bubble
      const shimmer = Math.sin(this.time * 3 + b.wobble) * 10;

      // Outer glow
      const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.radius);
      grad.addColorStop(0, hsl(b.hue + shimmer, 60, 70, 0.05));
      grad.addColorStop(0.7, hsl(b.hue + shimmer, 50, 60, 0.08));
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      // Bubble outline
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.strokeStyle = hsl(b.hue + shimmer, 70, 75, 0.5);
      ctx.lineWidth = 2;
      ctx.stroke();

      // Highlight
      ctx.beginPath();
      ctx.arc(b.x - b.radius * 0.3, b.y - b.radius * 0.3, b.radius * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = hsl(b.hue, 30, 95, 0.4);
      ctx.fill();
    }

    // Pop effects
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt * 2;

      if (p.life <= 0) {
        this.pops.splice(i, 1);
        continue;
      }

      const progress = 1 - p.life;
      const expandRadius = p.radius * (1 + progress * 2);

      // Expanding ring
      ctx.beginPath();
      ctx.arc(p.x, p.y, expandRadius, 0, Math.PI * 2);
      ctx.strokeStyle = hsl(p.hue, 80, 70, p.life * 0.6);
      ctx.lineWidth = 3 * p.life;
      ctx.stroke();

      // Sparkles
      for (let s = 0; s < 6; s++) {
        const angle = (Math.PI * 2 * s) / 6 + progress * 2;
        const sx = p.x + Math.cos(angle) * expandRadius * 0.8;
        const sy = p.y + Math.sin(angle) * expandRadius * 0.8;

        ctx.beginPath();
        ctx.arc(sx, sy, 3 * p.life, 0, Math.PI * 2);
        ctx.fillStyle = hsl(p.hue + s * 30, 90, 80, p.life);
        ctx.fill();
      }
    }
  }

  clear() {}
}

// ============================================================
// 5. AURORA WAVES — flowing aurora borealis
// ============================================================
class AuroraWaves {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.time = 0;
    this.touchY = 0.5;
    this.touchX = 0.5;
    this.targetTouchX = 0.5;
    this.targetTouchY = 0.5;
    this.touching = false;
    this.intensity = 0.5;
    this.layers = [
      { hue: 120, speed: 0.3, amp: 0.15, offset: 0 },
      { hue: 170, speed: 0.4, amp: 0.12, offset: 1 },
      { hue: 280, speed: 0.25, amp: 0.18, offset: 2 },
      { hue: 80, speed: 0.35, amp: 0.1, offset: 3 },
      { hue: 200, speed: 0.2, amp: 0.08, offset: 4 },
    ];
    this.stars = [];
    this.motes = [];
    this.curtains = [];
    this.flares = [];
    this.fish = [];
    this.waveTimer = 0;
    this._initStars();
    this._initCurtains();
    this._initFish();
  }

  _initFish() {
    const fishColors = [
      { hue: 35, name: 'gold' },
      { hue: 190, name: 'teal' },
      { hue: 330, name: 'pink' },
      { hue: 260, name: 'purple' },
      { hue: 160, name: 'sea green' },
      { hue: 15, name: 'coral' },
      { hue: 210, name: 'blue' },
      { hue: 50, name: 'yellow' },
    ];
    for (let i = 0; i < 8; i++) {
      const c = fishColors[i];
      this.fish.push({
        x: Math.random(),
        y: 0.55 + Math.random() * 0.35,
        vx: (Math.random() - 0.5) * 0.03,
        vy: (Math.random() - 0.5) * 0.01,
        hue: c.hue,
        size: 12 + Math.random() * 14,
        tailPhase: Math.random() * Math.PI * 2,
        dir: Math.random() < 0.5 ? 1 : -1,
        fleeing: 0,
      });
    }
  }

  _initStars() {
    for (let i = 0; i < 150; i++) {
      this.stars.push({
        x: Math.random(), y: Math.random() * 0.55,
        size: 0.5 + Math.random() * 2,
        twinkle: Math.random() * Math.PI * 2,
        speed: 0.5 + Math.random() * 2.5,
      });
    }
  }

  _initCurtains() {
    for (let i = 0; i < 12; i++) {
      this.curtains.push({
        x: Math.random(),
        width: 0.02 + Math.random() * 0.06,
        speed: 0.1 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        hue: 100 + Math.random() * 180,
        drift: (Math.random() - 0.5) * 0.02,
      });
    }
  }

  _scareFish(nx, ny) {
    for (const f of this.fish) {
      const dx = f.x - nx;
      const dy = f.y - ny;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 0.15) {
        const angle = Math.atan2(dy, dx);
        f.vx += Math.cos(angle) * 0.08;
        f.vy += Math.sin(angle) * 0.03;
        f.fleeing = 1.0;
        f.dir = f.vx > 0 ? 1 : -1;
        this.audio.playFishSplash();
      }
    }
  }

  onTouch(x, y) {
    this.targetTouchX = x / this.canvas.width;
    this.targetTouchY = y / this.canvas.height;
    this.touching = true;
    this.audio.playWhoosh(0.8);

    // Scare nearby fish
    this._scareFish(this.targetTouchX, this.targetTouchY);

    // Spawn a flare burst at touch point
    this.flares.push({
      x: this.targetTouchX, y: this.targetTouchY,
      life: 1.0, hue: 120 + Math.random() * 160,
    });

    // Spawn floating motes
    for (let i = 0; i < 8; i++) {
      this.motes.push({
        x: x + (Math.random() - 0.5) * 100,
        y: y + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 30,
        vy: -20 - Math.random() * 60,
        size: 1.5 + Math.random() * 3,
        life: 1.0,
        hue: 100 + Math.random() * 180,
      });
    }
  }

  onMove(x, y) {
    this.targetTouchX = x / this.canvas.width;
    this.targetTouchY = y / this.canvas.height;

    // Scare nearby fish
    this._scareFish(this.targetTouchX, this.targetTouchY);

    // Spawn motes while dragging
    if (Math.random() < 0.4) {
      this.motes.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 20,
        vy: -15 - Math.random() * 40,
        size: 1 + Math.random() * 2.5,
        life: 1.0,
        hue: 100 + Math.random() * 180,
      });
    }
  }

  onRelease() {
    this.touching = false;
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.time += dt;

    // Smooth follow touch position
    this.touchX = lerp(this.touchX, this.targetTouchX, dt * 3);
    this.touchY = lerp(this.touchY, this.targetTouchY, dt * 3);

    // Intensity ramps up when touching, fades when not
    const targetIntensity = this.touching ? 1.0 : 0.5;
    this.intensity = lerp(this.intensity, targetIntensity, dt * 2);

    // Wave lap sounds on timer
    this.waveTimer += dt;
    if (this.waveTimer > 6) {
      this.waveTimer = -Math.random() * 3;
      this.audio.playWaveLap();
    }

    // Dark sky background with subtle color at horizon
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#000510');
    skyGrad.addColorStop(0.4, '#050520');
    skyGrad.addColorStop(0.75, '#0a0a30');
    skyGrad.addColorStop(1, '#0c1025');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Stars with varied twinkle speeds
    for (const star of this.stars) {
      const twinkle = Math.sin(this.time * star.speed + star.twinkle) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(star.x * w, star.y * h, star.size * (0.4 + twinkle * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.2 + twinkle * 0.6})`;
      ctx.fill();
    }

    // Vertical aurora curtains — shimmering light pillars
    for (const c of this.curtains) {
      const sway = Math.sin(this.time * c.speed + c.phase) * 0.05;
      const cx = (c.x + sway + c.drift * this.time) % 1;
      const px = cx * w;
      const curtainW = c.width * w * (0.6 + this.intensity * 0.6);
      const brightness = (Math.sin(this.time * c.speed * 1.7 + c.phase) * 0.5 + 0.5) * 0.12 * this.intensity;

      const cGrad = ctx.createLinearGradient(0, 0, 0, h * 0.85);
      const hueShift = Math.sin(this.time * 0.2 + c.phase) * 30 + this.touchX * 40;
      cGrad.addColorStop(0, hsl(c.hue + hueShift, 60, 65, brightness * 0.3));
      cGrad.addColorStop(0.2, hsl(c.hue + hueShift, 70, 55, brightness));
      cGrad.addColorStop(0.6, hsl(c.hue + hueShift + 30, 50, 45, brightness * 0.6));
      cGrad.addColorStop(1, 'transparent');

      ctx.fillStyle = cGrad;
      ctx.fillRect(px - curtainW / 2, 0, curtainW, h * 0.85);
    }

    // Aurora wave layers
    for (const layer of this.layers) {
      const amplitude = layer.amp * h * (0.6 + this.touchY * 0.5) * this.intensity;
      const baseY = h * 0.25 + this.touchY * h * 0.25;

      ctx.beginPath();
      ctx.moveTo(0, h);

      for (let x = 0; x <= w; x += 3) {
        const nx = x / w;
        const touchWarp = Math.exp(-Math.pow((nx - this.touchX) * 4, 2)) * amplitude * 0.5 * this.intensity;
        const wave1 = Math.sin(nx * 4 + this.time * layer.speed + layer.offset) * amplitude;
        const wave2 = Math.sin(nx * 7 + this.time * layer.speed * 1.3 + layer.offset * 2) * amplitude * 0.4;
        const wave3 = Math.sin(nx * 2.5 + this.time * layer.speed * 0.7) * amplitude * 0.6;
        const wave4 = Math.sin(nx * 11 + this.time * layer.speed * 1.8) * amplitude * 0.15;
        const y = baseY + wave1 + wave2 + wave3 + wave4 - touchWarp;
        ctx.lineTo(x, y);
      }

      ctx.lineTo(w, h);
      ctx.closePath();

      const hueShift = Math.sin(this.time * 0.3 + layer.offset) * 25 + this.touchX * 40;
      const alpha = (0.15 + this.intensity * 0.2);
      const grad = ctx.createLinearGradient(0, baseY - amplitude * 1.2, 0, h);
      grad.addColorStop(0, hsl(layer.hue + hueShift, 70, 60, alpha));
      grad.addColorStop(0.2, hsl(layer.hue + hueShift + 15, 65, 50, alpha * 0.7));
      grad.addColorStop(0.5, hsl(layer.hue + hueShift + 30, 55, 40, alpha * 0.3));
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Flare bursts — radial glow where touched
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt * 0.5;
      if (f.life <= 0) { this.flares.splice(i, 1); continue; }

      const radius = (1 - f.life) * w * 0.25 + w * 0.05;
      const grad = ctx.createRadialGradient(f.x * w, f.y * h, 0, f.x * w, f.y * h, radius);
      const a = f.life * 0.2;
      grad.addColorStop(0, hsl(f.hue, 60, 70, a));
      grad.addColorStop(0.5, hsl(f.hue + 20, 50, 50, a * 0.4));
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fillRect(f.x * w - radius, f.y * h - radius, radius * 2, radius * 2);
    }

    // Floating motes — small glowing particles drifting upward
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life -= dt * 0.35;
      if (m.life <= 0) { this.motes.splice(i, 1); continue; }

      m.x += m.vx * dt;
      m.vy -= 10 * dt;
      m.y += m.vy * dt;
      m.vx *= 0.98;

      const alpha = m.life * 0.7;
      const glow = m.size * 3;
      const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, glow);
      grad.addColorStop(0, hsl(m.hue, 60, 70, alpha));
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fillRect(m.x - glow, m.y - glow, glow * 2, glow * 2);

      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * m.life, 0, Math.PI * 2);
      ctx.fillStyle = hsl(m.hue, 50, 85, alpha);
      ctx.fill();
    }

    // Horizon glow — warm reflected light at the bottom
    const horizGrad = ctx.createLinearGradient(0, h * 0.85, 0, h);
    const horizHue = 120 + this.touchX * 80 + Math.sin(this.time * 0.2) * 20;
    horizGrad.addColorStop(0, 'transparent');
    horizGrad.addColorStop(1, hsl(horizHue, 40, 25, 0.15 * this.intensity));
    ctx.fillStyle = horizGrad;
    ctx.fillRect(0, h * 0.85, w, h * 0.15);

    // ---- Swimming fish ----
    for (const f of this.fish) {
      // Gentle random swimming force
      f.vx += (Math.random() - 0.5) * 0.3 * dt;
      f.vy += (Math.random() - 0.5) * 0.1 * dt;

      // Friction — less when fleeing
      const friction = Math.pow(f.fleeing > 0.5 ? 0.92 : 0.985, dt * 60);
      f.vx *= friction;
      f.vy *= friction;

      // Update position
      f.x += f.vx * dt;
      f.y += f.vy * dt;

      // Decay fleeing state
      f.fleeing *= Math.pow(0.93, dt * 60);

      // Direction based on velocity
      if (Math.abs(f.vx) > 0.002) {
        f.dir = f.vx > 0 ? 1 : -1;
      }

      // Wrap horizontally
      if (f.x < -0.05) f.x = 1.05;
      if (f.x > 1.05) f.x = -0.05;

      // Keep in lower water zone
      if (f.y < 0.5) f.vy += 0.01 * dt * 60;
      if (f.y > 0.92) f.vy -= 0.01 * dt * 60;

      // Tail animation — faster when fleeing
      f.tailPhase += dt * (3 + f.fleeing * 10);

      // Draw fish
      const fx = f.x * w;
      const fy = f.y * h;
      const s = f.size * (w / 900);

      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(f.dir, 1);

      // Underwater glow around fish
      const gGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.5);
      gGrad.addColorStop(0, hsl(f.hue, 50, 60, 0.12));
      gGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = gGrad;
      ctx.fillRect(-s * 2.5, -s * 2.5, s * 5, s * 5);

      // Tail (waving triangle)
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, 0);
      ctx.lineTo(-s * 1.4 + Math.sin(f.tailPhase) * s * 0.4, -s * 0.5);
      ctx.lineTo(-s * 1.4 + Math.sin(f.tailPhase) * s * 0.4, s * 0.5);
      ctx.closePath();
      ctx.fillStyle = hsl(f.hue, 65, 50, 0.7);
      ctx.fill();

      // Body (ellipse)
      ctx.beginPath();
      ctx.ellipse(0, 0, s, s * 0.5, 0, 0, Math.PI * 2);
      const bodyGrad = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
      bodyGrad.addColorStop(0, hsl(f.hue, 65, 65, 0.9));
      bodyGrad.addColorStop(0.5, hsl(f.hue, 70, 55, 0.85));
      bodyGrad.addColorStop(1, hsl(f.hue, 55, 40, 0.8));
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Dorsal fin
      ctx.beginPath();
      ctx.moveTo(s * 0.1, -s * 0.45);
      ctx.lineTo(-s * 0.2, -s * 0.85);
      ctx.lineTo(-s * 0.4, -s * 0.35);
      ctx.closePath();
      ctx.fillStyle = hsl(f.hue, 60, 48, 0.6);
      ctx.fill();

      // Eye (white + pupil)
      ctx.beginPath();
      ctx.arc(s * 0.55, -s * 0.1, s * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s * 0.58, -s * 0.1, s * 0.06, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();

      ctx.restore();
    }
  }

  clear() {}
}

// ============================================================
// 6. CRYSTAL CHIMES — crystalline shapes ring on touch
// ============================================================
class CrystalChimes {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.crystals = [];
    this.sparkles = [];
    this.time = 0;
    this._initCrystals();
  }

  _initCrystals() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const count = 12;
    for (let i = 0; i < count; i++) {
      this.crystals.push({
        x: w * 0.1 + Math.random() * w * 0.8,
        y: h * 0.15 + Math.random() * h * 0.7,
        size: 25 + Math.random() * 45,
        sides: 4 + Math.floor(Math.random() * 4),
        hue: i * 30,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.5,
        glow: 0,
        chimeIndex: i,
      });
    }
  }

  onTouch(x, y) {
    for (const c of this.crystals) {
      if (dist(x, y, c.x, c.y) < c.size + 30) {
        c.glow = 1;
        this.audio.playChime(c.chimeIndex);

        // Spawn sparkles
        for (let i = 0; i < 12; i++) {
          const angle = Math.random() * Math.PI * 2;
          this.sparkles.push({
            x: c.x, y: c.y,
            vx: Math.cos(angle) * (80 + Math.random() * 120),
            vy: Math.sin(angle) * (80 + Math.random() * 120),
            life: 1, hue: c.hue + Math.random() * 40 - 20,
            size: 2 + Math.random() * 3,
          });
        }
      }
    }
  }

  onMove(x, y) {
    this.onTouch(x, y);
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.time += dt;

    ctx.fillStyle = 'rgba(10, 5, 25, 0.1)';
    ctx.fillRect(0, 0, w, h);

    // Crystals
    for (const c of this.crystals) {
      c.rotation += c.rotSpeed * dt;
      c.glow *= 0.95;

      const glow = c.glow;
      const pulse = Math.sin(this.time * 2 + c.chimeIndex) * 0.1 + 0.9;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rotation);

      // Glow
      if (glow > 0.05) {
        const glowGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, c.size * 2);
        glowGrad.addColorStop(0, hsl(c.hue, 80, 70, glow * 0.5));
        glowGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(0, 0, c.size * 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crystal shape
      ctx.beginPath();
      for (let i = 0; i < c.sides; i++) {
        const angle = (Math.PI * 2 * i) / c.sides - Math.PI / 2;
        const r = c.size * pulse;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath();

      const fillGrad = ctx.createLinearGradient(-c.size, -c.size, c.size, c.size);
      fillGrad.addColorStop(0, hsl(c.hue, 50, 30 + glow * 40, 0.3 + glow * 0.4));
      fillGrad.addColorStop(1, hsl(c.hue + 40, 40, 20, 0.2));
      ctx.fillStyle = fillGrad;
      ctx.fill();

      ctx.strokeStyle = hsl(c.hue, 70, 70 + glow * 20, 0.6 + glow * 0.4);
      ctx.lineWidth = 1.5 + glow * 2;
      ctx.stroke();

      ctx.restore();
    }

    // Sparkles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.97;
      s.vy *= 0.97;
      s.life -= dt * 1.2;

      if (s.life <= 0) {
        this.sparkles.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
      ctx.fillStyle = hsl(s.hue, 80, 80, s.life);
      ctx.fill();
    }
  }

  clear() {}
}

// ============================================================
// 7. GALAXY SWIRL — rotating galaxy with stars
// ============================================================
class GalaxySwirl {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.stars = [];
    this.time = 0;
    this.spinSpeed = 0.2;
    this.galaxyScale = 0.5;
    this.touchActive = false;
    this._initStars();
  }

  _initStars() {
    for (let i = 0; i < 500; i++) {
      const armAngle = Math.floor(Math.random() * 3) * (Math.PI * 2 / 3);
      const r = Math.random() * 0.45;
      const spread = (Math.random() - 0.5) * 0.08 * (1 + r * 2);

      this.stars.push({
        angle: armAngle + r * 3 + spread,
        radius: r,
        size: 0.5 + Math.random() * 2.5,
        hue: 220 + r * 120 + Math.random() * 30,
        brightness: 0.3 + Math.random() * 0.7,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  onTouch(x, y) {
    this.touchActive = true;
    this.spinSpeed = 1.5;
    this.audio.playTone(150 + Math.random() * 100, 1.0, 0.1);
  }

  onMove() {}

  onRelease() {
    this.touchActive = false;
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const minDim = Math.min(w, h);
    this.time += dt;

    // Slow down spin
    if (!this.touchActive) {
      this.spinSpeed *= 0.98;
      if (this.spinSpeed < 0.2) this.spinSpeed = 0.2;
    }

    // Galaxy scale — grows when spinning fast, shrinks when slow
    const targetScale = 0.4 + this.spinSpeed * 0.45;
    this.galaxyScale = lerp(this.galaxyScale, targetScale, dt * 1.5);

    ctx.fillStyle = 'rgba(0, 0, 5, 0.1)';
    ctx.fillRect(0, 0, w, h);

    // Core glow — scales with galaxy
    const coreRadius = minDim * 0.08 * this.galaxyScale;
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius);
    coreGrad.addColorStop(0, 'rgba(255, 220, 180, 0.4)');
    coreGrad.addColorStop(0.5, 'rgba(200, 150, 255, 0.1)');
    coreGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(cx - coreRadius * 1.2, cy - coreRadius * 1.2, coreRadius * 2.4, coreRadius * 2.4);

    // Stars
    for (const star of this.stars) {
      const a = star.angle + this.time * this.spinSpeed * (1 - star.radius * 0.5);
      const r = star.radius * minDim * 0.45 * this.galaxyScale;

      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;

      const twinkle = Math.sin(this.time * 3 + star.twinkle) * 0.3 + 0.7;
      const brightness = star.brightness * twinkle;

      ctx.beginPath();
      ctx.arc(sx, sy, star.size * twinkle, 0, Math.PI * 2);
      ctx.fillStyle = hsl(star.hue, 70, 50 + brightness * 30, brightness * 0.8);
      ctx.fill();

      // Bright star glow
      if (star.size > 2) {
        ctx.beginPath();
        ctx.arc(sx, sy, star.size * 3, 0, Math.PI * 2);
        ctx.fillStyle = hsl(star.hue, 50, 60, brightness * 0.1);
        ctx.fill();
      }
    }
  }

  clear() {}
}

// ============================================================
// 8. PAINT SPLASH — finger painting with splashy effects
// ============================================================
class PaintSplash {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.hue = 0;
    this.lastPoint = null;
    this.splats = [];
  }

  onTouch(x, y) {
    this.hue = (this.hue + 40) % 360;
    this.lastPoint = { x, y };
    this._splat(x, y, 30 + Math.random() * 30);
    this.audio.playSplat();
  }

  onMove(x, y) {
    if (this.lastPoint) {
      const d = dist(this.lastPoint.x, this.lastPoint.y, x, y);
      const brushSize = Math.max(8, 30 - d * 0.1);

      // Brush stroke
      this.ctx.beginPath();
      this.ctx.moveTo(this.lastPoint.x, this.lastPoint.y);
      this.ctx.lineTo(x, y);
      this.ctx.strokeStyle = hsl(this.hue, 80, 55, 0.7);
      this.ctx.lineWidth = brushSize;
      this.ctx.lineCap = 'round';
      this.ctx.stroke();

      // Smaller splats along path
      if (Math.random() < 0.3) {
        this._splat(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40, 5 + Math.random() * 15);
      }

      this.hue = (this.hue + 1) % 360;
      this.lastPoint = { x, y };
    }
  }

  onRelease() {
    this.lastPoint = null;
  }

  _splat(x, y, size) {
    for (let i = 0; i < 5 + Math.floor(Math.random() * 5); i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * size * 1.5;
      const sx = x + Math.cos(angle) * r;
      const sy = y + Math.sin(angle) * r;
      const sSize = 3 + Math.random() * size * 0.5;

      this.splats.push({
        x: sx, y: sy, size: sSize,
        hue: this.hue + Math.random() * 20 - 10,
        opacity: 0.5 + Math.random() * 0.3,
      });
    }
  }

  render(dt) {
    // Draw accumulated splats
    const ctx = this.ctx;
    while (this.splats.length > 0) {
      const s = this.splats.shift();
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fillStyle = hsl(s.hue, 80, 55, s.opacity);
      ctx.fill();
    }
  }

  clear() {
    const ctx = this.ctx;
    ctx.fillStyle = '#f5f0e8';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

// ============================================================
// 9. DRUM PADS — 4 colored pads with drum sounds + visuals
// ============================================================
class DrumPads {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.pads = [
      { label: 'KICK', color: '#FF6B6B', glow: 0, play: () => audio.playKick() },
      { label: 'SNARE', color: '#FFD93D', glow: 0, play: () => audio.playSnare() },
      { label: 'HI-HAT', color: '#6BCB77', glow: 0, play: () => audio.playHihat() },
      { label: 'CLAP', color: '#B983FF', glow: 0, play: () => audio.playClap() },
    ];
    this.ripples = [];
  }

  _padAt(x, y) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const gap = 12;
    const padW = (w - gap * 3) / 2;
    const padH = (h - gap * 3) / 2;

    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const px = gap + col * (padW + gap);
      const py = gap + row * (padH + gap);

      if (x >= px && x <= px + padW && y >= py && y <= py + padH) {
        return i;
      }
    }
    return -1;
  }

  onTouch(x, y) {
    const idx = this._padAt(x, y);
    if (idx >= 0) {
      this.pads[idx].glow = 1;
      this.pads[idx].play();
      this.ripples.push({ x, y, radius: 10, life: 1, color: this.pads[idx].color });
    }
  }

  onMove() {}

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const gap = 12;
    const padW = (w - gap * 3) / 2;
    const padH = (h - gap * 3) / 2;

    ctx.fillStyle = '#0a0a15';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const pad = this.pads[i];
      pad.glow *= 0.92;

      const col = i % 2;
      const row = Math.floor(i / 2);
      const px = gap + col * (padW + gap);
      const py = gap + row * (padH + gap);

      // Pad background
      ctx.beginPath();
      ctx.roundRect(px, py, padW, padH, 16);

      const alpha = 0.15 + pad.glow * 0.6;
      ctx.fillStyle = pad.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
      ctx.fill();

      // Border
      ctx.strokeStyle = pad.color + Math.floor((0.4 + pad.glow * 0.6) * 255).toString(16).padStart(2, '0');
      ctx.lineWidth = 2 + pad.glow * 3;
      ctx.stroke();

      // Glow effect
      if (pad.glow > 0.1) {
        ctx.shadowColor = pad.color;
        ctx.shadowBlur = pad.glow * 40;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Label
      ctx.fillStyle = pad.color;
      ctx.font = `bold ${Math.min(padW, padH) * 0.12}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pad.label, px + padW / 2, py + padH / 2);
    }

    // Ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += dt * 300;
      r.life -= dt * 2;

      if (r.life <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color + Math.floor(r.life * 150).toString(16).padStart(2, '0');
      ctx.lineWidth = 3 * r.life;
      ctx.stroke();
    }
  }

  clear() {}
}

// ============================================================
// 10. RAINBOW RAIN — colorful rain pools at the bottom, tilt to pour
// ============================================================
class RainbowRain {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.drops = [];
    this.splashes = [];
    this.touchX = -1;
    this.time = 0;
    this.lastDrop = 0;

    // Pool system — colored water collects at bottom
    this.poolRes = 4;
    this.poolCols = Math.ceil(canvas.width / this.poolRes);
    this.pool = [];
    for (let i = 0; i < this.poolCols; i++) {
      this.pool.push({ height: 0, hue: 0 });
    }
    this.maxPoolHeight = canvas.height * 0.4;

    // Device tilt
    this.tiltX = 0;
    this.tiltReady = false;
    this._tiltHandler = (e) => {
      if (e.gamma !== null) {
        this.tiltX = Math.max(-1, Math.min(1, (e.gamma || 0) / 30));
      }
    };
    this._setupTilt();
  }

  _setupTilt() {
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      // iOS 13+ — need permission on user gesture
      this.tiltReady = false;
    } else if (typeof DeviceOrientationEvent !== 'undefined') {
      window.addEventListener('deviceorientation', this._tiltHandler);
      this.tiltReady = true;
    }
  }

  async _requestTiltPermission() {
    if (this.tiltReady) return;
    try {
      const result = await DeviceOrientationEvent.requestPermission();
      if (result === 'granted') {
        window.addEventListener('deviceorientation', this._tiltHandler);
        this.tiltReady = true;
      }
    } catch (e) {}
  }

  onTouch(x, y) {
    this.touchX = x;
    this._burstDrops(x, y, 10);
    this.audio.playRainSoft();
    if (!this.tiltReady) this._requestTiltPermission();
  }

  onMove(x, y) {
    this.touchX = x;
    if (Math.random() < 0.3) this.audio.playRainSoft();
  }

  onRelease() {
    this.touchX = -1;
  }

  _burstDrops(x, y, count) {
    for (let i = 0; i < count; i++) {
      this.drops.push({
        x: x + (Math.random() - 0.5) * 80,
        y: y,
        vy: 100 + Math.random() * 200,
        vx: (Math.random() - 0.5) * 30,
        length: 8 + Math.random() * 15,
        hue: Math.random() * 360,
        opacity: 0.4 + Math.random() * 0.3,
        width: 1.5 + Math.random() * 1.5,
      });
    }
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.time += dt;

    // Resize pool if canvas changed
    const neededCols = Math.ceil(w / this.poolRes);
    while (this.pool.length < neededCols) {
      this.pool.push({ height: 0, hue: 0 });
    }
    this.poolCols = neededCols;
    this.maxPoolHeight = h * 0.4;

    // Dark background
    ctx.fillStyle = '#050515';
    ctx.fillRect(0, 0, w, h);

    // Spawn drops gently
    this.lastDrop += dt;
    if (this.lastDrop > 0.04) {
      this.lastDrop = 0;
      const spawnX = this.touchX >= 0
        ? this.touchX + (Math.random() - 0.5) * 200
        : Math.random() * w;

      this.drops.push({
        x: spawnX, y: -10,
        vy: 150 + Math.random() * 250,
        vx: (Math.random() - 0.5) * 10,
        length: 8 + Math.random() * 20,
        hue: (this.time * 30 + spawnX * 0.3) % 360,
        opacity: 0.3 + Math.random() * 0.4,
        width: 1 + Math.random() * 2,
      });
    }

    // Tilt physics — shift pool water to one side and drain off edge
    if (Math.abs(this.tiltX) > 0.05) {
      if (this.tiltX > 0) {
        for (let i = this.poolCols - 1; i > 0; i--) {
          const transfer = this.pool[i - 1].height * Math.abs(this.tiltX) * dt * 3;
          if (transfer > 0.01) {
            this.pool[i].hue = this.pool[i].height > 0.1
              ? lerp(this.pool[i].hue, this.pool[i - 1].hue, transfer / (this.pool[i].height + 1))
              : this.pool[i - 1].hue;
            this.pool[i].height += transfer;
            this.pool[i - 1].height -= transfer;
          }
        }
        this.pool[this.poolCols - 1].height *= (1 - Math.abs(this.tiltX) * dt * 2);
      } else {
        for (let i = 0; i < this.poolCols - 1; i++) {
          const transfer = this.pool[i + 1].height * Math.abs(this.tiltX) * dt * 3;
          if (transfer > 0.01) {
            this.pool[i].hue = this.pool[i].height > 0.1
              ? lerp(this.pool[i].hue, this.pool[i + 1].hue, transfer / (this.pool[i].height + 1))
              : this.pool[i + 1].hue;
            this.pool[i].height += transfer;
            this.pool[i + 1].height -= transfer;
          }
        }
        this.pool[0].height *= (1 - Math.abs(this.tiltX) * dt * 2);
      }
    }

    // Update and draw drops
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.y += d.vy * dt;
      d.x += d.vx * dt;

      // Check if drop hit pool surface
      const col = Math.floor(d.x / this.poolRes);
      const poolY = (col >= 0 && col < this.poolCols) ? h - this.pool[col].height : h;

      if (d.y >= poolY) {
        // Add to pool
        if (col >= 0 && col < this.poolCols) {
          this.pool[col].height = Math.min(this.pool[col].height + 1.5, this.maxPoolHeight);
          this.pool[col].hue = lerp(this.pool[col].hue, d.hue, 0.3);

          // Spread to neighbors
          for (let n = -2; n <= 2; n++) {
            const nc = col + n;
            if (nc >= 0 && nc < this.poolCols && n !== 0) {
              this.pool[nc].height = Math.min(this.pool[nc].height + 0.3, this.maxPoolHeight);
              this.pool[nc].hue = lerp(this.pool[nc].hue, d.hue, 0.08);
            }
          }

          // Splash particles
          for (let s = 0; s < 3; s++) {
            this.splashes.push({
              x: d.x, y: poolY,
              vx: (Math.random() - 0.5) * 60,
              vy: -30 - Math.random() * 60,
              hue: d.hue, life: 1,
              size: 1 + Math.random() * 2,
            });
          }
        }
        this.drops.splice(i, 1);
        continue;
      }

      // Draw raindrop — soft glowing streak
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x, d.y - d.length);
      ctx.strokeStyle = hsl(d.hue, 70, 65, d.opacity);
      ctx.lineWidth = d.width;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(d.x, d.y, d.width * 2, 0, Math.PI * 2);
      ctx.fillStyle = hsl(d.hue, 70, 70, d.opacity * 0.3);
      ctx.fill();
    }

    // Draw splashes
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 200 * dt;
      s.life -= dt * 2.5;

      if (s.life <= 0) {
        this.splashes.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
      ctx.fillStyle = hsl(s.hue, 70, 70, s.life * 0.6);
      ctx.fill();
    }

    // Draw pool — colored water at bottom
    for (let i = 0; i < this.poolCols; i++) {
      const p = this.pool[i];
      if (p.height < 0.5) continue;

      const px = i * this.poolRes;
      const py = h - p.height;

      const poolGrad = ctx.createLinearGradient(0, py, 0, h);
      poolGrad.addColorStop(0, hsl(p.hue, 65, 55, 0.6));
      poolGrad.addColorStop(0.3, hsl(p.hue, 60, 45, 0.5));
      poolGrad.addColorStop(1, hsl(p.hue, 50, 35, 0.4));
      ctx.fillStyle = poolGrad;
      ctx.fillRect(px, py, this.poolRes + 1, p.height);

      // Surface highlight
      ctx.fillStyle = hsl(p.hue, 70, 75, 0.3);
      ctx.fillRect(px, py, this.poolRes + 1, 2);
    }

    // Pool surface shimmer
    for (let i = 0; i < this.poolCols; i += 3) {
      const p = this.pool[i];
      if (p.height < 5) continue;
      const shimmer = Math.sin(this.time * 2 + i * 0.3) * 0.15 + 0.15;
      const px = i * this.poolRes;
      const py = h - p.height;
      ctx.fillStyle = hsl(p.hue, 50, 80, shimmer);
      ctx.fillRect(px, py - 1, this.poolRes * 3, 3);
    }

    // Cap particle counts
    while (this.drops.length > 200) this.drops.shift();
    while (this.splashes.length > 100) this.splashes.shift();
  }

  clear() {
    if (this._tiltHandler) {
      window.removeEventListener('deviceorientation', this._tiltHandler);
    }
  }
}

// ============================================================
// 11. LAVA LAMP — morphing blobs like a lava lamp
// ============================================================
class LavaLamp {
  constructor(ctx, canvas, audio) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.audio = audio;
    this.blobs = [];
    this.time = 0;
    this._initBlobs();
  }

  _initBlobs() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const colors = [
      { h: 0, s: 80, l: 55 },    // Red
      { h: 30, s: 90, l: 55 },   // Orange
      { h: 280, s: 70, l: 50 },  // Purple
      { h: 340, s: 80, l: 50 },  // Pink
      { h: 200, s: 80, l: 50 },  // Blue
      { h: 50, s: 80, l: 50 },   // Gold
    ];

    for (let i = 0; i < 8; i++) {
      const c = colors[i % colors.length];
      this.blobs.push({
        x: w * 0.2 + Math.random() * w * 0.6,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 20,
        vy: -20 - Math.random() * 40,
        radius: 40 + Math.random() * 60,
        hue: c.h, sat: c.s, light: c.l,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.5 + Math.random(),
      });
    }
  }

  onTouch(x, y) {
    // Push blobs away from touch
    for (const b of this.blobs) {
      const d = dist(x, y, b.x, b.y);
      if (d < 200) {
        const force = (200 - d) * 0.5;
        const dx = b.x - x;
        const dy = b.y - y;
        const nd = Math.sqrt(dx * dx + dy * dy) + 1;
        b.vx += (dx / nd) * force;
        b.vy += (dy / nd) * force;
      }
    }
    this.audio.playLavaBlob();
  }

  onMove(x, y) {
    for (const b of this.blobs) {
      const d = dist(x, y, b.x, b.y);
      if (d < 150) {
        const force = (150 - d) * 0.2;
        const dx = b.x - x;
        const dy = b.y - y;
        const nd = Math.sqrt(dx * dx + dy * dy) + 1;
        b.vx += (dx / nd) * force;
        b.vy += (dy / nd) * force;
      }
    }
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.time += dt;

    // Warm dark background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#1a0800');
    bgGrad.addColorStop(0.5, '#0a0510');
    bgGrad.addColorStop(1, '#1a0500');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    for (const b of this.blobs) {
      // Physics
      b.vy -= 15 * dt; // Buoyancy
      b.vx *= 0.98;
      b.vy *= 0.98;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.wobble += b.wobbleSpeed * dt;

      // Bounce off walls
      if (b.x < b.radius) { b.x = b.radius; b.vx = Math.abs(b.vx) * 0.5; }
      if (b.x > w - b.radius) { b.x = w - b.radius; b.vx = -Math.abs(b.vx) * 0.5; }
      if (b.y < b.radius) { b.y = b.radius; b.vy = Math.abs(b.vy) * 0.5; }
      if (b.y > h - b.radius) { b.y = h - b.radius; b.vy = -Math.abs(b.vy) * 0.3; }

      // Wobble shape
      const wobbleX = Math.sin(b.wobble) * b.radius * 0.15;
      const wobbleY = Math.cos(b.wobble * 1.3) * b.radius * 0.1;

      // Outer glow
      const glowGrad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.radius * 2.5);
      glowGrad.addColorStop(0, hsl(b.hue, b.sat, b.light, 0.15));
      glowGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Main blob (elliptical with wobble)
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1 + wobbleX / b.radius, 1 + wobbleY / b.radius);

      const blobGrad = ctx.createRadialGradient(0, -b.radius * 0.2, 0, 0, 0, b.radius);
      blobGrad.addColorStop(0, hsl(b.hue, b.sat, b.light + 20, 0.9));
      blobGrad.addColorStop(0.5, hsl(b.hue, b.sat, b.light, 0.7));
      blobGrad.addColorStop(1, hsl(b.hue, b.sat, b.light - 10, 0.4));

      ctx.fillStyle = blobGrad;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();

      // Highlight
      ctx.beginPath();
      ctx.arc(-b.radius * 0.2, -b.radius * 0.3, b.radius * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = hsl(b.hue, 30, 90, 0.3);
      ctx.fill();

      ctx.restore();
    }
  }

  clear() {}
}
