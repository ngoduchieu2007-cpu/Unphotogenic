import test from "node:test";
import assert from "node:assert/strict";
import { savePhoto } from "../save.mjs";

const photo = {
  name: "Unphotogenic-123.png",
  blob: new Blob(["test image"], { type: "image/png" }),
};
const actions = {
  download: () => "download",
  preview: () => "preview",
};
const iphone = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)" };

test("desktop downloads even if native sharing is available", async () => {
  const desktop = {
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    maxTouchPoints: 0,
    canShare: () => true,
    share: () => {},
  };
  assert.equal(await savePhoto(photo, actions, desktop), "download");
});

test("mobile shares the PNG file synchronously on tap", async () => {
  for (const device of [
    iphone,
    { userAgent: "Mozilla/5.0 (Linux; Android 14)" },
    { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 5 },
  ]) {
    let checked, shared;
    const result = savePhoto(photo, actions, {
      ...device,
      canShare(data) {
        checked = data;
        return true;
      },
      share(data) {
        shared = data;
      },
    });
    assert.ok(shared, "share must be invoked before yielding to the event loop");
    assert.equal(shared, checked);
    assert.equal(shared.files.length, 1);
    const [file] = shared.files;
    assert.ok(file instanceof File);
    assert.equal(file.type, "image/png");
    assert.equal(file.name, photo.name);
    assert.deepEqual(await file.arrayBuffer(), await photo.blob.arrayBuffer());
    assert.equal(await result, undefined);
  }
});

test("unsupported or blocked file sharing shows the image for long press", async () => {
  for (const api of [
    {},
    { canShare: () => false, share: () => {} },
    {
      canShare: () => true,
      share: () => Promise.reject(new DOMException("Blocked", "NotAllowedError")),
    },
  ]) {
    const result = await savePhoto(photo, actions, { ...iphone, ...api });
    assert.equal(result, "preview");
  }
});

test("cancelling the share sheet neither downloads nor opens the preview", async () => {
  const nav = {
    ...iphone,
    canShare: () => true,
    share: () => Promise.reject(new DOMException("Cancelled", "AbortError")),
  };
  assert.equal(await savePhoto(photo, actions, nav), undefined);
});
