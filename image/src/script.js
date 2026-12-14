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

  // length of the metro line, so the little "train" runs the full timeline
  function setLineLength() {
    var tl = document.querySelector(".timeline");
    if (tl) tl.style.setProperty("--line-len", Math.max(0, tl.offsetHeight - 82) + "px");
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("canvas.flow-bg").forEach(function (cv) {
      var layout = LAYOUTS[cv.dataset.density];
      if (layout) flowMap(cv, layout);
    });
    setLineLength();
    window.addEventListener("resize", setLineLength);
  });
})();
