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

  canvas.width = W;
  canvas.height = H;

  // Boot screen — replaced by the game loop in the next commit.
  ctx.fillStyle = '#05050f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#00f0ff';
  ctx.font = `700 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VOID RUNNER', W / 2, H / 2);
})();
