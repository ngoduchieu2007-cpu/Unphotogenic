import { features, shortlist, select } from "./score.mjs";
import { pickCaptions } from "./captions.mjs";
import { savePhoto } from "./save.mjs";

const $ = (selector) => document.querySelector(selector);
const video = $("video");
const shots = [...document.querySelectorAll(".pair canvas")];
const saveDialog = $("#save");
const saveButton = $("#download");
let photo;
let captions = pickCaptions();
document.querySelectorAll(".stack figcaption").forEach((caption, i) => {
  caption.textContent = captions[i];
});
const modelPath = "./vendor/face_landmarker.task";
const duration = 10000;
let detector,
  session = 0,
  raf,
  stream,
  startTime,
  buckets = [],
  lastTime;
const input = document.createElement("canvas");
input.width = input.height = 384;
const ctx = input.getContext("2d", { willReadFrequently: true });
const text = (selector, value) => ($(selector).textContent = value);
const show = (id) =>
  document.querySelectorAll("section").forEach((s) => (s.hidden = s.id !== id));

async function model() {
  if (!detector) {
    detector = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import(
        "./vendor/vision_bundle.mjs"
      );
      const files = await FilesetResolver.forVisionTasks("./vendor/wasm");
      return FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: modelPath, delegate: "CPU" },
        runningMode: "VIDEO",
        numFaces: 2,
        outputFaceBlendshapes: true,
      });
    })().catch((e) => {
      detector = null;
      throw e;
    });
  }
  return detector;
}

function stop() {
  session++;
  cancelAnimationFrame(raf);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  ctx.clearRect(0, 0, 384, 384);
  video.srcObject = null;
  buckets = [];
  startTime = null;
}
function clear() {
  stop();
  if (saveDialog.open) saveDialog.close();
  $("#save img").removeAttribute("src");
  if (photo?.blob) URL.revokeObjectURL(photo.url);
  photo = null;
  shots.forEach((c) => (c.width = 0));
  text("#error", "");
  show("home");
}
function fail(message, e) {
  if (e) console.error(e);
  clear();
  text("#error", message);
}

