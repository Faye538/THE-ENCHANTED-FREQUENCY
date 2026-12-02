/* ============================================================
   MEDIUM — site behaviour
   Vanilla scroll engine, iris transitions, cursor, sound.
   ============================================================ */

(() => {
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fine = window.matchMedia("(pointer: fine)");
  const exhibitionParallax = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const MAGIC_KEY = "medium:magic-wand-v1";
  const magic = { phase: 0, phaseAt: performance.now(), revealed: false, revealAt: 0, startLighting: null };

  /* ---------------------------------------------------------- wand sparkles */

  const magicSparkles = (() => {
    let canvas = null;
    let ctx = null;
    let width = 1;
    let height = 1;
    let particles = [];
    let raf = 0;
    let last = 0;
    const colors = ["#fff6df", "#efd7a4", "#d8b06a", "#c59a4e", "#fffdf4"];
    const TAU = Math.PI * 2;

    function resize() {
      if (!canvas) return;
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function init(element) {
      if (!element) return;
      canvas = element;
      ctx = canvas.getContext("2d");
      if (!ctx) return;
      resize();
      window.addEventListener("resize", resize);
    }

    function drawStar(x, y, radius, rotation, alpha, color, points) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      if (!points) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
        return;
      }
      const inner = radius * (points === 4 ? 0.2 : 0.42);
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const angle = rotation + (i * Math.PI) / points;
        const r = i % 2 ? inner : radius;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    function spawn(x, y, count, power, burst) {
      for (let i = 0; i < count; i++) {
        const angle = burst ? Math.random() * TAU : (Math.random() - 0.5) * 1.4 - Math.PI / 2;
        const speed = (burst ? 28 + Math.random() * 150 : 5 + Math.random() * 18) * power;
        particles.push({
          x: x + (Math.random() - 0.5) * (burst ? 16 : 5),
          y: y + (Math.random() - 0.5) * (burst ? 16 : 5),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (burst ? 8 : 5),
          life: 0,
          max: burst ? 1.1 + Math.random() * 1.3 : 0.55 + Math.random() * 0.75,
          size: (burst ? 1.7 : 0.9) + Math.random() * (burst ? 3.2 : 1.7),
          rot: Math.random() * TAU,
          spin: (Math.random() - 0.5) * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          points: Math.random() < 0.62 ? 4 : 0,
        });
      }
      if (particles.length > 110) particles.splice(0, particles.length - 110);
    }

    function start() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    function emit(x, y, count = 1, power = 0.6) {
      if (!ctx || !fine.matches || reduced.matches) return;
      spawn(x, y, count, power, false);
      start();
    }

    function burst(x, y, count = 5, power = 0.9) {
      if (!ctx || !fine.matches || reduced.matches) return;
      spawn(x, y, count, power, true);
      start();
    }

    function reveal(x, y) {
      if (!ctx || !fine.matches || reduced.matches) return;
      spawn(x, y, 28, 1.35, true);
      start();
    }

    function loop(now) {
      raf = 0;
      const dt = clamp((now - last) / 1000, 0.001, 0.05);
      last = now;
      ctx.clearRect(0, 0, width, height);
      if (reduced.matches) {
        particles = [];
        return;
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.max) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy -= 4 * dt;
        p.vx *= Math.exp(-1.8 * dt);
        p.vy *= Math.exp(-1.4 * dt);
        const t = p.life / p.max;
        const alpha = Math.pow(1 - t, 1.4);
        drawStar(p.x, p.y, p.size * (1 - t * 0.55), p.rot + p.spin * p.life, alpha, p.color, p.points);
      }
      ctx.globalAlpha = 1;
      if (particles.length) raf = requestAnimationFrame(loop);
    }

    return { init, emit, burst, reveal };
  })();


  /* ---------------------------------------------------------- sound */

  const Sound = (() => {
    let ctx = null;
    let master = null;
    let started = false;
    let on = false;

    function ensure() {
      if (started) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);

      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 850;
      lp.Q.value = 0.3;
      const ng = ctx.createGain();
      ng.gain.value = 0.055;
      noise.connect(lp).connect(ng).connect(master);
      noise.start();

      const hum = ctx.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 55;
      const hg = ctx.createGain();
      hg.gain.value = 0.016;
      hum.connect(hg).connect(master);
      hum.start();

      started = true;
    }

    function setOn(value) {
      ensure();
      if (!ctx) return false;
      if (ctx.state === "suspended") ctx.resume();
      on = value;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.25);
      document.dispatchEvent(new CustomEvent("soundchange", { detail: { on } }));
      return on;
    }

    function toggle() {
      ensure();
      if (!ctx) return false;
      return setOn(!on);
    }

    function needle() {
      if (!started || !on) return;
      const t = ctx.currentTime;
      const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.09), ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const env = 1 - i / d.length;
        d[i] = (Math.random() * 2 - 1) * env * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = b;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1400;
      f.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.value = 0.2;
      src.connect(f).connect(g).connect(master);
      src.start(t);
    }

    return { toggle, setOn, needle, get on() { return on; } };
  })();

  function initSoundButtons() {
    $$("[data-sound-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => Sound.toggle());
    });
    $$("[data-play]").forEach((btn) => {
      btn.addEventListener("click", () => Sound.toggle());
    });
    document.addEventListener("soundchange", (event) => {
      const on = event.detail.on;
      $$("[data-sound-toggle]").forEach((btn) => {
        btn.textContent = on ? "Sound on" : "Sound off";
        btn.classList.toggle("is-on", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
      $$("[data-play]").forEach((btn) => {
        btn.classList.toggle("is-playing", on);
        const label = $(".play-label", btn);
        if (label) label.textContent = on ? "Sound on" : "Play the record";
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  }

  /* ---------------------------------------------------------- transition */

  let navigating = false;
  let uncovered = false;

  function uncover() {
    const el = $("#transition");
    if (!el) return;
    if (uncovered) return;
    uncovered = true;
    if (reduced.matches) {
      el.style.visibility = "hidden";
      el.classList.remove("is-cover");
      return;
    }
    el.classList.remove("is-cover");
    el.classList.add("is-out");
    window.setTimeout(() => { el.style.visibility = "hidden"; }, 1000);
  }

  function cover(x, y, mark, meta) {
    const el = $("#transition");
    if (!el) return;
    uncovered = false;
    el.style.visibility = "visible";
    el.style.setProperty("--ox", `${(x / window.innerWidth) * 100}%`);
    el.style.setProperty("--oy", `${(y / window.innerHeight) * 100}%`);
    const markEl = $(".transition__mark", el);
    const metaEl = $(".transition__meta", el);
    if (mark && markEl) markEl.textContent = mark;
    if (meta && metaEl) metaEl.textContent = meta;
    el.classList.remove("is-out");
    el.classList.add("is-cover");
  }

  function initTransitions() {
    window.mediumNavigate = (link, x, y) => {
      if (!link || navigating) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      navigating = true;
      const rect = link.getBoundingClientRect();
      const px = Number.isFinite(x) ? x : rect.left + rect.width / 2;
      const py = Number.isFinite(y) ? y : rect.top + rect.height / 2;
      cover(px, py, link.dataset.mark || "MEDIUM", link.dataset.meta || "RECORDS");
      const delay = reduced.matches ? 0 : 720;
      window.setTimeout(() => { window.location.href = href; }, delay);
    };

    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-transition]");
      if (!link) return;
      if (link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      const rect = link.getBoundingClientRect();
      const x = event.clientX || rect.left + rect.width / 2;
      const y = event.clientY || rect.top + rect.height / 2;
      window.mediumNavigate(link, x, y);
    });

    window.addEventListener("pageshow", (event) => {
      if (event.persisted) {
        navigating = false;
        uncovered = false;
        uncover();
      }
    });

    window.addEventListener("load", () => {
      window.setTimeout(uncover, 260);
      window.setTimeout(uncover, 2600);
    });
  }

  /* ---------------------------------------------------------- cursor */

  function initCursor() {
    if (!fine.matches) return;
    const cursor = $(".cursor");
    if (!cursor) return;
    const wand = $("[data-cursor-wand]", cursor);
    if (!wand) return;
    document.body.classList.add("has-cursor");
    magicSparkles.init($("[data-cursor-sparks]", cursor));
    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let lastX = mx;
    let lastY = my;
    let lastSpark = 0;

    function place(x, y) {
      wand.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
    place(mx, my);
    cursor.classList.add("is-out");

    window.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      mx = event.clientX;
      my = event.clientY;
      place(mx, my);
      cursor.classList.remove("is-out");
      const now = performance.now();
      const distance = Math.hypot(mx - lastX, my - lastY);
      if (distance > 5 && now - lastSpark > 110 + Math.random() * 120) {
        magicSparkles.emit(mx, my, 1, 0.5);
        lastSpark = now;
      }
      lastX = mx;
      lastY = my;
    }, { passive: true });

    document.addEventListener("pointerover", (event) => {
      const target = event.target.closest("a, button, [data-cursor]");
      if (!target) return;
      cursor.classList.remove("is-out");
      cursor.classList.add("is-hover");
      if (!reduced.matches) magicSparkles.emit(mx, my, 2, 0.75);
    });

    document.addEventListener("pointerout", (event) => {
      if (!event.relatedTarget || !event.relatedTarget.closest("a, button, [data-cursor]")) {
        cursor.classList.remove("is-hover");
      }
    });

    window.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") return;
      cursor.classList.remove("is-out");
      cursor.classList.add("is-down");
      magicSparkles.burst(mx, my, 4, 0.8);
    });
    window.addEventListener("pointerup", () => cursor.classList.remove("is-down"));
    document.addEventListener("mouseleave", () => cursor.classList.add("is-out"));
    document.addEventListener("mouseenter", () => cursor.classList.remove("is-out"));
  }

  /* ---------------------------------------------------------- nav + progress */

  function initNav() {
    const nav = $(".nav");
    const bar = $("#progress");
    let last = window.scrollY;
    let ticking = false;

    function update() {
      const y = window.scrollY;
      if (nav) {
        if (y > 220 && y > last + 4) nav.classList.add("is-hidden");
        else if (y < last - 4 || y < 220) nav.classList.remove("is-hidden");
      }
      if (bar) {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.width = `${clamp(h > 0 ? y / h : 0, 0, 1) * 100}%`;
      }
      last = y;
      ticking = false;
    }

    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  /* ---------------------------------------------------------- listening room */

  function initVinylRoom() {
    const room = $("[data-vinyl-room]");
    const stage = $("[data-vinyl-stage]", room || document);
    const track = $("[data-vinyl-track]", room || document);
    if (!room || !stage || !track) return;
    const vinyls = $$(".vinyl", track);
    const infos = $$(".vinyl-info__block", room);
    const tabs = $$(".vinyl-tab", room);
    const tints = $$(".vinyl-room__tint", room);
    const counts = $$("[data-vinyl-current]", room);
    const announce = $("[data-vinyl-announce]", room);
    const n = vinyls.length;
    if (!n) return;

    const initial = 2;
    const accents = tabs.map((el) => el.style.getPropertyValue("--accent").trim());
    let position = initial;
    let target = initial;
    let velocity = 0;
    let dragging = false;
    let settling = false;
    let active = -1;
    let raf = 0;
    let lastFrame = 0;
    let spacing = 1;
    let depth = 1;
    let base = 1;
    let startX = 0;
    let startPos = initial;
    let lastPos = initial;
    let lastTime = 0;
    let moved = false;
    let clickIndex = null;
    let wheelLock = 0;

    function measure() {
      base = vinyls[0].getBoundingClientRect().width || 360;
      spacing = base * 0.74;
      depth = base * 0.32;
    }

    function clampPosition(value) {
      if (value < 0) return value * 0.32;
      if (value > n - 1) return (n - 1) + (value - (n - 1)) * 0.32;
      return value;
    }

    function render() {
      vinyls.forEach((el, i) => {
        const offset = i - position;
        const abs = Math.abs(offset);
        const d = Math.min(abs, 3);
        const x = offset * spacing;
        const z = -d * depth;
        const scale = 1 - d * 0.14;
        const rotate = clamp(-offset * 13, -26, 26);
        el.style.transform = `translate(-50%, -50%) translate3d(${x}px, 0px, ${z}px) rotateY(${rotate}deg) rotateX(2deg) scale(${scale})`;
        el.style.opacity = String(clamp(1 - abs * 0.1, 0.55, 1));
        el.style.zIndex = String(100 - Math.round(abs * 10));
      });
      stage.dataset.position = position.toFixed(3);
      room.classList.add("is-ready");
    }

    function setActive(i, announceChange) {
      if (i === active) return;
      active = i;
      infos.forEach((el, j) => {
        const on = j === i;
        el.classList.toggle("is-active", on);
        el.inert = !on;
      });
      tabs.forEach((el, j) => {
        const on = j === i;
        el.classList.toggle("is-active", on);
        el.setAttribute("aria-pressed", on ? "true" : "false");
      });
      tints.forEach((el, j) => el.classList.toggle("is-active", j === i));
      counts.forEach((el) => { el.textContent = String(i + 1).padStart(2, "0"); });
      room.style.setProperty("--accent", accents[i] || "#c22a2d");
      stage.dataset.active = String(i);
      if (announceChange) {
        const title = $(".vinyl-info__title", infos[i])?.innerText.replace(/\n/g, " ") || "";
        const zh = $(".vinyl-info__zh", infos[i])?.innerText || "";
        if (announce) announce.textContent = `Theory ${i + 1} of ${n}: ${title}, ${zh}.`;
        Sound.needle();
      }
    }

    function wake() {
      if (raf) return;
      lastFrame = performance.now();
      raf = requestAnimationFrame(step);
    }

    function step(now) {
      raf = 0;
      const dt = clamp((now - lastFrame) / 1000, 0.001, 0.05);
      lastFrame = now;
      if (!dragging && settling) {
        const omega = 7.4;
        const acceleration = omega * omega * (target - position) - 2 * omega * velocity;
        velocity += acceleration * dt;
        position += velocity * dt;
        if (Math.abs(target - position) < 0.006 && Math.abs(velocity) < 0.02) {
          position = target;
          velocity = 0;
          settling = false;
        }
      }
      render();
      const nearest = clamp(Math.round(position), 0, n - 1);
      if (nearest !== active) setActive(nearest, true);
      if (dragging || settling) raf = requestAnimationFrame(step);
    }

    function snapTo(i, impulse, keepVelocity) {
      target = clamp(Math.round(i), 0, n - 1);
      if (!keepVelocity) velocity = impulse || 0;
      settling = true;
      wake();
    }

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove("is-dragging");
      const idle = performance.now() - lastTime;
      const releaseVelocity = idle > 120 ? 0 : velocity;
      if (!moved && clickIndex !== null) {
        snapTo(clickIndex, clickIndex > position ? 0.6 : -0.6, false);
        return;
      }
      const predicted = position + releaseVelocity * 0.18;
      snapTo(predicted, releaseVelocity, true);
    }

    stage.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      dragging = true;
      settling = false;
      startX = event.clientX;
      startPos = position;
      lastPos = position;
      lastTime = performance.now();
      velocity = 0;
      moved = false;
      let best = null;
      let bestDistance = Infinity;
      vinyls.forEach((el, i) => {
        const rect = el.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.hypot(event.clientX - centerX, event.clientY - centerY);
        if (distance < Math.min(rect.width, rect.height) / 2 && distance < bestDistance) {
          best = i;
          bestDistance = distance;
        }
      });
      clickIndex = best;
      stage.setPointerCapture(event.pointerId);
      stage.classList.add("is-dragging");
      stage.focus({ preventScroll: true });
      wake();
    });

    stage.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      position = clampPosition(startPos - dx / spacing);
      const now = performance.now();
      const dt = Math.max(now - lastTime, 1);
      const instant = (position - lastPos) / (dt / 1000);
      velocity = lerp(velocity, instant, 0.35);
      lastPos = position;
      lastTime = now;
      render();
    });

    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("lostpointercapture", endDrag);

    stage.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const current = clamp(Math.round(position), 0, n - 1);
      const next = clamp(current + direction, 0, n - 1);
      if (next !== current) snapTo(next, direction * 1.4, false);
    });

    stage.addEventListener("wheel", (event) => {
      const direction = Math.sign(event.deltaY);
      if (!direction) return;
      const current = clamp(Math.round(position), 0, n - 1);
      const next = clamp(current + direction, 0, n - 1);
      if (next === current) return;
      event.preventDefault();
      const now = performance.now();
      if (now < wheelLock) return;
      wheelLock = now + 240;
      snapTo(next, direction * 1.7, false);
    }, { passive: false });

    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => {
        if (i === active && Math.abs(position - i) < 0.01) return;
        snapTo(i, 0, false);
      });
    });

    window.addEventListener("resize", () => {
      measure();
      render();
    });

    measure();
    infos.forEach((el, i) => { el.inert = i !== initial; });
    setActive(initial, false);
    render();
  }

  /* ---------------------------------------------------------- exhibition */

  const DESKTOP_LAYOUT = [
    { x: -0.255, y: 0.105, z: 0.30, s: 1.14, ry: -7, rz: -3 },
    { x: -0.105, y: 0.035, z: 0.05, s: 0.99, ry: -4, rz: -1.5 },
    { x: 0.045, y: -0.035, z: -0.22, s: 0.86, ry: 0, rz: 0 },
    { x: 0.185, y: -0.095, z: -0.50, s: 0.73, ry: 4, rz: 1.5 },
    { x: 0.315, y: -0.155, z: -0.76, s: 0.61, ry: 8, rz: 3 },
  ];
  const MOBILE_LAYOUT = [
    { x: -0.17, y: 0.14, z: 0.26, s: 1.08, ry: -6, rz: -3 },
    { x: -0.05, y: 0.07, z: 0.03, s: 0.95, ry: -3, rz: -1.5 },
    { x: 0.06, y: 0, z: -0.20, s: 0.83, ry: 0, rz: 0 },
    { x: 0.17, y: -0.07, z: -0.45, s: 0.71, ry: 3, rz: 1.5 },
    { x: 0.28, y: -0.13, z: -0.70, s: 0.60, ry: 6, rz: 3 },
  ];
  const EXHIBITION_KEY = "medium:exhibition-offset";

  function initExhibition() {
    const exhibition = $("[data-exhibition]");
    const stage = $("[data-exhibition-stage]");
    const rail = $("[data-exhibition-rail]");
    const label = $("[data-exhibit-label]");
    if (!exhibition || !stage || !rail) return;
    const records = $$(".exhibit-record", rail);
    if (!records.length) return;
    const labelNo = $("[data-label-no]", label);
    const labelTitle = $("[data-label-title]", label);
    const labelSub = $("[data-label-sub]", label);

    let dragX = 0;
    let dragY = 0;
    let startX = 0;
    let startY = 0;
    let baseX = 0;
    let baseY = 0;
    let velocityX = 0;
    let velocityY = 0;
    let dragging = false;
    let moved = false;
    let suppressClick = false;
    let clickLink = null;
    let hovered = null;
    let raf = 0;
    let lastFrame = 0;
    let lastMove = 0;

    function limits() {
      return { x: stage.clientWidth * 0.16, y: stage.clientHeight * 0.075 };
    }

    function render() {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const mobile = width < 720;
      const base = Math.min(
        width * (mobile ? 0.64 : 0.34),
        height * (mobile ? 0.33 : 0.52),
        mobile ? 300 : 500
      );
      const layout = mobile ? MOBILE_LAYOUT : DESKTOP_LAYOUT;
      records.forEach((record, index) => {
        const position = layout[index] || layout[layout.length - 1];
        record.style.width = `${base.toFixed(2)}px`;
        const parallax = 1 + (2 - index) * 0.035;
        const x = position.x * width + dragX * parallax;
        const y = position.y * height + dragY * parallax;
        const z = position.z * base;
        record.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${position.ry}deg) rotateX(3deg) rotateZ(${position.rz}deg) scale(${position.s})`;
        record.style.zIndex = String(100 - index * 10);
      });
      exhibition.classList.add("is-ready");
      stage.dataset.offset = `${dragX.toFixed(1)},${dragY.toFixed(1)}`;
      if (hovered) positionLabel(hovered);
    }

    function positionLabel(record) {
      if (!label) return;
      const rect = record.getBoundingClientRect();
      const w = label.offsetWidth || 224;
      const h = label.offsetHeight || 58;
      let left = rect.right - w;
      let top = rect.top - h - 17;
      left = clamp(left, 18, window.innerWidth - w - 18);
      top = clamp(top, 78, window.innerHeight - h - 72);
      label.style.left = `${left}px`;
      label.style.top = `${top}px`;
    }

    function setHover(record) {
      if (dragging || !record || hovered === record) return;
      if (hovered) hovered.classList.remove("is-hovered");
      hovered = record;
      record.classList.add("is-hovered");
      if (!label) return;
      const accent = record.style.getPropertyValue("--accent").trim();
      if (accent) label.style.setProperty("--accent", accent);
      labelNo.textContent = record.dataset.no || "";
      labelTitle.textContent = record.dataset.title || "";
      labelSub.textContent = record.dataset.sub || "";
      positionLabel(record);
      label.classList.add("is-visible");
    }

    function clearHover() {
      if (hovered) hovered.classList.remove("is-hovered");
      hovered = null;
      if (label) label.classList.remove("is-visible");
    }

    function updateHover(event) {
      if (!hovered) return;
      const rect = hovered.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const rotation = clamp(((event.clientX - cx) / Math.max(rect.width, 1)) * 12, -7, 7);
      hovered.style.setProperty("--hover-rot", `${rotation.toFixed(2)}deg`);
    }

    function savePosition() {
      try {
        sessionStorage.setItem(EXHIBITION_KEY, JSON.stringify({ x: dragX, y: dragY }));
      } catch (error) {}
    }

    function restorePosition() {
      try {
        const saved = JSON.parse(sessionStorage.getItem(EXHIBITION_KEY) || "null");
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
          const limit = limits();
          dragX = clamp(saved.x, -limit.x, limit.x);
          dragY = clamp(saved.y, -limit.y, limit.y);
        }
      } catch (error) {}
    }

    function wake() {
      if (raf) return;
      lastFrame = performance.now();
      raf = requestAnimationFrame(step);
    }

    function step(now) {
      raf = 0;
      const dt = clamp((now - lastFrame) / 1000, 0.001, 0.05);
      lastFrame = now;
      if (dragging) return;
      dragX += velocityX * dt;
      dragY += velocityY * dt;
      const damp = Math.exp(-5.2 * dt);
      velocityX *= damp;
      velocityY *= damp;
      const limit = limits();
      if (dragX > limit.x) velocityX += (limit.x - dragX) * 22 * dt;
      if (dragX < -limit.x) velocityX += (-limit.x - dragX) * 22 * dt;
      if (dragY > limit.y) velocityY += (limit.y - dragY) * 22 * dt;
      if (dragY < -limit.y) velocityY += (-limit.y - dragY) * 22 * dt;
      render();
      const atRest =
        Math.abs(velocityX) < 1.1 &&
        Math.abs(velocityY) < 1.1 &&
        dragX >= -limit.x - 0.5 && dragX <= limit.x + 0.5 &&
        dragY >= -limit.y - 0.5 && dragY <= limit.y + 0.5;
      if (atRest) {
        velocityX = 0;
        velocityY = 0;
        savePosition();
        return;
      }
      raf = requestAnimationFrame(step);
    }

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove("is-dragging");
      if (moved) {
        suppressClick = true;
        const idle = performance.now() - lastMove;
        if (idle > 90) {
          velocityX = 0;
          velocityY = 0;
        }
        wake();
      } else {
        velocityX = 0;
        velocityY = 0;
      }
    }

    records.forEach((record) => {
      record.addEventListener("pointerenter", () => setHover(record));
      record.addEventListener("pointerleave", () => {
        if (hovered === record && !dragging) clearHover();
      });
      record.addEventListener("pointermove", (event) => {
        if (hovered === record) updateHover(event);
      });
      record.addEventListener("focus", () => {
        if (!dragging) setHover(record);
      });
      record.addEventListener("blur", () => {
        if (hovered === record) clearHover();
      });
    });

    stage.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".exhibition__footer")) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      moved = false;
      suppressClick = false;
      clickLink = event.target.closest(".exhibit-record");
      baseX = dragX;
      baseY = dragY;
      startX = event.clientX;
      startY = event.clientY;
      lastMove = performance.now();
      velocityX = 0;
      velocityY = 0;
      stage.setPointerCapture(event.pointerId);
      stage.classList.add("is-dragging");
      clearHover();
    });

    stage.addEventListener("pointermove", (event) => {
      if (!dragging) {
        if (!hovered) {
          const under = document.elementFromPoint(event.clientX, event.clientY);
          const record = under && under.closest(".exhibit-record");
          if (record) setHover(record);
        }
        return;
      }
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.hypot(dx, dy) > 5) moved = true;
      const limit = limits();
      const nextX = clamp(baseX + dx, -limit.x, limit.x);
      const nextY = clamp(baseY + dy, -limit.y, limit.y);
      const now = performance.now();
      const dt = Math.max(now - lastMove, 1);
      velocityX = lerp(velocityX, (nextX - dragX) / (dt / 1000), 0.35);
      velocityY = lerp(velocityY, (nextY - dragY) / (dt / 1000), 0.35);
      dragX = nextX;
      dragY = nextY;
      lastMove = now;
      render();
    });

    stage.addEventListener("pointerup", (event) => {
      const wasMoved = moved;
      const link = clickLink;
      endDrag();
      if (!wasMoved && link) {
        suppressClick = true;
        savePosition();
        if (window.mediumNavigate) window.mediumNavigate(link, event.clientX, event.clientY);
        else window.location.href = link.getAttribute("href");
      }
    });
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("lostpointercapture", endDrag);

    stage.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
        return;
      }
      const link = event.target.closest(".exhibit-record");
      if (link) savePosition();
    }, true);

    window.addEventListener("pagehide", savePosition);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") savePosition();
    });
    window.addEventListener("resize", () => {
      const limit = limits();
      dragX = clamp(dragX, -limit.x, limit.x);
      dragY = clamp(dragY, -limit.y, limit.y);
      render();
    });

    restorePosition();
    render();
  }

  /* ---------------------------------------------------------- diagonal rail */

  function initExhibitionRail() {
    const exhibition = $("[data-exhibition]");
    const stage = $("[data-exhibition-stage]");
    const rail = $("[data-exhibition-rail]");
    const label = $("[data-exhibit-label]");
    if (!exhibition || !stage || !rail) return;
    const records = $$(".exhibit-record", rail);
    if (!records.length) return;
    const labelNo = $("[data-label-no]", label);
    const labelTitle = $("[data-label-title]", label);
    const labelSub = $("[data-label-sub]", label);
    const KEY = "medium:exhibition-progress-v1";
    const MAX = records.length - 1;

    const hitLayer = document.createElement("div");
    hitLayer.className = "exhibition__hits";
    const hits = records.map((record, index) => {
      const hit = document.createElement("a");
      hit.className = "exhibit-hit";
      hit.href = record.getAttribute("href") || "";
      hit.tabIndex = -1;
      hit.draggable = false;
      hit.setAttribute("aria-hidden", "true");
      hit.dataset.index = String(index);
      hit.dataset.cursorMode = "small";
      ["mark", "meta", "record"].forEach((key) => {
        const value = record.dataset[key];
        if (value !== undefined) hit.dataset[key] = value;
      });
      hitLayer.appendChild(hit);
      return hit;
    });
    stage.appendChild(hitLayer);

    let progress = 0;
    let velocity = 0;
    let dragging = false;
    let moved = false;
    let suppressClick = false;
    let clickLink = null;
    let raf = 0;
    let lastFrame = 0;
    let startX = 0;
    let startY = 0;
    let startProgress = 0;
    let lastTime = 0;
    const canHover = fine.matches;
    let hoverRecord = null;
    let hoverSettling = false;
    let hoverRaf = 0;
    let hoverLast = 0;
    let hoverAmount = 0;
    let hoverX = 0;
    let hoverY = 0;
    let hoverPhase = Math.random() * Math.PI * 2;
    let pointerInside = false;
    let pointerX = 0;
    let pointerY = 0;
    let hoverBody = null;
    let hoverOrbit = null;
    let hoverAxis = null;
    let hoverTicks = null;
    let hoverHit = null;

    function metrics() {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const mobile = width < 720;
      return {
        width,
        height,
        mobile,
        base: mobile ? Math.min(width * 0.82, height * 0.52) : Math.min(width * 0.54, height * 0.84),
        gapX: width * (mobile ? 0.90 : 0.72),
        gapY: height * (mobile ? 0.20 : 0.22),
        focalX: width * (mobile ? 0.42 : 0.30),
        focalY: height * (mobile ? 0.55 : 0.58),
        centerX: width / 2,
        centerY: height / 2,
      };
    }

    function render() {
      const m = metrics();
      const perspective = 1800;
      const originX = m.width / 2;
      const originY = m.height * 0.47;
      const curveAmount = m.mobile ? 0.11 : 0.16;
      records.forEach((record, index) => {
        const r = index - progress;
        const x = (m.focalX - m.centerX) + r * m.gapX;
        const nx = x / (m.width * 0.5);
        const bend = clamp(Math.abs(nx), 0, 1.45);
        const curveZ = -(bend * bend) * m.width * curveAmount;
        const railZ = r > 0 ? -Math.min(r, 2.5) * m.base * 0.035 : 0;
        const z = curveZ + railZ;
        const flow = Math.sin(r * 1.12 + 0.55) * m.height * (m.mobile ? 0.014 : 0.018);
        const y = (m.focalY - m.centerY) - r * m.gapY + flow;
        const rotateY = clamp(-nx * 9 - r * 1.6, -18, 18);
        const rotateZ = clamp(Math.sin(r * 0.85 + 0.4) * 2.4, -3.4, 3.4);

        record.style.width = `${m.base.toFixed(2)}px`;
        record.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${rotateY.toFixed(2)}deg) rotateX(3deg) rotateZ(${rotateZ.toFixed(2)}deg)`;
        record.style.zIndex = String(100 - Math.round(Math.abs(nx) * 6) - Math.round(Math.max(0, r) * 2));

        const depthFactor = perspective / Math.max(perspective - z, 1);
        const screenX = originX + (m.centerX + x - originX) * depthFactor;
        const screenY = originY + (m.centerY + y - originY) * depthFactor;
        const size = m.base * depthFactor;
        const hit = hits[index];
        if (hit) {
          hit.style.left = `${screenX.toFixed(2)}px`;
          hit.style.top = `${screenY.toFixed(2)}px`;
          hit.style.width = `${size.toFixed(2)}px`;
          hit.style.height = `${size.toFixed(2)}px`;
        }
      });
      exhibition.classList.add("is-ready");
      stage.dataset.progress = progress.toFixed(3);
      if (hoverRecord) positionLabel(hoverRecord);
    }

    function positionLabel(record) {
      if (!label) return;
      const rect = record.getBoundingClientRect();
      const w = label.offsetWidth || 224;
      const h = label.offsetHeight || 58;
      let left = rect.right - w;
      let top = rect.top - h - 17;
      left = clamp(left, 18, window.innerWidth - w - 18);
      top = clamp(top, 96, window.innerHeight - h - 72);
      label.style.left = `${left}px`;
      label.style.top = `${top}px`;
    }

    function resetHoverVisuals(record) {
      if (!record) return;
      record.classList.remove("is-hovered");
      record.style.removeProperty("--art-x");
      record.style.removeProperty("--art-y");
      const body = $(".exhibit-record__body", record);
      if (body) body.style.transform = "";
      const orbit = $(".exhibit-lines__orbit", record);
      if (orbit) orbit.style.transform = "";
      const axis = $(".exhibit-lines__axis", record);
      if (axis) axis.style.transform = "";
      const ticks = $(".exhibit-lines__ticks", record);
      if (ticks) ticks.style.transform = "";
    }

    function startHoverLoop() {
      if (hoverRaf || reduced.matches) return;
      hoverLast = performance.now();
      hoverRaf = requestAnimationFrame(hoverLoop);
    }

    function finishHover() {
      if (hoverRaf) {
        cancelAnimationFrame(hoverRaf);
        hoverRaf = 0;
      }
      if (hoverRecord) resetHoverVisuals(hoverRecord);
      hoverRecord = null;
      hoverSettling = false;
      pointerInside = false;
      hoverBody = null;
      hoverOrbit = null;
      hoverAxis = null;
      hoverTicks = null;
      hoverHit = null;
    }

    function setHover(record) {
      if (dragging || !record) return;
      if (hoverRecord === record) {
        if (hoverSettling) {
          hoverSettling = false;
          if (label) label.classList.add("is-visible");
          startHoverLoop();
        }
        return;
      }
      if (hoverRecord) resetHoverVisuals(hoverRecord);
      hoverRecord = record;
      hoverSettling = false;
      hoverAmount = 0;
      hoverX = 0;
      hoverY = 0;
      hoverPhase = Math.random() * Math.PI * 2;
      hoverBody = $(".exhibit-record__body", record);
      hoverOrbit = $(".exhibit-lines__orbit", record);
      hoverAxis = $(".exhibit-lines__axis", record);
      hoverTicks = $(".exhibit-lines__ticks", record);
      hoverHit = hits[records.indexOf(record)] || null;
      if (hoverOrbit) hoverOrbit.style.transformOrigin = "50px 50px";
      if (hoverTicks) hoverTicks.style.transformOrigin = "50px 50px";
      record.classList.add("is-hovered");
      if (label) {
        const accent = record.style.getPropertyValue("--accent").trim();
        if (accent) label.style.setProperty("--accent", accent);
        labelNo.textContent = record.dataset.no || "";
        labelTitle.textContent = record.dataset.title || "";
        labelSub.textContent = record.dataset.sub || "";
        positionLabel(record);
        label.classList.add("is-visible");
      }
      startHoverLoop();
    }

    function clearHover(immediate) {
      if (label) label.classList.remove("is-visible");
      if (!hoverRecord) return;
      if (immediate || reduced.matches) {
        finishHover();
        return;
      }
      hoverSettling = true;
      startHoverLoop();
    }

    function hoverLoop(now) {
      hoverRaf = 0;
      if (!hoverRecord) return;
      const dt = clamp((now - hoverLast) / 1000, 0.001, 0.05);
      hoverLast = now;
      hoverAmount = lerp(hoverAmount, hoverSettling ? 0 : 1, 1 - Math.exp(-7 * dt));
      if (hoverSettling && hoverAmount < 0.012) {
        finishHover();
        return;
      }

      let targetX = 0;
      let targetY = 0;
      if (pointerInside && !hoverSettling && hoverHit) {
        const cx = parseFloat(hoverHit.style.left) || 0;
        const cy = parseFloat(hoverHit.style.top) || 0;
        const half = Math.max((parseFloat(hoverHit.style.width) || 1) / 2, 1);
        targetX = clamp((pointerX - cx) / half, -1, 1);
        targetY = clamp((pointerY - cy) / half, -1, 1);
      }
      const follow = 1 - Math.exp(-4.5 * dt);
      hoverX = lerp(hoverX, targetX, follow);
      hoverY = lerp(hoverY, targetY, follow);

      const amt = hoverAmount;
      const time = now * 0.001;
      const breath = Math.sin(time * 1.05 + hoverPhase);
      if (hoverBody) {
        const lift = (7.5 + breath * 1.1) * amt;
        const scale = 1 + (0.006 + breath * 0.004) * amt;
        const rotX = -hoverY * 4.2 * amt;
        const rotY = hoverX * 6.2 * amt;
        hoverBody.style.transform = `translate3d(${(hoverX * 2.4 * amt).toFixed(2)}px, ${(-lift).toFixed(2)}px, ${(10 + amt * 14).toFixed(2)}px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      }
      hoverRecord.style.setProperty("--art-x", (hoverX * amt).toFixed(3));
      hoverRecord.style.setProperty("--art-y", (hoverY * amt).toFixed(3));

      if (hoverOrbit) {
        const rot = hoverX * 2.2 * amt + Math.sin(time * 1.25 + hoverPhase) * 0.8 * amt;
        const ox = hoverX * 1.3 * amt;
        const oy = hoverY * 1.3 * amt;
        const os = 1 + Math.sin(time * 1.7 + hoverPhase) * 0.006 * amt;
        hoverOrbit.style.transform = `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${os.toFixed(4)})`;
      }
      if (hoverAxis) {
        const ax = hoverX * 3 * amt;
        const ay = hoverY * 2.4 * amt + Math.sin(time * 2.1 + hoverPhase) * 0.5 * amt;
        hoverAxis.style.transform = `translate(${ax.toFixed(2)}px, ${ay.toFixed(2)}px)`;
      }
      if (hoverTicks) {
        const tr = Math.sin(time * 1.85 + hoverPhase) * 0.55 * amt + hoverX * 0.8 * amt;
        const tx = Math.sin(time * 2.4 + hoverPhase) * 0.9 * amt;
        const ty = Math.cos(time * 2.1 + hoverPhase) * 0.8 * amt;
        hoverTicks.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${tr.toFixed(2)}deg)`;
      }
      hoverRaf = requestAnimationFrame(hoverLoop);
    }

    function dragToProgress(dx, dy) {
      const m = metrics();
      const denom = m.gapX * m.gapX + m.gapY * m.gapY;
      return (-dx * m.gapX + dy * m.gapY) / denom;
    }

    function save() {
      try { sessionStorage.setItem(KEY, progress.toFixed(4)); } catch (error) {}
    }

    function restore() {
      try {
        const value = parseFloat(sessionStorage.getItem(KEY));
        if (Number.isFinite(value)) progress = clamp(value, 0, MAX);
      } catch (error) {}
    }

    function wake() {
      if (raf) return;
      lastFrame = performance.now();
      raf = requestAnimationFrame(step);
    }

    function step(now) {
      raf = 0;
      const dt = clamp((now - lastFrame) / 1000, 0.001, 0.05);
      lastFrame = now;
      if (dragging) return;
      progress += velocity * dt;
      velocity *= Math.exp(-3.3 * dt);
      if (progress < 0) { progress = 0; velocity = Math.max(0, velocity); }
      if (progress > MAX) { progress = MAX; velocity = Math.min(0, velocity); }
      render();
      if (Math.abs(velocity) < 0.004 && progress >= 0 && progress <= MAX) {
        velocity = 0;
        save();
        return;
      }
      raf = requestAnimationFrame(step);
    }

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove("is-dragging");
      exhibitionParallax.targetX = 0;
      exhibitionParallax.targetY = 0;
      if (reduced.matches) velocity = 0;
      if (moved) {
        suppressClick = true;
        const idle = performance.now() - lastTime;
        if (idle > 90) velocity = 0;
        wake();
      } else {
        velocity = 0;
      }
    }

    records.forEach((record) => {
      record.addEventListener("focus", () => {
        if (dragging) return;
        pointerInside = false;
        setHover(record);
      });
      record.addEventListener("blur", () => {
        if (hoverRecord === record) clearHover();
      });
    });
    hits.forEach((hit, index) => {
      const record = records[index];
      hit.addEventListener("pointerenter", (event) => {
        if (!canHover) return;
        pointerX = event.clientX;
        pointerY = event.clientY;
        pointerInside = true;
        setHover(record);
      });
      hit.addEventListener("pointerleave", () => {
        if (hoverRecord === record && !dragging) {
          pointerInside = false;
          clearHover();
        }
      });
      hit.addEventListener("pointermove", (event) => {
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (hoverRecord === record) pointerInside = true;
      });
    });

    stage.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".exhibition__footer")) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      moved = false;
      suppressClick = false;
      clickLink = event.target.closest(".exhibit-hit") || event.target.closest(".exhibit-record");
      startX = event.clientX;
      startY = event.clientY;
      startProgress = progress;
      lastTime = performance.now();
      velocity = 0;
      stage.setPointerCapture(event.pointerId);
      stage.classList.add("is-dragging");
      pointerInside = false;
      exhibitionParallax.targetX = 0;
      exhibitionParallax.targetY = 0;
      clearHover(true);
    });

    stage.addEventListener("pointermove", (event) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!dragging) {
        if (!canHover) return;
        if (!hoverRecord) {
          const under = document.elementFromPoint(event.clientX, event.clientY);
          const hit = under && under.closest(".exhibit-hit");
          if (hit) {
            pointerInside = true;
            setHover(records[Number(hit.dataset.index)]);
          } else {
            const record = under && under.closest(".exhibit-record");
            if (record) {
              pointerInside = true;
              setHover(record);
            }
          }
        }
        return;
      }
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.hypot(dx, dy) > 5) moved = true;
      exhibitionParallax.targetX = clamp(-dx * 0.045, -38, 38);
      exhibitionParallax.targetY = clamp(-dy * 0.045, -26, 26);
      const next = clamp(startProgress + dragToProgress(dx, dy), 0, MAX);
      const now = performance.now();
      const dt = Math.max(now - lastTime, 1);
      velocity = lerp(velocity, (next - progress) / (dt / 1000), 0.35);
      progress = next;
      lastTime = now;
      render();
    });

    stage.addEventListener("pointerup", (event) => {
      const wasMoved = moved;
      const link = clickLink;
      endDrag();
      if (!wasMoved && link) {
        suppressClick = true;
        save();
        if (window.mediumNavigate) window.mediumNavigate(link, event.clientX, event.clientY);
        else window.location.href = link.getAttribute("href");
      }
    });
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("lostpointercapture", endDrag);

    stage.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
        return;
      }
      const link = event.target.closest(".exhibit-hit, .exhibit-record");
      if (link) save();
    }, true);

    stage.addEventListener("wheel", (event) => {
      if (!event.deltaY) return;
      event.preventDefault();
      const direction = Math.sign(event.deltaY);
      if (reduced.matches) {
        progress = clamp(progress + direction * 0.6, 0, MAX);
        render();
        save();
        return;
      }
      velocity = clamp(velocity + direction * 0.85, -4.5, 4.5);
      wake();
    }, { passive: false });

    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") save();
    });
    window.addEventListener("resize", () => {
      progress = clamp(progress, 0, MAX);
      velocity = 0;
      render();
    });

    restore();
    render();
  }

  /* ---------------------------------------------------------- gold dust */

  function initExhibitionParticles() {
    const canvas = $("[data-particles]");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const colors = ["#eadcae", "#dcc492", "#f4ecd8"];
    let width = 1;
    let height = 1;
    let particles = [];
    let raf = 0;
    let last = 0;

    function makeParticles() {
      const count = Math.round(clamp((width * height) / 19000, 48, 84));
      particles = Array.from({ length: count }, (_, index) => ({
        x: Math.random(),
        y: Math.random(),
        depth: 0.18 + Math.random() * 0.82,
        size: 0.5 + Math.pow(Math.random(), 2) * 1.5,
        alpha: 0.12 + Math.random() * 0.22 + (Math.random() < 0.2 ? 0.12 : 0),
        vx: (Math.random() - 0.5) * 0.012,
        vy: -(0.003 + Math.random() * 0.009),
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.15 + Math.random() * 0.35,
        twinkle: 0.25 + Math.random() * 0.9,
        twinklePhase: Math.random() * Math.PI * 2,
        color: colors[index % colors.length],
      }));
    }

    function draw(now, dt) {
      ctx.clearRect(0, 0, width, height);
      const time = now / 1000;
      const px = exhibitionParallax.x;
      const py = exhibitionParallax.y;
      const frozen = reduced.matches;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!frozen) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < -0.03) p.x = 1.03;
          if (p.x > 1.03) p.x = -0.03;
          if (p.y < -0.03) {
            p.y = 1.03;
            p.x = Math.random();
          }
          if (p.y > 1.03) p.y = -0.03;
        }
        const layer = 0.3 + p.depth * 0.85;
        const wobbleX = Math.sin(time * p.wobbleSpeed + p.wobble) * 5 * p.depth;
        const wobbleY = Math.cos(time * p.wobbleSpeed * 0.8 + p.wobble) * 3 * p.depth;
        const x = p.x * width + px * layer + wobbleX;
        const y = p.y * height + py * layer + wobbleY;
        const shimmer = 0.76 + 0.24 * Math.sin(time * p.twinkle + p.twinklePhase);
        ctx.globalAlpha = p.alpha * shimmer;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, p.size * (0.8 + p.depth * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      raf = 0;
      const dt = clamp((now - last) / 1000, 0.001, 0.06);
      last = now;
      const ease = 1 - Math.exp(-3.2 * dt);
      exhibitionParallax.x = lerp(exhibitionParallax.x, exhibitionParallax.targetX, ease);
      exhibitionParallax.y = lerp(exhibitionParallax.y, exhibitionParallax.targetY, ease);
      draw(now, dt);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (raf || reduced.matches || document.visibilityState === "hidden") return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeParticles();
      if (reduced.matches) {
        stop();
        draw(performance.now(), 0);
      }
    }

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stop();
      else start();
    });
    if (reduced.addEventListener) {
      reduced.addEventListener("change", () => {
        if (reduced.matches) {
          stop();
          draw(performance.now(), 0);
        } else {
          start();
        }
      });
    }

    resize();
    start();
  }

  /* ---------------------------------------------------------- star field */

  function initExhibitionStars() {
    const canvas = $("[data-stars]");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const TAU = Math.PI * 2;
    const colors = ["#f4e7c8", "#ead6a7", "#dfc58c", "#fff7e7", "#f7efdf"];
    let width = 1;
    let height = 1;
    let stars = [];
    let raf = 0;
    let last = 0;

    function makeStars() {
      const count = Math.round(clamp((width * height) / 10000, 70, 200));
      stars = Array.from({ length: count }, (_, index) => {
        const roll = Math.random();
        const type = roll < 0.35 ? 0 : roll < 0.75 ? 1 : roll < 0.92 ? 2 : 3;
        let size;
        let alpha;
        if (type === 0) {
          size = 0.7 + Math.random() * 1.1;
          alpha = 0.35 + Math.random() * 0.35;
        } else if (type === 1) {
          size = 1.8 + Math.pow(Math.random(), 1.2) * 2.4;
          alpha = 0.55 + Math.random() * 0.35;
        } else if (type === 2) {
          size = 2.1 + Math.pow(Math.random(), 1.2) * 2.8;
          alpha = 0.6 + Math.random() * 0.35;
        } else {
          size = 4.5 + Math.random() * 3.5;
          alpha = 0.9 + Math.random() * 0.1;
        }
        const stable = Math.random() < 0.2;
        const neutral = Math.random() < 0.2;
        return {
          x: Math.random(),
          y: Math.random(),
          depth: 0.15 + Math.random() * 0.85,
          type,
          size,
          alpha,
          color: colors[(index + Math.floor(Math.random() * colors.length)) % colors.length],
          twSpeed: 0.18 + Math.random() * 0.95,
          twPhase: Math.random() * TAU,
          twAmp: stable ? 0.04 + Math.random() * 0.06 : 0.15 + Math.random() * 0.2,
          stable,
          group: neutral ? -1 : (Math.random() < 0.5 ? 0 : 1),
          waveDelay: Math.random() * 0.75,
          mix: 0.5,
          rot: Math.random() * TAU,
          points: type === 0 ? 0 : type === 2 ? 5 : 4,
        };
      });
      stars.forEach((star) => {
        star.mix = star.group === -1 ? 0.5 : star.group === magic.phase ? 1 : 0;
      });
    }

    function drawStarShape(x, y, radius, points, rotation, color, alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      if (!points) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
        return;
      }
      const inner = radius * (points === 4 ? 0.2 : 0.42);
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const angle = rotation + (i * Math.PI) / points;
        const r = i % 2 ? inner : radius;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    function draw(now, dt) {
      ctx.clearRect(0, 0, width, height);
      const time = now / 1000;
      const px = exhibitionParallax.x;
      const py = exhibitionParallax.y;
      const frozen = reduced.matches;
      const phaseSince = Math.max(0, (now - magic.phaseAt) / 1000);
      const revealSince = magic.revealAt ? (now - magic.revealAt) / 1000 : -1;
      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];
        if (!frozen) {
          const target = star.group === -1 ? 0.5 : star.group === magic.phase ? 1 : 0;
          const gate = star.group === -1 ? 1 : clamp((phaseSince - star.waveDelay) / 1.2, 0, 1);
          if (gate > 0) star.mix = lerp(star.mix, target, 1 - Math.exp(-2.6 * dt));
        }
        const twinkle = frozen
          ? 1
          : star.stable
            ? 0.92 + 0.08 * Math.sin(time * star.twSpeed + star.twPhase)
            : 0.72 + star.twAmp * Math.sin(time * star.twSpeed + star.twPhase);
        const phaseLight = 0.8 + star.mix * 0.32;
        let revealGlint = 1;
        if (!frozen && revealSince >= 0 && revealSince < 3) {
          const distance = Math.hypot(star.x - 0.5, star.y - 0.5) / 0.72;
          revealGlint = 1 + 0.32 * Math.exp(-Math.pow((revealSince - distance * 0.5 - 0.12) / 0.34, 2));
        }
        const alpha = clamp(star.alpha * twinkle * phaseLight * revealGlint, 0, 1);
        const layer = 0.15 + star.depth * 0.85;
        const x = star.x * width + px * layer + (frozen ? 0 : Math.sin(time * 0.12 + star.twPhase) * 1.2 * star.depth);
        const y = star.y * height + py * layer + (frozen ? 0 : Math.cos(time * 0.1 + star.twPhase) * 0.9 * star.depth);
        const radius = star.size * (0.82 + star.depth * 0.4) * (0.94 + twinkle * 0.08);
        if (star.type === 3) {
          ctx.globalAlpha = alpha * 0.08;
          ctx.fillStyle = star.color;
          ctx.beginPath();
          ctx.arc(x, y, radius * 1.7, 0, TAU);
          ctx.fill();
        }
        drawStarShape(x, y, radius, star.points, star.rot + (frozen ? 0 : time * 0.02 * (star.depth - 0.5)), star.color, alpha);
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      raf = 0;
      const dt = clamp((now - last) / 1000, 0.001, 0.06);
      last = now;
      const ease = 1 - Math.exp(-3.2 * dt);
      exhibitionParallax.x = lerp(exhibitionParallax.x, exhibitionParallax.targetX, ease);
      exhibitionParallax.y = lerp(exhibitionParallax.y, exhibitionParallax.targetY, ease);
      draw(now, dt);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (raf || reduced.matches || document.visibilityState === "hidden") return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeStars();
      if (reduced.matches) {
        stop();
        draw(performance.now(), 0);
      }
    }

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stop();
      else start();
    });
    if (reduced.addEventListener) {
      reduced.addEventListener("change", () => {
        if (reduced.matches) {
          stop();
          draw(performance.now(), 0);
        } else {
          start();
        }
      });
    }

    resize();
    start();
  }

  /* ---------------------------------------------------------- exhibition lighting */

  function initMagicCycle() {
    const exhibition = $("[data-exhibition]");
    if (!exhibition) return;
    const records = $$(".exhibit-record", exhibition);
    if (!records.length) return;
    let started = false;

    function applyPhase(phase) {
      magic.phase = phase;
      magic.phaseAt = performance.now();
      records.forEach((record, index) => {
        const bright = (index % 2 === 0) === (phase === 0);
        record.dataset.light = bright ? "bright" : "dim";
      });
    }

    applyPhase(0);

    magic.startLighting = function () {
      if (started) return;
      started = true;
      applyPhase(0);
      if (reduced.matches) return;
      const cycleStart = performance.now();
      window.setInterval(() => {
        const next = Math.floor((performance.now() - cycleStart) / 3000) % 2;
        if (next !== magic.phase) applyPhase(next);
      }, 260);
    };

    const overlay = $("[data-magic-open]");
    const seen = document.documentElement.classList.contains("magic-seen");
    if (!overlay || seen) magic.startLighting();
  }

  /* ---------------------------------------------------------- magical opening */

  function initMagicOpening() {
    const overlay = $("[data-magic-open]");
    if (!overlay) return;
    if (document.documentElement.classList.contains("magic-seen")) {
      overlay.style.display = "none";
      return;
    }
    const canvas = $("[data-magic-veil]", overlay);
    const ctx = canvas ? canvas.getContext("2d") : null;
    const skip = $("[data-magic-skip]", overlay);
    const main = $("main");
    const nav = $(".nav");
    const transition = $("#transition");
    const TAU = Math.PI * 2;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let brush = 40;
    let mask = null;
    let mctx = null;
    let revealed = false;
    let wiping = false;
    let lastX = window.innerWidth / 2;
    let lastY = window.innerHeight / 2;
    let lastSample = 0;
    let lastSpark = 0;

    if (transition) {
      transition.classList.remove("is-cover");
      transition.classList.add("is-out");
      transition.style.visibility = "hidden";
    }
    if (main) main.inert = true;
    if (nav) nav.inert = true;

    function paintCover() {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, width, height);

      ctx.fillStyle = "#0b0a09";
      ctx.fillRect(0, 0, width, height);

      const surface = ctx.createLinearGradient(0, 0, width, height);
      surface.addColorStop(0, "#dedad1");
      surface.addColorStop(0.48, "#d4d0c6");
      surface.addColorStop(1, "#c7c1b6");
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = surface;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;

      const lit = ctx.createRadialGradient(
        width * 0.5, height * 0.4, 0,
        width * 0.5, height * 0.4, Math.max(width, height) * 0.7
      );
      lit.addColorStop(0, "rgba(255, 253, 247, .13)");
      lit.addColorStop(0.55, "rgba(255, 253, 247, .03)");
      lit.addColorStop(1, "rgba(255, 253, 247, 0)");
      ctx.fillStyle = lit;
      ctx.fillRect(0, 0, width, height);

      const vignette = ctx.createRadialGradient(
        width * 0.5, height * 0.48, Math.min(width, height) * 0.25,
        width * 0.5, height * 0.48, Math.max(width, height) * 0.72
      );
      vignette.addColorStop(0, "rgba(30, 26, 21, 0)");
      vignette.addColorStop(0.7, "rgba(30, 26, 21, .04)");
      vignette.addColorStop(1, "rgba(30, 26, 21, .17)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      const specks = Math.round((width * height) / 2500);
      for (let i = 0; i < specks; i++) {
        const dark = Math.random() < 0.62;
        ctx.globalAlpha = dark ? 0.03 + Math.random() * 0.07 : 0.04 + Math.random() * 0.1;
        ctx.fillStyle = dark ? "#4b4439" : "#fffdf6";
        const size = Math.random() < 0.78 ? 0.7 : 1.5;
        ctx.fillRect(Math.random() * width, Math.random() * height, size, size);
      }
      ctx.globalAlpha = 1;

      ctx.strokeStyle = "rgba(95, 82, 62, .12)";
      ctx.lineWidth = 1;
      const inset = clamp(Math.min(width, height) * 0.035, 18, 46);
      ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    }

    function eraseAt(x, y) {
      if (!ctx || !mctx) return;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, brush);
      gradient.addColorStop(0, "rgba(0, 0, 0, 1)");
      gradient.addColorStop(0.56, "rgba(0, 0, 0, .96)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, brush, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";

      const scale = mask.width / width;
      const mx = x * scale;
      const my = y * scale;
      const mr = brush * scale;
      const mg = mctx.createRadialGradient(mx, my, 0, mx, my, mr);
      mg.addColorStop(0, "rgba(0, 0, 0, 1)");
      mg.addColorStop(0.56, "rgba(0, 0, 0, .96)");
      mg.addColorStop(1, "rgba(0, 0, 0, 0)");
      mctx.globalCompositeOperation = "destination-out";
      mctx.fillStyle = mg;
      mctx.beginPath();
      mctx.arc(mx, my, mr, 0, TAU);
      mctx.fill();
      mctx.globalCompositeOperation = "source-over";
    }

    function stamp(x, y) {
      const distance = Math.hypot(x - lastX, y - lastY);
      const steps = Math.max(1, Math.ceil(distance / (brush * 0.22)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        eraseAt(lerp(lastX, x, t), lerp(lastY, y, t));
      }
      lastX = x;
      lastY = y;
      const now = performance.now();
      if (now - lastSpark > 55) {
        magicSparkles.emit(x, y, 2, 0.85);
        lastSpark = now;
      }
    }

    function sample(force) {
      if (!mctx || revealed) return;
      const now = performance.now();
      if (!force && now - lastSample < 120) return;
      lastSample = now;
      const data = mctx.getImageData(0, 0, mask.width, mask.height).data;
      let erased = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 110) erased++;
      }
      const ratio = erased / (mask.width * mask.height);
      overlay.dataset.erased = (ratio * 100).toFixed(1);
      overlay.style.setProperty("--wipe", ratio.toFixed(3));
      if (ratio >= 0.5) finish(false);
    }

    function finish(immediate) {
      if (revealed) return;
      revealed = true;
      wiping = false;
      try { sessionStorage.setItem(MAGIC_KEY, "1"); } catch (error) {}
      magic.revealed = true;
      magic.revealAt = performance.now();
      if (typeof magic.startLighting === "function") magic.startLighting();
      if (main) main.inert = false;
      if (nav) nav.inert = false;
      overlay.dataset.revealed = "1";
      overlay.classList.add("is-revealing");
      if (!reduced.matches) magicSparkles.reveal(width * 0.5, height * 0.5);
      if (reduced.matches) {
        overlay.classList.add("is-hidden");
      } else {
        window.setTimeout(() => overlay.classList.add("is-hidden"), 1500);
      }
    }

    function resize() {
      if (!ctx) return;
      const rect = overlay.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      brush = clamp(Math.min(width, height) * 0.055, 24, 50);
      mask = document.createElement("canvas");
      mask.width = Math.max(1, Math.round(width * 0.12));
      mask.height = Math.max(1, Math.round(height * 0.12));
      mctx = mask.getContext("2d", { willReadFrequently: true });
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.fillStyle = "#fff";
      mctx.fillRect(0, 0, mask.width, mask.height);
      overlay.dataset.erased = "0";
      paintCover();
    }

    function point(event) {
      const rect = overlay.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    }

    overlay.addEventListener("pointerdown", (event) => {
      if (revealed) return;
      if (event.target.closest("[data-magic-skip]")) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      wiping = true;
      const [x, y] = point(event);
      lastX = x;
      lastY = y;
      try { overlay.setPointerCapture(event.pointerId); } catch (error) {}
      stamp(x, y);
      sample();
    });

    overlay.addEventListener("pointermove", (event) => {
      if (!wiping || revealed) return;
      event.preventDefault();
      const [x, y] = point(event);
      stamp(x, y);
      sample();
    });

    function endWipe(event) {
      if (!wiping) return;
      wiping = false;
      try { overlay.releasePointerCapture(event.pointerId); } catch (error) {}
      sample(true);
    }
    overlay.addEventListener("pointerup", endWipe);
    overlay.addEventListener("pointercancel", endWipe);
    window.addEventListener("blur", () => { wiping = false; });

    if (skip) {
      skip.addEventListener("click", (event) => {
        event.preventDefault();
        finish(true);
      });
    }

    window.addEventListener("resize", () => {
      if (!revealed) resize();
    });

    if (ctx) {
      resize();
      overlay.classList.add("is-prepared");
    }
  }

  /* ---------------------------------------------------------- archive preview */

  function initArchive() {
    const preview = $(".archive__preview");
    const rows = $$(".archive__row");
    if (!preview || !rows.length || !fine.matches) return;

    let visible = false;
    let mx = 0;
    let my = 0;
    let px = 0;
    let py = 0;
    let raf = 0;

    function loop() {
      px = lerp(px, mx, 0.16);
      py = lerp(py, my, 0.16);
      preview.style.left = `${px}px`;
      preview.style.top = `${py}px`;
      raf = visible ? requestAnimationFrame(loop) : 0;
    }

    rows.forEach((row) => {
      row.addEventListener("pointerenter", (event) => {
        const thumb = row.querySelector(".archive__thumb .disc");
        if (!thumb) return;
        preview.innerHTML = thumb.outerHTML;
        mx = event.clientX + (event.clientX > window.innerWidth - 430 ? -200 : 150);
        my = event.clientY - 10;
        px = mx;
        py = my;
        preview.style.left = `${px}px`;
        preview.style.top = `${py}px`;
        preview.classList.add("is-visible");
        visible = true;
        if (!raf) raf = requestAnimationFrame(loop);
      });
      row.addEventListener("pointermove", (event) => {
        mx = event.clientX + (event.clientX > window.innerWidth - 430 ? -200 : 150);
        my = event.clientY - 10;
      });
      row.addEventListener("pointerleave", () => {
        visible = false;
        preview.classList.remove("is-visible");
      });
    });
  }

  /* ---------------------------------------------------------- sleeve notes */

  function initNotes() {
    const notes = $("[data-notes]");
    if (!notes) return;
    const chapters = $$(".chapter", notes);
    const annotations = $$(".notes__annotation", notes);
    const disc = $(".notes__disc .disc", notes);
    if (!chapters.length) return;
    let current = -1;
    let ticking = false;

    function setActive(i) {
      if (i === current) return;
      current = i;
      chapters.forEach((el, j) => el.classList.toggle("is-active", j === i));
      annotations.forEach((el, j) => el.classList.toggle("is-active", j === i));
      if (disc && !reduced.matches) disc.style.transform = `rotate(${i * 18}deg)`;
    }

    function update() {
      ticking = false;
      let best = 0;
      let bestDistance = Infinity;
      const center = window.innerHeight * 0.5;
      chapters.forEach((el, i) => {
        const rect = el.getBoundingClientRect();
        const distance = Math.abs(rect.top + rect.height / 2 - center);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      });
      setActive(best);
    }

    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* ---------------------------------------------------------- tracklist */

  function initTracklist() {
    const tracklist = $("[data-tracklist]");
    if (!tracklist) return;
    const tracks = $$(".track", tracklist);
    const labelTitle = $("[data-label-title]", tracklist);
    const labelNum = $("[data-label-num]", tracklist);
    const disc = $(".tracklist__disc .disc", tracklist);
    if (!tracks.length) return;

    function show(track, open) {
      const i = Number(track.dataset.track);
      if (labelTitle) labelTitle.textContent = track.dataset.trackTitle;
      if (labelNum) labelNum.textContent = track.dataset.trackNum;
      if (disc && !reduced.matches) disc.style.transform = `rotate(${i * 10}deg)`;
      if (open) {
        tracks.forEach((el) => {
          const isOpen = el === track;
          el.classList.toggle("is-open", isOpen);
          el.setAttribute("aria-expanded", isOpen ? "true" : "false");
        });
      }
    }

    function currentOpen() {
      return tracks.find((el) => el.classList.contains("is-open")) || tracks[0];
    }

    tracks.forEach((track) => {
      track.addEventListener("click", () => show(track, true));
      track.addEventListener("pointerenter", () => {
        if (fine.matches) show(track, false);
      });
      track.addEventListener("pointerleave", () => {
        if (fine.matches) show(currentOpen(), false);
      });
    });

    show(currentOpen(), false);
  }

  /* ---------------------------------------------------------- reveals */

  function initReveals() {
    const elements = $$(".reveal");
    if (!elements.length) return;
    if (!("IntersectionObserver" in window)) {
      elements.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -5% 0px" });
    elements.forEach((el) => io.observe(el));
  }

  /* ---------------------------------------------------------- init */

  document.addEventListener("DOMContentLoaded", () => {
    initTransitions();
    initSoundButtons();
    initCursor();
    initNav();
    initExhibitionRail();
    initExhibitionStars();
    initMagicCycle();
    initMagicOpening();
    initVinylRoom();
    initArchive();
    initNotes();
    initTracklist();
    initReveals();
  });
})();
