/**
 * Mirrors the live camera stream into a canvas for Android WebView.
 *
 * Some Android WebView versions capture camera frames successfully but render
 * the underlying HTMLVideoElement as a black surface. Drawing those same
 * frames into a canvas keeps html5-qrcode's decoder running while providing
 * a visible camera preview.
 */
export function startCanvasCameraPreview(
  reader: HTMLElement,
  preview: HTMLCanvasElement,
): () => void {
  const video = reader.querySelector("video");
  const context = preview.getContext("2d");
  if (!video || !context) return () => undefined;

  const previousOpacity = video.style.opacity;
  video.style.opacity = "0";

  let animationFrame = 0;
  let stopped = false;

  const drawFrame = () => {
    if (stopped) return;

    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 && video.videoHeight > 0) {
      if (preview.width !== video.videoWidth || preview.height !== video.videoHeight) {
        preview.width = video.videoWidth;
        preview.height = video.videoHeight;
      }
      try {
        context.drawImage(video, 0, 0, preview.width, preview.height);
      } catch {
        // Camera startup can briefly race video metadata on Android.
      }
    }

    animationFrame = window.requestAnimationFrame(drawFrame);
  };

  animationFrame = window.requestAnimationFrame(drawFrame);

  return () => {
    stopped = true;
    window.cancelAnimationFrame(animationFrame);
    video.style.opacity = previousOpacity;
    context.clearRect(0, 0, preview.width, preview.height);
  };
}
