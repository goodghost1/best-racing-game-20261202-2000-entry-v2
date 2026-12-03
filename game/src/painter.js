// Every pixel of Sunset Coast GP: the harbour scenery, the asphalt ribbon,
// the cars, the smoke and skid marks, and the whole HUD (lap, position,
// speed, standings, minimap, boost, start lights, results board).
import { clamp, lerp } from './seed.js';
import { TOTAL_LAPS, formatGap, formatLapTime, kmh, raceFraction } from './grandprix.js';
import { TRACK_HALF_WIDTH } from './circuit.js';

const SUNSET = ['#2b1b4d', '#7a2d5e', '#c94b4b', '#ff8c42'];
const ASPHALT = '#3a3f4a';
const ASPHALT_EDGE = '#f5f0e1';
const GRASS = '#4d8a4f';
const SAND = '#e8d29a';
const WATER = '#1d6f8e';

export function makePainter(canvas) {
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

// --- scenery ---------------------------------------------------------------

function drawGround(p, circuit, cam) {
  const { ctx } = p;
  const b = circuit.bounds;
  const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
  g.addColorStop(0, '#3f7a44');
  g.addColorStop(0.55, GRASS);
  g.addColorStop(1, '#5d9b52');
  ctx.fillStyle = g;
  ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);

  // The marina: water along the whole south edge, with a sandy beach.
  ctx.fillStyle = WATER;
  ctx.fillRect(b.minX, 1830, b.maxX - b.minX, b.maxY - 1830);
  ctx.fillStyle = SAND;
  ctx.fillRect(b.minX, 1790, b.maxX - b.minX, 44);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = b.minX + 120 + i * 130;
    const y = 1900 + ((i * 37) % 90);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 26, y - 7, x + 52, y);
    ctx.stroke();
  }
  // Buoys bobbing in the marina.
  for (const buoy of circuit.buoys) {
    ctx.fillStyle = '#ff5c1f';
    ctx.beginPath();
    ctx.arc(buoy.x, buoy.y, buoy.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(buoy.x - 1.5, buoy.y - buoy.r - 7, 3, 7);
  }

  // Cliff rock on the north edge.
  ctx.fillStyle = '#8d7d6b';
  ctx.beginPath();
  ctx.moveTo(b.minX, b.minY);
  ctx.lineTo(b.maxX, b.minY);
  ctx.lineTo(b.maxX, b.minY + 120);
  ctx.lineTo(b.minX, b.minY + 170);
  ctx.closePath();
  ctx.fill();
  void cam;
}

