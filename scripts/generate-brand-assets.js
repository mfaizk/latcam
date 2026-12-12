// Renders LatCam icon + splash assets with CanvasKit (Skia) — no external image tools needed.
// Usage: node scripts/generate-brand-assets.js <outDir>   (then copy files into assets/ and store-assets/)
const fs = require('fs');
const path = require('path');
const CK_DIR = path.join(__dirname, '..', 'node_modules', 'canvaskit-wasm', 'bin');
const CanvasKitInit = require(path.join(CK_DIR, 'canvaskit.js'));
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });

const NAVY_TOP = '#12234A';
const NAVY_BOT = '#060C1A';
const TEAL = '#1ED6C8';
const GREEN = '#46E08C';
const DARK = '#0A1128';

CanvasKitInit({ locateFile: (f) => path.join(CK_DIR, f) }).then((CK) => {
  const c = (hex, a = 1) => {
    const n = parseInt(hex.slice(1), 16);
    return CK.Color((n >> 16) & 255, (n >> 8) & 255, n & 255, a);
  };

  function save(surface, name) {
    const img = surface.makeImageSnapshot();
    fs.writeFileSync(path.join(OUT, name), Buffer.from(img.encodeToBytes()));
    img.delete();
    surface.delete();
    console.log('wrote', name);
  }

  // ── Background: navy gradient + faint lat/long globe grid ─────────────────
  function drawBackground(canvas, S, { grid = true } = {}) {
    const p = new CK.Paint();
    p.setShader(CK.Shader.MakeLinearGradient([0, 0], [0, S], [c(NAVY_TOP), c(NAVY_BOT)], null, CK.TileMode.Clamp));
    canvas.drawRect(CK.XYWHRect(0, 0, S, S), p);

    // soft glow behind the mark
    const g = new CK.Paint();
    g.setShader(CK.Shader.MakeRadialGradient([S / 2, S * 0.45], S * 0.42, [c(TEAL, 0.22), c(TEAL, 0)], null, CK.TileMode.Clamp));
    canvas.drawRect(CK.XYWHRect(0, 0, S, S), g);

    if (grid) {
      const l = new CK.Paint();
      l.setStyle(CK.PaintStyle.Stroke);
      l.setAntiAlias(true);
      l.setStrokeWidth(S * 0.0035);
      l.setColor(c('#FFFFFF', 0.07));
      const cx = S / 2, cy = S / 2, R = S * 0.44;
      canvas.drawCircle(cx, cy, R, l);
      // meridians
      for (const k of [0.33, 0.66]) canvas.drawOval(CK.XYWHRect(cx - R * k, cy - R, 2 * R * k, 2 * R), l);
      canvas.drawLine(cx, cy - R, cx, cy + R, l);
      // parallels
      for (const t of [-0.6, -0.3, 0, 0.3, 0.6]) {
        const y = cy + R * t;
        const hw = Math.sqrt(1 - t * t) * R;
        canvas.drawLine(cx - hw, y, cx + hw, y, l);
      }
    }
  }

  // ── The mark: location pin whose head is a camera aperture ────────────────
  // Drawn in a 1024 design space, scaled by k and centred on (ox, oy).
  function drawMark(canvas, k, ox, oy, { mono = false } = {}) {
    canvas.save();
    canvas.translate(ox, oy);
    canvas.scale(k, k);
    canvas.translate(-512, -535); // centre of the mark's bounding box

    const C = [512, 440], r = 230, T = [512, 860];
    const d = T[1] - C[1];
    const th = Math.acos(r / d);
    const L = [C[0] - r * Math.sin(th), C[1] + r * Math.cos(th)];
    const Rt = [C[0] + r * Math.sin(th), C[1] + r * Math.cos(th)];
    const pin = CK.Path.MakeFromSVGString(`M${T[0]} ${T[1]} L${L[0]} ${L[1]} A${r} ${r} 0 1 1 ${Rt[0]} ${Rt[1]} Z`);

    // drop shadow
    if (!mono) {
      const sh = new CK.Paint();
      sh.setAntiAlias(true);
      sh.setColor(c('#000000', 0.35));
      sh.setMaskFilter(CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal, 18, true));
      canvas.save();
      canvas.translate(0, 18);
      canvas.drawPath(pin, sh);
      canvas.restore();
    }

    const body = new CK.Paint();
    body.setAntiAlias(true);
    if (mono) {
      // Silhouette with the lens cut out, so the themed icon keeps the aperture detail
      body.setColor(c('#FFFFFF'));
      const hr = 172;
      const holePath = CK.Path.MakeFromSVGString(`M${C[0] - hr} ${C[1]} a${hr} ${hr} 0 1 0 ${2 * hr} 0 a${hr} ${hr} 0 1 0 ${-2 * hr} 0 Z`);
      canvas.drawPath(CK.Path.MakeFromOp(pin, holePath, CK.PathOp.Difference), body);
    } else {
      body.setShader(CK.Shader.MakeLinearGradient([300, 200], [720, 860], [c(TEAL), c(GREEN)], null, CK.TileMode.Clamp));
      canvas.drawPath(pin, body);
      // lens housing
      const hole = new CK.Paint();
      hole.setAntiAlias(true);
      hole.setColor(c(DARK));
      canvas.drawCircle(C[0], C[1], 158, hole);
    }

    if (!mono) {
      // lens glass
      const glass = new CK.Paint();
      glass.setAntiAlias(true);
      glass.setShader(CK.Shader.MakeLinearGradient([C[0] - 120, C[1] - 120], [C[0] + 120, C[1] + 120], [c('#2BE3D3'), c('#0E7C8C')], null, CK.TileMode.Clamp));
      canvas.drawCircle(C[0], C[1], 122, glass);
    }

    // aperture blades: 6 lines from a hexagonal opening out to the lens edge
    const blade = new CK.Paint();
    blade.setAntiAlias(true);
    blade.setStyle(CK.PaintStyle.Stroke);
    blade.setStrokeWidth(11);
    blade.setStrokeCap(CK.StrokeCap.Round);
    if (mono) blade.setColor(c('#FFFFFF'));
    else blade.setColor(c(DARK));
    const hexR = 48, lensR = mono ? 150 : 122;
    const V = [...Array(6)].map((_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return [C[0] + hexR * Math.cos(a), C[1] + hexR * Math.sin(a)];
    });
    for (let i = 0; i < 6; i++) {
      const a = V[i], b = V[(i + 1) % 6];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      // extend from a along the hexagon edge direction until reaching the lens circle
      const fx = a[0] - C[0], fy = a[1] - C[1];
      const B = fx * dx + fy * dy, Cc = fx * fx + fy * fy - lensR * lensR;
      const t = -B + Math.sqrt(B * B - Cc);
      canvas.drawLine(a[0], a[1], a[0] + dx * t, a[1] + dy * t, blade);
    }
    if (mono) {
      const ring = new CK.Paint();
      ring.setAntiAlias(true);
      ring.setStyle(CK.PaintStyle.Stroke);
      ring.setStrokeWidth(12);
      ring.setColor(c('#FFFFFF'));
      canvas.drawCircle(C[0], C[1], 150, ring);
    } else {
      // glint
      const glint = new CK.Paint();
      glint.setAntiAlias(true);
      glint.setColor(c('#FFFFFF', 0.9));
      canvas.drawCircle(C[0] - 58, C[1] - 62, 15, glint);
      glint.setColor(c('#FFFFFF', 0.55));
      canvas.drawCircle(C[0] - 30, C[1] - 82, 7, glint);
    }
    canvas.restore();
  }

  const MARK_H = 680; // approx height of the mark (incl. shadow) in design units

  // icon.png — iOS / store icon: full-bleed, no transparency
  {
    const S = 1024, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    drawBackground(cv, S);
    drawMark(cv, 0.96, S / 2, S / 2 + 10);
    save(s, 'icon.png');
  }
  // Play Store hi-res icon 512
  {
    const S = 512, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    drawBackground(cv, S);
    drawMark(cv, 0.96 * S / 1024, S / 2, S / 2 + 5);
    save(s, 'playstore-icon-512.png');
  }
  // Android adaptive background (full bleed, no mark)
  {
    const S = 1024, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    drawBackground(cv, S);
    save(s, 'android-icon-background.png');
  }
  // Android adaptive foreground: mark inside the 66% safe zone, transparent
  {
    const S = 1024, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    cv.clear(CK.TRANSPARENT);
    drawMark(cv, (S * 0.6) / MARK_H, S / 2, S / 2 + 6);
    save(s, 'android-icon-foreground.png');
  }
  // Android 13+ themed icon: single-colour silhouette
  {
    const S = 1024, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    cv.clear(CK.TRANSPARENT);
    drawMark(cv, (S * 0.6) / MARK_H, S / 2, S / 2 + 6, { mono: true });
    save(s, 'android-icon-monochrome.png');
  }
  // Splash image: the mark alone, transparent (background colour comes from app.json)
  {
    const S = 1024, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    cv.clear(CK.TRANSPARENT);
    drawMark(cv, (S * 0.92) / MARK_H, S / 2, S / 2);
    save(s, 'splash-icon.png');
  }
  // Favicon
  {
    const S = 48, s = CK.MakeSurface(S, S), cv = s.getCanvas();
    drawBackground(cv, S, { grid: false });
    drawMark(cv, (S * 0.8) / MARK_H, S / 2, S / 2 + 1);
    save(s, 'favicon.png');
  }
  // Play Store feature graphic 1024x500
  {
    const W = 1024, H = 500, s = CK.MakeSurface(W, H), cv = s.getCanvas();
    const bg = new CK.Paint();
    bg.setShader(CK.Shader.MakeLinearGradient([0, 0], [W, H], [c(NAVY_TOP), c(NAVY_BOT)], null, CK.TileMode.Clamp));
    cv.drawRect(CK.XYWHRect(0, 0, W, H), bg);
    // globe grid on the right edge
    cv.save(); cv.translate(W - 330, -40); drawBackground(cv, 0, { grid: false }); cv.restore();
    const l = new CK.Paint(); l.setStyle(CK.PaintStyle.Stroke); l.setAntiAlias(true); l.setStrokeWidth(2); l.setColor(c('#FFFFFF', 0.07));
    const gx = W - 170, gy = H / 2, R = 300;
    cv.drawCircle(gx, gy, R, l);
    for (const k of [0.33, 0.66]) cv.drawOval(CK.XYWHRect(gx - R * k, gy - R, 2 * R * k, 2 * R), l);
    cv.drawLine(gx, gy - R, gx, gy + R, l);
    for (const t of [-0.6, -0.3, 0, 0.3, 0.6]) { const y = gy + R * t, hw = Math.sqrt(1 - t * t) * R; cv.drawLine(gx - hw, y, gx + hw, y, l); }
    const glow = new CK.Paint();
    glow.setShader(CK.Shader.MakeRadialGradient([215, H / 2], 260, [c(TEAL, 0.25), c(TEAL, 0)], null, CK.TileMode.Clamp));
    cv.drawRect(CK.XYWHRect(0, 0, W, H), glow);

    drawMark(cv, 330 / MARK_H, 215, H / 2 + 5);

    const bold = CK.Typeface.MakeTypefaceFromData(fs.readFileSync('/System/Library/Fonts/Supplemental/Arial Bold.ttf'));
    const reg = CK.Typeface.MakeTypefaceFromData(fs.readFileSync('/System/Library/Fonts/Supplemental/Arial.ttf'));
    const white = new CK.Paint(); white.setAntiAlias(true); white.setColor(c('#FFFFFF'));
    const soft = new CK.Paint(); soft.setAntiAlias(true); soft.setColor(c('#C9D6EA'));
    const accent = new CK.Paint(); accent.setAntiAlias(true); accent.setColor(c(GREEN));
    const X = 410;
    cv.drawText('LatCam', X, 200, white, new CK.Font(bold, 92));
    cv.drawText('GPS Camera & Timestamp', X, 252, accent, new CK.Font(bold, 34));
    cv.drawText('Address, coordinates, date & time on every photo,', X, 312, soft, new CK.Font(reg, 25));
    cv.drawText('with tamper-evident verification.', X, 346, soft, new CK.Font(reg, 25));

    // feature chips
    const chipFont = new CK.Font(bold, 20);
    let x = X;
    for (const label of ['Address & GPS', 'Date & time', 'Verify photos']) {
      const ids = chipFont.getGlyphIDs(label);
      const wd = chipFont.getGlyphWidths(ids).reduce((a, b) => a + b, 0) + 32;
      const chip = new CK.Paint(); chip.setAntiAlias(true); chip.setColor(c(TEAL, 0.16));
      cv.drawRRect(CK.RRectXY(CK.XYWHRect(x, 385, wd, 42), 21, 21), chip);
      const st = new CK.Paint(); st.setAntiAlias(true); st.setStyle(CK.PaintStyle.Stroke); st.setStrokeWidth(1.5); st.setColor(c(TEAL, 0.55));
      cv.drawRRect(CK.RRectXY(CK.XYWHRect(x, 385, wd, 42), 21, 21), st);
      cv.drawText(label, x + 16, 413, white, chipFont);
      x += wd + 12;
    }
    save(s, 'playstore-feature-graphic-1024x500.png');
  }

  // Preview sheet: icon + masked adaptive + mono + splash on dark
  {
    const W = 1600, H = 560, s = CK.MakeSurface(W, H), cv = s.getCanvas();
    cv.clear(c('#2A2F3A'));
    const tile = (x, draw) => { cv.save(); cv.translate(x, 60); draw(); cv.restore(); };
    const S = 360;
    tile(40, () => {
      cv.save(); cv.clipRRect(CK.RRectXY(CK.XYWHRect(0, 0, S, S), S * 0.22, S * 0.22), CK.ClipOp.Intersect, true);
      drawBackground(cv, S); drawMark(cv, 0.96 * S / 1024, S / 2, S / 2 + 4); cv.restore();
    });
    tile(440, () => {
      cv.save(); cv.clipRRect(CK.RRectXY(CK.XYWHRect(0, 0, S, S), S / 2, S / 2), CK.ClipOp.Intersect, true);
      drawBackground(cv, S); drawMark(cv, (S * 0.6) / MARK_H, S / 2, S / 2 + 2); cv.restore();
    });
    tile(840, () => {
      const p = new CK.Paint(); p.setColor(c('#3B4A3F')); p.setAntiAlias(true);
      cv.drawCircle(S / 2, S / 2, S / 2, p);
      drawMark(cv, (S * 0.6) / MARK_H, S / 2, S / 2 + 2, { mono: true });
    });
    tile(1240, () => {
      const p = new CK.Paint(); p.setColor(c(DARK));
      cv.drawRect(CK.XYWHRect(0, -40, 320, 480), p);
      drawMark(cv, 140 / MARK_H, 160, 200);
    });
    save(s, 'preview.png');
  }
});
