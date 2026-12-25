import { animate, inView, scroll, stagger, type AnimationPlaybackControls } from 'motion';

const root = document.documentElement;
const ease = [0.2, 0.7, 0.2, 1] as const;
// Written as transform, not y, so the browser can run it while the page is still busy loading.
const rise = ['translateY(130%)', 'translateY(0%)'];
const all = <T extends HTMLElement>(selector: string, from: ParentNode = document) => [...from.querySelectorAll<T>(selector)];
const isOn = () => root.classList.contains('motion');

// What to undo or finish when motion is switched off.
let stops: (() => void)[] = [];

function finishable<T extends AnimationPlaybackControls>(animation: T) {
  stops.push(() => animation.complete());
  return animation;
}

// Holds an animation at its first frame until the trigger scrolls into view.
// The large top margin counts what was skipped past, for example with the End key.
const margin = '100000px 0px -8% 0px';
let views: (() => void)[] = [];
function onView(trigger: Element, ...[targets, keyframes, options]: Parameters<typeof animate>) {
  const animation = finishable(animate(targets, keyframes, { ease, ...options, autoplay: false }));
  views.push(() => stops.push(inView(trigger, () => animation.play(), { margin })));
  return animation;
}

// Runs an endless animation only while it is on screen.
function loop(trigger: Element, animation: AnimationPlaybackControls | Animation) {
  animation.pause();
  const off = inView(trigger, () => {
    animation.play();
    return () => animation.pause();
  });
  return (gently = false) => {
    off();
    if (gently && 'stop' in animation) animation.stop();
    else animation.cancel();
  };
}

// Each letter keeps its normal width, so the headline never wraps differently.
function splitLetters(title: HTMLElement) {
  const size = parseFloat(getComputedStyle(title).fontSize);
  const range = document.createRange();
  const label = title.innerText.replace(/\s+/g, ' ');
  const line = document.createElement('span');
  line.ariaHidden = 'true';
  for (const node of title.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) {
      line.append(node.cloneNode());
      continue;
    }
    let at = 0;
    for (const part of node.textContent!.split(/(\s+)/)) {
      if (!part.trim()) line.append(part);
      else {
        const word = document.createElement('span');
        word.className = 'word';
        for (let i = 0; i < part.length; i++) {
          range.setStart(node, at + i);
          range.setEnd(node, at + i + 1);
          const letter = document.createElement('span');
          letter.className = 'letter';
          letter.textContent = part[i];
          letter.style.width = `${range.getBoundingClientRect().width / size}em`;
          word.append(letter);
        }
        line.append(word);
      }
      at += part.length;
    }
  }
  title.ariaLabel = label;
  title.replaceChildren(line);
}

function splitWords(paragraph: HTMLElement) {
  const words = paragraph.textContent!.trim().split(/\s+/).map((text) => {
    const word = document.createElement('span');
    word.textContent = text;
    return word;
  });
  paragraph.replaceChildren(...words.flatMap((word, i) => (i ? [' ', word] : [word])));
  return words;
}

const title = document.querySelector<HTMLElement>('h1')!;
const canSplit = !title.querySelector('a');
const stage = document.querySelector<HTMLElement>('.stage');
let drops: AnimationPlaybackControls[] = [];

function openingScreen() {
  const screen = document.querySelector<HTMLElement>('.opening-screen')!;
  finishable(animate(all('span', screen), { transform: rise, '--weight': [100, 500] }, { ease, duration: 0.7, delay: stagger(0.09) }));
  finishable(animate(screen, { transform: ['translateY(0%)', 'translateY(-101%)'] }, { ease: [0.75, 0, 0.2, 1], duration: 0.7, delay: 0.95 })).then(() =>
    root.classList.remove('opening'),
  );
}

