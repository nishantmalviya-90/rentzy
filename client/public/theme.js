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

  var leaving = false;
  function leave() {
    if (leaving) return;
    leaving = true;
    // First the page gets its scrollbar, hidden under the screen. Two frames later the screen slides up.
    root.classList.add('intro-open');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        root.classList.add('intro-out');
        window.dispatchEvent(new Event('intro-end'));
        setTimeout(function () { root.classList.remove('intro', 'intro-open', 'intro-out'); }, 850);
      });
    });
  }
  // It leaves when the logo is complete and the page behind it is ready, whichever is later
  var waiting = 2;
  function ready() { if (--waiting === 0) leave(); }
  setTimeout(ready, 1750);
  window.addEventListener('app-ready', ready, { once: true });
  setTimeout(leave, 5000); // never longer than this
  // A tap or a key skips it
  window.addEventListener('pointerdown', leave, { once: true });
  window.addEventListener('keydown', leave, { once: true });
})();
