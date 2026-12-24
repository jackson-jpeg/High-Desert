/**
 * The inline boot script for the root layout: text scale before first paint,
 * the #app-loading boot screen, and its dismissal.
 *
 * It is a string, not a function, because it runs before React — inlined as a
 * <script> in src/app/[look]/layout.tsx. It lives in its own module so the dismissal
 * can be tested by executing exactly this string (boot-script.test.ts).
 */
export const BOOT_SCRIPT = `
  (function() {
    // Storage can throw (blocked, quota). Every access goes through these:
    // an exception here would abort this whole function before the dismissal
    // below is installed, leaving the boot screen over the app for good.
    function readStore(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function writeStore(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

    // Text scale: sync read before first paint
    var scale = readStore('hd-text-scale');
    if (scale) {
      document.documentElement.style.setProperty('--hd-text-scale', scale);
    }

    // Anyone who has asked for less motion gets no boot theatre.
    var reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Nor does a phone. Its first visit lands on the station, whose first
    // screen is one Listen live tap (docs/funnel.md); 2.8s of theatre over
    // it hid the card, and the first tap only dismissed the overlay. The
    // same breakpoint as useIsMobile.
    var narrow = window.matchMedia
      && !window.matchMedia('(min-width: 768px) and (not ((max-height: 500px) and (pointer: coarse)))').matches;

    // Once a session has loaded one page, the next ones draw no boot screen
    // and no splash at all (2026-11-30, Jackson): sessionStorage, so a new
    // tab or a new day is a new session. The BIOS lines themselves stay a
    // first-visit-ever thing (hd-booted).
    // A phone's first visit to the welcome page goes to the station from
    // here, before any of the welcome page loads (2026-12-24, the lead: a
    // link sent to a phone showed "Loading", then the welcome window with
    // "Redirecting", then the station). The welcome page's own replace
    // ([look]/page.tsx) stays for a browser that skips this.
    if (narrow && location.pathname === '/' && !readStore('hd-visited')) {
      writeStore('hd-visited', '1');
      location.replace('/live' + location.search + location.hash);
      return;
    }

    function readSession(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
    function writeSession(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
    var laterInSession = !!readSession('hd-booted-session');
    writeSession('hd-booted-session', '1');

    var isFirstVisit = !readStore('hd-booted') && !reduceMotion && !narrow && !laterInSession;
    var bootContainer = document.getElementById('boot-container');
    var quickSplash = document.getElementById('quick-splash');

    // Counted (src/lib/usage/ui-events.ts): the boot screen shown, and left
    // while it was still up. React sends boot-shown once it runs; boot-left
    // can only be sent from here, as the page goes.
    window.__hdBootShown = !!(isFirstVisit && bootContainer);
    var counted = !readStore('hd-not-counted');
    function countBootLeft() {
      if (!counted || dismissed || !window.__hdBootShown || !navigator.sendBeacon) return;
      try {
        var look = document.documentElement.getAttribute('data-look');
        var body = { event: 'boot-left', device: 'desktop' };
        if (look === 'win98' || look === 'night') body.look = look;
        navigator.sendBeacon('/api/stats/ui', new Blob([JSON.stringify(body)], { type: 'application/json' }));
      } catch (e) {}
    }
    window.addEventListener('pagehide', countBootLeft, { once: true });

    if (isFirstVisit && bootContainer) {
      bootContainer.style.display = 'flex';
      var lines = bootContainer.querySelectorAll('[data-boot]');
      var delay = 0;
      for (var i = 0; i < lines.length; i++) {
        (function(el, d) {
          setTimeout(function() { el.classList.add('visible'); }, d);
        })(lines[i], delay);
        delay += (i === lines.length - 1) ? 400 : 220;
      }
    } else if (quickSplash && !laterInSession) {
      quickSplash.style.display = 'block';
    }
    writeStore('hd-booted', '1');

    var dismissed = false;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      // Said on window, which outlives the DOM: if React then re-renders
      // the whole document (a hydration error), the #app-loading it draws
      // again is hidden by useBootScreenGuard instead of staying for good.
      window.__hdBootDismissed = true;
      var el = document.getElementById('app-loading');
      if (!el) return;
      // Stop intercepting input the moment the fade starts. It is
      // only display:none 400ms later, and until then a tap on what
      // is already visibly the page landed on this overlay and
      // was lost.
      el.style.pointerEvents = 'none';
      el.style.opacity = '0';
      setTimeout(function() { if (el) el.style.display = 'none'; }, 400);
    }

    // Any deliberate input skips the boot sequence. It is a 2.8s
    // hard floor otherwise, and nobody should have to sit through
    // it twice.
    ['pointerdown', 'keydown', 'touchstart'].forEach(function(evt) {
      window.addEventListener(evt, dismiss, { once: true, passive: true });
    });

    // Hide loading screen once React hydrates
    var observer = new MutationObserver(function() {
      if (!document.querySelector('[data-hydrated]')) return;
      observer.disconnect();
      var minDelay = isFirstVisit ? 2800 : 0;
      var remaining = Math.max(0, minDelay - performance.now());
      setTimeout(dismiss, remaining);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(dismiss, 6000);
  })();
`;
