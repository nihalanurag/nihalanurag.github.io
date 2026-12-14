/* Small figures beside each paper. Each is a function of progress p in [0, 1]; p = 1 is the still
   frame shown at rest. A figure plays once when it scrolls into view and again on hover. Needs scene.js. */
(function () {
    'use strict';
    var S = window.Scene;
    if (!S) return;

    var TAU = Math.PI * 2, clamp = S.clamp;
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var env = { bg: '#fff', fg: '#111', font: 'sans-serif', dark: false };
    function readTheme() {
        var cs = getComputedStyle(document.body), rgb = cs.backgroundColor.match(/\d+/g);
        env.bg = cs.backgroundColor; env.fg = cs.color; env.font = cs.fontFamily;
        env.dark = !!rgb && +rgb[0] + +rgb[1] + +rgb[2] < 384;
    }
    function span(p, a, b) { return clamp((p - a) / (b - a), 0, 1); }

    /* A small image chip of the generated city, in each sensor's view (one pixel per cell). */
    var chips = {};
    function chip(seed) {
        if (!chips[seed]) {
            var c = S.makeCity(64, 48, seed);
            chips[seed] = { city: c, optical: S.toCanvas(S.optical(c)), sar: S.toCanvas(S.sar(c, seed + 1)), semantic: S.toCanvas(S.semantic(c)) };
        }
        return chips[seed];
    }
    function blit(g, src, x, y, w, h) { g.imageSmoothingEnabled = false; g.drawImage(src, x, y, w, h); }

    var T = {};

    /* CASE: a SAR chip, and the sentence that describes it. */
    T['case'] = function (g, w, h, p, dpr) {
        var small = w < 140 * dpr, ih = Math.round(h * (small ? 0.6 : 0.68));        /* on a phone the figure is smaller: leave room for two lines */
        var c = chip(4), text = 'Buildings on both banks of a river, ' + (c.city.bridges === 1 ? 'one bridge' : c.city.bridges + ' bridges') + '.';
        blit(g, c.sar, 0, 0, w, ih);
        var n = Math.round(span(p, 0.12, 0.9) * text.length), size = (small ? 9 : 10.5) * dpr, x = 0, y = ih + size * 1.25, words = text.slice(0, n).split(' ');
        g.font = size + 'px ' + env.font; g.fillStyle = env.fg; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
        var line = '';
        for (var i = 0; i < words.length; i++) {
            var trial = line ? line + ' ' + words[i] : words[i];
            if (g.measureText(trial).width > w && line) { g.fillText(line, x, y); y += size * 1.3; line = words[i]; } else line = trial;
        }
        g.fillText(line, x, y);
    };

    /* PixelUp: patch-level features sharpen to pixel level. Colours stand in for a PCA of the features. */
    var featureMap = null;
    function features() {
        if (featureMap) return featureMap;
        var c = chip(9).city, img = new ImageData(c.GW, c.GH), d = img.data;
        var base = [[240, 190, 70], [84, 70, 196], [226, 84, 160], [124, 208, 74], [44, 190, 208]];
        for (var y = 0; y < c.GH; y++) for (var x = 0; x < c.GW; x++) {
            var k = y * c.GW + x, b = base[c.cls[k]], o = k * 4, v = (c.bid[k] % 5) * 7;
            d[o] = clamp(b[0] + 22 * Math.sin(x / 9) - v, 0, 255); d[o + 1] = clamp(b[1] + 22 * Math.cos(y / 7) + v, 0, 255); d[o + 2] = clamp(b[2] + 18 * Math.sin((x + y) / 11), 0, 255); d[o + 3] = 255;
        }
        return (featureMap = S.toCanvas(img));
    }
    T.pixelup = function (g, w, h, p) {
        var f = features(), sizes = [16, 12, 8, 6, 4, 3, 2, 1], patch = sizes[Math.min(sizes.length - 1, p * sizes.length | 0)];
        var small = S.makeCanvas(Math.ceil(f.width / patch), Math.ceil(f.height / patch)), sg = small.getContext('2d');
        sg.imageSmoothingEnabled = true; sg.drawImage(f, 0, 0, small.width, small.height);
        blit(g, small, 0, 0, w, h);
    };

    /* AwSAM: one building is pointed at, and every building is segmented. */
    T.awsam = function (g, w, h, p, dpr) {
        var c = chip(15), city = c.city, sx = w / city.GW, sy = h / city.GH, list = city.buildings, i, b;
        blit(g, c.optical, 0, 0, w, h);
        if (!c.order) {
            var best = 0, bd = 1e9;
            list.forEach(function (q, j) { var d = Math.abs(q.x + q.w / 2 - city.GW * 0.42) + Math.abs(q.y + q.d / 2 - city.GH * 0.3); if (d < bd) { bd = d; best = j; } });
            var e = list[best];
            c.order = list.map(function (q, j) { return j; }).sort(function (m, n) {
                function far(q) { return Math.abs(q.x - e.x) + Math.abs(q.y - e.y); }
                return far(list[m]) - far(list[n]);
            });
        }
        var shownCount = p < 0.18 ? 0 : 1 + Math.round(span(p, 0.3, 0.95) * (list.length - 1));
        g.lineWidth = Math.max(1, dpr);
        for (i = 0; i < shownCount; i++) {
            b = list[c.order[i]];
            g.fillStyle = 'rgba(30,144,255,0.6)'; g.fillRect(b.x * sx, b.y * sy, b.w * sx, b.d * sy);
            g.strokeStyle = '#fff'; g.strokeRect(b.x * sx, b.y * sy, b.w * sx, b.d * sy);
        }
        b = list[c.order[0]];
        if (p > 0.06) {
            g.beginPath(); g.arc((b.x + b.w / 2) * sx, (b.y + b.d / 2) * sy, 3.2 * dpr, 0, TAU);
            g.fillStyle = '#19c537'; g.fill(); g.strokeStyle = '#fff'; g.stroke();
        }
    };

    /* EASe: a patch-level mask tightens onto a crack. */
    var crack = (function () {
        var R = S.rng(8), a = [[0.04, 0.2]], x = 0.04, y = 0.2;
        while (x < 0.97) { x += 0.03 + R() * 0.06; y = clamp(y + (R() - 0.32) * 0.13, 0.08, 0.92); a.push([x, y]); }
        return a;
    })();
    var concrete = (function () {
        var R = S.rng(12), img = new ImageData(56, 42), d = img.data;
        for (var i = 0; i < d.length; i += 4) { var v = 168 + R() * 34; d[i] = v; d[i + 1] = v - 2; d[i + 2] = v - 6; d[i + 3] = 255; }
        return S.toCanvas(img);
    })();
    function trace(g, w, h) { g.beginPath(); crack.forEach(function (q, i) { if (i) g.lineTo(q[0] * w, q[1] * h); else g.moveTo(q[0] * w, q[1] * h); }); }
    T.ease = function (g, w, h, p, dpr) {
        g.imageSmoothingEnabled = true; g.drawImage(concrete, 0, 0, w, h);
        g.lineJoin = g.lineCap = 'round';
        trace(g, w, h); g.strokeStyle = '#2b2622'; g.lineWidth = 1.6 * dpr; g.stroke();
        var stage = Math.min(3, p * 4 | 0);
        if (stage === 3) { trace(g, w, h); g.strokeStyle = 'rgba(226,36,36,0.9)'; g.lineWidth = 2.6 * dpr; g.stroke(); return; }
        var bs = w / [8, 16, 32][stage], seen = {}, i, t;
        g.fillStyle = 'rgba(226,36,36,0.5)';
        for (i = 0; i < crack.length - 1; i++) for (t = 0; t <= 1; t += 0.05) {
            var cx = Math.floor((crack[i][0] + (crack[i + 1][0] - crack[i][0]) * t) * w / bs), cy = Math.floor((crack[i][1] + (crack[i + 1][1] - crack[i][1]) * t) * h / bs), key = cx + ':' + cy;
            if (!seen[key]) { seen[key] = 1; g.fillRect(cx * bs, cy * bs, bs, bs); }
        }
    };

    /* UMDMix: two LiDAR scans from different domains, seen at a slant as in the paper's figure. The
       upper one has many beams and the lower one few. Mixing leaves each scan its own points and adds
       copies of the other's objects (buildings, trees, cars) at the place they had in their own scan,
       so each training sample ends up holding both kinds of sampling. Colour says which domain a
       point came from. Sizes are in pixels of a 168-pixel-wide figure. */
    function domainColour(d) { return d ? '#ff7f0e' : env.dark ? '#5aa7e8' : '#1f77b4'; }       /* the blue is lifted on a dark page */
    var mixScans = (function () {
        var R = S.rng(77);
        function slab(wd, ht, gap) {                                    /* a wall of returns, leaning a little */
            var a = [], x, y;
            for (y = 0; y <= ht; y += gap) for (x = -wd / 2; x <= wd / 2; x += gap) if (R() > 0.1) a.push(x + y * 0.22 + (R() - 0.5) * 0.5, -y);
            return a;
        }
        function crown(r, gap) {                                        /* a tree: returns scattered through a ball */
            var a = [], n = Math.round(3.4 * r * r / (gap * gap)), k, ang, d;
            for (k = 0; k < n; k++) { ang = R() * TAU; d = r * Math.sqrt(R()); a.push(Math.cos(ang) * d, -r - 1 + Math.sin(ang) * d); }
            return a;
        }
        function scan(rings, dash, gap, things) {
            return { rings: rings, dash: dash, things: things.map(function (t) {
                return { u: t[1], v: t[2], copied: t[3], dots: t[0] === 'tree' ? crown(t[4], gap) : slab(t[4], t[5], gap) };
            }) };
        }
        /* kind, place in the scan (u across, v toward the viewer, both -1 to 1), copied to the other scan?, size */
        return [
            scan(9, [1.1, 1.9], 2.0, [['wall', -0.58, -0.62, true, 20, 13], ['tree', 0.5, -0.7, false, 6], ['wall', -0.3, 0.5, true, 8, 3.5], ['tree', 0.8, 0.2, true, 5.5]]),
            scan(5, [1.1, 3.8], 3.1, [['tree', -0.82, 0.15, true, 6.5], ['wall', 0.1, -0.8, true, 22, 12], ['wall', 0.38, 0.55, true, 9, 4]])
        ];
    })();
    T.umdmix = function (g, w, h, p, dpr) {
        var u = w / 168, cx = w / 2, half = h / 2, rad = w * 0.46, squash = 0.3, dot = Math.max(1, 1.25 * u), n = 0, d, i, k, sc, th, q, x, y;
        function centre(which) { return which * half + half * 0.62; }
        function cluster(th, x0, y0) { for (var m = 0; m < th.dots.length; m += 2) g.fillRect(x0 + th.dots[m] * u - dot / 2, y0 + th.dots[m + 1] * u - dot / 2, dot, dot); }
        g.lineWidth = 1.15 * u;
        for (d = 0; d < 2; d++) {                                       /* the ground returns: one ring per beam */
            sc = mixScans[d]; g.strokeStyle = domainColour(d); g.globalAlpha = 0.6;
            g.setLineDash([sc.dash[0] * u, sc.dash[1] * u]);
            for (i = 1; i <= sc.rings; i++) {
                k = 0.14 + 0.86 * Math.pow(i / sc.rings, 1.35);
                g.beginPath(); g.ellipse(cx, centre(d), rad * k, rad * k * squash, 0, 0, TAU); g.stroke();
            }
            g.setLineDash([]); g.globalAlpha = 1;
            g.fillStyle = env.fg; g.fillRect(cx - 1.5 * u, centre(d) - 3 * u, 3 * u, 5 * u);        /* the sensor */
            g.font = (9 * u) + 'px ' + env.font; g.textAlign = 'left'; g.textBaseline = 'top';
            g.fillStyle = domainColour(d); g.fillText(d ? 'domain B' : 'domain A', 0, d * half + 1.5 * u);
        }
        for (d = 0; d < 2; d++) {                                       /* each scan's own objects */
            g.fillStyle = domainColour(d);
            mixScans[d].things.forEach(function (th) { cluster(th, cx + th.u * rad, centre(d) + th.v * rad * squash); });
        }
        for (i = 0; i < 3; i++) for (d = 0; d < 2; d++) {               /* copies crossing to the other scan, one after another */
            th = mixScans[d].things.filter(function (t) { return t.copied; })[i];
            if (!th) continue;
            q = span(p, 0.1 + n * 0.09, 0.52 + n * 0.09); n++;
            if (q <= 0) continue;
            q = q * q * (3 - 2 * q);
            x = cx + th.u * rad; y = centre(d) + th.v * rad * squash + (centre(1 - d) - centre(d)) * q;
            g.fillStyle = domainColour(d); cluster(th, x, y);
        }
    };

    /* Dense urban cGAN: a label map on the left, and the image generated from it wiped in from the right.
       Label colours follow the paper's legend: barren, impervious surface, built-up, vegetation, water. */
    var LEGEND = [[205, 160, 35], [100, 100, 150], [200, 200, 200], [65, 150, 55], [30, 115, 235]];
    function labelMap(c) {
        if (!c.labels) {
            var img = new ImageData(c.city.GW, c.city.GH), d = img.data, k, q, o;
            for (k = 0; k < c.city.cls.length; k++) { q = LEGEND[c.city.cls[k]]; o = k * 4; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255; }
            c.labels = S.toCanvas(img);
        }
        return c.labels;
    }
    T.cgan = function (g, w, h, p, dpr) {
        var c = chip(23), u = span(p, 0.1, 0.9), x = Math.round(w * (1 - 0.5 * u * u * (3 - 2 * u)));
        blit(g, labelMap(c), 0, 0, w, h);
        if (x >= w) return;
        g.save(); g.beginPath(); g.rect(x, 0, w - x, h); g.clip(); blit(g, c.optical, 0, 0, w, h); g.restore();
        g.fillStyle = env.bg; g.fillRect(x - dpr, 0, 2 * dpr, h);
    };

    /* A made-up street recording as a spectrogram (time across, frequency up): steady traffic rumble
       low down, horn bursts as stacked harmonics, short chirps high up. `tracks` says when each of the
       three is present, as [from, to] in columns. Colours are viridis, as in the soundscape figures. */
    var HEAT = [[68, 1, 84], [71, 44, 122], [59, 81, 139], [44, 113, 142], [33, 144, 141], [39, 173, 129], [92, 200, 99], [170, 220, 50], [253, 231, 37]];
    var spectra = {};
    function spectrogram(seed) {
        if (spectra[seed]) return spectra[seed];
        var R = S.rng(seed), W = 96, H = 44, E = new Float32Array(W * H), horns = [], chirps = [], t, f, i, k, n, t0, len, f0;
        function add(tt, ff, v) { tt = Math.round(tt); ff = Math.round(ff); if (tt >= 0 && tt < W && ff >= 0 && ff < H) E[ff * W + tt] += v; }
        for (f = 0; f < H; f++) for (t = 0; t < W; t++) E[f * W + t] = 0.15 + (0.5 * Math.exp(-f / 11) + 0.3 * Math.exp(-f / 2.5)) * (0.8 + 0.2 * Math.sin(t * 0.19 + seed));
        for (t0 = 6 + R() * 10, n = 0; t0 < W - 14 && n < 3; n++) {
            len = 7 + R() * 9; f0 = 6 + R() * 3; horns.push([t0, t0 + len]);
            for (t = t0; t < t0 + len; t++) for (k = 1; k * f0 < H - 2; k++) { add(t, k * f0, 0.5 / Math.sqrt(k)); add(t, k * f0 + 1, 0.14 / k); }
            t0 += len + 12 + R() * 16;
        }
        for (t0 = 2 + R() * 8, n = 0; t0 < W - 10 && n < 4; n++) {
            len = 6 + R() * 8; f0 = H - 12 + R() * 5; chirps.push([t0, t0 + len]);
            for (t = t0; t < t0 + len; t += 3) for (i = 0; i < 3; i++) add(t + i * 0.7, f0 + i * 2.4 + R(), 0.55);
            t0 += len + 9 + R() * 14;
        }
        var img = new ImageData(W, H), d = img.data, last = HEAT.length - 1;
        for (f = 0; f < H; f++) for (t = 0; t < W; t++) {
            var v = clamp(E[f * W + t] * (0.84 + 0.32 * R()), 0, 1) * last, j = Math.min(last - 1, v | 0), m = v - j, a = HEAT[j], b = HEAT[j + 1], o = ((H - 1 - f) * W + t) * 4;
            d[o] = a[0] + (b[0] - a[0]) * m; d[o + 1] = a[1] + (b[1] - a[1]) * m; d[o + 2] = a[2] + (b[2] - a[2]) * m; d[o + 3] = 255;
        }
        return (spectra[seed] = { canvas: S.toCanvas(img), W: W, H: H, tracks: [[[0, W]], horns, chirps] });
    }
    /* The first `part` of a spectrogram, drawn into the box x, y, w, h. */
    function reveal(g, s, part, x, y, w, h) {
        var cols = Math.round(s.W * part);
        if (!cols) return;
        g.imageSmoothingEnabled = false;
        g.drawImage(s.canvas, 0, 0, cols, s.H, x, y, w * cols / s.W, h);
    }

    /* Audio dataset: a recording, and under it one track per kind of sound, marked where that sound
       is present. Several can be present at once, which is what multi-label means. */
    var TRACK_COLOURS = ['#1f77b4', '#ff7f0e', '#2ca02c'];
    T.audio = function (g, w, h, p, dpr) {
        var s = spectrogram(21), part = span(p, 0.05, 0.92), sh = Math.round(h * 0.64), gap = 4 * dpr, rh = (h - sh - gap) / s.tracks.length, i, k, a, b, y;
        reveal(g, s, part, 0, 0, w, sh);
        for (i = 0; i < s.tracks.length; i++) {
            y = sh + gap + i * rh;
            g.globalAlpha = 0.18; g.fillStyle = env.fg; g.fillRect(0, Math.round(y + rh / 2), w, Math.max(1, dpr | 0)); g.globalAlpha = 1;
            g.fillStyle = TRACK_COLOURS[i];
            for (k = 0; k < s.tracks[i].length; k++) {
                a = s.tracks[i][k][0]; b = Math.min(s.tracks[i][k][1], s.W * part);
                if (b > a) g.fillRect(a / s.W * w, y + 1.5 * dpr, (b - a) / s.W * w, rh - 3 * dpr);
            }
        }
    };

    /* Soundscape maps: a street scene as a semantic map (Cityscapes class colours), and the
       spectrogram generated from it filling in below. */
    function poly(g, w, h, fill, pts) {
        g.fillStyle = fill; g.beginPath();
        for (var i = 0; i < pts.length; i += 2) { if (i) g.lineTo(pts[i] * w, pts[i + 1] * h); else g.moveTo(pts[i] * w, pts[i + 1] * h); }
        g.closePath(); g.fill();
    }
    function street(g, w, h) {
        var SKY = 'rgb(70,130,180)', BUILDING = 'rgb(70,70,70)', WALK = 'rgb(244,35,232)', ROADWAY = 'rgb(128,64,128)', TREE = 'rgb(107,142,35)', CAR = 'rgb(0,0,142)', PERSON = 'rgb(220,20,60)';
        g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
        g.fillStyle = SKY; g.fillRect(0, 0, w, h);
        g.fillStyle = WALK; g.fillRect(0, h * 0.55, w, h * 0.45);
        poly(g, w, h, BUILDING, [0, 0.04, 0.13, 0.04, 0.13, 0.17, 0.27, 0.17, 0.27, 0.30, 0.36, 0.30, 0.36, 0.40, 0.43, 0.40, 0.43, 0.56, 0, 0.76]);
        poly(g, w, h, BUILDING, [1, 0.12, 0.84, 0.12, 0.84, 0.25, 0.70, 0.25, 0.70, 0.36, 0.57, 0.36, 0.57, 0.56, 1, 0.76]);
        poly(g, w, h, ROADWAY, [0.10, 1, 0.90, 1, 0.535, 0.55, 0.465, 0.55]);
        g.fillStyle = TREE;
        g.beginPath(); g.ellipse(0.74 * w, 0.37 * h, 0.085 * w, 0.17 * h, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(0.63 * w, 0.44 * h, 0.04 * w, 0.085 * h, 0, 0, TAU); g.fill();
        g.fillStyle = CAR; g.fillRect(0.52 * w, 0.64 * h, 0.15 * w, 0.17 * h); g.fillRect(0.47 * w, 0.565 * h, 0.05 * w, 0.06 * h);
        g.fillStyle = PERSON; g.fillRect(0.20 * w, 0.60 * h, 0.03 * w, 0.20 * h); g.fillRect(0.865 * w, 0.66 * h, 0.035 * w, 0.24 * h);
        g.restore();
    }
    T.soundscape = function (g, w, h, p, dpr) {
        var top = Math.round(h * 0.56), gap = 4 * dpr;
        street(g, w, top);
        reveal(g, spectrogram(34), span(p, 0.12, 0.92), 0, top + gap, w, h - top - gap);
    };

    function setup(cv) {
        var fn = T[cv.getAttribute('data-thumb')];
        if (!fn) return;
        var g = cv.getContext('2d'), start = 0, raf = 0, DUR = 2800;
        /* Without the stylesheet the canvas has no fixed size on the page; give it one (see hero.js). */
        if (getComputedStyle(cv).display !== 'block') { cv.style.display = 'block'; cv.style.width = '168px'; cv.style.height = '126px'; }
        function draw(p) {
            var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
            if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
            g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
            fn(g, w, h, p, dpr);
        }
        function step(now) { var p = clamp((now - start) / DUR, 0, 1); draw(p); raf = p < 1 ? requestAnimationFrame(step) : 0; }
        function play() { if (reduced) { draw(1); return; } if (raf) return; start = performance.now(); raf = requestAnimationFrame(step); }
        function still() { if (!raf) draw(1); }
        draw(1);
        if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { if (es[0].isIntersecting) play(); }, { threshold: 0.6 }).observe(cv);
        var row = cv.closest('.pub') || cv;
        row.addEventListener('mouseenter', play);
        window.addEventListener('resize', still);
        new MutationObserver(function () { readTheme(); still(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    readTheme();
    Array.prototype.forEach.call(document.querySelectorAll('canvas[data-thumb]'), setup);
})();
