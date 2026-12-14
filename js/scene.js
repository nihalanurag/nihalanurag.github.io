/* One generated city tile, and what each sensor makes of it.

   Coordinates: x runs east, y runs south, z is up, all in cells. One cell is about 3.3 m, and heights
   use the same scale, so every angle below is a true angle. Each sensor has a stated position
   (GEOMETRY), and its picture is computed from that position rather than painted.

   Everything is deterministic for a given seed and touches no DOM except to make canvases. */
(function (root) {
    'use strict';

    var TAU = Math.PI * 2, RAD = Math.PI / 180;
    var GND = 0, ROAD = 1, BLD = 2, VEG = 3, WAT = 4;
    var ROOFS = [[214, 210, 200], [184, 178, 166], [190, 108, 76], [138, 150, 164], [228, 224, 214], [118, 122, 130]];
    var CLASS_COLOURS = [[236, 231, 218], [124, 124, 132], [212, 72, 60], [72, 158, 84], [58, 120, 200]];
    var METRE = 0.3;        /* cells per metre */

    var GEOMETRY = {
        sun: { azimuth: 150, elevation: 40 },       /* degrees clockwise from north, degrees above the horizon: a mid-morning pass */
        radar: { incidence: 38 },                   /* degrees from vertical; the satellite is west of the tile and looks east */
        lidar: { altitude: 56, halfAngle: 45 }      /* cells above ground, degrees either side of nadir; the flight line runs north-south over the middle */
    };

    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    function rng(seed) {
        var a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) | 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function makeCanvas(w, h) {
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
    }

    /* Roads on an irregular grid, blocks filled with buildings or parks, and a river with bridges.
       cls = class per cell, hgt = height in metres, bid = building id (0 = none), top = surface height in cells. */
    function makeCity(GW, GH, seed) {
        var R = rng(seed), N = GW * GH, RW = 2, xs = [], ys = [], x, y, i, j, k, q, xx, yy;
        var cls = new Uint8Array(N), hgt = new Float32Array(N), bid = new Uint16Array(N);
        var tone = new Float32Array(N), brg = new Uint8Array(N), buildings = [], parks = 0, nb = 0;
        for (i = 0; i < N; i++) tone[i] = R();
        for (x = 7 + (R() * 8 | 0); x < GW - 6; x += 15 + (R() * 14 | 0)) xs.push(x);
        for (y = 6 + (R() * 6 | 0); y < GH - 5; y += 12 + (R() * 10 | 0)) ys.push(y);

        function plant(xa, ya, w, d) {
            for (var b = ya; b < ya + d; b++) for (var a = xa; a < xa + w; a++) {
                var c = b * GW + a; cls[c] = VEG; hgt[c] = R() < 0.5 ? 1.5 + R() * 3 : 0.3;
            }
        }

        var xb = [-RW].concat(xs, [GW]), yb = [-RW].concat(ys, [GH]);
        for (j = 0; j < yb.length - 1; j++) for (i = 0; i < xb.length - 1; i++) {
            var x0 = xb[i] + RW, x1 = xb[i + 1] - 1, y0 = yb[j] + RW, y1 = yb[j + 1] - 1;
            if (x1 - x0 < 4 || y1 - y0 < 4) continue;
            if (R() < 0.15) { parks++; plant(x0, y0, x1 - x0 + 1, y1 - y0 + 1); continue; }
            y = y0 + 1;
            while (y <= y1 - 2) {
                var d = Math.min(3 + (R() * 4 | 0), y1 - y);
                x = x0 + 1;
                while (x <= x1 - 2) {
                    var w = Math.min(3 + (R() * 6 | 0), x1 - x);
                    if (R() < 0.85) {
                        nb++;
                        var h = 3 + R() * R() * 24;
                        for (yy = y; yy < y + d; yy++) for (xx = x; xx < x + w; xx++) { k = yy * GW + xx; cls[k] = BLD; hgt[k] = h; bid[k] = nb; }
                        buildings.push({ id: nb, x: x, y: y, w: w, d: d, z: h * METRE, roof: ROOFS[nb % ROOFS.length] });
                    } else plant(x, y, w, d);
                    x += w + 1 + (R() < 0.35 ? 1 : 0);
                }
                y += d + 1 + (R() < 0.35 ? 1 : 0);
            }
        }
        for (i = 0; i < xs.length; i++) for (yy = 0; yy < GH; yy++) for (j = 0; j < RW; j++) { q = yy * GW + xs[i] + j; cls[q] = ROAD; hgt[q] = 0; bid[q] = 0; }
        for (i = 0; i < ys.length; i++) for (xx = 0; xx < GW; xx++) for (j = 0; j < RW; j++) { q = (ys[i] + j) * GW + xx; cls[q] = ROAD; hgt[q] = 0; bid[q] = 0; }

        var c0 = GH * (0.38 + R() * 0.24), amp = GH * (0.05 + R() * 0.05), fr = (1 + R() * 1.3) * Math.PI / GW;
        var ph = R() * TAU, sl = (R() - 0.5) * 0.2, half = 3 + R() * 2.5;
        for (x = 0; x < GW; x++) {
            var mid = c0 + amp * Math.sin(x * fr + ph) + sl * (x - GW / 2), onRoad = false;
            for (i = 0; i < xs.length; i++) if (x >= xs[i] && x < xs[i] + RW) onRoad = true;
            for (y = Math.floor(mid - half - 2); y <= Math.ceil(mid + half + 2); y++) {
                if (y < 0 || y >= GH) continue;
                k = y * GW + x;
                if (Math.abs(y - mid) <= half) {
                    if (onRoad) { cls[k] = ROAD; brg[k] = 1; } else cls[k] = WAT;
                    hgt[k] = 0; bid[k] = 0;
                } else if (cls[k] !== ROAD) { cls[k] = VEG; hgt[k] = tone[k] < 0.4 ? 1.5 + tone[k] * 4 : 0.3; bid[k] = 0; }
            }
        }
        /* A building the river has bitten into is removed whole, so every footprint stays a rectangle. */
        buildings = buildings.filter(function (b) {
            var whole = true, a, c, cell;
            for (c = b.y; c < b.y + b.d && whole; c++) for (a = b.x; a < b.x + b.w; a++) if (bid[c * GW + a] !== b.id) { whole = false; break; }
            if (whole) return true;
            for (c = b.y; c < b.y + b.d; c++) for (a = b.x; a < b.x + b.w; a++) {
                cell = c * GW + a;
                if (bid[cell] === b.id) { cls[cell] = VEG; hgt[cell] = 0.3; bid[cell] = 0; }
            }
            return false;
        });
        var top = new Float32Array(N);
        for (k = 0; k < N; k++) top[k] = cls[k] === BLD || (cls[k] === VEG && hgt[k] > 1) ? hgt[k] * METRE : 0;
        var city = { GW: GW, GH: GH, cls: cls, hgt: hgt, bid: bid, tone: tone, brg: brg, top: top, buildings: buildings, bridges: xs.length, parks: parks };
        sunlight(city);
        return city;
    }

    /* ---------- Optical: a camera looking straight down, lit by the sun ---------- */

    /* Unit vector from the ground toward the sun. */
    function sunVector() {
        var az = GEOMETRY.sun.azimuth * RAD, el = GEOMETRY.sun.elevation * RAD;
        return { x: Math.cos(el) * Math.sin(az), y: -Math.cos(el) * Math.cos(az), z: Math.sin(el), hx: Math.sin(az), hy: -Math.cos(az), slope: Math.tan(el) };
    }

    /* Walk from (px, py) toward the sun and return the height below which that spot is in shadow. */
    function shadowHeight(c, px, py, selfId) {
        var s = sunVector(), h = 0, limit = 9 / s.slope + 1, t, cx, cy, k;
        for (t = 0.25; t < limit; t += 0.5) {
            cx = Math.floor(px + s.hx * t); cy = Math.floor(py + s.hy * t);
            if (cx < 0 || cy < 0 || cx >= c.GW || cy >= c.GH) break;
            k = cy * c.GW + cx;
            if (selfId && c.bid[k] === selfId) continue;
            if (c.top[k] - t * s.slope > h) h = c.top[k] - t * s.slope;
        }
        return h;
    }

    /* Cast shadows: per cell (at that cell's own surface height), and per wall of every building.
       A wall gets `facing`, the cosine between its normal and the sun (0 or less means it faces away),
       and the shadow height at each of its two ends. */
    function sunlight(c) {
        var s = sunVector(), N = c.GW * c.GH, shade = new Uint8Array(N), x, y, k;
        for (y = 0; y < c.GH; y++) for (x = 0; x < c.GW; x++) {
            k = y * c.GW + x;
            if (shadowHeight(c, x + 0.5, y + 0.5, c.bid[k]) > c.top[k] + 0.05) shade[k] = 1;
        }
        c.shade = shade;
        c.buildings.forEach(function (b) {
            var e = 0.05, xa = b.x, xb = b.x + b.w, ya = b.y, yb = b.y + b.d;
            function face(facing, ax, ay, bx, by) {
                return { facing: facing, a: facing > 0 ? shadowHeight(c, ax, ay, b.id) : b.z, b: facing > 0 ? shadowHeight(c, bx, by, b.id) : b.z };
            }
            b.walls = {
                xLo: face(-s.x, xa - e, ya + 0.1, xa - e, yb - 0.1), xHi: face(s.x, xb + e, ya + 0.1, xb + e, yb - 0.1),
                yLo: face(-s.y, xa + 0.1, ya - e, xb - 0.1, ya - e), yHi: face(s.y, xa + 0.1, yb + e, xb - 0.1, yb + e)
            };
        });
    }

    function optical(c) {
        var GW = c.GW, GH = c.GH, cls = c.cls, img = new ImageData(GW, GH), d = img.data;
        for (var k = 0; k < GW * GH; k++) {
            var t = c.tone[k], r, g, b;
            if (cls[k] === ROAD) { r = g = 96 + t * 14; b = r + 4; }
            else if (cls[k] === BLD) { var p = ROOFS[c.bid[k] % ROOFS.length], m = 0.92 + t * 0.12; r = p[0] * m; g = p[1] * m; b = p[2] * m; }
            else if (cls[k] === VEG) { var tall = c.top[k] > 0; r = (tall ? 46 : 86) + t * 22; g = (tall ? 92 : 128) + t * 26; b = (tall ? 46 : 66) + t * 14; }
            else if (cls[k] === WAT) { r = 34 + t * 8; g = 70 + t * 10; b = 104 + t * 12; }
            else { r = 186 + t * 20; g = 172 + t * 18; b = 146 + t * 16; }
            if (c.shade[k]) { r *= 0.46; g *= 0.48; b *= 0.56; }       /* skylight only, slightly blue */
            var o = k * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
        }
        return img;
    }

    /* ---------- SAR: a side-looking radar that makes its own illumination ---------- */

    /* Simulated one azimuth line at a time, on a grid `q` times finer than the city. The radar flies
       north-south, west of the tile, and looks east at GEOMETRY.radar.incidence from vertical. It sorts
       echoes by range, not by angle, so a scatterer at ground range x and height z lands at x - z * cot(incidence):
         layover        walls and roofs lean toward the sensor and pile onto the ground in front of them;
         double bounce  the corner where a lit wall meets the surface in front of it is the brightest line;
         shadow         whatever a ray at the incidence angle cannot reach returns nothing, only noise.
       Echoes add in power, and the whole image then carries multiplicative speckle. Output is in ground range. */
    function sar(c, seed, q) {
        q = q || 2;
        var GW = c.GW, GH = c.GH, FW = GW * q, FH = GH * q, cls = c.cls, bid = c.bid, R = rng(seed);
        var cot = 1 / Math.tan(GEOMETRY.radar.incidence * RAD);
        var I = new Float32Array(FW * FH), img = new ImageData(FW, FH), d = img.data, xf, yf, k, zz, s, v;
        var SIGMA = [0.14, 0.045, 0.07, 0.2, 0.012];        /* ground, road, roof, low vegetation, water */

        function echo(row, xr, power) {                      /* add power at fine ground-range position xr */
            var xi = Math.floor(xr), f = xr - xi;
            if (xi >= 0 && xi < FW) I[row + xi] += power * (1 - f);
            if (xi + 1 >= 0 && xi + 1 < FW) I[row + xi + 1] += power * f;
        }
        function topOf(cell) { return c.brg[cell] ? 1.2 : c.top[cell]; }

        for (yf = 0; yf < FH; yf++) {
            var row = yf * FW, crow = (yf / q | 0) * GW, shadowLine = 0, zPrev = 0, kPrev = -1;
            for (xf = 0; xf < FW; xf++) {
                k = crow + (xf / q | 0);
                var cl = cls[k], z = topOf(k), edge = k !== kPrev;
                /* the height below which this position is hidden by something nearer the sensor */
                if (xf > 0) shadowLine = Math.max(shadowLine - cot / q, zPrev);

                if (edge && cl === BLD && z > zPrev && (kPrev < 0 || bid[kPrev] !== bid[k])) {     /* a wall facing the radar */
                    for (zz = Math.max(zPrev, shadowLine) + 0.0625; zz < z; zz += 0.125) echo(row, xf - zz * cot * q, 0.22 * (0.3 + 2.2 * R() * R()));
                    if (shadowLine <= zPrev + 0.01) echo(row, xf - zPrev * cot * q, 2.6 * (z - zPrev));
                }
                if (edge && c.brg[k] && kPrev >= 0 && cls[kPrev] === WAT && shadowLine <= 0.01) {      /* bridge over water: double, then triple bounce */
                    echo(row, xf, 4.5); echo(row, xf + z * cot * q, 1.3);
                }
                if (z >= shadowLine - cot / q * 0.5 - 0.001) {                                         /* the top surface, if a ray reaches it */
                    v = c.brg[k] ? 0.5 : cl === VEG && z > 0 ? 0.34 : SIGMA[cl];
                    echo(row, xf - z * cot * q, v * (0.75 + 0.5 * c.tone[k]));
                    if (cl === BLD && c.tone[k] > 0.975 && xf % q === 0 && yf % q === 0) {            /* rooftop equipment: a point target and its sidelobes */
                        var xp = Math.round(xf - z * cot * q);
                        for (s = -3; s <= 3; s++) {
                            v = s === 0 ? 9 : Math.abs(s) === 1 ? 0.9 : Math.abs(s) === 2 ? 0.3 : 0.12;
                            if (xp + s >= 0 && xp + s < FW) I[row + xp + s] += v;
                            if (s && yf + s >= 0 && yf + s < FH && xp >= 0 && xp < FW) I[(yf + s) * FW + xp] += v;
                        }
                    }
                }
                zPrev = z; kPrev = k;
            }
        }
        for (k = 0; k < FW * FH; k++) {
            var p = (I[k] + 0.012) * -(Math.log(1 - R()) + Math.log(1 - R())) / 2;       /* noise floor, then two-look speckle */
            var g = clamp(Math.sqrt(p) * 190, 0, 255), o = k * 4;
            d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = 255;
        }
        return img;
    }

    /* ---------- LiDAR: a scanner on a flight line, one pulse at a time ---------- */

    /* The aircraft flies north-south over the middle of the tile at GEOMETRY.lidar.altitude and sweeps
       pulses from side to side. Each pulse is followed down to the first thing it meets, so:
         walls are sampled only where they face the flight line;
         the ground behind a building, seen from the scanner, has no points;
         spacing on the ground grows toward the edge of the swath;
         a tree can return from its crown and again from the ground under it;
         water reflects the pulse away, except almost straight down.
       Returns x, y, z triples in cells, centred on the tile. */
    function lidarPoints(c, seed) {
        var GW = c.GW, GH = c.GH, R = rng(seed), P = [], H = GEOMETRY.lidar.altitude, maxA = GEOMETRY.lidar.halfAngle * RAD;
        var mid = GW / 2, stepA = 0.8 / H, y, a;

        function pulse(yy, ang) {
            var row = clamp(Math.floor(yy + GH / 2), 0, GH - 1) * GW, side = ang < 0 ? -1 : 1, slope = 1 / Math.tan(Math.max(Math.abs(ang), 1e-4));
            for (var i = 0; i < mid; i++) {
                var col = side > 0 ? mid + i : mid - 1 - i, k = row + col, zin = H - i * slope, zout = H - (i + 1) * slope, zt = c.top[k], dist, z;
                if (zout > zt && zin > zt) continue;                      /* the pulse passes over this cell */
                if (zin <= zt && i > 0) { dist = i; z = zin; }             /* it meets the side of the cell: a wall */
                else { dist = (H - zt) / slope; z = zt; }                  /* it meets the top: roof, crown or ground */
                if (c.cls[k] === VEG && zt > 0) {
                    if (R() < 0.6) P.push(side * dist + (R() - 0.5) * 0.3, yy, Math.max(0.1, z * (0.45 + 0.55 * R())));
                    if (R() < 0.55) {                                      /* a later return from the ground beneath */
                        dist = H / slope;
                        if (dist < mid && c.top[row + Math.floor(mid + side * dist)] === 0) P.push(side * dist, yy, 0);
                    }
                    return;
                }
                if (c.cls[k] === WAT && Math.abs(ang) > 4 * RAD) return;  /* specular: the pulse never comes back */
                if (z >= 0) P.push(side * dist, yy + (R() - 0.5) * 0.2, z + (R() - 0.5) * 0.06);
                return;
            }
        }
        for (y = -GH / 2 + 0.4; y < GH / 2; y += 0.8) for (a = -maxA; a <= maxA; a += stepA) pulse(y, a + (R() - 0.5) * stepA * 0.3);
        return new Float32Array(P);
    }

    /* ---------- Semantics: one flat colour per class ---------- */
    function semantic(c) {
        var img = new ImageData(c.GW, c.GH), d = img.data;
        for (var k = 0; k < c.cls.length; k++) {
            var p = CLASS_COLOURS[c.cls[k]], o = k * 4;
            d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = 255;
        }
        return img;
    }

    function toCanvas(img, scale) {
        var small = makeCanvas(img.width, img.height);
        small.getContext('2d').putImageData(img, 0, 0);
        if (!scale || scale === 1) return small;
        var big = makeCanvas(img.width * scale, img.height * scale), g = big.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(small, 0, 0, big.width, big.height);
        return big;
    }

    var WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
    function count(n, noun) { return (WORDS[n] || n) + ' ' + noun + (n === 1 ? '' : 's'); }
    function caption(c) {
        var s = 'Low-rise blocks on both banks of a river, crossed by ' + count(c.bridges, 'bridge');
        return s + (c.parks ? ', with ' + count(c.parks, 'park') : '') + '.';
    }

    root.Scene = {
        GND: GND, ROAD: ROAD, BLD: BLD, VEG: VEG, WAT: WAT, CLASS_COLOURS: CLASS_COLOURS, METRE: METRE, GEOMETRY: GEOMETRY,
        rng: rng, clamp: clamp, makeCanvas: makeCanvas, makeCity: makeCity, sunVector: sunVector,
        optical: optical, sar: sar, semantic: semantic, lidarPoints: lidarPoints, toCanvas: toCanvas, caption: caption
    };
})(window);
