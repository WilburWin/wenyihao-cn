window.createBilliardsArt = function(g, ctx, rolling, BALL_COLORS, drawStripe, drawNumber, drawCueSpots) {
  "use strict";
  const C = window.BilliardsCore, R = window.BilliardsRolling, { POCKETS, clamp } = C, tau = Math.PI * 2;
  function circle(c, x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function rect(c, x, y, w, h, r, color) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = color;
    c.fill();
  }
  function paint(z, colors) {
    colors.forEach((s, i) => z.addColorStop(i / (colors.length - 1), s));
    return z;
  }
  function linear(c, x, y, u, v, ...colors) {
    return paint(c.createLinearGradient(x, y, u, v), colors);
  }
  function radial(c, x, y, d, ...colors) {
    return paint(c.createRadialGradient(x, y, 0, x, y, d), colors);
  }
  function poly(c, coords, fill) {
    c.beginPath();
    coords.forEach(([x, y]) => c.lineTo(x, y));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function line(c, x, y, a, b, col, w = 1) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  function tableArt() {
    let seed = 2357;
    const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
    g.save();
    g.shadowColor = "#000c";
    g.shadowBlur = 22;
    g.shadowOffsetY = 11;
    rect(g, 65, 47, 1470, 806, 62, "#080606");
    g.restore();
    rect(g, 66, 48, 1468, 797, 62, linear(g, 80, 40, 1250, 855, "#d6b07c", "#683a23", "#a76c45", "#3f251b", "#cab080"));
    rect(g, 69, 51, 1462, 791, 60, linear(g, 0, 51, 0, 842, "#8e5431", "#44231c", "#6d3820", "#40241a", "#7b462c"));
    g.save();
    g.clip();
    for (let i = 0; i < 1650; i++) {
      const y = 50 + rand() * 792;
      g.beginPath();
      g.moveTo(64, y);
      g.bezierCurveTo(531, y + rand() * 23 - 10, 704, y - rand() * 23, 1540, y + rand() * 8);
      g.strokeStyle = i % 2 ? "#ffc3891e" : "#12050938";
      g.lineWidth = rand() * 2;
      g.stroke();
    }
    g.restore();
    for (const [pad, col] of [[7, "#130c0b"], [9, "#efcb867f"], [36, "#cda86788"], [39, "#1c100e"]]) {
      rect(g, 65 + pad, 47 + pad, 1470 - pad * 2, 798 - pad * 2, Math.max(22, 62 - pad), "#0000");
      g.strokeStyle = col;
      g.lineWidth = 1.8;
      g.stroke();
    }
    rect(g, 107, 90, 1386, 720, 36, radial(g, 785, 369, 838, "#218878", "#197665", "#116357", "#0b4d45"));
    g.save();
    g.clip();
    for (let i = 0; i < 118e3; i++) {
      g.fillStyle = i % 2 ? "#bddfc515" : "#062c2824";
      g.fillRect(108 + rand() * 1383, 90 + rand() * 720, rand() * 2 + 0.65, rand() * 1.5 + 0.5);
    }
    g.restore();
    for (const mouth of mouths) pocketArt(mouth, rand);
    for (const rail of C.CUSHIONS) if (rail.kind === "rail") cushionArt(rail);
    const diamond = (x, y) => poly(g, [[x, y - 5], [x + 4, y], [x, y + 5], [x - 4, y]], "#f2dbac");
    for (let i = 1; i < 8; i++) if (i !== 4) for (const y of [71, 821]) diamond(135 + i * 166.25, y);
    for (let i = 1; i <= 3; i++) for (const x of [88, 1512]) diamond(x, 118 + i * 166);
    line(g, 467.5, 118, 467.5, 782, "#ddf9d437", 1.4);
    for (const x of [467.5, 1132.5]) circle(g, x, 450, 4, "#eef9d188");
    g.save();
    g.translate(800, 455);
    g.fillStyle = "#c7e4ce1a";
    g.textAlign = "center";
    g.font = "italic bold 43px Georgia";
    g.fillText("Midnight", 0, -28);
    g.font = "17px Georgia";
    g.fillText("B I L L I A R D S", 0, 7);
    g.restore();
  }
  function ball(b, q = rolling.orientation(b.id), scale = 1, alpha = 1) {
    const x = b.x, y = b.y, r = b.r;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
    circle(ctx, x, y, r, b.id === 0 || b.id > 8 ? "#fff9ea" : BALL_COLORS[b.id]);
    ctx.clip();
    if (b.id > 8) drawStripe(b, q);
    if (b.id === 0) drawCueSpots(b, q);
    else {
      drawNumber(b, q, false);
      drawNumber(b, q, true);
    }
    circle(ctx, x, y, r, radial(ctx, x - 4, y - 7, 25, "#fff5", "#fff1", "#0000", "#0610103d", "#030908b3", "#d6f3ef77"));
    ctx.save();
    ctx.translate(x - 4, y - 9);
    ctx.rotate(-0.24);
    rect(ctx, -4, -1.6, 7.5, 3.5, 1.6, "#fffef3e0");
    rect(ctx, 4.6, -1.5, 2.6, 3, 1, "#fff9");
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, 14, 0.7, 1.76);
    ctx.strokeStyle = "#effff855";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  function shadow(b) {
    ctx.save();
    ctx.translate(b.x + 2, b.y + 9);
    ctx.scale(1, 0.75);
    circle(ctx, 0, 0, 23, radial(ctx, 0, 0, 23, "#00120ce6", "#02140fb0", "#00191000"));
    ctx.restore();
  }
  function cueStick(a, theta, spin, distance, opacity = 1) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(theta);
    ctx.translate(-16 - distance, spin.x * 7);
    ctx.globalAlpha = opacity;
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 8;
    ctx.shadowColor = "#0008";
    poly(ctx, [[-600, -10], [0, -5], [0, 5], [-600, 10]], linear(ctx, 0, -9, 0, 10, "#936339", "#edc486", "#fff2c7", "#d6944a", "#704029"));
    ctx.shadowColor = "transparent";
    poly(ctx, [[-600, -10], [-271, -7.5], [-223, 0], [-271, 7.5], [-600, 10]], linear(ctx, 0, -9, 0, 10, "#110d08", "#824830", "#c58e61", "#352013", "#0b110e"));
    for (const x of [-348, -337, -290, -276]) rect(ctx, x, -8, 3, 16, 1, "#e4c581");
    rect(ctx, -23, -5.25, 19, 10.5, 1, linear(ctx, 0, -5, 0, 5, "#b49e75", "#fff9d7", "#b8a179"));
    rect(ctx, -5, -5.5, 5, 11, 2, "#7cabb8");
    ctx.restore();
  }
  // Draw every opening in its own rail coordinates, with +y facing the cloth.
  // The back edge also clips the ball as it rolls below the leather.
  const mouths = POCKETS.map((p) => {
    const { left, right, top, bottom, cx, cy } = C.TABLE, side = p.type === "side";
    const sx = p.x > cx ? -1 : 1, sy = p.y > cy ? -1 : 1;
    const x = side ? cx : sx > 0 ? left : right, y = sy > 0 ? top : bottom;
    const matrix = new DOMMatrix([sx, 0, 0, sy, x, y]);
    const back = side ? "M-51 -23 C-40 -23 -39 -45 0 -45 S40 -23 51 -23" : "M-25 20 C-46 -1 -37 -35 -9 -36 Q7 -37 20 -25";
    const opening = new Path2D(back + (side ? " C41 -17 39 12 0 12 S-41 -17 -51 -23Z" : " C29 -17 36 -12 33 1 C30 16 16 30 1 33 C-12 36 -17 29 -25 20Z"));
    const mask = new Path2D();
    mask.addPath(new Path2D(back + (side ? " L40 -2 Q39 0 44 0 H100 V110 H-100 V0 H-44 Q-39 0 -40 -2Z" : " L45 -3 Q48 0 53 0 H110 V110 H0 V53 Q0 48 -3 45Z")), matrix);
    return { p, side, matrix, opening, mask, back: new Path2D(back), nx: side ? 0 : -sx * Math.SQRT1_2, ny: -sy * (side ? 1 : Math.SQRT1_2) };
  });
  function pocketArt({ side, matrix, opening, back }, rand) {
    g.save();
    g.transform(matrix.a, 0, 0, matrix.d, matrix.e, matrix.f);
    g.lineJoin = "round";
    g.lineCap = "round";
    const stroke = (path, col, w) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.stroke(path);
    };
    const fill = (path, col) => {
      g.fillStyle = col;
      g.fill(path);
    };
    const plate = new Path2D(side ? "M-62 -25 L-60 -54 Q-60 -59 -54 -59 H54 Q60 -59 60 -54 L62 -25 L48 -20 H-48Z" : "M-60 55 V-5 Q-60 -59 -6 -59 H55 Q59 -59 59 -55 V-25 L20 -20 L-20 20 L-25 59 H-55 Q-60 59 -60 55Z");
    const seam = new Path2D(side ? "M-56 -30 L-54 -51 Q-54 -53 -51 -53 H51 Q54 -53 54 -51 L56 -30" : "M-31 53 H-51 Q-54 53 -54 50 V-5 Q-54 -53 -6 -53 H50 Q53 -53 53 -50 V-31");
    // Inset leather, with the stitching kept on the frame, not on the playfield.
    stroke(plate, "#160e0ae0", 4);
    fill(plate, linear(g, -30, -55, side ? -30 : 42, side ? -19 : 18, "#504034", "#372b24", "#211b18", "#151312"));
    stroke(plate, "#d2af8155", 1.2);
    g.save();
    g.clip(plate);
    for (let i = 0; i < 2900; i++) {
      g.fillStyle = i % 2 ? "#ffefcf12" : "#09050433";
      g.fillRect(rand() * 126 - 63, rand() * (side ? 42 : 120) - 60, 1.15, 0.8);
    }
    g.restore();
    stroke(seam, "#120e0b88", 1.9);
    g.setLineDash([2.5, 3]);
    stroke(seam, "#d9ad7788", 0.95);
    g.setLineDash([]);
    g.save();
    g.shadowBlur = 18;
    g.shadowColor = "#011512dc";
    fill(opening, "#05120f");
    g.restore();
    stroke(opening, "#08241f99", 4);
    stroke(opening, "#55837277", 1.5);
    stroke(back, "#17120f", 8);
    stroke(back, linear(g, -40, -45, 30, -23, "#58493c", "#806955", "#44372e"), 4.5);
    fill(opening, linear(g, 0, side ? -45 : -36, side ? 0 : 24, side ? 13 : 30, "#342e27", "#161713", "#0a0c0b", "#030605", "#0d1713"));
    g.save();
    g.clip(opening);
    const x = side ? 0 : 1, y = side ? -8 : 1;
    circle(g, x, y, 49, radial(g, x, y, 49, "#010202", "#010303", "#010303ed", "#02040385", "#03060400"));
    stroke(opening, "#0005", 3);
    g.restore();
    g.restore();
  }
  function cushionArt(rail) {
    const { x1, y1, x2, y2 } = rail, vertical = x1 === x2;
    const length = Math.hypot(x2 - x1, y2 - y1), jaws = C.CUSHIONS.filter((s) => s.kind === "jaw");
    // Project the two matching jaw tips onto this rail, including the reverse bevel at a side pocket.
    function end(x, y) {
      const j = jaws.find((s) => Math.hypot(s.x1 - x, s.y1 - y) < 2);
      return vertical ? j.y2 - y1 : j.x2 - x1;
    }
    const a = end(x1, y1), b = end(x2, y2), d = C.JAW_DEPTH;
    g.save();
    if (vertical) g.transform(0, 1, x1 < C.TABLE.cx ? 1 : -1, 0, x1, y1);
    else g.transform(1, 0, 0, y1 < C.TABLE.cy ? 1 : -1, x1, y1);
    const face = new Path2D();
    face.moveTo(a, -d - 2);
    face.lineTo(a, -d);
    face.lineTo(a * 0.15, -4);
    face.quadraticCurveTo(1, 0, 6, 0);
    face.lineTo(length - 6, 0);
    face.quadraticCurveTo(length - 1, 0, length + (b - length) * 0.15, -4);
    face.lineTo(b, -d);
    face.lineTo(b, -d - 2);
    const shape = new Path2D(face);
    shape.closePath();
    g.shadowBlur = 12;
    g.shadowOffsetY = 4;
    g.shadowColor = "#00160ec7";
    g.fillStyle = linear(g, 0, 0, 0, -26, "#0c372f", "#248572", "#247964", "#134f45");
    g.fill(shape);
    g.shadowColor = "transparent";
    g.clip(shape);
    g.lineJoin = "round";
    g.strokeStyle = "#103e35aa";
    g.lineWidth = 6.5;
    g.stroke(face);
    g.translate(0, -3.6);
    g.strokeStyle = "#83ceb064";
    g.lineWidth = 1.55;
    g.stroke(face);
    g.translate(0, 3.6);
    for (const [x, t] of [[0, a], [length, b]]) {
      const dir = x === 0 ? 1 : -1;
      const grad = linear(g, x, -5, x + dir * 19, -5, "#04261fab", "#072a222e", "#092e2700");
      g.save();
      g.transform(1, 0, (x - t) / d, 1, 0, 0);
      g.fillStyle = grad;
      g.fillRect(x - 29, -28, 58, 30);
      g.restore();
    }
    line(g, a, -25, b, -25, "#041916", 3);
    g.restore();
  }
  const dropTime = 0.26;
  function drawDrop({ p, b, q, t, x, y }, clock) {
    const k = clamp((clock - t) / dropTime, 0, 1), { nx, ny, mask } = mouths[p.id];
    const roll = 1 - (1 - k) ** 4, depth = k * k, travel = 47 * depth;
    const dx = (p.x - x) * roll + nx * travel, dy = (p.y - y) * roll + ny * travel;
    const distance = Math.hypot(dx, dy), half = distance / (2 * b.r), s = Math.sin(half) / (distance || 1);
    const pose = R.product({ x: -dy * s, y: dx * s, z: 0, w: Math.cos(half) }, q), scale = 1 - 0.31 * depth;
    const pos = { ...b, x: x + dx, y: y + dy };
    const fade = clamp((k - 0.58) / 0.39, 0, 1), light = 1 - fade * fade * (3 - 2 * fade);
    if (!light) return;
    ctx.save();
    ctx.clip(mask);
    ctx.globalAlpha = 1 - roll;
    shadow(pos);
    ctx.globalAlpha = 1;
    ball(pos, pose, scale, light);
    const r = b.r * scale, shade = linear(ctx, pos.x - nx * r, pos.y - ny * r, pos.x + nx * r, pos.y + ny * r, "#03070655", "#030605bd", "#020404fa");
    ctx.globalAlpha = light * clamp(2.1 * depth + 0.1 * k, 0, 1);
    circle(ctx, pos.x, pos.y, r + 0.6, shade);
    ctx.restore();
  }
  const openings = new Path2D();
  for (const mouth of mouths) openings.addPath(mouth.opening, mouth.matrix);
  function clipKitchen() {
    ctx.beginPath();
    ctx.rect(C.TABLE.left, C.TABLE.top, C.HEAD_STRING_X - C.TABLE.left, C.TABLE.height);
    ctx.clip();
    const cloth = new Path2D(openings);
    cloth.rect(0, 0, C.WORLD_W, C.WORLD_H);
    ctx.clip(cloth, "evenodd");
  }
  function drawTrail(trail) {
    for (let i = 1; i < trail.length; i++) line(ctx, trail[i - 1].x, trail[i - 1].y, trail[i].x, trail[i].y, `rgba(239,249,230,${0.13 * i / trail.length})`, 2 + 15 * i / trail.length);
  }
  function flash(e, k) {
    ctx.save();
    ctx.globalAlpha = (1 - k) ** 2;
    const r = 4 + k * 13;
    circle(ctx, e.x, e.y, r, radial(ctx, e.x, e.y, r, "#fff8d99c", "#f9dfaa00"));
    if (e.t === "cue") for (let i = 0; i < 10; i++) circle(ctx, e.x + Math.cos(i * 3.6) * k * 34, e.y + Math.sin(i * 3.6) * k * 31, 1.4, "#b7d5e1");
    ctx.restore();
  }
  return { tableArt, shadow, ball, cueStick, clipKitchen, drawDrop, dropTime, drawTrail, flash };
};
