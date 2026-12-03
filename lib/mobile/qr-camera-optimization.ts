/**
 * Apply camera improvements when the browser exposes them.
 *
 * Autofocus remains automatic by default. On devices that expose camera
 * controls, request continuous focus and a modest optical/digital crop so
 * small shelf labels can be scanned from a comfortable distance.
 */
export async function optimizeQrCamera(video: HTMLVideoElement | null): Promise<void> {
  const stream = video?.srcObject;
  if (!(stream instanceof MediaStream)) return;

  const track = stream.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== "function") return;

  try {
    const capabilities = track.getCapabilities() as MediaTrackCapabilities & {
      focusMode?: string[];
      zoom?: { min: number; max: number; step?: number };
    };
    const advanced: Array<Record<string, string | number>> = [];

    if (capabilities.focusMode?.includes("continuous")) {
      advanced.push({ focusMode: "continuous" });
    }

    // A modest crop enlarges a small QR label without asking users to move
    // closer, where the phone camera may be beyond its minimum focus distance.
    if (capabilities.zoom && capabilities.zoom.max >= 1.25) {
      advanced.push({ zoom: Math.min(1.5, capabilities.zoom.max) });
    }

    if (advanced.length > 0) {
      await track.applyConstraints({ advanced } as MediaTrackConstraints);
    }
  } catch {
    // Camera capabilities vary by browser/device. Keep the default camera
    // behavior rather than interrupting scanning when an optional control
    // is unsupported.
  }
}
