import test from "node:test";
import assert from "node:assert/strict";
import { pickCaptions } from "../captions.mjs";

test("captions stay paired and a retake skips the previous pair", (t) => {
  const random = t.mock.method(Math, "random", () => 0);
  const first = pickCaptions();
  assert.deepEqual(first, ["😎 Instagram", "💀 Reality"]);
  assert.notDeepEqual(pickCaptions(first), first);

  random.mock.mockImplementation(() => 1 - Number.EPSILON);
  const last = pickCaptions();
  assert.deepEqual(last, ["📈 Training Set", "🗿 Test Set"]);
  assert.notDeepEqual(pickCaptions(last), last);
});
