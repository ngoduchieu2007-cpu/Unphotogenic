export async function savePhoto(photo, { download, preview }, nav = navigator) {
  const mobile =
    nav.userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod/i.test(nav.userAgent) ||
    (/Macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1);

  if (!mobile) return download(photo);

  // Call share directly from the tap, before any asynchronous work.
  try {
    if (photo.blob && nav.share && nav.canShare) {
      const file = new File([photo.blob], photo.name, { type: "image/png" });
      const data = { files: [file] };
      if (nav.canShare(data)) {
        await nav.share(data);
        return;
      }
    }
  } catch (error) {
    if (error?.name === "AbortError") return;
  }
  return preview(photo);
}
