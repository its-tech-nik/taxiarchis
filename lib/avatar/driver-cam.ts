/** Port of vendor/commit-2026-avatar/driver-cam.mjs — element-bound, safe for React. */
export function createDriverCam(video: HTMLVideoElement) {
  function talk() {
    video.currentTime = 0;
    video.classList.add("talking");
    void video.play().catch(() => {});
  }

  function hush() {
    video.classList.remove("talking");
    video.pause();
  }

  return { talk, hush };
}
