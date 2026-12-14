(function () {
  'use strict';

  // --- Setup canvas overlay ---
  var canvas = document.createElement('canvas');
  canvas.id = 'particle-cursor-canvas';
  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2147483647;';
  document.documentElement.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // --- State ---
  var mouse = {
    x: -1000,
    y: -1000,
    lastX: -1000,
    lastY: -1000,
    vx: 0,
    vy: 0,
    active: false,
    idleSince: 0,
  };

  var TRAIL_IDLE_MS = 800; // 静止多久后进入静止环绕模式
  var particles = [];
  var hueCounter = 0;

  // Track mouse
  window.addEventListener('mousemove', function (e) {
    var now = performance.now();
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    mouse.idleSince = now;
  });
  window.addEventListener('mouseleave', function () {
    mouse.active = false;
    // 鼠标离开页面，立即让所有粒子快速消散（直接清空）
    particles.length = 0;
  });
  // 窗口失焦或切换标签页时也清除，避免残留环绕在最后位置
  window.addEventListener('blur', function () {
    mouse.active = false;
    particles.length = 0;
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      mouse.active = false;
      particles.length = 0;
    }
  });

  // Touch support (simplified)
  window.addEventListener(
    'touchmove',
    function (e) {
      if (e.touches.length > 0) {
        var t = e.touches[0];
        mouse.x = t.clientX;
        mouse.y = t.clientY;
        mouse.active = true;
        mouse.idleSince = performance.now();
      }
    },
    { passive: true }
  );

  // --- Particle constructors ---

  // Trail particle: spawns behind cursor while moving, flows and fades
  function spawnTrail(x, y, vx, vy) {
    var speed = Math.sqrt(vx * vx + vy * vy);
    if (speed < 0.1) return;
    var count = Math.min(3, Math.max(1, Math.round(speed / 6)));
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var spread = 1 + Math.random() * 2;
      var backAngle = Math.atan2(-vy, -vx) + (Math.random() - 0.5) * 1.6;
      var s = 0.4 + Math.random() * 1.6;
      particles.push({
        type: 'trail',
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(backAngle) * s + Math.cos(angle) * spread * 0.3,
        vy: Math.sin(backAngle) * s + Math.sin(angle) * spread * 0.3,
        life: 0,
        maxLife: 600 + Math.random() * 400,
        size: 2 + Math.random() * 2.5,
        hue: (hueCounter + Math.random() * 40) % 360,
        gravity: 0.002,
        drag: 0.97,
      });
    }
    hueCounter = (hueCounter + 3) % 360;
  }

  // Orbit particle: circle around cursor while idle, then dissipate
  function spawnOrbit(x, y) {
    var count = 20;
    for (var i = 0; i < count; i++) {
      var t = i / count;
      var baseAngle = t * Math.PI * 2;
      var radius = 30 + Math.random() * 20;
      particles.push({
        type: 'orbit',
        anchorX: x,
        anchorY: y,
        angle: baseAngle,
        orbitRadius: radius,
        orbitSpeed: 0.03 + Math.random() * 0.03,
        driftAngle: Math.random() * Math.PI * 2,
        driftPhase: 0,
        driftAmp: 6 + Math.random() * 8,
        x: x + Math.cos(baseAngle) * radius,
        y: y + Math.sin(baseAngle) * radius,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1800 + Math.random() * 600,
        size: 2.2 + Math.random() * 1.8,
        hue: (hueCounter + t * 80) % 360,
      });
    }
    hueCounter = (hueCounter + 20) % 360;
  }

  // Click burst: explosion + ring of particles
  function spawnClick(x, y) {
    // Explosion burst
    var burstCount = 28;
    for (var i = 0; i < burstCount; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 3 + Math.random() * 5;
      particles.push({
        type: 'burst',
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0,
        maxLife: 700 + Math.random() * 400,
        size: 2 + Math.random() * 2,
        hue: (hueCounter + Math.random() * 60) % 360,
        gravity: 0.015,
        drag: 0.95,
      });
    }
    // Ring orbit feedback
    var ringCount = 24;
    for (var j = 0; j < ringCount; j++) {
      var t2 = j / ringCount;
      var a2 = t2 * Math.PI * 2;
      particles.push({
        type: 'clickring',
        x: x,
        y: y,
        vx: Math.cos(a2) * 3.5,
        vy: Math.sin(a2) * 3.5,
        life: 0,
        maxLife: 900 + Math.random() * 300,
        size: 2.4 + Math.random() * 1.5,
        hue: (hueCounter + t2 * 120) % 360,
        gravity: 0,
        drag: 0.94,
        targetRadius: 40 + Math.random() * 10,
        cx: x,
        cy: y,
        angle: a2,
        settled: false,
      });
    }
    hueCounter = (hueCounter + 40) % 360;
  }

  window.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    spawnClick(e.clientX, e.clientY);
  });
  window.addEventListener(
    'touchstart',
    function (e) {
      if (e.touches.length > 0) {
        spawnClick(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );

  // --- Main loop ---
  var lastOrbitTrigger = 0;
  var ORBIT_COOLDOWN = 1500; // 避免频繁触发 idle 环绕

  function tick(now) {
    // Update mouse velocity
    var dx = mouse.x - mouse.lastX;
    var dy = mouse.y - mouse.lastY;
    mouse.vx = dx; // per-frame, will be used directly
    mouse.vy = dy;
    mouse.lastX = mouse.x;
    mouse.lastY = mouse.y;

    // Spawn trail while moving
    if (mouse.active && Math.abs(dx) + Math.abs(dy) > 1) {
      spawnTrail(mouse.x, mouse.y, dx, dy);
    }

    // Idle orbit trigger
    if (
      mouse.active &&
      now - mouse.idleSince > TRAIL_IDLE_MS &&
      now - lastOrbitTrigger > ORBIT_COOLDOWN
    ) {
      spawnOrbit(mouse.x, mouse.y);
      lastOrbitTrigger = now;
      // 下一次 idle 环绕需要再次 "移动→静止" 才触发，重置 idleSince
      mouse.idleSince = now;
    }

    // Update particles
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life += 16.67; // approximate ms per frame
      var t = p.life / p.maxLife;
      if (t >= 1) {
        particles.splice(i, 1);
        continue;
      }

      if (p.type === 'trail') {
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
      } else if (p.type === 'orbit') {
        // Small drifting orbit around anchor
        p.angle += p.orbitSpeed;
        p.driftPhase += 0.05;
        var r = p.orbitRadius + Math.sin(p.driftPhase + p.driftAngle) * p.driftAmp * 0.4;
        p.x = p.anchorX + Math.cos(p.angle) * r;
        p.y = p.anchorY + Math.sin(p.angle) * r;
      } else if (p.type === 'burst') {
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
      } else if (p.type === 'clickring') {
        // Expand outward into a ring, then contract and fade
        if (!p.settled) {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.92;
          p.vy *= 0.92;
          var curR = Math.hypot(p.x - p.cx, p.y - p.cy);
          if (curR >= p.targetRadius || Math.hypot(p.vx, p.vy) < 0.3) {
            p.settled = true;
          }
        } else {
          // Slow drift around center, radius decays
          var radiusNow = p.targetRadius * (1 - t * 0.6);
          p.angle += 0.04 * (Math.sin(p.angle * 2 + p.life * 0.01) * 0.4 + 0.8);
          p.x = p.cx + Math.cos(p.angle) * radiusNow;
          p.y = p.cy + Math.sin(p.angle) * radiusNow;
        }
      }
    }

    // Draw
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (var j = 0; j < particles.length; j++) {
      var p2 = particles[j];
      var t2 = p2.life / p2.maxLife;
      // Fade out near end
      var fade = t2 < 0.1 ? t2 / 0.1 : t2 > 0.85 ? (1 - t2) / 0.15 : 1;
      var alpha = Math.max(0, Math.min(1, fade)) * 0.9;

      ctx.beginPath();
      ctx.fillStyle = 'hsla(' + p2.hue + ', 90%, 62%, ' + alpha + ')';
      ctx.shadowColor = 'hsla(' + p2.hue + ', 90%, 62%, ' + alpha * 0.7 + ')';
      ctx.shadowBlur = 8;
      ctx.arc(p2.x, p2.y, p2.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // reset shadow for next frame perf
    ctx.shadowBlur = 0;

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
