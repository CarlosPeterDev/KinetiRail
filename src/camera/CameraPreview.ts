/** The on-screen mirror: camera video with the tracked skeleton drawn over it. */
import type { Landmark } from '../recognition/types';

const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23],
  [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
] as const;

export class CameraPreview {
  readonly element = document.createElement('div');
  private canvas = document.createElement('canvas');

  constructor(video: HTMLVideoElement) {
    this.element.className = 'preview';
    this.element.append(video, this.canvas);
  }

  setMirrored(mirrored: boolean): void {
    this.element.classList.toggle('mirrored', mirrored);
  }

  draw(landmarks: Landmark[] | null, aspect: number): void {
    if (!this.element.isConnected) return;
    this.element.style.aspectRatio = String(aspect);
    const w = 320;
    const h = Math.round(w / aspect);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#39f5ff';
    ctx.fillStyle = '#ff4d9d';
    const visible = (i: number) => (landmarks[i]?.visibility ?? 0) >= 0.5;
    for (const [a, b] of BONES) {
      if (!visible(a) || !visible(b)) continue;
      ctx.beginPath();
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
      ctx.stroke();
    }
    for (const i of [0, 11, 12, 15, 16, 23, 24]) {
      if (!visible(i)) continue;
      ctx.beginPath();
      ctx.arc(landmarks[i].x * w, landmarks[i].y * h, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
