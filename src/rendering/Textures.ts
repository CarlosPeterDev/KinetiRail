/** All textures are painted at runtime on canvases: original art, nothing to download. */
import * as THREE from 'three';

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

let seed = 7;
export const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function canvasTexture(w: number, h: number, paint: Paint, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, size: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(rand() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(rand() * w, rand() * h, size * (0.5 + rand()), size * (0.5 + rand()));
  }
}

export const gravel = () =>
  canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2b2a2e';
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 2600, 4, 0.22);
      speckle(ctx, w, h, 900, 2, 0.35);
    },
    [6, 14],
  );

export const concrete = (base: string, repeat: [number, number]) =>
  canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 1800, 3, 0.1);
      for (let i = 0; i < 9; i++) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(0,0,0,0.22)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(rand() * w, 0, 2 + rand() * 7, h * rand());
      }
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, w, 2);
      ctx.fillRect(0, 0, 2, h);
    },
    repeat,
  );

export const tiles = (base: string, grout: string, accent: string, repeat: [number, number]) =>
  canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = grout;
      ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row++) {
        for (let col = -1; col < 5; col++) {
          const x = col * 64 + (row % 2) * 32;
          ctx.fillStyle = row === 3 ? accent : base;
          ctx.fillRect(x + 2, row * 32 + 2, 60, 28);
          ctx.fillStyle = `rgba(255,255,255,${0.04 + rand() * 0.1})`;
          ctx.fillRect(x + 4, row * 32 + 4, 56, 7);
        }
      }
      speckle(ctx, w, h, 400, 2, 0.08);
    },
    repeat,
  );

export const platformFloor = () =>
  canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#6d6a72';
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 1500, 2, 0.18);
      ctx.strokeStyle = 'rgba(20,18,24,0.6)';
      ctx.lineWidth = 3;
      for (let i = 0; i <= 4; i++) {
        ctx.strokeRect(i * 64, -2, 64, h + 4);
        ctx.strokeRect(-2, i * 64, w + 4, 64);
      }
    },
    [3, 20],
  );

export const hazard = () =>
  canvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#ffc83d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1b1a22';
    for (let x = -h; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 24, h);
      ctx.lineTo(x + 24 + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.fill();
    }
    speckle(ctx, w, h, 300, 2, 0.15);
  });

export const sign = (text: string, sub: string, color: string) =>
  canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0d1022';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 18, h);
    ctx.fillRect(0, h - 8, w, 8);
    ctx.fillStyle = '#f4f7ff';
    ctx.font = '700 52px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 40, 48, w - 60);
    ctx.fillStyle = color;
    ctx.font = '600 28px system-ui, sans-serif';
    ctx.fillText(sub, 40, 94, w - 60);
  });

export const poster = (title: string, a: string, b: string) =>
  canvasTexture(256, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 6;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w * 0.75, h * 0.35, i * 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = '800 44px system-ui, sans-serif';
    title.split(' ').forEach((word, i) => ctx.fillText(word, 18, h - 110 + i * 46));
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#0d1022';
    ctx.strokeRect(0, 0, w, h);
  });

/** Side of a train car: windows with lit interiors, doors, livery stripe. */
export function trainSide(body: string, stripe: string): { map: THREE.Texture; glow: THREE.Texture } {
  const windows: [number, number, number, number][] = [];
  const doors = [150, 512, 874];
  for (const x of [34, 226, 330, 588, 692, 932]) windows.push([x, 62, 80, 78]);
  const map = canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 900, 3, 0.05);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 160, w, 30);
    ctx.fillRect(0, 196, w, 7);
    for (const x of doors) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x - 40, 40, 80, 200);
      ctx.fillStyle = '#16233a';
      ctx.fillRect(x - 32, 58, 28, 86);
      ctx.fillRect(x + 4, 58, 28, 86);
      ctx.fillStyle = '#0d0f18';
      ctx.fillRect(x - 2, 40, 4, 200);
    }
    for (const [x, y, ww, wh] of windows) {
      ctx.fillStyle = '#11131c';
      ctx.fillRect(x - 5, y - 5, ww + 10, wh + 10);
      const g = ctx.createLinearGradient(x, y, x + ww, y + wh);
      g.addColorStop(0, '#27405f');
      g.addColorStop(0.5, '#6f8fb4');
      g.addColorStop(1, '#1d2c44');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, ww, wh);
    }
    for (let x = 0; x < w; x += 256) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x, 0, 3, h);
    }
    ctx.fillStyle = 'rgba(30,20,10,0.35)';
    ctx.fillRect(0, 232, w, 24);
  });
  const glow = canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5a5034';
    for (const [x, y, ww, wh] of windows) ctx.fillRect(x, y + wh * 0.15, ww, wh * 0.7);
  });
  return { map, glow };
}

export const glowSprite = () =>
  canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });

/** A building front with rows of windows. */
export const facade = (base: string) =>
  canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 900, 3, 0.07);
    for (let y = 30; y < h - 40; y += 66) {
      for (let x = 20; x < w - 40; x += 58) {
        ctx.fillStyle = '#f7ead2';
        ctx.fillRect(x - 3, y - 3, 40, 46);
        ctx.fillStyle = rand() < 0.25 ? '#ffd98a' : '#31506f';
        ctx.fillRect(x, y, 34, 40);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(x + 3, y + 3, 10, 34);
      }
    }
  });
