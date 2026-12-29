import test from "node:test";
import assert from "node:assert/strict";
import { pose, candid, shortlist, select } from "../score.mjs";
const smile = {
  left: 0,
  right: 0,
  jaw: 0.06,
  smile: 0.8,
  brow: 0,
  pucker: 0,
  roll: 0,
  turn: 0,
};
const blink = { ...smile, left: 1, right: 1, smile: 0.05, jaw: 0.76 };
test("smile ranks ahead of a blink for the posed photo", () => {
  assert.ok(pose(smile) > pose(blink));
  assert.ok(candid(blink, smile) > candid(smile, smile));
});
test("two distinct moments, at least 550 ms apart", () => {
  const b = [];
  for (const [f, t] of [
    [smile, 0],
    [blink, 40],
    [{ ...smile, roll: 0.4 }, 600],
    [blink, 1300],
  ])
    shortlist(b, f, t, () => t);
  assert.deepEqual(
    select(b).map((x) => x.image),
    [0, 1300],
  );
});
test("insufficient footage produces no pair", () => {
  const b = [];
  assert.equal(select(b), null);
  shortlist(b, smile, 480, () => 1);
  shortlist(b, blink, 500, () => 2);
  assert.equal(select(b), null);
});
