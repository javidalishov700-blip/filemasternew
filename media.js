import { t } from "./i18n";
import { native, paper, base64 } from "./paper";

const label = (n, video) =>
  video
    ? native
      ? { 480: "640 × 480", 720: "1280 × 720", 1080: "1920 × 1080" }[n]
      : n + "p"
    : n + " kbps";
const rates = { 480: 1200, 720: 2500, 1080: 5000 };
export const mb = (n) => (n / 1e6).toFixed(n < 1e5 ? 3 : 2) + " MB";
export function mediaControls(id) {
  const video = id === "video";
  return `<div id="quality"><label>${t(video ? "Resolution" : "Audio quality")}
 <select name="${video ? "height" : "bitrate"}">${(video ? [0, 480, 720, 1080] : [96, 128, 192, 256, 320]).map((n) => `<option value="${n}" ${!video && n === 192 ? "selected" : ""}>${n ? label(n, video) : t("Original")}</option>`).join("")}</select></label>
 <output aria-live="polite"></output></div>`;
}
export function bindMedia(form, file) {
  const panel = form.querySelector("#quality");
  const picker = panel.querySelector("select"),
    output = panel.querySelector("output");
  const video = !!form.elements.height;
  let duration = 0;
  function update() {
    panel.hidden = form.elements.to?.value === "wav";
    if (!file) return;
    const n = +picker.value;
    const rate = video ? rates[n] + 128 : n;
    output.textContent =
      t("Original") +
      " · " +
      mb(file.size) +
      (n && duration
        ? " → " + t("Estimated") + " ≈ " + mb(duration * rate * 125)
        : "");
  }
  picker.onchange = update;
  if (form.elements.to) form.elements.to.onchange = update;
  update();
  if (!file) return;
  const player = document.createElement("video");
  player.preload = "metadata";
  const url = URL.createObjectURL(file);
  function release() {
    URL.revokeObjectURL(url);
  }
  player.onloadedmetadata = () => {
    release();
    if (!Number.isFinite(player.duration)) return;
    duration = player.duration;
    const short = Math.min(player.videoWidth, player.videoHeight);
    for (const option of picker.options) {
      const n = +option.value;
      if (!n) continue;
      if (video && short && n > short) option.disabled = true;
      const bits = video ? rates[n] + 128 : n;
      option.textContent =
        label(n, video) + " · ≈ " + mb(duration * bits * 125);
    }
    if (picker.selectedOptions[0]?.disabled) picker.value = "0";
    update();
  };
  player.onerror = release;
  player.src = url;
}
export async function resizeVideo(file, height, progress) {
  const name =
    file.name.replace(/\.mp4$/i, "") +
    "-" +
    label(height, true)?.replace(" × ", "x") +
    ".mp4";
  if (!height) return { name: file.name, blob: file };
  if (native) {
    const result = await paper.resizeVideo({
      height,
      data: await base64(file),
    });
    return {
      name,
      blob: new Blob(
        [Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0))],
        { type: "video/mp4" },
      ),
    };
  }
  const {
    Conversion,
    Input,
    Output,
    BlobSource,
    BufferTarget,
    Mp4OutputFormat,
    MP4,
  } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(file), formats: [MP4] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw Error(t("No video track."));
    const w = await track.getDisplayWidth(),
      h = await track.getDisplayHeight();
    const factor = Math.min(1, height / Math.min(w, h));
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        width: 2 * Math.round((w * factor) / 2),
        height: 2 * Math.round((h * factor) / 2),
        fit: "contain",
        codec: "avc",
        bitrate: rates[height] * 1000,
        forceTranscode: true,
      },
    });
    if (
      !conversion.isValid ||
      !conversion.utilizedTracks.includes(track) ||
      conversion.discardedTracks.some((d) => d.track?.isAudioTrack())
    )
      throw Error(t("Video encoding unavailable."));
    conversion.onProgress = (n) => progress(Math.floor(n * 100));
    await conversion.execute();
    return { name, blob: new Blob([target.buffer], { type: "video/mp4" }) };
  } finally {
    input.dispose();
  }
}
