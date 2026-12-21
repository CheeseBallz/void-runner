'use strict';

/* ============================================================
   VOID RUNNER — a neon endless-dodger
   Pure Canvas 2D. No dependencies. No build step.
   ============================================================ */

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // Logical resolution — all drawing uses these coordinates.
  const W = 960;
  const H = 600;
  const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  // ---------- Canvas sizing ----------
  // Draw in logical coordinates; scale the backing store to the display size.
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const sx = canvas.width / W;
    const sy = canvas.height / H;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
  }

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);
  resize();

  // ---------- Game clock ----------
  const STEP = 1 / 60; // fixed update step, seconds
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    const delta = Math.min((now - last) / 1000, 0.1); // clamp tab-switch spikes
    last = now;
    acc += delta;

    while (acc >= STEP) {
      update(STEP);
      acc -= STEP;
    }

    render();
    requestAnimationFrame(frame);
  }

  // ---------- Input ----------
  const keys = new Set();

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    ensureAudio();
    if (!e.repeat) {
      if (k === 'm') toggleMute();
      else handleKey(k);
    }
    keys.add(k);
  });

  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => {
    keys.clear();
    pointer.active = false;
    if (state === 'playing') state = 'paused';
  });

  // Pointer input — tap to launch / retry / resume, drag to fly.
  const pointer = { x: W / 2, y: H - 110, dx: 0, dy: 0, active: false };

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = pointerPos(e);
    pointer.x = p.x;
    pointer.y = p.y;
    ensureAudio();

    if (state === 'menu' || state === 'gameover') {
      startGame();
      return;
    }
    if (state === 'paused') {
      state = 'playing';
      sfx.click();
      return;
    }
    if (state === 'playing') {
      // Remember the finger-to-ship offset so the ship never teleports.
      pointer.active = true;
      pointer.dx = player.x - p.x;
      pointer.dy = player.y - p.y;
      pointer.x = p.x + pointer.dx;
      pointer.y = p.y + pointer.dy;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // pointer capture is best-effort
      }
      e.preventDefault();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointer.active) return;
    const p = pointerPos(e);
    pointer.x = p.x + pointer.dx;
    pointer.y = p.y + pointer.dy;
  });

  function releasePointer() {
    pointer.active = false;
  }

  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') state = 'paused';
  });

  // ---------- Player ----------
  const player = {
    x: W / 2,
    y: H - 110,
    vx: 0,
    vy: 0,
    r: 12,
    tilt: 0,
    thrust: 0,
  };

  const MAX_SPEED = 520;
  const ACCEL = 2800;
  const DRAG = 7.5;

  function updatePlayer(dt) {
    let ax = 0;
    let ay = 0;
    if (keys.has('arrowleft') || keys.has('a')) ax -= 1;
    if (keys.has('arrowright') || keys.has('d')) ax += 1;
    if (keys.has('arrowup') || keys.has('w')) ay -= 1;
    if (keys.has('arrowdown') || keys.has('s')) ay += 1;

    if (ax !== 0 && ay !== 0) {
      ax *= Math.SQRT1_2;
      ay *= Math.SQRT1_2;
    }

    if (pointer.active) {
      // touch / mouse drag: the ship chases the pointer target
      player.vx = (pointer.x - player.x) * 14;
      player.vy = (pointer.y - player.y) * 14;
      const chase = Math.hypot(player.vx, player.vy);
      if (chase > 1300) {
        player.vx = (player.vx / chase) * 1300;
        player.vy = (player.vy / chase) * 1300;
      }
    } else {
      player.vx += ax * ACCEL * dt;
      player.vy += ay * ACCEL * dt;

      const drag = Math.exp(-DRAG * dt);
      player.vx *= drag;
      player.vy *= drag;

      const speed = Math.hypot(player.vx, player.vy);
      if (speed > MAX_SPEED) {
        player.vx = (player.vx / speed) * MAX_SPEED;
        player.vy = (player.vy / speed) * MAX_SPEED;
      }
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    const marginX = 22;
    const minY = H * 0.34;
    const maxY = H - 24;
    if (player.x < marginX) {
      player.x = marginX;
      player.vx = Math.max(0, player.vx);
    }
    if (player.x > W - marginX) {
      player.x = W - marginX;
      player.vx = Math.min(0, player.vx);
    }
    if (player.y < minY) {
      player.y = minY;
      player.vy = Math.max(0, player.vy);
    }
    if (player.y > maxY) {
      player.y = maxY;
      player.vy = Math.min(0, player.vy);
    }

    const active = ax !== 0 || ay !== 0 || pointer.active;
    player.tilt += ((player.vx / MAX_SPEED) * 0.45 - player.tilt) * Math.min(1, dt * 12);
    player.thrust += ((active ? 1 : 0.15) - player.thrust) * Math.min(1, dt * 10);
  }

  function drawPlayer() {
    ctx.save();
    ctx.globalAlpha = invuln > 0 && Math.floor(time * 14) % 2 === 0 ? 0.35 : 1;
    ctx.translate(player.x, player.y);
    ctx.rotate(player.tilt);

    // engine flame
    const flame = 10 + player.thrust * 10 + Math.random() * 6;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 10 + flame);
    ctx.lineTo(5, 10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 120, 60, 0.85)';
    ctx.shadowColor = '#ff7a3c';
    ctx.shadowBlur = 16;
    ctx.fill();

    // hull
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 12);
    ctx.lineTo(0, 6);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    const hull = ctx.createLinearGradient(0, -18, 0, 12);
    hull.addColorStop(0, '#d8fbff');
    hull.addColorStop(0.45, '#00f0ff');
    hull.addColorStop(1, '#0a7ea8');
    ctx.fillStyle = hull;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 22;
    ctx.fill();

    // cockpit
    ctx.beginPath();
    ctx.ellipse(0, -4, 3, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#04121a';
    ctx.shadowBlur = 0;
    ctx.fill();

    // shield bubble
    if (shield) {
      const pulse = 1 + Math.sin(time * 6) * 0.06;
      ctx.beginPath();
      ctx.arc(0, 0, 27 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 18;
      ctx.stroke();
    }

    ctx.restore();
  }

  // ---------- Asteroids ----------
  const asteroids = [];
  let spawnTimer = 1.4;

  function spawnAsteroid() {
    const r = 14 + Math.random() * 26;
    const verts = 8 + Math.floor(Math.random() * 5);
    const shape = [];
    for (let i = 0; i < verts; i++) {
      const a = (i / verts) * Math.PI * 2;
      const rr = r * (0.72 + Math.random() * 0.4);
      shape.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }

    asteroids.push({
      x: r + Math.random() * (W - r * 2),
      y: -r - 10,
      r,
      vy: 95 + Math.random() * 90 + difficulty * 170,
      vx: (Math.random() - 0.5) * 30,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 1.8,
      shape,
    });
  }

  function updateAsteroids(dt) {
    dt *= timeScale; // slow-mo affects the whole asteroid field
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnAsteroid();
      spawnTimer = Math.max(0.32, 0.95 - difficulty * 0.5) + Math.random() * 0.7;
    }

    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      a.y += a.vy * dt;
      a.x += a.vx * dt;
      a.rot += a.vr * dt;

      if (a.y - a.r > H + 30) {
        asteroids.splice(i, 1);
        continue;
      }

      const dx = a.x - player.x;
      const dy = a.y - player.y;
      if (Math.hypot(dx, dy) < a.r * 0.82 + player.r) {
        if (invuln > 0) continue;
        if (shield) {
          shield = false;
          invuln = 1.1;
          asteroids.splice(i, 1);
          spawnBurst(a.x, a.y, 'rgba(0, 240, 255, 0.95)', 34, 380, 0.9, 3);
          spawnBurst(player.x, player.y, 'rgba(216, 251, 255, 0.9)', 18, 260, 0.6, 2.5);
          addShake(11);
          flash = 0.55;
          sfx.shieldHit();
          continue;
        }
        endGame();
        break;
      }
    }
  }

  function drawAsteroids() {
    for (const a of asteroids) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);

      ctx.beginPath();
      a.shape.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();

      ctx.fillStyle = 'rgba(24, 14, 46, 0.92)';
      ctx.strokeStyle = 'rgba(255, 45, 149, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = 'rgba(255, 45, 149, 0.8)';
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  // ---------- Score & difficulty ----------
  let score = 0;
  let best = 0;
  let elapsed = 0;
  let difficulty = 0;

  function updateDifficulty(dt) {
    elapsed += dt;
    difficulty = Math.min(1, elapsed / 80);
  }

  function updateScore(dt) {
    score += (16 + difficulty * 10) * combo * dt;
  }

  function drawHud() {
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    ctx.font = `700 24px ${FONT}`;
    ctx.fillStyle = '#e8f6ff';
    ctx.shadowColor = 'rgba(0, 240, 255, 0.8)';
    ctx.shadowBlur = 10;
    ctx.fillText(String(Math.floor(score)).padStart(6, '0'), 24, 18);

    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = 'rgba(91, 107, 134, 0.9)';
    ctx.shadowBlur = 0;
    ctx.fillText('SCORE', 24, 48);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(232, 246, 255, 0.7)';
    ctx.fillText(`BEST ${String(Math.floor(best)).padStart(6, '0')}`, W - 24, 22);

    if (combo > 1) {
      ctx.textAlign = 'left';
      ctx.font = `800 20px ${FONT}`;
      ctx.fillStyle = '#ff2d95';
      ctx.shadowColor = 'rgba(255, 45, 149, 0.9)';
      ctx.shadowBlur = 12;
      ctx.fillText(`x${combo}`, 24, 66);

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 45, 149, 0.25)';
      ctx.fillRect(24, 92, 64, 3);
      ctx.fillStyle = '#ff2d95';
      ctx.fillRect(24, 92, 64 * (comboTimer / 4), 3);
    }

    // powerup indicators, bottom-center
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `700 12px ${FONT}`;
    let hudY = H - 18;

    if (slowmoTimer > 0) {
      ctx.fillStyle = '#ff2d95';
      ctx.shadowColor = 'rgba(255, 45, 149, 0.9)';
      ctx.shadowBlur = 10;
      ctx.fillText('SLOW-MO', W / 2, hudY);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 45, 149, 0.25)';
      ctx.fillRect(W / 2 - 40, hudY - 18, 80, 3);
      ctx.fillStyle = '#ff2d95';
      ctx.fillRect(W / 2 - 40, hudY - 18, 80 * Math.min(1, slowmoTimer / 5), 3);
      hudY -= 30;
    }

    if (shield) {
      ctx.fillStyle = '#00f0ff';
      ctx.shadowColor = 'rgba(0, 240, 255, 0.9)';
      ctx.shadowBlur = 10;
      ctx.fillText('SHIELD', W / 2, hudY);
    }

    // mute indicator, bottom-right
    ctx.shadowBlur = 0;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 10px ${FONT}`;
    ctx.fillStyle = audio.muted ? 'rgba(255, 45, 149, 0.85)' : 'rgba(91, 107, 134, 0.8)';
    ctx.fillText(audio.muted ? 'SOUND OFF' : 'M · MUTE', W - 24, H - 18);

    ctx.restore();
  }

  // ---------- Energy orbs & combo ----------
  const orbs = [];
  let orbTimer = 2.2;
  let combo = 1;
  let comboTimer = 0;
  let time = 0;
  let runOrbs = 0;
  let totalOrbs = 0;

  function spawnOrb() {
    const margin = 60;
    orbs.push({
      baseX: margin + Math.random() * (W - margin * 2),
      x: 0,
      y: -20,
      r: 9,
      vy: 85 + Math.random() * 50,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function updateOrbs(dt, now) {
    const wdt = dt * timeScale; // world time (slow-mo aware)

    orbTimer -= wdt;
    if (orbTimer <= 0) {
      spawnOrb();
      orbTimer = 2.4 + Math.random() * 1.8;
    }

    comboTimer = Math.max(0, comboTimer - dt);
    if (comboTimer === 0) combo = 1;

    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.y += o.vy * wdt;
      o.x = o.baseX + Math.sin(now * 2.2 + o.phase) * 26;

      if (o.y - o.r > H + 20) {
        orbs.splice(i, 1);
        continue;
      }

      if (Math.hypot(o.x - player.x, o.y - player.y) < o.r + player.r + 6) {
        orbs.splice(i, 1);
        runOrbs++;
        totalOrbs++;
        combo = Math.min(5, combo + 1);
        comboTimer = 4;
        score += 45 * combo;
        spawnBurst(o.x, o.y, 'rgba(0, 240, 255, 0.9)', 14, 260, 0.6, 2.5);
        addShake(2.5);
        sfx.pickup();
      }
    }
  }

  function drawOrbs(now) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const o of orbs) {
      const pulse = 1 + Math.sin(now * 5 + o.phase) * 0.15;
      const glow = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 3 * pulse);
      glow.addColorStop(0, 'rgba(0, 240, 255, 0.9)');
      glow.addColorStop(0.35, 'rgba(0, 240, 255, 0.35)');
      glow.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 3 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d8fbff';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Particles ----------
  const particles = [];
  let thrustAccum = 0;

  function spawnBurst(x, y, color, count, speed, life = 0.7, size = 3) {
    if (particles.length > 600) particles.splice(0, particles.length - 600);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.25 + Math.random() * 0.75);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: life * (0.5 + Math.random() * 0.5),
        maxLife: life,
        size: size * (0.5 + Math.random()),
        color,
        drag: 2.2,
      });
    }
  }

  function updateParticles(dt) {
    if (state === 'playing') {
      thrustAccum += dt;
      const interval = 0.018;
      while (thrustAccum > interval) {
        thrustAccum -= interval;
        particles.push({
          x: player.x + (Math.random() - 0.5) * 8,
          y: player.y + 12,
          vx: (Math.random() - 0.5) * 30 - player.vx * 0.15,
          vy: 120 + Math.random() * 80,
          life: 0.35,
          maxLife: 0.35,
          size: 2 + Math.random() * 2,
          color: 'rgba(255, 140, 70, 0.9)',
          drag: 1.5,
        });
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * t + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Starfield ----------
  const stars = [];
  const STAR_LAYERS = [
    { speed: 14, size: 0.7, alpha: 0.35 },
    { speed: 30, size: 1.0, alpha: 0.55 },
    { speed: 58, size: 1.5, alpha: 0.8 },
  ];

  for (let i = 0; i < 110; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      layer: Math.floor(Math.random() * STAR_LAYERS.length),
      twinkle: Math.random() * Math.PI * 2,
    });
  }

  const nebulaA = (() => {
    const g = ctx.createRadialGradient(W * 0.22, H * 0.08, 0, W * 0.22, H * 0.08, W * 0.5);
    g.addColorStop(0, 'rgba(122, 92, 255, 0.12)');
    g.addColorStop(1, 'rgba(122, 92, 255, 0)');
    return g;
  })();

  const nebulaB = (() => {
    const g = ctx.createRadialGradient(W * 0.82, H * 0.72, 0, W * 0.82, H * 0.72, W * 0.44);
    g.addColorStop(0, 'rgba(255, 45, 149, 0.08)');
    g.addColorStop(1, 'rgba(255, 45, 149, 0)');
    return g;
  })();

  function updateStars(dt) {
    for (const s of stars) {
      s.y += STAR_LAYERS[s.layer].speed * dt;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }
  }

  function drawStars(now) {
    ctx.fillStyle = nebulaA;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = nebulaB;
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) {
      const l = STAR_LAYERS[s.layer];
      const a = l.alpha * (0.65 + 0.35 * Math.sin(now * 2 + s.twinkle));
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = s.layer === 2 ? '#bfefff' : '#8ea6c8';
      ctx.fillRect(s.x, s.y, l.size, l.size);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Powerups ----------
  const powerups = [];
  let powerupTimer = 8;
  let slowmoTimer = 0;
  let timeScale = 1;
  let shield = false;
  let invuln = 0;

  function spawnPowerup() {
    const type = Math.random() < 0.5 ? 'shield' : 'slowmo';
    powerups.push({
      x: 90 + Math.random() * (W - 180),
      y: -24,
      r: 15,
      vy: 70,
      rot: Math.random() * Math.PI,
      type,
    });
  }

  function collectPowerup(p) {
    if (p.type === 'shield') {
      if (shield) score += 120;
      shield = true;
      spawnBurst(p.x, p.y, 'rgba(0, 240, 255, 0.95)', 24, 320, 0.8, 3);
      addShake(3);
      sfx.power();
    } else {
      slowmoTimer = Math.min(6, slowmoTimer + 5);
      spawnBurst(p.x, p.y, 'rgba(255, 45, 149, 0.95)', 24, 320, 0.8, 3);
      addShake(3);
      sfx.power();
    }
  }

  function updatePowerups(dt) {
    const wdt = dt * timeScale; // world time (slow-mo aware)

    powerupTimer -= wdt;
    if (powerupTimer <= 0) {
      spawnPowerup();
      powerupTimer = 11 + Math.random() * 7;
    }

    slowmoTimer = Math.max(0, slowmoTimer - dt);
    const targetScale = slowmoTimer > 0 ? 0.45 : 1;
    timeScale += (targetScale - timeScale) * Math.min(1, dt * 5);
    invuln = Math.max(0, invuln - dt);

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * wdt;
      p.rot += wdt * 1.4;

      if (p.y - p.r > H + 20) {
        powerups.splice(i, 1);
        continue;
      }

      if (Math.hypot(p.x - player.x, p.y - player.y) < p.r + player.r + 8) {
        powerups.splice(i, 1);
        collectPowerup(p);
      }
    }
  }

  function drawPowerups() {
    for (const p of powerups) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      if (p.type === 'shield') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * p.r;
          const y = Math.sin(a) * p.r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = '#00f0ff';
        ctx.fillStyle = 'rgba(0, 240, 255, 0.12)';
        ctx.shadowColor = '#00f0ff';
      } else {
        ctx.moveTo(0, -p.r);
        ctx.lineTo(p.r, 0);
        ctx.lineTo(0, p.r);
        ctx.lineTo(-p.r, 0);
        ctx.closePath();
        ctx.strokeStyle = '#ff2d95';
        ctx.fillStyle = 'rgba(255, 45, 149, 0.14)';
        ctx.shadowColor = '#ff2d95';
      }
      ctx.lineWidth = 2;
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- Audio (procedural, WebAudio) ----------
  const audio = { ctx: null, muted: false };

  function ensureAudio() {
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio.ctx = new AC();
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
  }

  function tone(freq, to, dur, type = 'sine', vol = 0.08, delay = 0) {
    const ac = audio.ctx;
    if (!ac || audio.muted) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur = 0.4, vol = 0.15) {
    const ac = audio.ctx;
    if (!ac || audio.muted) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, ac.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ac.currentTime + dur);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  }

  const sfx = {
    pickup() {
      tone(720, 1080, 0.09, 'triangle', 0.07);
    },
    power() {
      tone(420, 840, 0.16, 'sawtooth', 0.045);
      tone(840, 1260, 0.18, 'triangle', 0.04, 0.07);
    },
    shieldHit() {
      tone(320, 90, 0.28, 'square', 0.08);
      noiseBurst(0.2, 0.08);
    },
    crash() {
      noiseBurst(0.7, 0.2);
      tone(180, 40, 0.65, 'sawtooth', 0.11);
    },
    click() {
      tone(520, 520, 0.05, 'square', 0.035);
    },
    start() {
      tone(330, 660, 0.14, 'triangle', 0.055);
      tone(660, 990, 0.16, 'triangle', 0.045, 0.1);
    },
  };

  function toggleMute() {
    audio.muted = !audio.muted;
    toast(audio.muted ? 'SOUND OFF' : 'SOUND ON');
    saveStats();
  }

  // transient message shown at the top of the screen
  let toastText = '';
  let toastTimer = 0;

  function toast(text) {
    toastText = text;
    toastTimer = 1.6;
  }

  // ---------- Juice: screen shake & hit flash ----------
  let shake = 0;
  let flash = 0;

  function addShake(amount) {
    shake = Math.min(20, shake + amount);
  }

  function updateJuice(dt) {
    shake *= Math.exp(-7 * dt);
    if (shake < 0.15) shake = 0;
    flash = Math.max(0, flash - dt * 2.4);
    toastTimer = Math.max(0, toastTimer - dt);
  }

  // ---------- Persistence (localStorage) ----------
  const STORE_KEY = 'voidrunner.v1';
  let runs = 0;

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      best = Number(data.best) || 0;
      runs = Number(data.runs) || 0;
      totalOrbs = Number(data.orbs) || 0;
      audio.muted = Boolean(data.muted);
    } catch {
      // storage unavailable (private mode, disabled cookies) — play on
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        best: Math.floor(best),
        runs,
        orbs: totalOrbs,
        muted: audio.muted,
      }));
    } catch {
      // ignore write failures
    }
  }

  loadStats();

  // ---------- State machine: menu / playing / paused / gameover ----------
  let state = 'menu';
  let newBest = false;

  function startGame() {
    asteroids.length = 0;
    orbs.length = 0;
    powerups.length = 0;
    particles.length = 0;

    score = 0;
    elapsed = 0;
    difficulty = 0;
    combo = 1;
    comboTimer = 0;
    runOrbs = 0;
    shield = false;
    invuln = 0;
    slowmoTimer = 0;
    timeScale = 1;
    spawnTimer = 1.1;
    orbTimer = 2.2;
    powerupTimer = 8;
    thrustAccum = 0;
    newBest = false;

    player.x = W / 2;
    player.y = H - 110;
    player.vx = 0;
    player.vy = 0;
    player.tilt = 0;
    player.thrust = 0.15;
    pointer.active = false;

    state = 'playing';
    sfx.start();
  }

  function endGame() {
    state = 'gameover';
    pointer.active = false;
    score = Math.floor(score);
    newBest = score > Math.floor(best);
    if (newBest) best = score;
    runs++;
    saveStats();

    spawnBurst(player.x, player.y, 'rgba(255, 90, 120, 0.95)', 60, 420, 1.1, 4);
    spawnBurst(player.x, player.y, 'rgba(255, 200, 120, 0.9)', 24, 260, 0.8, 3);
    addShake(18);
    flash = 1;
    sfx.crash();
  }

  function handleKey(k) {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'm'].includes(k)) return;

    if (k === 'p' || k === 'escape') {
      if (state === 'playing') {
        state = 'paused';
        pointer.active = false;
        sfx.click();
      } else if (state === 'paused') {
        state = 'playing';
        sfx.click();
      }
      return;
    }

    if (k === 'enter' || k === ' ') {
      if (state === 'menu' || state === 'gameover') {
        startGame();
      } else if (state === 'paused') {
        state = 'playing';
        sfx.click();
      }
    }
  }

  function update(dt) {
    time += dt;
    updateJuice(dt);
    if (state !== 'paused') updateStars(dt);

    if (state === 'playing') {
      updateDifficulty(dt);
      updateScore(dt);
      updatePlayer(dt);
      updateAsteroids(dt);
      updateOrbs(dt, time);
      updatePowerups(dt);
    }
    if (state !== 'paused') updateParticles(dt);
  }

  function render() {
    ctx.fillStyle = '#05050f';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    drawStars(time);
    drawAsteroids();
    drawOrbs(time);
    drawPowerups();
    drawParticles();
    if (state !== 'gameover') drawPlayer();

    ctx.restore();

    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 60, 90, ${(flash * 0.4).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (toastTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, toastTimer * 2.5);
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8f6ff';
      ctx.shadowColor = 'rgba(0, 240, 255, 0.8)';
      ctx.shadowBlur = 12;
      ctx.fillText(toastText, W / 2, 28);
      ctx.restore();
    }

    if (state === 'playing' || state === 'paused') drawHud();
    drawOverlay();
  }

  function drawOverlay() {
    if (state === 'playing') return;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 15, 0.68)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (state === 'menu') {
      const grad = ctx.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0);
      grad.addColorStop(0, '#00f0ff');
      grad.addColorStop(0.5, '#d8fbff');
      grad.addColorStop(1, '#ff2d95');

      ctx.save();
      ctx.font = `800 76px ${FONT}`;
      ctx.letterSpacing = '8px';
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(0, 240, 255, 0.75)';
      ctx.shadowBlur = 34;
      ctx.fillText('VOID RUNNER', W / 2 + 4, H * 0.3);
      ctx.restore();

      ctx.save();
      ctx.font = `600 13px ${FONT}`;
      ctx.letterSpacing = '5px';
      ctx.fillStyle = 'rgba(232, 246, 255, 0.7)';
      ctx.fillText('AN ENDLESS NEON DODGER', W / 2 + 2, H * 0.3 + 64);
      ctx.restore();

      const blink = 0.55 + 0.45 * Math.sin(time * 4);
      ctx.globalAlpha = blink;
      ctx.font = `700 18px ${FONT}`;
      ctx.fillStyle = '#d8fbff';
      ctx.shadowColor = 'rgba(0, 240, 255, 0.9)';
      ctx.shadowBlur = 16;
      ctx.fillText('PRESS ENTER OR TAP TO LAUNCH', W / 2, H * 0.58);
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      ctx.font = `500 12px ${FONT}`;
      ctx.fillStyle = 'rgba(232, 246, 255, 0.55)';
      ctx.fillText('OR DRAG ON THE SCREEN TO FLY', W / 2, H * 0.58 + 68);

      ctx.font = `600 14px ${FONT}`;
      ctx.fillStyle = 'rgba(232, 246, 255, 0.7)';
      ctx.fillText(
        `BEST ${String(Math.floor(best)).padStart(6, '0')}   ·   RUNS ${runs}   ·   ORBS ${totalOrbs}`,
        W / 2,
        H * 0.58 + 44
      );

      ctx.font = `500 12px ${FONT}`;
      ctx.fillStyle = 'rgba(91, 107, 134, 0.95)';
      ctx.fillText('ARROWS / WASD  FLY     P  PAUSE     M  MUTE', W / 2, H - 40);
    } else if (state === 'gameover') {
      ctx.font = `800 46px ${FONT}`;
      ctx.fillStyle = '#ff2d95';
      ctx.shadowColor = 'rgba(255, 45, 149, 0.85)';
      ctx.shadowBlur = 26;
      ctx.fillText('SIGNAL LOST', W / 2, H * 0.28);
      ctx.shadowBlur = 0;

      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = 'rgba(91, 107, 134, 0.95)';
      ctx.fillText('SCORE', W / 2, H * 0.28 + 54);

      ctx.font = `800 64px ${FONT}`;
      ctx.fillStyle = '#e8f6ff';
      ctx.shadowColor = 'rgba(0, 240, 255, 0.8)';
      ctx.shadowBlur = 22;
      ctx.fillText(String(Math.floor(score)).padStart(6, '0'), W / 2, H * 0.28 + 108);
      ctx.shadowBlur = 0;

      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = 'rgba(232, 246, 255, 0.7)';
      ctx.fillText(`BEST ${String(Math.floor(best)).padStart(6, '0')}`, W / 2, H * 0.28 + 158);

      ctx.font = `600 11px ${FONT}`;
      ctx.fillStyle = 'rgba(91, 107, 134, 0.95)';
      ctx.fillText(`ORBS ${runOrbs}   ·   RUNS ${runs}`, W / 2, H * 0.28 + 184);

      if (newBest) {
        ctx.font = `800 14px ${FONT}`;
        ctx.fillStyle = '#ffd166';
        ctx.shadowColor = 'rgba(255, 209, 102, 0.9)';
        ctx.shadowBlur = 14;
        ctx.fillText('★ NEW BEST ★', W / 2, H * 0.28 + 212);
        ctx.shadowBlur = 0;
      }

      const blink = 0.55 + 0.45 * Math.sin(time * 4);
      ctx.globalAlpha = blink;
      ctx.font = `700 16px ${FONT}`;
      ctx.fillStyle = '#d8fbff';
      ctx.shadowColor = 'rgba(0, 240, 255, 0.8)';
      ctx.shadowBlur = 12;
      ctx.fillText('ENTER OR TAP TO RETRY', W / 2, H * 0.8);
    } else if (state === 'paused') {
      ctx.font = `800 48px ${FONT}`;
      ctx.fillStyle = '#e8f6ff';
      ctx.shadowColor = 'rgba(0, 240, 255, 0.8)';
      ctx.shadowBlur = 24;
      ctx.fillText('PAUSED', W / 2, H * 0.42);
      ctx.shadowBlur = 0;

      ctx.font = `600 14px ${FONT}`;
      ctx.fillStyle = 'rgba(232, 246, 255, 0.7)';
      ctx.fillText('PRESS P OR TAP TO RESUME', W / 2, H * 0.42 + 50);
    }

    ctx.restore();
  }

  requestAnimationFrame(frame);
})();
