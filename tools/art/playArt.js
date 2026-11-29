// The Queue chooser's two pictures (src/skin/ranked/PlayChooser.tsx), as pixel art (Brian, 2026-11-21: "rehash
// everything solely with pixel art ... one looks casual/playful/nonstressful, while the other one looks exciting and
// competitive").
//
// Both are Brian's own pictures (2026-11-29), made with ChatGPT from a style sheet of his pixel art and put on one
// pixel grid by tools/art/snapPixels.py: 'casual' (the snow day) and 'ranked' (the night rink) are the pixel data in
// tools/art/pixels/<name>.js, painted by `pixels`. My code-drawn sheep, which he rejected ("the sheeps heads are so
// big"), are gone. This file draws the two small layers that move in the chooser: 'casual-snow' (a tile of falling
// snow) and 'ranked-flash' (the second frame of the crowd's camera flashes and the fireworks' sparkle, placed on the
// ranked picture's crowd and its two fireworks).
//
// Each scene is SCENE.W x SCENE.H pixels; tools/renderPlayArt.mjs scales them up by whole pixels (nearest neighbour), so
// every pixel stays square. Plain JavaScript with no imports: the tool puts this file (and every file in
// tools/art/pixels) into a blank page and calls `drawPlayArt(name)`. Nothing is random: the same code gives the same
// picture, pixel for pixel.

/* eslint-disable */
var PLAY_ART = { SCALE: 5, SCENE: { W: 160, H: 176 }, SNOW: { W: 48, H: 48 } };

function drawPlayArt(name) {
  var size = name === 'casual-snow' ? PLAY_ART.SNOW : PLAY_ART.SCENE;
  var W = size.W, H = size.H;
  var cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  var ctx = cv.getContext('2d');
  var img = ctx.createImageData(W, H);
  var buf = img.data;

  // ---- the toolkit ----
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function seeded(s) { return function () { s |= 0; s = (s + 0x6d2b79f5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** Sets a pixel; with `a`, blends over what is there (or, over nothing, sets it at that opacity). */
  function put(x, y, c, a) {
    x = Math.round(x); y = Math.round(y);
    if (!c || x < 0 || y < 0 || x >= W || y >= H) return;
    var i = (y * W + x) * 4;
    if (a === undefined || a >= 1) { buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255; return; }
    if (buf[i + 3] === 0) { buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = Math.round(a * 255); return; }
    buf[i] = Math.round(buf[i] + (c[0] - buf[i]) * a); buf[i + 1] = Math.round(buf[i + 1] + (c[1] - buf[i + 1]) * a); buf[i + 2] = Math.round(buf[i + 2] + (c[2] - buf[i + 2]) * a);
  }
  function get(x, y) { if (x < 0 || y < 0 || x >= W || y >= H) return null; var i = (y * W + x) * 4; return buf[i + 3] ? [buf[i], buf[i + 1], buf[i + 2]] : null; }
  /** A picture given as pixel data (tools/art/pixels/<name>.js, from tools/art/snapPixels.py --js): its palette, and
   * each row as runs of a palette letter followed by the run's length when it is over one. */
  function pixels(pic) {
    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', cols = pic.pal.map(hex);
    pic.rows.forEach(function (row, y) {
      var x = 0, re = /([A-Za-z])(\d*)/g, m;
      while ((m = re.exec(row))) { var n = m[2] ? Number(m[2]) : 1, c = cols[letters.indexOf(m[1])]; for (var i = 0; i < n; i++) put(x + i, y, c); x += n; }
    });
  }

  if (typeof PLAY_PIXELS !== 'undefined' && PLAY_PIXELS[name]) pixels(PLAY_PIXELS[name]);
  else if (name === 'casual-snow') snowTile();
  else if (name === 'ranked-flash') flashes(seeded(77));
  ctx.putImageData(img, 0, 0);
  return cv;

  /** A tile of falling snow (clear round the flakes), for the chooser to scroll down over the meadow. */
  function snowTile() {
    var r = seeded(91), white = hex('#FFFFFF'), soft = hex('#E6EEF8');
    for (var i = 0; i < 26; i++) {
      var x = Math.floor(r() * W), y = Math.floor(r() * H), big = r() < 0.3;
      put(x, y, white);
      if (big) { put(x + 1, y, soft); put(x, y + 1, soft); }
    }
  }

  /**
   * The ranked picture's second frame, on a clear canvas: camera flashes among the crowd (its two rows of heads, y 34 to
   * 60) and sparkle trailing from its two fireworks (the gold one at 35, 14 and the pink one at 128, 14, in the
   * picture's own pixels), each a pixel with a short cross of light.
   */
  function flashes(rnd) {
    var white = hex('#FFFFFF'), cream = hex('#FFF1C9'), gold = hex('#F6C84C'), pink = hex('#FFC4EC');
    for (var i = 0; i < 9; i++) {
      var x = 3 + Math.floor(rnd() * (W - 6)), y = 34 + Math.floor(rnd() * 26);
      put(x, y, white); put(x - 1, y, cream, 0.8); put(x + 1, y, cream, 0.8); put(x, y - 1, cream, 0.8); put(x, y + 1, cream, 0.8);
    }
    var works = [[35, 14, 11, gold], [128, 14, 10, pink]];
    for (var i = 0; i < 12; i++) {
      var f = works[i % 2], a = rnd() * Math.PI * 2, t = f[2] * (0.7 + rnd() * 0.6);
      put(Math.round(f[0] + Math.cos(a) * t), Math.round(f[1] + Math.sin(a) * t + rnd() * 3), i % 3 ? f[3] : white);
    }
  }
}
