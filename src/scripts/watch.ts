const root = document.documentElement;
export const motionOn = () => root.classList.contains('motion');

// Calls update now and whenever motion is switched or the element comes on or goes off screen.
export function watch(element: HTMLElement, update: (motion: boolean, visible: boolean) => void) {
  let onScreen = false;
  const run = () => update(motionOn(), onScreen && !document.hidden);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    run();
  }).observe(element);
  new MutationObserver(run).observe(root, { attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', run);
  run();
  return run;
}

// The line under the picture is also the clock: when it is full, the next picture shows.
export function slideshow(box: HTMLElement, next: () => void, changed: (on: boolean, motion: boolean) => void) {
  const line = box.querySelector('.track i')!.animate({ transform: ['scaleX(0)', 'scaleX(1)'] }, 6000);
  line.onfinish = next;
  let playing = true;
  const update = watch(box, (motion, visible) => {
    const on = playing && motion;
    // Video.astro stops the videos inside.
    box.toggleAttribute('data-held', !on);
    changed(on, motion);
    if (!motion) line.cancel();
    else if (on && visible && !box.hasAttribute('data-wait')) line.play();
    else line.pause();
  });
  return {
    update,
    toggle() {
      if (!motionOn()) return;
      playing = !playing;
      update();
    },
    restart() {
      line.currentTime = 0;
      update();
    },
  };
}