function entrances() {
  const wait = root.classList.contains('opening') ? 1.15 : 0;
  if (wait) openingScreen();

  if (canSplit) {
    splitLetters(title);
    const letters = all('.letter', title);
    finishable(
      animate(letters, { transform: rise, '--weight': [100, 500] }, { ease, duration: 0.85, delay: stagger(0.032, { startDelay: wait }) }),
    );
  } else finishable(animate(title, { opacity: [0, 1], y: [24, 0] }, { ease, duration: 0.9, delay: wait }));
  const ledes = all('.lede');
  if (ledes.length) finishable(animate(ledes, { opacity: [0, 1], y: [24, 0] }, { ease, duration: 0.9, delay: wait + 0.45 }));

  const wipe = { clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'] };
  const wiping = { duration: 1.1, ease: [0.7, 0, 0.15, 1] as const };
  const cameFrom = (window as any).navigation?.activation?.from?.url ?? '';
  for (const row of all('article')) {
    // The page transition is already moving the picture of the project just visited.
    if (!cameFrom.endsWith(`/work/${row.id}/`)) onView(row, row.querySelector('.frame')!, wipe, { ...wiping, delay: 0.1 });
    onView(row, all('.text > *', row), { opacity: [0, 1], y: [18, 0] }, { duration: 0.75, delay: stagger(0.1, { startDelay: 0.25 }) });
  }
  for (const picture of all('.tile img, .portrait-frame, [data-part] > div > :is(img, .flow), .two img')) {
    onView(picture, picture, wipe, { ...wiping, delay: 0.1 });
  }

  for (const paragraph of all('.big')) {
    onView(paragraph, splitWords(paragraph), { opacity: [0.28, 1] }, { duration: 0.5, delay: stagger(0.06, { startDelay: 0.15 }) });
  }
  for (const list of all('.also')) {
    onView(list, all('li', list), { opacity: [0, 1], y: [24, 0] }, { duration: 0.7, delay: stagger(0.12) });
  }
  for (const strip of all('.strip')) {
    // Firefox snaps to the pages where they are mid-slide, which scrolls the strip.
    strip.style.scrollSnapType = 'none';
    onView(strip, all('img', strip), { opacity: [0, 1], x: [90, 0] }, { duration: 0.9, delay: stagger(0.09) }).then(
      () => (strip.style.scrollSnapType = ''),
    );
  }
  all('dd').forEach(countUp);
  all('.phone').forEach(showSlider);
  if (stage) drops = dropCharacters(stage, wait + 0.25);

  // Nothing scrolls into view behind the opening screen.
  const ready = setTimeout(() => views.forEach((watch) => watch()), wait * 1000);
  stops.push(() => clearTimeout(ready));
}

function countUp(fact: HTMLElement) {
  const [, before, value] = fact.textContent!.match(/^(.*CGPA )(\d\.\d\d)$/) ?? [];
  if (!value) return;
  const number = document.createElement('span');
  number.textContent = value;
  fact.replaceChildren(before, number);
  stops.push(
    inView(fact, () => {
      const count = animate(0, Number(value), { duration: 1.1, ease: 'easeOut', onUpdate: (n) => (number.textContent = n.toFixed(2)) });
      stops.push(() => {
        count.stop();
        number.textContent = value;
      });
    }),
  );
}

// Moves the BuyBye slider once, until the visitor takes over.
function showSlider(phone: HTMLElement) {
  const slider = phone.querySelector('input')!;
  const set = (value: number) => {
    slider.value = String(value);
    slider.dispatchEvent(new Event('input'));
  };
  let used = false;
  let demo: AnimationPlaybackControls | undefined;
  for (const type of ['pointerdown', 'keydown', 'focus']) {
    slider.addEventListener(type, () => {
      used = true;
      demo?.stop();
    });
  }
  const off = inView(
    phone,
    () => {
      if (used) return;
      demo = animate(0, 1, {
        delay: 0.5,
        duration: 2.2,
        ease: 'linear',
        onUpdate: (k) => set(50 + 38 * Math.sin(k * Math.PI * 2) * (1 - k * 0.3)),
      });
    },
    { amount: 0.6 },
  );
  stops.push(off, () => {
    if (!demo || used) return;
    demo.stop();
    set(50);
  });
}

// Moves the picture inside each button. Stage.astro moves the button itself.
function dropCharacters(stage: HTMLElement, delay: number) {
  const pictures = all('.glyph img', stage);
  // Hides the characters above the stage while they fall.
  stage.style.overflow = 'clip';
  const drops = pictures.map((picture, i) => {
    const drop = finishable(
      animate(
        picture,
        { y: [-560, 0, -46, 0], rotate: [-40, 0, 6, 0] },
        { duration: 1.1, delay: delay + i * 0.085, times: [0, 0.6, 0.78, 1], ease: ['easeIn', 'easeOut', 'easeIn'] },
      ),
    );
    picture.parentElement!.addEventListener('pointerdown', () => drop.complete(), { once: true });
    return drop;
  });
  Promise.all(drops.map((drop) => drop.finished)).then(() => (stage.style.overflow = ''));
  return drops;
}

// Endless and scroll-linked movement, started again each time motion is switched on.
function loops() {
  const progress = document.querySelector('#progress')!;
  stops.push(scroll(animate(progress, { scaleX: [0, 1] }, { ease: 'linear' })));

  for (const frame of all('[data-slow]')) {
    const picture = frame.querySelector('img')!;
    const drift = animate(picture, { scale: [1.12, 1.12], y: ['-4%', '4%'] }, { ease: 'linear' });
    const off = scroll(drift, { target: frame, offset: ['start end', 'end start'] });
    stops.push(() => {
      off();
      drift.cancel();
      picture.style.transform = '';
    });
  }

  for (const arrow of all('.down svg')) {
    stops.push(loop(arrow.parentElement!, animate(arrow, { y: [0, 7, 0] }, { duration: 1.8, ease: 'easeInOut', repeat: Infinity })));
  }
  all('.skills').forEach(slideSkills);
  if (stage) all('.glyph', stage).forEach(float);
}

function slideSkills(skills: HTMLElement) {
  const list = skills.querySelector('ul')!;
  // The list holds four copies, so a quarter of it is one full turn.
  // The browser's own animation, because Motion 15 plays at the wrong rate after its speed is changed.
  const line = list.animate(
    { transform: ['translateX(0)', 'translateX(-25%)'] },
    { duration: (list.scrollWidth / 4 / 54) * 1000, iterations: Infinity },
  );
  const events = new AbortController();
  const { signal } = events;
  let lastY = scrollY;
  let settle: AnimationPlaybackControls | undefined;
  stops.push(() => events.abort(), () => settle?.stop(), loop(skills, line));

  addEventListener('scroll', () => {
    const fast = 1 + Math.min(8, Math.abs(scrollY - lastY) * 0.1);
    lastY = scrollY;
    if (line.playState !== 'running' || fast < line.playbackRate) return;
    settle?.stop();
    // Changing the rate of a line that is about to start would hold it back.
    settle = animate(fast, 1, { duration: 0.9, ease: 'easeOut', onUpdate: (speed) => line.pending || (line.playbackRate = speed) });
  }, { passive: true, signal });
  skills.addEventListener('mouseenter', () => line.pause(), { signal });
  skills.addEventListener('mouseleave', () => line.play(), { signal });
}

function float(glyph: HTMLElement, i: number) {
  const picture = glyph.querySelector('img')!;
  const events = new AbortController();
  const { signal } = events;
  let end: ((gently?: boolean) => void) | undefined;
  // Not at its starting place, if motion was switched off and on again.
  let moved = /[1-9]/.test(glyph.style.translate);

  const begin = () => {
    end = loop(glyph, animate(picture, { y: [0, -10, 0] }, { duration: 4.5 + i * 0.35, ease: 'easeInOut', repeat: Infinity }));
  };
  // A character that was moved may be at the edge, where floating would lift it out of the stage.
  const rest = () => {
    moved = true;
    if (!end) return;
    end(true);
    end = undefined;
    animate(picture, { y: 0 }, { duration: 0.2 });
  };
  glyph.addEventListener('pointerdown', rest, { signal });
  glyph.addEventListener('keydown', (e) => e.key.startsWith('Arrow') && rest(), { signal });
  document.querySelector('#reset')!.addEventListener('click', () => {
    if (moved) begin();
    moved = false;
  }, { signal });
  stops.push(() => events.abort(), () => end?.());
  Promise.resolve(drops[i]?.finished).then(() => !moved && !signal.aborted && begin());
}

function riseMenu() {
  finishable(animate(all('#menu li'), { opacity: [0, 1], y: ['60%', '0%'] }, { ease, duration: 0.7, delay: stagger(0.07, { startDelay: 0.05 }) }));
}

let running = false;
function start() {
  running = true;
  // The page is only waiting on its first load, so switching motion on never hides text again.
  if (root.classList.contains('waiting')) entrances();
  loops();
  // Two frames later every animation has painted its first frame.
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('waiting')));
}
function stop() {
  running = false;
  stops.forEach((end) => end());
  stops = [];
  root.classList.remove('waiting', 'opening');
}