function drawHouses(p, circuit) {
  const { ctx } = p;
  for (const h of circuit.houses) {
    ctx.fillStyle = `hsl(${h.hue}, 55%, 62%)`;
    ctx.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
    ctx.fillStyle = '#5d3a2a';
    ctx.beginPath();
    ctx.moveTo(h.x - h.w / 2 - 4, h.y - h.h / 2);
    ctx.lineTo(h.x, h.y - h.h / 2 - 16);
    ctx.lineTo(h.x + h.w / 2 + 4, h.y - h.h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff8d6';
    ctx.fillRect(h.x - 8, h.y - 4, 7, 9);
    ctx.fillRect(h.x + 3, h.y - 4, 7, 9);
  }
}

function drawPalms(p, circuit) {
  const { ctx } = p;
  for (const palm of circuit.palms) {
    const s = palm.s;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(palm.x, palm.y);
    ctx.quadraticCurveTo(palm.x + palm.lean * 14, palm.y - 16 * s, palm.x + palm.lean * 22, palm.y - 26 * s);
    ctx.stroke();
    ctx.fillStyle = '#2f9e4f';
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + palm.lean;
      ctx.beginPath();
      ctx.ellipse(
        palm.x + palm.lean * 22 + Math.cos(a) * 13 * s,
        palm.y - 26 * s + Math.sin(a) * 7 * s,
        14 * s,
        5 * s,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(palm.x + palm.lean * 22, palm.y - 24 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighthouse(p, circuit) {
  const { ctx } = p;
  const L = circuit.lighthouse;
  ctx.fillStyle = '#f5f0e1';
  ctx.fillRect(L.x - 16, L.y - 86, 32, 86);
  ctx.fillStyle = '#e84a5f';
  ctx.fillRect(L.x - 16, L.y - 66, 32, 14);
  ctx.fillRect(L.x - 16, L.y - 34, 32, 14);
  ctx.fillStyle = '#2b2b3a';
  ctx.fillRect(L.x - 11, L.y - 100, 22, 16);
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath();
  ctx.arc(L.x, L.y - 92, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,226,122,0.18)';
  ctx.beginPath();
  ctx.moveTo(L.x, L.y - 92);
  ctx.lineTo(L.x + 190, L.y - 140);
  ctx.lineTo(L.x + 190, L.y - 44);
  ctx.closePath();
  ctx.fill();
}

// --- the road ---------------------------------------------------------------

function drawTrack(p, circuit) {
  const { ctx } = p;
  const pts = circuit.points;
  const n = circuit.count;
  // A ribbon path: forward along one edge of the road, back along the other,
  // then closed. (Tracing one edge and closing would fill the whole infield.)
  const ribbon = (half) => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const h = circuit.heading[idx];
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      const x = pts[idx][0] + nx * half;
      const y = pts[idx][1] + ny * half;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = n; i >= 0; i--) {
      const idx = i % n;
      const h = circuit.heading[idx];
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      ctx.lineTo(pts[idx][0] - nx * half, pts[idx][1] - ny * half);
    }
    ctx.closePath();
  };
  // One edge of the road, as an open path, for stroking edge lines.
  const edge = (half) => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const h = circuit.heading[idx];
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      const x = pts[idx][0] + nx * half;
      const y = pts[idx][1] + ny * half;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // Kerb glow under the asphalt, then the asphalt itself.
  ctx.fillStyle = '#c94b4b';
  ribbon(TRACK_HALF_WIDTH + 12);
  ctx.fill();
  ctx.fillStyle = ASPHALT;
  ribbon(TRACK_HALF_WIDTH);
  ctx.fill();

  // Edge lines.
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = 4;
  edge(TRACK_HALF_WIDTH - 7);
  ctx.stroke();
  edge(-(TRACK_HALF_WIDTH - 7));
  ctx.stroke();

  // Centre dashes, red-white like a coastal road.
  ctx.lineWidth = 5;
  for (let i = 0; i < n; i += 2) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    ctx.strokeStyle = i % 4 === 0 ? '#f5f0e1' : '#e84a5f';
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }

  // Red-white kerb blocks on the sharpest bends.
  for (let i = 0; i < n; i++) {
    if (circuit.bend[i] < 0.055) continue;
    const h = circuit.heading[i];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const side = circuit.bend[i] > 0.075 ? 1 : -1;
    ctx.fillStyle = Math.floor(i / 2) % 2 === 0 ? '#e84a5f' : '#f5f0e1';
    ctx.fillRect(
      pts[i][0] + nx * side * (TRACK_HALF_WIDTH + 2) - 7,
      pts[i][1] + ny * side * (TRACK_HALF_WIDTH + 2) - 7,
      14,
      14,
    );
  }

  // Boost pads: glowing cyan chevrons on the straights.
  for (const pad of circuit.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(25,184,196,0.85)';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 26 - 8, -58);
      ctx.lineTo(k * 26 + 12, 0);
      ctx.lineTo(k * 26 - 8, 58);
      ctx.lineTo(k * 26 - 20, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Start/finish line: checkers across the road at the start sample.
  const s = circuit.startIndex;
  const h = circuit.heading[s];
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  for (let k = -5; k < 5; k++) {
    for (let r = -1; r < 2; r++) {
      ctx.fillStyle = (k + r) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(
        pts[s][0] + nx * (k * 17) - 8 + Math.cos(h) * r * 12,
        pts[s][1] + ny * (k * 17) - 8 + Math.sin(h) * r * 12,
        17,
        12,
      );
    }
  }
}

// --- cars, smoke, skids -----------------------------------------------------

function drawCar(p, car, isPlayer) {
  const { ctx } = p;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 21, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: a low wedge with a nose that reads at a glance.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(12, -11);
  ctx.lineTo(-14, -12);
  ctx.lineTo(-20, -7);
  ctx.lineTo(-20, 7);
  ctx.lineTo(-14, 12);
  ctx.lineTo(12, 11);
  ctx.closePath();
  ctx.fill();
  // Cabin + stripe.
  ctx.fillStyle = 'rgba(20,24,38,0.85)';
  ctx.beginPath();
  ctx.ellipse(-2, 0, 9, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-14, -2, 26, 3);
  // Wheels.
  ctx.fillStyle = '#14141c';
  ctx.fillRect(12, -14, 9, 5);
  ctx.fillRect(12, 9, 9, 5);
  ctx.fillRect(-16, -14, 9, 5);
  ctx.fillRect(-16, 9, 9, 5);
  // Number roundel on the roof.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-2, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.index + 1), -2, 0.5);
  if (isPlayer) {
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Boost flame.
  if (car.boost > 0) {
    const bx = car.x - Math.cos(car.angle) * 26;
    const by = car.y - Math.sin(car.angle) * 26;
    ctx.fillStyle = '#19b8c4';
    ctx.beginPath();
    ctx.arc(bx, by, 7 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkids(p, skids) {
  const { ctx } = p;
  ctx.strokeStyle = 'rgba(20,20,28,0.4)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.globalAlpha = clamp(s.life, 0, 0.5);
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawSmoke(p, puffs) {
  const { ctx } = p;
  for (const puff of puffs) {
    ctx.globalAlpha = clamp(puff.life * 0.5, 0, 0.45);
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- HUD --------------------------------------------------------------------

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(16,18,32,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawLights(p, race) {
  if (race.phase !== 'lights') return;
  const { ctx, canvas } = p;
  const cx = canvas.width / 2;
  const y = 92;
  panel(ctx, cx - 108, y - 26, 216, 52, 0.82);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < race.lightsLit ? '#ff2e2e' : '#3a0d0d';
    ctx.beginPath();
    ctx.arc(cx - 64 + i * 64, y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GET READY', cx, y + 44);
}

function drawHud(p, race, drivers, circuit, player) {
  const { ctx, canvas } = p;
  const W = canvas.width;
  const H = canvas.height;
  const gap = race.gaps.get(7) || { position: 8, gapToLeader: 0 };

  // Top-left: position + lap, big enough to read at a glance.
  panel(ctx, 16, 16, 218, 96, 0.78);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`P${gap.position}`, 30, 62);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('/ 8', 108, 60);
  ctx.fillStyle = '#c9d4e8';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 30, 94);
  ctx.fillStyle = '#19b8c4';
  ctx.fillRect(30, 100, 190 * raceFraction(race, drivers, circuit), 5);

  // Top-right: standings.
  panel(ctx, W - 236, 16, 220, 196, 0.78);
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('STANDINGS', W - 222, 38);
  ctx.font = '13px sans-serif';
  race.order.forEach((d, i) => {
    const y = 60 + i * 18;
    const g = race.gaps.get(d.index);
    ctx.fillStyle = d.color;
    ctx.fillRect(W - 222, y - 9, 10, 10);
    ctx.fillStyle = d.index === 7 ? '#ffe27a' : '#fff';
    ctx.font = d.index === 7 ? 'bold 13px sans-serif' : '13px sans-serif';
    ctx.fillText(`${i + 1}  ${d.name}`, W - 206, y);
    ctx.fillStyle = '#c9d4e8';
    ctx.textAlign = 'right';
    ctx.fillText(i === 0 ? 'Leader' : formatGap(g ? g.gapToLeader : 0), W - 30, y);
    ctx.textAlign = 'left';
  });

  // Bottom-right: speed + boost.
  panel(ctx, W - 236, H - 118, 220, 102, 0.78);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(player.speed)), W - 62, H - 62);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#c9d4e8';
  ctx.fillText('km/h', W - 30, H - 62);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#19b8c4';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('BOOST', W - 222, H - 42);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(W - 222, H - 34, 192, 8);
  ctx.fillStyle = player.boostMeter >= 100 ? '#ffe27a' : '#19b8c4';
  ctx.fillRect(W - 222, H - 34, 192 * clamp(player.boostMeter / 100, 0, 1), 8);
  if (player.boostMeter >= 100) {
    ctx.fillStyle = '#ffe27a';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SPACE = BOOST', W - 222, H - 52);
  }

  // Bottom-left: lap times + hint.
  panel(ctx, 16, H - 118, 250, 102, 0.78);
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('LAP TIMES', 30, H - 92);
  ctx.fillStyle = '#fff';
  ctx.font = '13px sans-serif';
  ctx.fillText(`LAST  ${formatLapTime(player.lastLap)}`, 30, H - 68);
  ctx.fillText(`BEST  ${formatLapTime(player.bestLap)}`, 30, H - 46);
  ctx.fillStyle = '#c9d4e8';
  ctx.font = '12px sans-serif';
  ctx.fillText('Arrows / WASD drive · Space boost · R restart', 30, H - 26);

  // Minimap, bottom-centre.
  const mw = 250;
  const mh = 132;
  const mx = (W - mw) / 2;
  const my = H - mh - 14;
  panel(ctx, mx - 8, my - 8, mw + 16, mh + 16, 0.72);
  const b = circuit.bounds;
  const sx = (x) => mx + ((x - b.minX) / (b.maxX - b.minX)) * mw;
  const sy = (y) => my + ((y - b.minY) / (b.maxY - b.minY)) * mh;
  ctx.strokeStyle = '#f5f0e1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  circuit.points.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(sx(pt[0]), sy(pt[1]));
    else ctx.lineTo(sx(pt[0]), sy(pt[1]));
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (const d of drivers) {
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(sx(d.x), sy(d.y), d.index === 7 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (d.index === 7) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawTitle(p, race) {
  if (race.phase !== 'lights' || race.phaseTime > 0.4) return;
  const { ctx, canvas } = p;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,18,32,0.55)';
  ctx.fillRect(0, canvas.height / 2 - 118, canvas.width, 96);
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('SUNSET COAST GP', canvas.width / 2, canvas.height / 2 - 62);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Harbour circuit · 3 laps · 8 drivers · first to the line wins', canvas.width / 2, canvas.height / 2 - 34);
}

function drawResults(p, race) {
  if (race.phase !== 'finished' || !race.boardShown) return;
  const { ctx, canvas } = p;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = 'rgba(10,12,24,0.62)';
  ctx.fillRect(0, 0, W, H);
  const bw = 520;
  const bh = 420;
  const bx = (W - bw) / 2;
  const by = (H - bh) / 2;
  panel(ctx, bx, by, bw, bh, 0.96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('SUNSET COAST GP — RESULTS', W / 2, by + 52);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#c9d4e8';
  const playerRow = race.results.find((r) => r.isPlayer);
  ctx.fillText(
    playerRow ? `You finished P${playerRow.position} of 8 — press R to race again` : 'Press R to race again',
    W / 2,
    by + 78,
  );
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px sans-serif';
  race.results.forEach((r, i) => {
    const y = by + 112 + i * 34;
    ctx.fillStyle = r.color;
    ctx.fillRect(bx + 36, y - 11, 12, 12);
    ctx.fillStyle = r.isPlayer ? '#ffe27a' : '#fff';
    ctx.font = r.isPlayer ? 'bold 16px sans-serif' : '15px sans-serif';
    ctx.fillText(`${r.position}`, bx + 60, y + 2);
    ctx.fillText(r.name + (r.isPlayer ? '  (YOU)' : ''), bx + 92, y + 2);
    ctx.fillStyle = '#c9d4e8';
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${formatLapTime(r.bestLap)}`, bx + bw - 36, y + 2);
    ctx.textAlign = 'left';
  });
  void lerp;
}

// --- the frame ---------------------------------------------------------------

export function drawFrame(p, world) {
  const { ctx, canvas } = p;
  const { circuit, drivers, race, skids, puffs, camera } = world;
  ctx.save();
  // Sunset sky wash at the canvas edges, then the camera transform.
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, SUNSET[0]);
  sky.addColorStop(0.5, SUNSET[1]);
  sky.addColorStop(1, SUNSET[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2 - camera.x, canvas.height / 2 - camera.y);
  drawGround(p, circuit, camera);
  drawHouses(p, circuit);
  drawPalms(p, circuit);
  drawLighthouse(p, circuit);
  drawTrack(p, circuit);
  drawSkids(p, skids);
  // Cars furthest back first, so the leader draws on top in a pack.
  const sorted = [...drivers].sort((a, b) => a.totalProgress - b.totalProgress);
  for (const d of sorted) drawCar(p, d, d.index === 7);
  drawSmoke(p, puffs);
  ctx.restore();
  drawHud(p, race, drivers, circuit, drivers[7]);
  drawLights(p, race);
  drawTitle(p, race);
  drawResults(p, race);
}
