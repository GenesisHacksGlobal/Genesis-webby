/*
 * Runs before first paint (blocking, in <head>). Kept as a file, not inline, for the Content-Security-Policy.
 * 1. Applies the saved reduced-motion choice at once.
 * 2. Adds the class "intro" to <html> when the home page intro will play: only on "/", only on the first
 *    page view of a session, never with reduced motion, data saver or a slow connection. Preloader.css then covers the page from the first
 *    paint and Preloader.tsx takes over. The first view of any page uses up the session's one intro.
 */
(function () {
  var html = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('gh-motion'); } catch (e) {}
  if (saved === 'reduced') html.dataset.motion = 'reduced';
  try {
    var first = !sessionStorage.getItem('gh-intro');
    sessionStorage.setItem('gh-intro', '1');
    var reduced = saved === 'reduced' || (saved !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var net = navigator.connection || {};
    var slow = net.saveData || (net.effectiveType && net.effectiveType !== '4g');
    if (first && !reduced && !slow && location.pathname === '/') html.classList.add('intro');
  } catch (e) {}
})();
