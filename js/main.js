// Screens: Welcome → Folder cover → Folders, and Contact (from the menu).
// Folder tabs: click, keyboard (arrows, Home, End) and links like #personal.
(function () {
  const root = document.documentElement;
  const tablist = document.querySelector('.tabs[role="tablist"]');
  if (!tablist) return;

  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scrollBehavior = () => (reduceMotion.matches ? 'auto' : 'smooth');

  function findTab(id) {
    return tabs.find((tab) => tab.getAttribute('aria-controls') === id);
  }

  /* ---------- Folder tabs ---------- */

  // Scroll the tab row sideways so the chosen tab is fully visible (phones).
  function revealTab(tab, behavior) {
    const pad = 32;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left - pad < tablist.scrollLeft) {
      tablist.scrollTo({ left: left - pad, behavior });
    } else if (right + pad > tablist.scrollLeft + tablist.clientWidth) {
      tablist.scrollTo({ left: right + pad - tablist.clientWidth, behavior });
    }
  }

  function activate(tab, { focus = false, updateHash = true, behavior = scrollBehavior() } = {}) {
    tabs.forEach((t, i) => {
      const selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    // On phones the folders sit in a stack (see css/styles.css). The open one
    // goes to the front (depth 0); its neighbours sit one and two steps back.
    const at = tabs.indexOf(tab);
    tabs
      .map((t, i) => ({ t, i }))
      .sort((a, b) => Math.abs(a.i - at) - Math.abs(b.i - at) || a.i - b.i)
      .forEach(({ t }, depth) => { t.dataset.depth = depth; });
    if (focus) tab.focus();
    revealTab(tab, behavior);
    if (updateHash) {
      history.replaceState(null, '', '#' + tab.getAttribute('aria-controls'));
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => activate(tab));
  });

  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(document.activeElement);
    if (index === -1) return;
    let next;
    switch (event.key) {
      case 'ArrowRight': next = tabs[(index + 1) % tabs.length]; break;
      case 'ArrowLeft':  next = tabs[(index - 1 + tabs.length) % tabs.length]; break;
      case 'Home':       next = tabs[0]; break;
      case 'End':        next = tabs[tabs.length - 1]; break;
      default: return;
    }
    event.preventDefault();
    activate(next, { focus: true });
  });

  // Fade the edge of the tab row when more tabs are hidden off-screen.
  function updateOverflow() {
    const max = tablist.scrollWidth - tablist.clientWidth;
    let state = 'none';
    if (max > 2) {
      const atStart = tablist.scrollLeft <= 2;
      const atEnd = tablist.scrollLeft >= max - 2;
      state = atStart ? 'right' : atEnd ? 'left' : 'both';
    }
    tablist.dataset.overflow = state;
  }
  tablist.addEventListener('scroll', updateOverflow, { passive: true });
  window.addEventListener('resize', updateOverflow);

  /* ---------- Screens ---------- */

  // Work out which screen an address like #cover or #personal belongs to.
  function screenFor(id) {
    if (!id || id === 'welcome') return 'welcome';
    if (id === 'cover') return 'cover';
    if (id === 'contact') return 'contact';
    return 'folders';
  }

  // Folder cover. With a mouse, pointing at the folder brings the materials
  // out (CSS :hover). One click or one tap opens it.
  const coverFolder = document.querySelector('.cover-folder');
  // Open the materials only when a mouse actually moves over the folder
  coverFolder.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') coverFolder.classList.add('is-hover');
  });
  coverFolder.addEventListener('pointerleave', () => coverFolder.classList.remove('is-hover'));

  // Site menu (Home / Selected works / Contact). The black pill slides to
  // the item you click, and the page changes once it has arrived.
  const nav = document.querySelector('.site-nav');
  const navPill = nav.querySelector('.site-nav__pill');
  const navWorks = nav.querySelector('a[href="#work"]');
  const navContact = nav.querySelector('a[href="#contact"]');
  const NAV_SLIDE_MS = 420; // keep in step with the transition in css/styles.css
  const hasNav = () => root.dataset.screen === 'folders' || root.dataset.screen === 'contact';
  let navTimer = null;

  function placePill(item, { instant = false } = {}) {
    if (instant) nav.classList.add('is-instant');
    navPill.style.setProperty('--x', item.offsetLeft + 'px');
    navPill.style.setProperty('--y', item.offsetTop + 'px');
    navPill.style.setProperty('--w', item.offsetWidth + 'px');
    navPill.style.setProperty('--h', item.offsetHeight + 'px');
    nav.classList.add('has-pill');
    if (instant) {
      void navPill.offsetWidth; // apply the jump before turning the slide back on
      nav.classList.remove('is-instant');
    }
  }

  function setCurrent(item) {
    nav.querySelectorAll('a.site-nav__item').forEach((a) => a.removeAttribute('aria-current'));
    item.setAttribute('aria-current', 'page');
  }

  // Each page opens with its own item picked ("Selected works" or "Contact").
  function resetNav(item) {
    clearTimeout(navTimer);
    setCurrent(item);
    placePill(item, { instant: true });
  }

  nav.addEventListener('click', (event) => {
    const link = event.target.closest('a.site-nav__item');
    if (!link) return;
    event.preventDefault(); // we change the page ourselves, after the slide
    clearTimeout(navTimer);
    const id = link.getAttribute('href').slice(1);
    if (reduceMotion.matches) {
      go(id);
    } else if (link.getAttribute('aria-current') === 'page') {
      // Already on this page: a little press instead of a slide
      navPill.animate([{ scale: '1' }, { scale: '0.92' }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
      go(id);
    } else {
      setCurrent(link);
      placePill(link);
      navTimer = setTimeout(() => go(id), NAV_SLIDE_MS);
    }
  });

  window.addEventListener('resize', () => {
    if (hasNav()) placePill(nav.querySelector('[aria-current="page"]'), { instant: true });
  });

  // Show a screen. `moveFocus` is for clicks and Back/Forward, so keyboard
  // and screen reader users land on the new screen instead of the old one.
  function show(id, { moveFocus = false } = {}) {
    clearTimeout(navTimer); // e.g. Back pressed while the menu pill is sliding
    const screen = screenFor(id);
    root.dataset.screen = screen;
    if (screen === 'folders' || screen === 'contact') {
      // Remember this visit has opened the folders: Home then shows the shortcut bar
      root.classList.add('has-opened-folders');
      try { sessionStorage.setItem('openedFolders', '1'); } catch (e) {}
    }
    coverFolder.classList.remove('is-open', 'is-hover'); // the folder starts shut each visit

    // Where keyboard focus goes on this screen
    let target;
    if (screen === 'folders') {
      target = findTab(id) || tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
      activate(target, { updateHash: false, behavior: 'auto' });
      updateOverflow();
      resetNav(navWorks);
    } else if (screen === 'contact') {
      target = document.getElementById('contact-title');
      resetNav(navContact);
    } else if (screen === 'cover') {
      target = document.getElementById('cover'); // not the folder itself, so no focus ring shows on arrival
    } else {
      target = document.getElementById('welcome-title');
    }

    // Every screen starts at the top (the folders sit at the top of theirs).
    window.scrollTo(0, 0);
    if (moveFocus) target.focus({ preventScroll: true });
  }

  // Links inside the page (#cover, #academic…) switch screens and add a
  // history step, so the browser's Back button returns to the last screen.
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented) return; // e.g. the first tap on the folder cover
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const id = decodeURIComponent(link.getAttribute('href').slice(1));
    if (!['welcome', 'cover', 'work', 'contact'].includes(id) && !findTab(id)) return;
    event.preventDefault();
    go(id);
  });

  // Go to a screen and add a history step.
  function go(id) {
    if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    show(id, { moveFocus: true });
  }

  // Back / Forward, or typing an address with #… in it.
  window.addEventListener('popstate', () => {
    show(decodeURIComponent(location.hash.slice(1)), { moveFocus: true });
  });

  /* ---------- Project image strips ---------- */

  // The strip loops: scroll it either way and it never ends. Copies of the
  // pictures sit before and after the real ones; when scrolling stops (or gets
  // close to the last copy) the strip jumps by whole sets, which looks exactly
  // the same, so the join never shows. It only moves when it's scrolled.
  const SETS = 3; // copies on each side

  function loopGallery(win, first, afterLast, onJump) {
    let placed = false;
    let idle;
    let setTo = null; // the last scroll position set here, to tell it apart from the visitor's
    let scrolled = false;

    // where the real set starts (in scroll px) and how tall it is
    function span() {
      const top = win.getBoundingClientRect().top;
      const a = first.getBoundingClientRect().top;
      return { start: win.scrollTop + a - top, size: afterLast.getBoundingClientRect().top - a };
    }
    function recentre(nearEndOnly) {
      const { start, size } = span();
      if (size <= 0) return; // hidden (another folder is open)
      let p = win.scrollTop;
      if (!placed) {
        // start with picture 01 in the middle of the window
        p = start - (win.clientHeight - first.offsetHeight) / 2;
        placed = true;
      } else if (nearEndOnly && Math.abs(p - start) < (SETS - 1) * size) {
        return;
      }
      while (p < start - size / 2) p += size;
      while (p >= start + size / 2) p -= size;
      if (Math.abs(p - win.scrollTop) > 0.5) {
        win.scrollTop = p;
        setTo = win.scrollTop;
        onJump();
      }
    }

    win.addEventListener('scroll', () => {
      if (setTo === null || Math.abs(win.scrollTop - setTo) > 1) scrolled = true;
      // mid-scroll, only jump when close to the last copy, so a long flick keeps its speed
      recentre(true);
      clearTimeout(idle);
      idle = setTimeout(() => recentre(false), 150);
    }, { passive: true });

    // place it once it's on screen (the folder may be closed when the page loads)
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !placed) { recentre(false); onJump(); }
    }).observe(win);

    // a photo that loads changes its picture's height: until the visitor
    // scrolls, put picture 01 back in the middle
    return function settle() {
      if (scrolled) return;
      placed = false;
      recentre(false);
      onJump();
    };
  }

  // Bigger in the middle, still edge to edge: the picture at the centre of the
  // window is shown largest and the others get smaller towards the top and
  // bottom. Working out from the middle picture, each one is moved up or down
  // so it still touches its neighbours. Descriptions move with their picture
  // and are darkest in the middle. It's all done with transforms, so the
  // strip's real layout (and with it the loop) never changes.
  // On phones the description of the middle picture also shows under the strip.
  const SIZE = [[0, 1.08], [0.35, 0.92], [1, 0.8]]; // by distance from the middle
  const TEXT = [[0, 1], [0.3, 1], [1, 0.25]];
  const along = (points, p) => {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      if (p <= x1) return y0 + ((y1 - y0) * (p - x0)) / (x1 - x0);
    }
    return points[points.length - 1][1];
  };

  function stackGallery(win, now) {
    const items = Array.from(win.querySelectorAll('.gallery__item'));
    let queued = false;
    let current = null;

    function update() {
      queued = false;
      const height = win.clientHeight;
      if (!height) return;
      const mid = height / 2;
      const reach = height * 0.75;
      const flat = reduceMotion.matches;
      const winTop = win.getBoundingClientRect().top;
      const boxes = items.map((item) => item.getBoundingClientRect()); // exact, unshifted sizes
      const top = boxes.map((b) => b.top - winTop);
      const h = boxes.map((b) => b.height);
      const size = items.map((_, i) =>
        flat ? 1 : along(SIZE, Math.min(1, Math.abs(top[i] + h[i] / 2 - mid) / reach)));

      // the picture in the middle, then the rest stacked outwards from it
      let k = items.findIndex((_, i) => top[i] <= mid && top[i] + h[i] > mid);
      if (k < 0) k = 0;
      const y = [];
      y[k] = mid - (mid - top[k]) * size[k];
      const SEAM = 0.5; // overlap neighbours by half a pixel so no hairline shows between them
      for (let i = k + 1; i < items.length; i++) y[i] = y[i - 1] + h[i - 1] * size[i - 1] - SEAM;
      for (let i = k - 1; i >= 0; i--) y[i] = y[i + 1] - h[i] * size[i] + SEAM;

      items.forEach((item, i) => {
        const off = Math.abs(y[i] + (h[i] * size[i]) / 2 - mid) / reach;
        item.style.setProperty('--ty', (y[i] - top[i]).toFixed(2) + 'px');
        item.style.setProperty('--s', size[i].toFixed(4));
        item.style.setProperty('--o', (flat ? 1 : along(TEXT, Math.min(1, off))).toFixed(2));
      });

      if (items[k] !== current) {
        current = items[k];
        now.innerHTML = current.querySelector('.gallery__caption').innerHTML;
      }
    }

    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    win.addEventListener('scroll', queue, { passive: true });
    new ResizeObserver(queue).observe(win);
    new ResizeObserver(queue).observe(win.querySelector('.gallery__strip')); // pictures loading
    return update;
  }

  document.querySelectorAll('.gallery__window').forEach((win) => {
    const gallery = win.closest('.gallery');
    const strip = win.querySelector('.gallery__strip');
    const originals = Array.from(strip.children);
    if (!originals.length) return;

    // Placeholder shades go with each picture (copies get the same one), so
    // jumping back by a set never changes them. Light and dark alternate; with
    // an odd number the last picture gets a third shade, so it never matches
    // picture 01 that follows it.
    originals.forEach((item, i) => {
      const last = i === originals.length - 1;
      item.dataset.tone = originals.length > 1 && originals.length % 2 && last ? 'deep' : (i % 2 ? 'dark' : 'light');
    });

    const copySet = () => originals.map((item) => {
      const copy = item.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      return copy;
    });
    for (let i = 0; i < SETS; i++) {
      strip.prepend(...copySet());
      strip.append(...copySet());
    }

    // phones: the middle picture's description, under the strip
    const now = document.createElement('p');
    now.className = 'gallery__now';
    now.setAttribute('aria-hidden', 'true'); // screen readers get every description from the list itself
    win.after(now);

    gallery.classList.add('gallery--loop');
    if (gallery.querySelector('.gallery__title')) gallery.classList.add('gallery--titled');
    const restack = stackGallery(win, now);
    const settle = loopGallery(win, originals[0], originals[originals.length - 1].nextElementSibling, restack);

    // Each photo shows whole: once it loads, its frame takes the photo's own
    // shape (the shared --ratio is only the size of an empty placeholder).
    strip.querySelectorAll('.gallery__frame img').forEach((img) => {
      const fit = () => {
        if (!img.naturalWidth) return;
        img.closest('.gallery__item').style.setProperty('--ratio', img.naturalWidth + ' / ' + img.naturalHeight);
        settle();
      };
      if (img.complete) fit();
      else img.addEventListener('load', fit, { once: true });
    });
  });

  // Looping for the board. Positions come from the layout (offsetTop), so the
  // folder's opening animation can't throw them off. It starts with picture 01
  // at the top and, like the strips, only moves when it's scrolled.
  function loopBoard(win, first, afterLast) {
    let placed = false;
    let touched = false;
    let idle;
    function recentre(nearEndOnly) {
      const start = first.offsetTop;
      const size = afterLast.offsetTop - start;
      if (size <= 0 || !win.clientHeight) return; // hidden (another folder is open)
      let p = win.scrollTop;
      if (!placed) {
        p = start - 20; // picture 01 at the top, just below the fade
        placed = true;
      } else if (nearEndOnly && Math.abs(p - start) < (SETS - 1) * size) {
        return;
      }
      while (p < start - size / 2) p += size;
      while (p >= start + size / 2) p -= size;
      if (Math.abs(p - win.scrollTop) > 0.5) win.scrollTop = p;
    }
    win.addEventListener('scroll', () => {
      recentre(true);
      clearTimeout(idle);
      idle = setTimeout(() => recentre(false), 150);
    }, { passive: true });
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((type) =>
      win.addEventListener(type, () => { touched = true; }, { passive: true }));
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !placed) recentre(false); }).observe(win);
    // the frames change size with the window: until it's been scrolled, start again at 01
    new ResizeObserver(() => { if (!touched) { placed = false; recentre(false); } }).observe(win);
  }

  // The two-column board loops the same way. Its columns only repeat
  // after an even number of pictures, so with an odd number the set is the
  // pictures twice over. Copies keep their picture's shade.
  document.querySelectorAll('.pins__window').forEach((win) => {
    const grid = win.querySelector('.pins__grid');
    const originals = Array.from(grid.children);
    if (!originals.length) return;
    const TONES = ['light', 'dark', 'deep'];
    originals.forEach((item, i) => { item.dataset.tone = TONES[i % 3]; });

    const copy = (item) => {
      const c = item.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      c.inert = true;
      return c;
    };
    if (originals.length % 2) grid.append(...originals.map(copy));
    const set = Array.from(grid.children);
    for (let i = 0; i < SETS; i++) {
      grid.prepend(...set.map(copy));
      grid.append(...set.map(copy));
    }
    win.closest('.pins').classList.add('pins--loop');
    loopBoard(win, set[0], set[set.length - 1].nextElementSibling);
  });

  // "Back to top" under the folder: scroll up, then put keyboard focus on the open tab
  const toTop = document.querySelector('.to-top');
  if (toTop) {
    toTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      const open = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
      open.focus({ preventScroll: true });
    });
  }

  // Start on the screen named in the address (the <head> script already
  // picked it, so nothing flashes).
  show(decodeURIComponent(location.hash.slice(1)));
  if (document.fonts) {
    document.fonts.ready.then(() => {
      updateOverflow();
      if (hasNav()) placePill(nav.querySelector('[aria-current="page"]'), { instant: true });
    });
  }
})();
