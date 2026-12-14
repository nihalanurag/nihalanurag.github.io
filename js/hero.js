/* The figure at the top of the page: one generated city tile, turning slowly, shown as four sensors
   see it, with each sensor drawn where it actually is. A ring spreads from the centre when the
   sensor changes. Needs scene.js. */
(function () {
    'use strict';
    var fig = document.getElementById('scene');
    if (!fig || !window.Scene) return;

    var S = window.Scene, TAU = Math.PI * 2, RAD = Math.PI / 180, GEO = S.GEOMETRY;
    var cv = fig.querySelector('canvas'), ctx = cv.getContext('2d');
    var tabs = Array.prototype.slice.call(fig.querySelectorAll('[role="tab"]'));
    var noteEl = fig.querySelector('.scene-text'), capEl = fig.querySelector('.scene-caption');
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* The stylesheet fixes the canvas's size on the page. If it has not been applied (it failed to load,
       or the browser paired this page with an old cached copy), the canvas takes its size from its own
       pixel count, and resize() sets that count from the size on the page: the two feed each other and
       the canvas shrinks to nothing or grows without limit. So give it its size here. */
    if (getComputedStyle(cv).display !== 'block') { cv.style.display = 'block'; cv.style.width = '100%'; cv.style.aspectRatio = '5 / 4'; }

    var OPT = 0, SAR = 1, LID = 2, SEM = 3;
    var NAMES = ['Optical', 'SAR', 'LiDAR', 'Semantics'];
    var NOTES = [
        'Optical. A camera looking straight down, lit by the sun in the south-east, ' + GEO.sun.elevation + '° above the horizon. Shadows fall to the north-west, and their length gives away the height of whatever casts them.',
        'SAR. A radar to the west, looking east at ' + GEO.radar.incidence + '\u00B0 from vertical and lighting the scene itself. It measures range, not angle, so tall buildings are laid over toward the sensor. Wall-ground corners return brightest, the far side is in radar shadow, calm water is black, and speckle covers everything.',
        'LiDAR. A scanner flying the north-south line overhead, sweeping pulses from side to side. Each return is a point, coloured by height. Walls are hit only where they face the flight line, ground behind a building is hidden from the scanner, and water sends almost nothing back.',
        'Semantics. What we want out of all of the above: a class for every pixel, and a sentence a person can read.'
    ];

    /* An orthographic view from TILT above the horizon: ground distances toward the viewer shrink by
       sin, heights by cos. */
    var G = 112, TS = 8, SAR_Q = 2, TILT = 0.56, RISE = Math.sqrt(1 - TILT * TILT), ZMAX = 8.5, NB = 20, SKY = 70;
    var HOLD = 5200, WAVE = 1700, PIN = 20000, SPIN = 0.00007;
    var city = S.makeCity(G, G, 11), CAPTION = S.caption(city);
    var tex = [S.toCanvas(S.optical(city), TS), S.toCanvas(S.sar(city, 3, SAR_Q), TS / SAR_Q), null, S.toCanvas(S.semantic(city), TS)];
    var RC = G / Math.SQRT2, RMAX = RC + 2;

    function tint(c, m, blue) { return 'rgb(' + Math.min(255, c[0] * m | 0) + ',' + Math.min(255, c[1] * m | 0) + ',' + Math.min(255, c[2] * m * (blue || 1) | 0) + ')'; }
    var red = S.CLASS_COLOURS[S.BLD];
    var B = city.buildings.map(function (b) {
        var x0 = b.x - G / 2, y0 = b.y - G / 2, cx = x0 + b.w / 2, cy = y0 + b.d / 2;
        var facade = [(b.roof[0] + 205) / 2, (b.roof[1] + 198) / 2, (b.roof[2] + 186) / 2];
        function sunlit(w) { return w.facing > 0 ? tint(facade, 0.46 + 0.86 * w.facing) : null; }
        return {
            x0: x0, y0: y0, x1: x0 + b.w, y1: y0 + b.d, w: b.w, d: b.d, z: b.z, cx: cx, cy: cy, dist: Math.sqrt(cx * cx + cy * cy),
            sx: b.x * TS + 0.5, sy: b.y * TS + 0.5, sw: b.w * TS - 1, sh: b.d * TS - 1,
            walls: b.walls, shadow: tint(facade, 0.44, 1.14),
            lit: { xLo: sunlit(b.walls.xLo), xHi: sunlit(b.walls.xHi), yLo: sunlit(b.walls.yLo), yHi: sunlit(b.walls.yHi) }
        };
    });
    var order = B.map(function (_, i) { return i; }), depth = new Float32Array(B.length);
    var SEM_X = tint(red, 0.82), SEM_Y = tint(red, 0.66);

    /* LiDAR returns grouped by height, so each group is drawn with one fill. */
    var buckets = (function () {
        var raw = S.lidarPoints(city, 5), lists = [], i, b;
        for (b = 0; b < NB; b++) lists.push([]);
        for (i = 0; i < raw.length; i += 3) {
            b = Math.min(NB - 1, Math.pow(S.clamp(raw[i + 2] / ZMAX, 0, 1), 0.6) * NB | 0);
            lists[b].push(raw[i], raw[i + 1], raw[i + 2], Math.sqrt(raw[i] * raw[i] + raw[i + 1] * raw[i + 1]));
        }
        return lists.map(function (l) { return new Float32Array(l); });
    })();
    function ramp(stops) {
        var out = [];
        for (var b = 0; b < NB; b++) {
            var u = (b + 0.5) / NB * (stops.length - 1), i = Math.min(stops.length - 2, u | 0), f = u - i, p = stops[i], q = stops[i + 1];
            out.push('rgb(' + ((p[0] + (q[0] - p[0]) * f) | 0) + ',' + ((p[1] + (q[1] - p[1]) * f) | 0) + ',' + ((p[2] + (q[2] - p[2]) * f) | 0) + ')');
        }
        return out;
    }
    var HEIGHT_ON_LIGHT = ramp([[27, 42, 107], [31, 122, 140], [46, 158, 79], [217, 164, 0], [200, 54, 27]]);
    var HEIGHT_ON_DARK = ramp([[96, 120, 230], [60, 190, 205], [110, 215, 120], [245, 213, 71], [255, 110, 80]]);

    var W = 0, H = 0, dpr = 1, scale = 1, ox = 0, oy = 0, cosA = 1, sinA = 0;
    var angle = 2.62, cur = OPT, next = -1, radius = 0, t0 = 0, holdFrom = performance.now(), pinnedUntil = 0, last = performance.now();
    var pointer = null, dragging = false, lastX = 0, shown = -1, typeFrom = 0, typed = -1, raf = 0, visible = true;
    var bg = '#fff', fg = '#111', font = 'sans-serif', dark = false;

    function readTheme() {
        var cs = getComputedStyle(document.body);
        bg = cs.backgroundColor; fg = cs.color; font = cs.fontFamily;
        dark = document.documentElement.getAttribute('data-theme') === 'dark';
    }

    /* The tile sits low in the canvas; the space above it is sky for the sensors. */
    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
        if (w === W && h === H) return;
        W = cv.width = w; H = cv.height = h;
        var pad = 24 * dpr;
        scale = Math.min(W * 0.98 / (2 * RC), (H - pad - 8 * dpr) / (SKY + RC * TILT));
        ox = W / 2; oy = pad + SKY * scale;
    }

    function plane(z) { ctx.setTransform(scale * cosA, scale * TILT * sinA, -scale * sinA, scale * TILT * cosA, ox, oy - z * scale * RISE); }
    function flat() { ctx.setTransform(1, 0, 0, 1, 0, 0); }
    function px(x, y) { return ox + (x * cosA - y * sinA) * scale; }
    function py(x, y, z) { return oy + (x * sinA + y * cosA) * scale * TILT - z * scale * RISE; }

    function ground(mode) { plane(0); ctx.drawImage(tex[mode], -G / 2, -G / 2, G, G); }

    function quad(xa, ya, za0, za1, xb, yb, zb0, zb1, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(px(xa, ya), py(xa, ya, za0)); ctx.lineTo(px(xb, yb), py(xb, yb, zb0));
        ctx.lineTo(px(xb, yb), py(xb, yb, zb1)); ctx.lineTo(px(xa, ya), py(xa, ya, za1));
        ctx.closePath(); ctx.fill();
    }
    /* A sunlit wall is lit above the shadow that neighbours throw on it and dark below. */
    function sunWall(bl, side, xa, ya, xb, yb) {
        var w = bl.walls[side], z = bl.z, lit = bl.lit[side];
        if (!lit) { quad(xa, ya, 0, z, xb, yb, 0, z, bl.shadow); return; }
        var ha = Math.min(z, w.a), hb = Math.min(z, w.b);
        if (ha > 0.05 || hb > 0.05) quad(xa, ya, 0, ha, xb, yb, 0, hb, bl.shadow);
        if (ha < z || hb < z) quad(xa, ya, ha, z, xb, yb, hb, z, lit);
    }

    /* Is this building clear of the circle `c` on screen? */
    function clearOf(bl, c) {
        var e = (Math.max(bl.w, bl.d) + bl.z) * scale + c.r;
        return Math.abs(px(bl.cx, bl.cy) - c.x) > e || Math.abs(py(bl.cx, bl.cy, 0) - c.y) > e;
    }

    /* Draw the tile as sensor `a`, except inside `r` cells of the centre, where it is sensor `b`.
       `only` is a circle on screen: when given, whatever cannot touch it is skipped. */
    function render(a, b, r, only) {
        var i, k, m, bl, X, Y, split = b !== a && r > 0;
        if (a !== LID) ground(a);
        if (split) {
            ctx.save(); plane(0); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
            if (b === LID) { flat(); ctx.clearRect(0, 0, W, H); } else ground(b);
            ctx.restore();
        }
        var nearX = sinA > 0, nearY = cosA > 0;
        for (i = 0; i < order.length; i++) {
            bl = B[order[i]]; m = split && bl.dist < r ? b : a;
            if (m === LID || m === SAR) continue;       /* points have no surfaces, and a SAR image has no height axis */
            if (only && clearOf(bl, only)) continue;
            flat();
            var xe = nearX ? bl.x1 : bl.x0, ye = nearY ? bl.y1 : bl.y0;
            if (m === OPT) {
                sunWall(bl, nearX ? 'xHi' : 'xLo', xe, bl.y0, xe, bl.y1);
                sunWall(bl, nearY ? 'yHi' : 'yLo', bl.x0, ye, bl.x1, ye);
            } else {
                quad(xe, bl.y0, 0, bl.z, xe, bl.y1, 0, bl.z, SEM_X);
                quad(bl.x0, ye, 0, bl.z, bl.x1, ye, 0, bl.z, SEM_Y);
            }
            plane(bl.z);
            ctx.drawImage(tex[m], bl.sx, bl.sy, bl.sw, bl.sh, bl.x0, bl.y0, bl.w, bl.d);
        }
        flat();
        if (a === LID || (split && b === LID)) {
            var cols = dark ? HEIGHT_ON_DARK : HEIGHT_ON_LIGHT, ps = Math.max(1.5, 1.3 * dpr), hp = ps / 2;
            var xx = scale * cosA, xy = -scale * sinA, yx = scale * TILT * sinA, yy = scale * TILT * cosA, zz = scale * RISE;
            for (k = 0; k < NB; k++) {
                var arr = buckets[k];
                ctx.fillStyle = cols[k]; ctx.beginPath();
                for (i = 0; i < arr.length; i += 4) {
                    if ((split && arr[i + 3] < r ? b : a) !== LID) continue;
                    X = ox + arr[i] * xx + arr[i + 1] * xy; Y = oy + arr[i] * yx + arr[i + 1] * yy - arr[i + 2] * zz;
                    if (only && (Math.abs(X - only.x) > only.r || Math.abs(Y - only.y) > only.r)) continue;
                    ctx.rect(X - hp, Y - hp, ps, ps);
                }
                ctx.fill();
            }
        }
    }

    function ring(r) {
        ctx.save();
        plane(0); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); flat();
        ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2 * dpr; ctx.strokeStyle = fg; ctx.stroke();
        ctx.restore();
    }

    /* ---------- where each sensor is ---------- */
    function at(x, y, z) { return [px(x, y), py(x, y, z)]; }
    /* Lines are drawn over imagery that may be light or dark, so each gets a halo in the page colour. */
    function ink() {
        ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = bg; ctx.globalAlpha = 0.8; ctx.lineWidth += 2.6 * dpr; ctx.stroke(); ctx.restore();
        ctx.stroke();
    }
    function stroke(p, q, dash) {
        ctx.setLineDash(dash ? [3 * dpr, 3 * dpr] : []);
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ink();
        ctx.setLineDash([]);
    }
    function label(text, p, dy) {
        ctx.font = (12 * dpr) + 'px ' + font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var tw = ctx.measureText(text).width + 8 * dpr, x = S.clamp(p[0], tw / 2 + 2, W - tw / 2 - 2), y = p[1] + dy * dpr;
        ctx.globalAlpha = 0.86; ctx.fillStyle = bg; ctx.fillRect(x - tw / 2, y - 8 * dpr, tw, 16 * dpr);
        ctx.globalAlpha = 1; ctx.fillStyle = fg; ctx.fillText(text, x, y);
    }
    function satellite(p) {
        var u = dpr;
        ctx.fillStyle = bg; ctx.fillRect(p[0] - 15 * u, p[1] - 3 * u, 30 * u, 6 * u);
        ctx.strokeRect(p[0] - 4 * u, p[1] - 3.5 * u, 8 * u, 7 * u);
        ctx.strokeRect(p[0] - 15 * u, p[1] - 2.5 * u, 9 * u, 5 * u); ctx.strokeRect(p[0] + 6 * u, p[1] - 2.5 * u, 9 * u, 5 * u);
        stroke([p[0] - 6 * u, p[1]], [p[0] - 4 * u, p[1]]); stroke([p[0] + 4 * u, p[1]], [p[0] + 6 * u, p[1]]);
    }
    function sunIcon(p) {
        var u = dpr, i, a;
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(p[0], p[1], 10 * u, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(p[0], p[1], 4.5 * u, 0, TAU); ctx.stroke();
        for (i = 0; i < 8; i++) { a = i * TAU / 8; stroke([p[0] + Math.cos(a) * 6.5 * u, p[1] + Math.sin(a) * 6.5 * u], [p[0] + Math.cos(a) * 9.5 * u, p[1] + Math.sin(a) * 9.5 * u]); }
    }
    /* A direction in the vertical plane through horizontal unit vector h, `elev` degrees above the horizon. */
    function toward(h, elev, len) { var a = elev * RAD; return at(h.x * Math.cos(a) * len, h.y * Math.cos(a) * len, Math.sin(a) * len); }
    function arc(h, from, to, r) {
        ctx.beginPath();
        for (var i = 0; i <= 12; i++) { var p = toward(h, from + (to - from) * i / 12, r); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
        ink();
    }
    /* Each source is too far away to draw to scale, so what is drawn is its direction from the middle
       of the tile and the angle that defines it. */
    function sky(mode, now) {
        var centre = at(0, 0, 0), p, q, h;
        flat(); ctx.strokeStyle = fg; ctx.lineWidth = 1.2 * dpr;
        /* north, on the ground beside the tile */
        p = at(0, -G / 2 - 4, 0); q = at(0, -G / 2 - 12, 0);
        stroke(p, q); stroke(q, at(-1.6, -G / 2 - 9, 0)); stroke(q, at(1.6, -G / 2 - 9, 0));
        label('N', at(0, -G / 2 - 16, 0), 0);
        if (mode === OPT) {
            var s = S.sunVector(), el = GEO.sun.elevation;
            h = { x: s.hx, y: s.hy };
            p = at(0, 0, 62); stroke(centre, p, true); satellite(p); label('camera', p, -13);
            stroke(centre, toward(h, 0, 36)); arc(h, 0, el, 16);         /* elevation is measured up from the ground */
            p = toward(h, el, 58); stroke(centre, p, true);
            label(el + '°', toward(h, el / 2, 24), 0); sunIcon(p); label('sun', p, -18);
        } else if (mode === SAR) {
            var inc = GEO.radar.incidence;
            h = { x: -1, y: 0 };
            stroke(centre, at(0, 0, 36)); arc(h, 90, 90 - inc, 16);     /* incidence is measured down from the vertical */
            p = toward(h, 90 - inc, 58); stroke(centre, p, true);
            label(inc + '°', toward(h, 90 - inc / 2, 24), 0); satellite(p); label('radar', p, -13);
        } else if (mode === LID) {
            var alt = GEO.lidar.altitude, reach = alt * Math.tan(GEO.lidar.halfAngle * RAD), y = reduced ? 0 : 40 * Math.sin(now * 0.0004);
            p = at(0, y, alt);
            ctx.globalAlpha = 0.07; ctx.fillStyle = fg; ctx.beginPath();
            ctx.moveTo(p[0], p[1]); q = at(-reach, y, 0); ctx.lineTo(q[0], q[1]); q = at(reach, y, 0); ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.fill();
            ctx.globalAlpha = 1;
            stroke(p, at(-reach, y, 0), true); stroke(p, at(reach, y, 0), true);
            ctx.lineWidth = 1.6 * dpr;
            stroke(at(0, y - 3.5, alt), at(0, y + 3.5, alt)); stroke(at(-4, y - 0.5, alt), at(4, y - 0.5, alt)); stroke(at(-1.4, y + 3.2, alt), at(1.4, y + 3.2, alt));
            label('LiDAR scanner', p, -13);
        }
    }

    /* Around the cursor, the same ground through the other three sensors: a third of the circle each. */
    function lens() {
        var here = next >= 0 ? next : cur, x = pointer.x * dpr, y = pointer.y * dpr, rr = 62 * dpr, circle = { x: x, y: y, r: rr };
        var others = [OPT, SAR, LID, SEM].filter(function (m) { return m !== here; }), i, from, mid, tw;
        for (i = 0; i < 3; i++) {
            from = -Math.PI / 2 + i * TAU / 3;
            ctx.save(); flat();
            ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, rr, from, from + TAU / 3); ctx.closePath(); ctx.clip();
            ctx.fillStyle = bg; ctx.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
            render(others[i], others[i], 0, circle);
            ctx.restore();
        }
        flat(); ctx.strokeStyle = fg; ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU);
        for (i = 0; i < 3; i++) { from = -Math.PI / 2 + i * TAU / 3; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(from) * rr, y + Math.sin(from) * rr); }
        ink();
        ctx.font = (12 * dpr) + 'px ' + font;
        for (i = 0; i < 3; i++) {                       /* each name sits just outside its own sector */
            mid = -Math.PI / 2 + (i + 0.5) * TAU / 3; tw = ctx.measureText(NAMES[others[i]]).width;
            label(NAMES[others[i]], [x + Math.cos(mid) * (rr + 10 * dpr + tw / 2), y + Math.sin(mid) * (rr + 12 * dpr)], 0);
        }
    }

    function go(m, now) {
        if (m === (next >= 0 ? next : cur)) return;
        if (next >= 0) cur = next;
        next = m; t0 = now; radius = 0;
    }

    function captions(now) {
        var target = next >= 0 ? next : cur, n;
        if (target !== shown) {
            shown = target; typeFrom = now; typed = -1;
            tabs.forEach(function (t, i) { t.setAttribute('aria-selected', i === target ? 'true' : 'false'); t.tabIndex = i === target ? 0 : -1; });
            noteEl.textContent = NOTES[target];
        }
        n = target !== SEM ? 0 : reduced ? CAPTION.length : Math.min(CAPTION.length, Math.max(0, (now - typeFrom - 700) / 26 | 0));
        if (n !== typed) {
            typed = n;
            capEl.textContent = n ? '“' + CAPTION.slice(0, n) + (n < CAPTION.length ? '▍' : '”') : '';
        }
    }

    function frame(now) {
        raf = 0;
        resize();
        if (!dragging && !reduced) angle += Math.min(now - last, 100) * SPIN;
        last = now;
        cosA = Math.cos(angle); sinA = Math.sin(angle);
        if (next >= 0) {
            var p = (now - t0) / WAVE;
            if (p >= 1 || reduced) { cur = next; next = -1; holdFrom = now; }
            else radius = p * p * (3 - 2 * p) * RMAX;
        } else if (!reduced && now - holdFrom > HOLD && now > pinnedUntil) go((cur + 1) % 4, now);

        for (var i = 0; i < B.length; i++) depth[i] = B[i].cx * sinA + B[i].cy * cosA;
        order.sort(function (p, q) { return depth[p] - depth[q]; });

        flat(); ctx.clearRect(0, 0, W, H);
        render(cur, next >= 0 ? next : cur, next >= 0 ? radius : 0);
        if (next >= 0) ring(radius);
        sky(next >= 0 ? next : cur, now);
        if (pointer && !dragging) lens();
        captions(now);
        var typing = shown === SEM && typed < CAPTION.length;
        if (visible && (!reduced || next >= 0 || typing)) tick();
    }
    function tick() { if (!raf) raf = requestAnimationFrame(frame); }

    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { var now = performance.now(); pinnedUntil = now + PIN; go(i, now); tick(); });
        t.addEventListener('keydown', function (e) {
            var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            var j = (i + step + tabs.length) % tabs.length;
            tabs[j].focus(); tabs[j].click();
        });
    });

    cv.addEventListener('pointerdown', function (e) { dragging = true; lastX = e.clientX; cv.setPointerCapture(e.pointerId); cv.classList.add('dragging'); });
    cv.addEventListener('pointermove', function (e) {
        var r = cv.getBoundingClientRect();
        if (dragging) { angle -= (e.clientX - lastX) * 0.006; lastX = e.clientX; }
        pointer = e.pointerType === 'mouse' ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
        tick();
    });
    function release() { dragging = false; cv.classList.remove('dragging'); }
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);
    cv.addEventListener('pointerleave', function () { pointer = null; tick(); });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            visible = entries[0].isIntersecting;
            if (visible) { last = performance.now(); tick(); }
        }).observe(cv);
    }
    new MutationObserver(function () { readTheme(); tick(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('resize', tick);

    readTheme();
    tick();
})();
