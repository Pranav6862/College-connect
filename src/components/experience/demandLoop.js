// A single coalesced frame loop. Work stops when the pose settles or the scene
// is not visible; there is deliberately no permanent animation/setInterval.
export function createDemandLoop({ step, render, allowed }) {
  let frame = 0;
  let previous = 0;
  function tick(now) {
    frame = 0;
    if (!allowed()) return;
    const delta = previous ? Math.min((now - previous) / 1000, 0.05) : 1 / 60;
    previous = now;
    const moving = step(delta);
    if (render() === false) {
      previous = 0;
      return;
    }
    if (moving) frame = requestAnimationFrame(tick);
    else previous = 0;
  }
  return {
    invalidate() {
      if (!frame && allowed()) frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
    },
  };
}
