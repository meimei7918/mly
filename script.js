/* =========================================================
   Decorative flow-map backgrounds
   - dots  = population, clustered like a dot-density map
   - lines = movement between clusters (origin–destination flows)
   Purely decorative; pauses off-screen and respects
   "reduce motion".
   ========================================================= */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // small seeded random so the "map" looks the same on every resize
  function rng(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  var LAYOUTS = {
    // clusters sit mostly on the right and along the bottom so the hero text stays clear
    hero: {
      seed: 7,
      dark: false,
      centres: [[.62, .16, 1.0], [.88, .12, .7], [.78, .55, .9], [.95, .84, .6], [.60, .90, .7],
                [.36, .94, .45], [.12, .90, .35], [.52, .48, .3]],
      flows: [[0, 1], [0, 2], [2, 3], [2, 4], [4, 5], [5, 6], [7, 2], [7, 4], [1, 2], [3, 4], [0, 7]]
    },
    contact: {
      seed: 11,
      dark: true,
      centres: [[.70, .25, .8], [.90, .60, .7], [.58, .80, .6], [.30, .70, .4], [.08, .30, .4]],
      flows: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 2], [4, 0]]
    }
  };

  function flowMap(canvas, layout) {
    var ctx = canvas.getContext("2d");
    var dotLayer = document.createElement("canvas");
    var w = 0, h = 0, dpr = 1, raf = 0, running = false, last = 0;
    var dotCol = layout.dark ? "255,255,255" : "37,99,235";
    var flowCol = layout.dark ? "147,197,253" : "29,78,216";

    // particles travelling along each flow
    var parts = [];
    var r0 = rng(layout.seed + 100);
    layout.flows.forEach(function (f, i) {
      var n = 2 + Math.floor(r0() * 2);
      for (var k = 0; k < n; k++) {
        parts.push({ f: i, t: r0(), v: 0.05 + r0() * 0.06, dir: r0() < 0.5 ? 1 : -1 });
      }
    });

    function arc(f) {
      var a = layout.centres[f[0]], b = layout.centres[f[1]];
      var ax = a[0] * w, ay = a[1] * h, bx = b[0] * w, by = b[1] * h;
      var mx = (ax + bx) / 2, my = (ay + by) / 2;
      var dx = bx - ax, dy = by - ay;
      return { ax: ax, ay: ay, bx: bx, by: by, cx: mx - dy * 0.22, cy: my + dx * 0.22 };
    }
    function at(A, t) {
      var u = 1 - t;
      return [u * u * A.ax + 2 * u * t * A.cx + t * t * A.bx, u * u * A.ay + 2 * u * t * A.cy + t * t * A.by];
    }

    function buildDots() {
      dotLayer.width = canvas.width; dotLayer.height = canvas.height;
      var d = dotLayer.getContext("2d");
      d.setTransform(dpr, 0, 0, dpr, 0, 0);
      var r = rng(layout.seed);
      var scale = Math.min(1.6, (w * h) / (1200 * 700));
      layout.centres.forEach(function (c) {
        var n = Math.round(c[2] * 260 * scale);
        var sd = 26 + c[2] * 34;
        for (var i = 0; i < n; i++) {
          // Box–Muller for a gaussian spread around the cluster centre
          var rad = Math.sqrt(-2 * Math.log(r() + 1e-9)) * sd, th = r() * Math.PI * 2;
          var x = c[0] * w + Math.cos(th) * rad * 1.3, y = c[1] * h + Math.sin(th) * rad;
          var near = Math.max(0, 1 - rad / (sd * 2.6));
          d.fillStyle = "rgba(" + dotCol + "," + (0.10 + near * (layout.dark ? 0.22 : 0.28)).toFixed(3) + ")";
          d.beginPath(); d.arc(x, y, 1.1 + near * 0.9, 0, Math.PI * 2); d.fill();
        }
      });
    }

    function resize() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildDots();
    }

    function draw(dt) {
      ctx.clearRect(0, 0, w, h);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dotLayer, 0, 0); ctx.restore();

      // faint flow paths
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(" + flowCol + "," + (layout.dark ? 0.16 : 0.12) + ")";
      layout.flows.forEach(function (f) {
        var A = arc(f);
        ctx.beginPath(); ctx.moveTo(A.ax, A.ay); ctx.quadraticCurveTo(A.cx, A.cy, A.bx, A.by); ctx.stroke();
      });

      // moving particles with a fading tail
      parts.forEach(function (p) {
        p.t += p.v * dt * p.dir;
        if (p.t > 1) p.t -= 1;
        if (p.t < 0) p.t += 1;
        var A = arc(layout.flows[p.f]);
        var TAIL = 14;
        for (var k = 0; k < TAIL; k++) {
          var tt = p.t - p.dir * k * 0.012;
          if (tt < 0 || tt > 1) break;
          var q = at(A, tt), alpha = (1 - k / TAIL) * (layout.dark ? 0.7 : 0.55);
          ctx.fillStyle = "rgba(" + flowCol + "," + alpha.toFixed(3) + ")";
          ctx.beginPath(); ctx.arc(q[0], q[1], k === 0 ? 2.4 : 1.6 * (1 - k / TAIL) + 0.4, 0, Math.PI * 2); ctx.fill();
        }
      });
    }

    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now; draw(dt);
      if (running) raf = requestAnimationFrame(frame);
    }
    function start() { if (running || reduceMotion) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    resize(); draw(0);
    if ("ResizeObserver" in window) new ResizeObserver(function () { resize(); draw(0); }).observe(canvas);
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) start(); else stop(); }).observe(canvas);
  }


  /* =========================================================
     Experience background: an octilinear metro diagram based on
     the Taipei Metro, with population flows (glowing dots with
     short trails) converging on and dispersing from stations.
     Units are grid steps; Taipei Main Station is (0, 0).
     ========================================================= */
  var NET = [
    { c: "#1d4ed8", p: [[-9, -15], [-4, -10], [0, -6], [0, -4], [0, -2], [0, 0], [0, 2], [3, 2], [6, 2], [9, 2], [11, 2]] },          // Tamsui–Xinyi
    { c: "#1e3a8a", p: [[-15, 11], [-8, 4], [-4, 0], [-2, 0], [0, 0], [3, 0], [6, 0], [9, 0], [18, 0]] },                             // Bannan
    { c: "#3b82f6", p: [[10, -2], [6, -2], [3, -2], [0, -2], [-2, -2], [-2, 0], [-2, 2], [0, 2], [0, 3], [1, 4], [3, 6], [3, 9], [3, 16]] }, // Songshan–Xindian
    { c: "#0ea5e9", p: [[-12, -14], [-4, -6], [-2, -4], [0, -4], [3, -4], [3, -2], [3, 0], [3, 2], [1, 4], [1, 6], [-3, 10], [-6, 16]] },   // Zhonghe–Xinlu
    { c: "#0ea5e9", p: [[-18, -4], [-2, -4]] },                                                                                         // Xinzhuang branch
    { c: "#60a5fa", p: [[17, -11], [12, -6], [8, -6], [6, -4], [6, -2], [6, 0], [6, 2], [6, 4], [9, 7], [14, 12]] }                    // Wenhu
  ];

  function metroBg(canvas) {
    var ctx = canvas.getContext("2d");
    var w = 0, h = 0, U = 40, ox = 0, oy = 0, raf = 0, running = false, last = 0;
    var lines = [], stations = [], hubs = [], trains = [], flows = [];
    var r = rng(29);

    function P(q) { return [ox + q[0] * U, oy + q[1] * U]; }
    function smooth(pts, R) {
      var out = [pts[0]], keys = [0];
      for (var i = 1; i < pts.length - 1; i++) {
        var a = pts[i - 1], b = pts[i], c = pts[i + 1];
        var d1 = Math.hypot(a[0] - b[0], a[1] - b[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
        var cross = Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
        if (cross < 1e-6) { out.push(b); keys.push(out.length - 1); continue; }          // straight through
        var rr2 = Math.min(R, d1 / 2, d2 / 2);
        var p1 = [b[0] + (a[0] - b[0]) * rr2 / d1, b[1] + (a[1] - b[1]) * rr2 / d1];
        var p2 = [b[0] + (c[0] - b[0]) * rr2 / d2, b[1] + (c[1] - b[1]) * rr2 / d2];
        for (var k = 0; k <= 8; k++) {
          var t = k / 8, u = 1 - t;
          out.push([u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]]);
          if (k === 4) keys.push(out.length - 1);
        }
      }
      out.push(pts[pts.length - 1]); keys.push(out.length - 1);
      return { pts: out, keys: keys };
    }
    function at(L, d) {
      d = Math.max(0, Math.min(L.len, d));
      var lo = 1, hi = L.cum.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (L.cum[mid] < d) lo = mid + 1; else hi = mid; }
      var i = lo, a = L.pts[i - 1], b = L.pts[i], seg = L.cum[i] - L.cum[i - 1] || 1, f = (d - L.cum[i - 1]) / seg;
      return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }

    function build() {
      U = Math.max(30, Math.min(56, Math.min(w / 24, h / 26)));
      ox = w * (w < 700 ? .5 : .64); oy = h * .47;
      stations = []; hubs = [];
      lines = NET.map(function (L) {
        var sm = smooth(L.p.map(P), U * .55), pts = sm.pts, cum = [0];
        for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        var line = { c: L.c, pts: pts, cum: cum, len: cum[cum.length - 1], st: [] };
        sm.keys.slice(1, -1).forEach(function (ki) { line.st.push({ d: cum[ki], key: true }); });
        for (var d = U * .9; d < line.len - U * .3; d += U * 1.1) {
          if (!line.st.some(function (m) { return Math.abs(m.d - d) < U * .55; })) line.st.push({ d: d, key: false });
        }
        line.st.sort(function (a, b) { return a.d - b.d; });
        line.st.forEach(function (sd) {
          var o = at(line, sd.d), hit = null;
          stations.forEach(function (s) { if (Math.hypot(s.x - o.p[0], s.y - o.p[1]) < U * .3) hit = s; });
          if (hit) { hit.n++; }
          else stations.push({ x: o.p[0], y: o.p[1], ang: o.ang, c: L.c, n: 1, pulse: 0 });
        });
        return line;
      });
      hubs = stations.filter(function (s) { return s.n > 1; });
      if (!trains.length) {
        lines.forEach(function (L, li) {
          for (var k = 0; k < 2; k++) trains.push({ l: li, s: r() * L.len, dir: k ? -1 : 1, v: U * 1.6, wait: 0 });
        });
      }
      flows = [];
      var n = Math.round(Math.min(110, Math.max(30, (w * h) / 22000)));
      for (var i = 0; i < n; i++) flows.push(newFlow(true));
    }

    function newFlow(initial) {
      var pool = r() < .55 ? hubs : stations;
      var st = pool[Math.floor(r() * pool.length)] || { x: w / 2, y: h / 2 };
      var ang = r() * Math.PI * 2, dist = U * (2 + r() * 5);
      var far = [st.x + Math.cos(ang) * dist, st.y + Math.sin(ang) * dist];
      var inbound = r() < .7;                                // mostly commuting in, some dispersing
      var a = inbound ? far : [st.x, st.y], b = inbound ? [st.x, st.y] : far;
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, bend = (r() - .5) * .8;
      return { a: a, b: b, c: [mx - (b[1] - a[1]) * bend, my + (b[0] - a[0]) * bend], st: st, inbound: inbound,
               t: initial ? r() : 0, v: .12 + r() * .14, trail: [] };
    }

    function step(dt) {
      trains.forEach(function (t) {
        var L = lines[t.l];
        if (t.wait > 0) { t.wait -= dt; return; }
        var near = Infinity;
        L.st.forEach(function (sd) { var dd = (sd.d - t.s) * t.dir; if (dd >= 0 && dd < near) near = dd; });
        var prev = t.s;
        t.s += t.dir * t.v * Math.max(.18, Math.min(1, near / (U * 1.1))) * dt;
        L.st.forEach(function (sd) { if ((prev - sd.d) * (t.s - sd.d) < 0) { t.s = sd.d; t.wait = sd.key ? 1.4 : .8; } });
        if (t.s > L.len) { t.s = L.len; t.dir = -1; }
        if (t.s < 0) { t.s = 0; t.dir = 1; }
      });
      flows.forEach(function (f, i) {
        f.t += f.v * dt;
        var u = 1 - f.t, x = u * u * f.a[0] + 2 * u * f.t * f.c[0] + f.t * f.t * f.b[0], y = u * u * f.a[1] + 2 * u * f.t * f.c[1] + f.t * f.t * f.b[1];
        f.trail.unshift([x, y]); if (f.trail.length > 6) f.trail.pop();
        if (f.t >= 1) { if (f.inbound) f.st.pulse = 1; flows[i] = newFlow(false); }
      });
      stations.forEach(function (s) { if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt * 1.1); });
    }

    function drawTrain(t) {
      var L = lines[t.l], CAR = U * .42, GAP = 2;
      for (var k = 2; k >= 0; k--) {
        var o = at(L, t.s - t.dir * k * (CAR + GAP));
        ctx.save(); ctx.translate(o.p[0], o.p[1]); ctx.rotate(o.ang + (t.dir < 0 ? Math.PI : 0));
        ctx.fillStyle = "#fff"; ctx.strokeStyle = L.c; ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-CAR / 2, -4, CAR, 8, k === 0 ? [2, 4, 4, 2] : 2); else ctx.rect(-CAR / 2, -4, CAR, 8);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = L.c; ctx.globalAlpha = .8;
        for (var wv = 0; wv < 3; wv++) ctx.fillRect(-CAR / 2 + 2.5 + wv * (CAR - 5) / 3, -1.5, (CAR - 5) / 3 - 1.5, 3);
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      // soft population hotspots around interchange stations
      hubs.forEach(function (s) {
        var g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, U * 3.2);
        g.addColorStop(0, "rgba(59,130,246,.10)"); g.addColorStop(1, "rgba(59,130,246,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, U * 3.2, 0, Math.PI * 2); ctx.fill();
      });
      // population flows: dots with fading trails
      flows.forEach(function (f) {
        var fade = Math.min(1, f.t * 4, (1 - f.t) * 6);
        for (var k = 1; k < f.trail.length; k++) {
          ctx.strokeStyle = "rgba(59,130,246," + (.2 * fade * (1 - k / f.trail.length)).toFixed(3) + ")";
          ctx.lineWidth = 2; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(f.trail[k - 1][0], f.trail[k - 1][1]); ctx.lineTo(f.trail[k][0], f.trail[k][1]); ctx.stroke();
        }
        if (f.trail[0]) { ctx.fillStyle = "rgba(59,130,246," + (.45 * fade).toFixed(3) + ")"; ctx.beginPath(); ctx.arc(f.trail[0][0], f.trail[0][1], 2.6, 0, Math.PI * 2); ctx.fill(); }
      });
      // lines: white casing, then colour
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      lines.forEach(function (L) {
        ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 11; ctx.beginPath();
        L.pts.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke();
      });
      lines.forEach(function (L) {
        ctx.strokeStyle = L.c; ctx.globalAlpha = .62; ctx.lineWidth = 6; ctx.beginPath();
        L.pts.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      // stations: ticks for ordinary stops, rings for interchanges
      stations.forEach(function (s) {
        if (s.pulse > 0) {
          ctx.strokeStyle = "rgba(29,78,216," + (.45 * s.pulse).toFixed(3) + ")"; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(s.x, s.y, 8 + (1 - s.pulse) * 16, 0, Math.PI * 2); ctx.stroke();
        }
        if (s.n > 1) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#0b1f3a"; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(s.x, s.y, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else if (s.x > -10 && s.x < w + 10 && s.y > -10 && s.y < h + 10) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = s.c; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(s.x, s.y, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      });
      trains.forEach(drawTrain);
    }

    function resize() {
      var rc = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rc.width; h = rc.height;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      step(dt); draw();
      if (running) raf = requestAnimationFrame(frame);
    }
    function start() { if (running || reduceMotion) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    resize();
    if (reduceMotion) { for (var i = 0; i < 90; i++) step(1 / 30); }
    draw();
    if ("ResizeObserver" in window) new ResizeObserver(function () { resize(); draw(); }).observe(canvas);
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) start(); else stop(); }).observe(canvas);
  }

  /* =========================================================
     Honors: one train runs along the timeline line, stopping at
     each award station, then leaves and comes round again.
     ========================================================= */
  var TRAIN_SVG = '<svg viewBox="0 0 104 26" xmlns="http://www.w3.org/2000/svg">' +
    '<g stroke="#0b1f3a" stroke-opacity=".7" stroke-width="1.2">' +
    '<rect x="1" y="3" width="32" height="20" rx="4" fill="#fff"/>' +
    '<rect x="35" y="3" width="32" height="20" rx="4" fill="#fff"/>' +
    '<path d="M69 3h22c7 0 12 5 12 10s-5 10-12 10H69z" fill="#fff"/></g>' +
    '<g fill="#1d4ed8"><rect x="1.6" y="16" width="31" height="3"/><rect x="35.6" y="16" width="31" height="3"/><path d="M69.6 16h31.2c-.6 1.2-1.6 2.2-2.8 3H69.6z"/></g>' +
    '<g fill="#0b1f3a" fill-opacity=".7"><rect x="5" y="7" width="7" height="6" rx="1"/><rect x="14" y="7" width="7" height="6" rx="1"/><rect x="23" y="7" width="7" height="6" rx="1"/>' +
    '<rect x="39" y="7" width="7" height="6" rx="1"/><rect x="48" y="7" width="7" height="6" rx="1"/><rect x="57" y="7" width="7" height="6" rx="1"/>' +
    '<rect x="73" y="7" width="7" height="6" rx="1"/><rect x="82" y="7" width="7" height="6" rx="1"/><path d="M93 7h3c2.5 1 4 3 4.5 6H93z"/></g>' +
    '<circle cx="99" cy="18" r="1.4" fill="#fde68a"/></svg>';

  function awardsTrain() {
    var track = document.querySelector(".h-track"), train = track && track.querySelector(".h-train");
    if (!track || !train) return;
    train.innerHTML = TRAIN_SVG;
    var stops = [], plan = [], idx = 0, x = 0, phase = "move", timer = 0, from = 0, to = 0, dur = 1, raf = 0, last = 0, running = false;
    var TL = 144;
    function measure() {
      var base = track.getBoundingClientRect().left;
      stops = Array.prototype.map.call(document.querySelectorAll(".h-stop"), function (li) {
        return li.getBoundingClientRect().left - base + 25 - TL / 2;   // centre the train on the station
      });
      plan = [-TL - 20].concat(stops, [track.clientWidth + 20]);
    }
    function next() {
      idx++;
      if (idx >= plan.length) { idx = 0; x = plan[0]; phase = "pause"; timer = 1.2; return; }
      from = x; to = plan[idx]; dur = Math.max(1.2, Math.abs(to - from) / 130); timer = 0; phase = "move";
    }
    function frame(now) {
      var dt = Math.min(.05, (now - last) / 1000); last = now;
      if (phase === "move") {
        timer += dt;
        var k = Math.min(1, timer / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        x = from + (to - from) * e;
        if (k >= 1) { if (idx > 0 && idx < plan.length - 1) { phase = "dwell"; timer = 1.3; } else next(); }
      } else {
        timer -= dt;
        if (timer <= 0) next();
      }
      train.style.transform = "translateX(" + x.toFixed(1) + "px)";
      if (running) raf = requestAnimationFrame(frame);
    }
    measure(); x = plan[0]; idx = 0; next();
    if (reduceMotion) { train.style.transform = "translateX(" + stops[stops.length - 1] + "px)"; return; }
    window.addEventListener("resize", measure);
    new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
      else if (!es[0].isIntersecting) { running = false; cancelAnimationFrame(raf); }
    }).observe(track);
  }

  // length of the metro line, so the little "train" runs the full timeline
  function setLineLength() {
    var tl = document.querySelector(".timeline");
    if (tl) tl.style.setProperty("--line-len", Math.max(0, tl.offsetHeight - 62 - 30 - 46) + "px");
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("canvas.flow-bg").forEach(function (cv) {
      var layout = LAYOUTS[cv.dataset.density];
      if (layout) flowMap(cv, layout);
    });
    document.querySelectorAll("canvas.metro-bg").forEach(function (cv) { metroBg(cv); });
    awardsTrain();
    setLineLength();
    window.addEventListener("resize", setLineLength);

    // fade sections in as they scroll into view
    var revealIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); revealIO.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll(".reveal").forEach(function (el) {
      if (reduceMotion) el.classList.add("in"); else revealIO.observe(el);
    });

    // touch screens: first tap opens a project's summary, links inside then work normally
    var noHover = window.matchMedia("(hover: none)").matches;
    var cards = document.querySelectorAll(".project");
    cards.forEach(function (card) {
      card.addEventListener("click", function (e) {
        if (!noHover || card.classList.contains("open")) return;
        e.preventDefault();
        cards.forEach(function (c) { c.classList.remove("open"); });
        card.classList.add("open");
      });
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".project")) cards.forEach(function (c) { c.classList.remove("open"); });
    });
  });
})();
