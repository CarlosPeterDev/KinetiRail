export type Facing = 'user' | 'environment';

export class CameraError extends Error {}

/** True when the browser will open the camera without asking again. */
export async function cameraAlreadyAllowed(): Promise<boolean> {
  try {
    const { state } = await navigator.permissions.query({ name: 'camera' as PermissionName });
    if (state !== 'prompt') return state === 'granted';
  } catch {
    /* this browser cannot be asked about the camera */
  }
  try {
    // Device names are only revealed once access has been granted.
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.some((d) => d.kind === 'videoinput' && d.label !== '');
  } catch {
    return false;
  }
}

/** Owns the MediaStream. Video stays on this device; nothing is uploaded. */
export class CameraManager {
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private request = 0;
  facing: Facing = 'user';
  onEnded: (() => void) | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;
  }

  get active(): boolean {
    return this.stream !== null;
  }

  async start(facing: Facing = this.facing, deviceId?: string): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new CameraError(
        window.isSecureContext
          ? 'This browser does not support camera access.'
          : 'Camera access needs HTTPS (or localhost).',
      );
    }
    this.stop();
    const id = ++this.request;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facing } }),
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
      });
    } catch (err) {
      throw new CameraError(describe(err));
    }
    if (id !== this.request) {
      stream.getTracks().forEach((t) => t.stop()); // cancelled while the prompt was open
      return;
    }
    this.stream = stream;
    this.facing = (stream.getVideoTracks()[0]?.getSettings().facingMode as Facing) || facing;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => this.onEnded?.());
    this.video.srcObject = stream;
    await this.video.play().catch(() => undefined);
  }

  /** Cycle to the next video device (front/rear on phones, webcams on desktop). */
  async switchCamera(): Promise<void> {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    if (devices.length < 2) throw new CameraError('No other camera was found on this device.');
    const current = this.stream?.getVideoTracks()[0]?.getSettings().deviceId;
    const index = devices.findIndex((d) => d.deviceId === current);
    const next = devices[(index + 1) % devices.length];
    await this.start(this.facing === 'user' ? 'environment' : 'user', next.deviceId || undefined);
  }

  stop(): void {
    this.request++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

function describe(err: unknown): string {
  const name = (err as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera permission was denied. Allow it in your browser settings, or play with keys / touch.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is in use by another app. Close it and try again.';
  return 'The camera could not be started.';
}
