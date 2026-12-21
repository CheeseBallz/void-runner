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

  function update(dt) {
    // systems get wired up here as the game grows
  }

  function render() {
    ctx.fillStyle = '#05050f';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#00f0ff';
    ctx.font = `700 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VOID RUNNER', W / 2, H / 2);
  }

  requestAnimationFrame(frame);
})();
