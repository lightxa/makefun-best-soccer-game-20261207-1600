// Keyboard and mouse input, translated into canvas coordinates. The game
// never reads the pointer outside the canvas, and every action goes through
// these two queries: which way the player is pushing, and where they clicked.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 640, y: 400, inside: false };
    this.clickQueue = [];
    this.onKey = null;
    canvas.addEventListener('mousemove', (e) => {
      const p = this.toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inside = true;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = this.toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.clickQueue.push({ x: p.x, y: p.y });
    });
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.keys.add(e.code);
        if (this.onKey) this.onKey(e.code);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  isDown(code) {
    return this.keys.has(code);
  }

  // WASD or arrow keys, normalised to a unit vector.
  moveAxis() {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len === 0) return { x: 0, y: 0 };
    return { x: x / len, y: y / len };
  }

  sprinting() {
    return this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }

  // One queued click, or null. Clicks are consumed, never replayed.
  takeClick() {
    return this.clickQueue.shift() ?? null;
  }
}

// A stand-in input with no keys pressed, used to fast-forward staged shots.
export const DUMMY_INPUT = {
  keys: new Set(),
  mouse: { x: 640, y: 400, inside: false },
  isDown() { return false; },
  moveAxis() { return { x: 0, y: 0 }; },
  sprinting() { return false; },
  takeClick() { return null; },
};
