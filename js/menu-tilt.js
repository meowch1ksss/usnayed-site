(() => {
  'use strict';

  const grid = document.getElementById('menuGrid');
  if (!grid) return;

  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!canHover.matches || reduceMotion.matches) return;

  const MAX_X = 9;
  const MAX_Y = 11;

  function bindCard(card) {
    if (!card || card.dataset.tiltBound === '1') return;
    card.dataset.tiltBound = '1';
    card.classList.add('product-card--tilt');

    if (!card.querySelector('.product-card__glare')) {
      const glare = document.createElement('span');
      glare.className = 'product-card__glare';
      glare.setAttribute('aria-hidden', 'true');
      card.appendChild(glare);
    }

    let frame = null;
    let pointer = null;

    const apply = () => {
      frame = null;
      if (!pointer) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (pointer.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (pointer.clientY - rect.top) / rect.height));
      const nx = px - 0.5;
      const ny = py - 0.5;

      card.style.setProperty('--pc-rx', `${(-ny * MAX_X).toFixed(2)}deg`);
      card.style.setProperty('--pc-ry', `${(nx * MAX_Y).toFixed(2)}deg`);
      card.style.setProperty('--pc-gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--pc-gy', `${(py * 100).toFixed(1)}%`);
    };

    card.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      card.classList.add('is-tilting');
      pointer = event;
      if (!frame) frame = requestAnimationFrame(apply);
    });

    card.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch') return;
      pointer = event;
      if (!frame) frame = requestAnimationFrame(apply);
    }, { passive: true });

    const reset = () => {
      pointer = null;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      card.classList.remove('is-tilting');
      card.style.setProperty('--pc-rx', '0deg');
      card.style.setProperty('--pc-ry', '0deg');
    };

    card.addEventListener('pointerleave', reset);
    card.addEventListener('pointercancel', reset);
  }

  function bindAll() {
    if (!canHover.matches || reduceMotion.matches) return;
    grid.querySelectorAll('.product-card').forEach(bindCard);
  }

  bindAll();

  if ('MutationObserver' in window) {
    new MutationObserver(bindAll).observe(grid, { childList: true });
  }

  const onChange = () => bindAll();
  canHover.addEventListener?.('change', onChange);
  reduceMotion.addEventListener?.('change', onChange);
})();
