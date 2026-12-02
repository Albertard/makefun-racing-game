// Keyboard and mouse input. Keys are tracked as held state plus a
// one-frame edge set so "pressed this frame" works for menus, pause
// and restart without repeating while the key is held down.

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseClicked = false;
    this.mouseDown = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.code);
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      this.mouseDown = true;
      if (event.button === 0) this.mouseClicked = true;
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  }

  isDown(...codes) {
    return codes.some((code) => this.held.has(code));
  }

  wasPressed(...codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  clickedInside(x, y, w, h) {
    return (
      this.mouseClicked &&
      this.mouseX >= x &&
      this.mouseX <= x + w &&
      this.mouseY >= y &&
      this.mouseY <= y + h
    );
  }

  // Call once at the end of each frame: edges live exactly one frame.
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
  }
}
