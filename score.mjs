// All inputs are expression strengths or dimensionless geometric ratios.
export function features(result) {
  const points = result.faceLandmarks[0];
  const b = Object.fromEntries(
    result.faceBlendshapes[0].categories.map((c) => [c.categoryName, c.score]),
  );
  const [l, r, n] = [points[33], points[263], points[1]];
  const width = Math.max(0.001, Math.hypot(r.y - l.y, r.x - l.x));
  return {
    left: b.eyeBlinkLeft,
    right: b.eyeBlinkRight,
    jaw: b.jawOpen,
    smile: (b.mouthSmileLeft + b.mouthSmileRight) / 2,
    brow: b.browInnerUp,
    pucker: b.mouthPucker,
    roll: (r.y - l.y) / width,
    turn: Math.max(-1, Math.min(1, (2 * n.x - r.x - l.x) / width)),
  };
}

export function pose(f) {
  return (
    0.36 * f.smile -
    0.48 * Math.max(f.left, f.right) -
    0.22 * f.jaw -
    0.18 * Math.abs(f.roll) -
    0.16 * Math.abs(f.turn)
  );
}

export function candid(f, base) {
  const diff = (key) => Math.abs(f[key] - base[key]);
  return (
    0.28 * (diff("left") + diff("right")) +
    0.42 * diff("jaw") +
    0.12 * diff("brow") +
    0.17 * diff("pucker") +
    0.16 * diff("smile") +
    0.18 * diff("roll") +
    0.12 * diff("turn") +
    0.15 * Math.abs(f.left - f.right)
  );
}

// Keep one posed and one expressive candidate per half-second, not the video.
export function shortlist(buckets, f, time, snapshot) {
  const slot = (buckets[Math.floor(time / 500)] ??= {});
  const neutral = Object.fromEntries(Object.keys(f).map((k) => [k, 0]));
  const a = pose(f),
    b = candid(f, neutral);
  if (a <= slot.best?.a && b <= slot.fun?.b) return;
  const frame = { f, time, a, b, image: snapshot() };
  if (!slot.best || a > slot.best.a) slot.best = frame;
  if (!slot.fun || b > slot.fun.b) slot.fun = frame;
}
export function select(buckets) {
  const frames = buckets.filter(Boolean).flatMap((s) => [s.best, s.fun]);
  if (!frames.length) return null;
  const best = frames.reduce((a, b) => (a.a > b.a ? a : b));
  const others = frames.filter((x) => Math.abs(x.time - best.time) >= 550);
  if (!others.length) return null;
  const value = (x) => candid(x.f, best.f) + 0.18 * x.b;
  const fun = others.reduce((a, b) => (value(a) > value(b) ? a : b));
  return [best, fun];
}
