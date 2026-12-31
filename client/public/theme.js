(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  root.classList.toggle('dark', saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);

  // The opening animation plays once per visit, and never for people who asked for less motion
  var seen = null;
  try { seen = sessionStorage.getItem('intro'); sessionStorage.setItem('intro', '1'); } catch (e) {}
  if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('intro');
  function end() {
    if (!root.classList.contains('intro')) return;
    root.classList.remove('intro');
    window.dispatchEvent(new Event('intro-end'));
  }
  setTimeout(end, 2600);
  // A tap or a key skips it
  window.addEventListener('pointerdown', end, { once: true });
  window.addEventListener('keydown', end, { once: true });
})();