async function openCamera() {
  clear();
  if (!navigator.mediaDevices?.getUserMedia || location.protocol === "file:") {
    return fail(
      "Hãy mở trang qua HTTPS hoặc localhost trong Chrome hoặc Safari để dùng camera.",
    );
  }
  const id = session;
  show("studio");
  text("#title", "Đang chuẩn bị…");
  text(
    "#tip",
    "Cho phép dùng camera để xem trước. Bạn có thể hủy bất cứ lúc nào.",
  );
  text("#signal", "Đang mở camera…");
  text("#timer", "10s");
  $(".meter div").style.width = "0";
  $("#start").hidden = false;
  $("#start").disabled = true;
  lastTime = -1;
  let stage = "camera";
  try {
    const cam = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
    if (id !== session) {
      cam.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = cam;
    video.srcObject = cam;
    await video.play();
    if (id !== session) return;
    stage = "model";
    text("#signal", "Đang tải AI…");
    const face = await model();
    if (id !== session) return;
    text("#title", "Vào khung hình");
    text(
      "#tip",
      "Đứng một mình trước camera. Khi đã sẵn sàng, bấm bắt đầu để chụp trong 10 giây.",
    );
    let previous = -Infinity;
    function loop(now) {
      if (id !== session) return;
      try {
        if (!cam.active)
          return fail("Camera đã ngắt kết nối. Hãy mở lại camera.");
        if (startTime !== null) {
          const elapsed = now - startTime;
          if (elapsed >= duration) return finish();
          text("#timer", Math.ceil((duration - elapsed) / 1000) + "s");
          $(".meter div").style.width =
            Math.max(0, (elapsed / duration) * 100) + "%";
        }
        if (
          video.readyState >= 2 &&
          now - previous >= 65 &&
          video.currentTime !== lastTime
        ) {
          previous = now;
          lastTime = video.currentTime;
          const w = video.videoWidth,
            h = video.videoHeight,
            d = Math.min(w, h);
          const crop = [(w - d) / 2, (h - d) / 2, d, d];
          ctx.drawImage(video, ...crop, 0, 0, 384, 384);
          const result = face.detectForVideo(input, performance.now());
          const n = result.faceLandmarks.length;
          $("#start").disabled = n !== 1;
          text(
            "#signal",
            n === 0
              ? "Chưa thấy mặt"
              : n > 1
                ? "Chỉ một người thôi nhé"
                : startTime === null
                  ? "Đã thấy bạn!"
                  : "●  Đang chụp",
          );
          if (n === 1 && startTime !== null && now >= startTime) {
            shortlist(buckets, features(result), now - startTime, () => {
              const image = document.createElement("canvas");
              const size = (image.width = image.height = Math.min(d, 640));
              const c = image.getContext("2d");
              c.setTransform(-1, 0, 0, 1, size, 0);
              c.drawImage(video, ...crop, 0, 0, size, size);
              return image;
            });
          }
        }
        raf = requestAnimationFrame(loop);
      } catch (err) {
        fail(
          "Không thể xử lý hình ảnh. Hãy thử lại trên trình duyệt mới hơn.",
          err,
        );
      }
    }
    raf = requestAnimationFrame(loop);
  } catch (e) {
    if (id !== session) return;
    fail(
      stage === "model"
        ? "Không tải được AI. Kiểm tra thư mục vendor và tải lại trang."
        : e.name === "NotAllowedError"
          ? "Camera đang bị chặn. Hãy cho phép camera trong cài đặt trang rồi thử lại."
          : "Không mở được camera. Hãy kiểm tra thiết bị và đóng ứng dụng khác đang dùng camera.",
      e,
    );
  }
}

function finish() {
  const pair = select(buckets);
  stop();
  if (!pair)
    return fail(
      "Chưa đủ ảnh rõ mặt. Hãy đứng gần camera, tăng ánh sáng và chụp lại.",
    );
  captions = pickCaptions(captions);
  pair.forEach(({ image, time }, i) => {
    const c = shots[i];
    c.width = c.height = image.width;
    c.getContext("2d").drawImage(image, 0, 0);
    c.parentElement.querySelector("figcaption span").textContent = captions[i];
    c.parentElement.querySelector("code").textContent =
      (time / 1000).toFixed(1) + "s";
  });
  saveButton.disabled = true;
  show("result");
  const id = session;
  const out = collage();
  out.toBlob((blob) => {
    if (id !== session) return;
    photo = {
      blob,
      name: "Unphotogenic-" + Date.now() + ".png",
      url: blob ? URL.createObjectURL(blob) : out.toDataURL("image/png"),
    };
    saveButton.disabled = false;
  }, "image/png");
}
function collage() {
  const out = document.createElement("canvas");
  out.width = 1400;
  out.height = 840;
  const c = out.getContext("2d");
  c.fillStyle = "#fcf8ee";
  c.fillRect(0, 0, out.width, out.height);
  c.fillStyle = "#211e20";
  c.font = "800 32px Jakarta, sans-serif";
  c.fillText("Unphotogenic", 40, 55);
  c.font = "bold 22px monospace";
  c.fillText("10 SECOND PHOTO BOOTH", 1090, 54);
  shots.forEach((image, i) => {
    const x = 40 + i * 680;
    c.drawImage(image, x, 156, 640, 640);
    c.lineWidth = 4;
    c.strokeStyle = "#211e20";
    c.strokeRect(x, 156, 640, 640);
    c.font = "800 38px Jakarta, sans-serif";
    c.fillText(captions[i], x, 125, 530);
    c.font = "bold 24px monospace";
    c.fillText(
      image.parentElement.querySelector("code").textContent,
      x + 550,
      124,
    );
  });
  return out;
}

function download({ url, name }) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
}

function preview(image) {
  if (image !== photo) return;
  $("#save img").src = image.url;
  saveDialog.showModal();
}

$("#help").onclick = () => $("#instructions").showModal();
$("#open").onclick = $("#again").onclick = openCamera;
$("#cancel").onclick = $("#delete").onclick = clear;
$("#start").onclick = () => {
  startTime = performance.now();
  $("#start").hidden = true;
  text("#title", "Diễn thôi!");
  text(
    "#tip",
    "Cười nhẹ một chút, rồi nháy mắt, nghiêng đầu hoặc giả vờ hắt hơi.",
  );
};
saveButton.onclick = async () => {
  if (!photo) return;
  const current = photo;
  saveButton.disabled = true;
  try {
    await savePhoto(current, { download, preview });
  } finally {
    if (current === photo) saveButton.disabled = false;
  }
};
window.addEventListener("pagehide", clear);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !$("#studio").hidden)
    fail("Đã tắt camera khi bạn rời trang. Mở lại để chụp nhé.");
});
