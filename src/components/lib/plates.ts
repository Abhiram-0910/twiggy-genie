type Plate = { x: number; y: number; restY: number; vx: number; vy: number; wait: number; leaving: boolean };
export type Counter = { keep: (left: number) => void; crown: () => void; close: () => void };

/** One steel plate, drawn once and then copied. Drawing 500 circles again for each frame is too slow on a phone. */
function drawPlate(radius: number, scale: number, fits: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const half = radius * 1.4 + 3;
  canvas.width = canvas.height = Math.ceil(half * 2 * scale);
  const pen = canvas.getContext('2d')!;
  pen.scale(scale, scale);
  const circle = (x: number, y: number, r: number) => {
    pen.beginPath();
    pen.arc(x, y, r, 0, 7);
  };
  pen.fillStyle = '#3A0F3D55';
  circle(half + 1.5, half + 2.5, radius);
  pen.fill();
  pen.fillStyle = fits ? '#FFB716' : '#FFFDF6';
  circle(half, half, radius * (fits ? 1.25 : 1));
  pen.fill();
  pen.strokeStyle = fits ? '#D9261C' : '#9FC3B4';
  pen.lineWidth = 1.4;
  circle(half, half, radius * 0.62);
  pen.stroke();
  return canvas;
}

/** Puts `total` plates on the counter, one for each dish. Which plate leaves is only a picture; how many leave is the real count. */
export function openCounter(canvas: HTMLCanvasElement, total: number): Counter {
  const pen = canvas.getContext('2d')!;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  pen.scale(scale, scale);

  const cols = Math.min(width < 600 ? 25 : 32, Math.max(total, 1));
  const rows = Math.max(1, Math.ceil(total / cols));
  const step = Math.min(width / (cols + 1), height / (rows + 0.6), 40);
  const left = (width - step * (cols - 1)) / 2;
  const top = (height - step * (rows - 1)) / 2;
  const plates: Plate[] = Array.from({ length: total }, (_, i) => ({
    x: left + (i % cols) * step, y: -20 - Math.random() * height, restY: top + Math.floor(i / cols) * step,
    vx: 0, vy: 0, wait: (i % cols) * 6 + Math.random() * 100, leaving: false,
  }));
  // A fixed shuffle, so that gaps open all over the counter.
  let seed = 7;
  const order = plates.map((plate) => ({ plate, key: (seed = (seed * 48271) % 2147483647) }))
    .sort((a, b) => a.key - b.key).map(({ plate }) => plate);
  let staying = total;
  let crowned = false;

  const plain = drawPlate(step * 0.4, scale, false);
  const golden = drawPlate(step * 0.4, scale, true);
  const size = plain.width / scale;
  let request = 0;
  let last = 0;

  function frame(now: number) {
    const dt = Math.min(32, now - (last || now - 16)) / 16;
    last = now;
    let moving = false;
    pen.clearRect(0, 0, width, height);
    order.forEach((plate, i) => {
      plate.wait -= dt * 16;
      if (plate.leaving && plate.y > height + 30) return;
      if (plate.wait >= 0) moving = true;
      else if (plate.leaving) {
        plate.vy += 0.75 * dt;
        plate.y += plate.vy * dt;
        plate.x += plate.vx * dt;
        moving = true;
      } else if (Math.abs(plate.restY - plate.y) > 0.3) {
        plate.y += (plate.restY - plate.y) * Math.min(1, 0.22 * dt);
        moving = true;
      }
      pen.drawImage(crowned && i < staying ? golden : plain, plate.x - size / 2, plate.y - size / 2, size, size);
    });
    request = moving ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => {
    if (request) return;
    last = 0;
    request = requestAnimationFrame(frame);
  };
  wake();

  return {
    keep(count) {
      for (const plate of order.slice(count, staying)) {
        plate.leaving = true;
        plate.wait = Math.random() * 140;
        plate.vx = (Math.random() - 0.5) * 4;
        plate.vy = -3 - Math.random() * 4;
      }
      staying = Math.min(staying, count);
      wake();
    },
    crown() {
      crowned = true;
      wake();
    },
    close() {
      cancelAnimationFrame(request);
    },
  };
}