let menuWasOpen = false;
function update() {
  if (isOn() !== running) (isOn() ? start : stop)();
  const menuOpen = root.classList.contains('menu-open');
  if (menuOpen && !menuWasOpen && running) riseMenu();
  menuWasOpen = menuOpen;
}

// Asks for layout first, so the fonts are already on their way. Letters are measured in the real font.
title.getBoundingClientRect();
document.fonts.ready.then(() => {
  update();
  new MutationObserver(update).observe(root, { attributeFilter: ['class'] });
  // Paper cannot scroll, so everything shows.
  addEventListener('beforeprint', () => running && stop());
  addEventListener('afterprint', update);
});

// Headline letters near the mouse get bolder.
addEventListener('pointermove', (e) => {
  if (location.pathname !== '/' || e.pointerType !== 'mouse' || !isOn()) return;
  if (!all('.letter', title).length) splitLetters(title);
  const letters = all('.letter', title);
  const boxes = letters.map((letter) => letter.getBoundingClientRect());
  letters.forEach((letter, i) => {
    const { x, y, width, height } = boxes[i];
    const distance = Math.hypot(e.clientX - x - width / 2, e.clientY - y - height / 2);
    letter.style.setProperty('--weight', String(Math.round(500 + 430 * Math.max(0, 1 - distance / 210))));
  });
});

// These pull slightly toward the mouse.
for (const el of all('[data-pull]')) {
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !isOn()) return;
    const { x, y, width, height } = el.getBoundingClientRect();
    el.style.translate = `${(e.clientX - x - width / 2) * 0.22}px ${(e.clientY - y - height / 2) * 0.3}px`;
  });
  el.addEventListener('pointerleave', () => (el.style.translate = ''));
}
