// Procedural Canvas2D atmospheric shader & particle renderers (lazy-loaded from atmosphereFx.js).
/** @param {any} rt */
export function createAtmosphereShaders(rt) {
  function createLightningBolt(w, h) {
    const startX = w * (0.12 + Math.random() * 0.76);
    const segments = [];
    let cx = startX;
    let cy = 0;
    const steps = 11 + Math.floor(Math.random() * 6);
    const stepY = (h * (0.58 + Math.random() * 0.35)) / steps;
    for (let i = 0; i < steps; i++) {
      const nx = cx + (Math.random() - 0.5) * 68;
      const ny = cy + stepY;
      segments.push({ x1: cx, y1: cy, x2: nx, y2: ny, branch: false });
      if (Math.random() < 0.38 && i > 1 && i < steps - 2) {
        let bx = nx;
        let by = ny;
        const dir = Math.random() < 0.5 ? -1 : 1;
        for (let b = 0; b < 3; b++) {
          const nbx = bx + dir * (14 + Math.random() * 28);
          const nby = by + stepY * 0.85;
          segments.push({ x1: bx, y1: by, x2: nbx, y2: nby, branch: true });
          bx = nbx;
          by = nby;
        }
      }
      cx = nx;
      cy = ny;
    }
    return { segments, alpha: 1.0, flash: 0.25, impactX: cx, impactY: cy };
  }

  function seedSingleLayer(opt, w, h, baseDensity) {
    const engine = opt.engine;
    const params = opt.params || {};
    const density = baseDensity * (params.densityMul || 1);
    const particles = [];
    const ripples = [];
    const lightningBolts = [];
    const meteors = [];

    if (engine === "precip") {
      const isCyber = !!params.cyber;
      const baseCount = isCyber ? 90 : 68;
      const count = Math.max(14, Math.round(baseCount * density));
      for (let i = 0; i < count; i++) {
        const depth = 0.35 + Math.random() * 0.65;
        particles.push({
          kind: "streak",
          depth,
          x: Math.random() * (w + 260) - 130,
          y: Math.random() * h,
          len: ((params.len ?? 22) + Math.random() * 20) * depth,
          speed:
            ((params.speed ?? 13) + Math.random() * 8) *
            (params.horizontal ? 0 : 0.55 + depth * 0.65),
          drift:
            ((params.drift ?? 1.9) + (Math.random() - 0.3) * 0.8) *
            (0.6 + depth * 0.5),
          alpha: (0.2 + Math.random() * 0.45) * depth,
          thick: (0.75 + Math.random() * (isCyber ? 1.4 : 1.0)) * depth,
          tone: i % 3,
        });
      }
      if (
        rt.activeTier !== "low" &&
        params.bokehDrops !== false &&
        !params.horizontal
      ) {
        const bokehCount = Math.max(4, Math.round(11 * density));
        for (let i = 0; i < bokehCount; i++) {
          particles.push({
            kind: "bokeh",
            x: Math.random() * w,
            y: Math.random() * h,
            r: 10 + Math.random() * 20,
            speed: 0.35 + Math.random() * 0.65,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.08 + Math.random() * 0.12,
            tone: i % 2,
          });
        }
      }
    } else if (engine === "mist") {
      const count = Math.max(6, Math.round(18 * density));
      const cScale = params.cloudScale || 1.0;
      for (let i = 0; i < count; i++) {
        const depth = 0.4 + Math.random() * 0.6;
        particles.push({
          x: Math.random() * w,
          y: h * (0.1 + Math.random() * 0.9),
          r: (90 + Math.random() * 155) * depth * cScale,
          vx: (Math.random() - 0.38) * 0.55 * depth * (params.speedMul || 1),
          vy:
            (params.rising
              ? -0.35 - Math.random() * 0.45
              : -0.1 - Math.random() * 0.2) * depth,
          alpha: 0.06 + Math.random() * 0.1,
          phase: Math.random() * Math.PI * 2,
          tone: i % 3,
        });
      }
    } else if (engine === "glyph") {
      const colWidth = rt.activeTier === "low" ? 26 : 20;
      const cols = Math.max(10, Math.floor(w / colWidth));
      const activeCols = Math.max(
        6,
        Math.round(cols * Math.min(0.9, 0.3 + density * 0.38)),
      );
      for (let i = 0; i < activeCols; i++) {
        const foreground = i % 3 !== 0;
        particles.push({
          x:
            ((i * Math.max(1, Math.floor(cols / activeCols)) +
              Math.floor(Math.random() * 3)) %
              cols) *
              colWidth +
            4,
          y:
            params.direction === "up"
              ? Math.random() * h + h * 0.5
              : Math.random() * h - h * 0.5,
          speed:
            ((foreground ? 3.1 : 1.8) + Math.random() * 3.2) *
            (params.direction === "up" ? -0.65 : 1),
          len: (foreground ? 7 : 5) + Math.floor(Math.random() * 8),
          seed: Math.floor(Math.random() * 1000),
          foreground,
          tone: i % 2,
        });
      }
    } else if (engine === "snow") {
      const count = Math.max(16, Math.round(56 * density));
      const sizeMul = params.sizeMul || 1;
      const shape = params.shape || "crystal";
      for (let i = 0; i < count; i++) {
        const depth = 0.3 + Math.random() * 0.7;
        const isBokeh =
          rt.activeTier !== "low" &&
          shape !== "petal" &&
          shape !== "leaf" &&
          i % 6 === 1;
        particles.push({
          kind: isBokeh ? "bokeh" : shape,
          x: Math.random() * w,
          y: Math.random() * h,
          r:
            (isBokeh
              ? 8 + Math.random() * 13
              : (3.2 + Math.random() * 3.4) * depth) * sizeMul,
          speed:
            (params.speed ?? 1.0) *
            (0.65 + Math.random() * 0.9) *
            (isBokeh ? 0.55 : depth),
          phase: Math.random() * Math.PI * 2,
          sway: (params.sway ?? 0.7) * (0.45 + Math.random() * 0.85) * depth,
          spin:
            (params.spin ?? 0.025) *
            (Math.random() < 0.5 ? -1 : 1) *
            (0.6 + Math.random() * 0.8),
          angle: Math.random() * Math.PI * 2,
          alpha: isBokeh
            ? 0.14 + Math.random() * 0.16
            : 0.38 + Math.random() * 0.5,
          tone: i % 3,
        });
      }
    } else if (engine === "ember") {
      const count = Math.max(14, Math.round(44 * density));
      const spd = params.speed ?? 1.4;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        particles.push({
          x,
          y,
          px: x,
          py: y + 6,
          r:
            (params.bubbleMode ? 3.2 : 2.2) +
            Math.random() * (params.bubbleMode ? 6.5 : 4.2),
          vy: (0.7 + Math.random() * 1.4) * spd,
          vx: (Math.random() - 0.5) * 1.0,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.42 + Math.random() * 0.5,
          tone: i % 3,
        });
      }
    } else if (engine === "stars") {
      const count = Math.max(22, Math.round(72 * density));
      const flareRatio = params.flareRatio ?? 0.15;
      for (let i = 0; i < count; i++) {
        const flare = Math.random() < flareRatio;
        const inBand = params.milkyWay && i % 2 === 0;
        const bandT = Math.random();
        const x = inBand
          ? bandT * w + (Math.random() - 0.5) * w * 0.22
          : Math.random() * w;
        const y = inBand
          ? (1 - bandT) * h + (Math.random() - 0.5) * h * 0.25
          : Math.random() * h;
        particles.push({
          flare,
          x: (x + w) % w,
          y: (y + h) % h,
          vx: params.constellationDist ? (Math.random() - 0.5) * 0.22 : 0,
          vy: params.constellationDist ? (Math.random() - 0.5) * 0.22 : 0,
          r: flare ? 8.5 + Math.random() * 10 : 0.9 + Math.random() * 1.9,
          phase: Math.random() * Math.PI * 2,
          speed: 0.02 + Math.random() * 0.045,
          alpha: flare
            ? 0.45 + Math.random() * 0.45
            : 0.28 + Math.random() * 0.58,
          tone: i % 3,
        });
      }
    } else if (engine === "orbs") {
      const count = Math.max(10, Math.round(28 * density));
      const sizeScale = params.sizeScale ?? 1.0;
      const tCount = params.trailCount ?? 3;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const trail = [];
        for (let t = 0; t < tCount; t++) trail.push({ x, y });
        particles.push({
          x,
          y,
          trail,
          r: (6.5 + Math.random() * 10) * sizeScale,
          vx: (Math.random() - 0.5) * 0.8,
          vy: params.rising
            ? -0.55 - Math.random() * 0.85
            : (Math.random() - 0.5) * 0.7,
          phase: Math.random() * Math.PI * 2,
          pulseSpeed:
            (params.pulseSpeed ?? 0.03) * (0.75 + Math.random() * 0.5),
          tone: i % 3,
        });
      }
    } else if (engine === "nebula") {
      const cloudCount = Math.max(
        4,
        Math.round((params.cloudCount || 9) * Math.min(1.3, density)),
      );
      for (let i = 0; i < cloudCount; i++) {
        particles.push({
          kind: "cloud",
          x: Math.random() * w,
          y: Math.random() * h,
          r: 120 + Math.random() * 185,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.28,
          phase: Math.random() * Math.PI * 2,
          secondary: i % 2 === 1,
          alpha: 0.11 + Math.random() * 0.14,
        });
      }
      const starCount = Math.max(24, Math.round(72 * density));
      for (let i = 0; i < starCount; i++) {
        particles.push({
          kind: "warpstar",
          angle: Math.random() * Math.PI * 2,
          dist: 14 + Math.random() * Math.max(w, h) * 0.62,
          speed: (1.4 + Math.random() * 3.6) * (params.starSpeedMul || 1),
          r: 1.1 + Math.random() * 2.1,
          alpha: 0.4 + Math.random() * 0.55,
          tone: i % 3,
        });
      }
    } else if (engine === "aurora") {
      const moteCount = Math.max(14, Math.round(38 * density));
      for (let i = 0; i < moteCount; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 4.5 + Math.random() * 7.5,
          vy: 0.3 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.5,
          tone: i % 3,
        });
      }
    } else if (engine === "network") {
      const count = Math.max(
        14,
        Math.round((params.nodeCount || 36) * Math.min(1.25, density)),
      );
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.75,
          vy: (Math.random() - 0.5) * 0.75,
          r: 2.2 + Math.random() * 2.6,
          phase: Math.random() * Math.PI * 2,
          tone: i % 3,
        });
      }
    } else if (engine === "geometry") {
      const shape = params.shape || "shards";
      const count =
        shape === "dots" || shape === "hex"
          ? 0
          : Math.max(12, Math.round(26 * density));
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.55 * (params.speed || 1),
          vy: (-0.25 - Math.random() * 0.45) * (params.speed || 1),
          r: 12 + Math.random() * 22,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.024 * (params.speed || 1),
          sides: shape === "diamonds" ? 4 : shape === "cubes" ? 6 : 3 + (i % 3),
          alpha: 0.22 + Math.random() * 0.38,
          tone: i % 3,
        });
      }
    } else if (engine === "beams") {
      const beamCount = params.beamCount || 8;
      for (let i = 0; i < beamCount; i++) {
        particles.push({
          kind: "beam",
          x: (i + 0.5) * (w / beamCount) + (Math.random() - 0.5) * 60,
          width: 38 + Math.random() * 68,
          angle:
            (params.style === "pillars" ? 0 : -0.32) +
            (Math.random() - 0.5) * 0.16,
          phase: Math.random() * Math.PI * 2,
          speed: 0.012 + Math.random() * 0.018,
          tone: i % 3,
        });
      }
      const moteCount = Math.max(12, Math.round(28 * density));
      for (let i = 0; i < moteCount; i++) {
        particles.push({
          kind: "mote",
          x: Math.random() * w,
          y: Math.random() * h,
          r: 3.5 + Math.random() * 6,
          vy: -0.2 - Math.random() * 0.35,
          phase: Math.random() * Math.PI * 2,
          tone: i % 3,
        });
      }
    } else if (engine === "circuit") {
      const count = Math.max(
        10,
        Math.round(22 * density * (params.density || 1)),
      );
      const step = 48;
      for (let i = 0; i < count; i++) {
        const gx = Math.floor((Math.random() * w) / step) * step;
        const gy = Math.floor((Math.random() * h) / step) * step;
        const segs = [{ x: gx, y: gy }];
        let cx = gx,
          cy = gy;
        const dirs = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
          [1, 1],
          [-1, 1],
        ];
        let dIdx = i % 4;
        for (let s = 0; s < 4; s++) {
          dIdx = (dIdx + (Math.random() < 0.5 ? 1 : 0)) % dirs.length;
          const len = (1 + Math.floor(Math.random() * 3)) * step;
          cx += dirs[dIdx][0] * len;
          cy += dirs[dIdx][1] * len;
          segs.push({ x: cx, y: cy });
        }
        particles.push({
          segs,
          progress: Math.random(),
          speed: (0.006 + Math.random() * 0.01) * (params.speed || 1),
          tone: i % 3,
        });
      }
    } else if (engine === "tesla") {
      const mode = params.mode || "coil";
      const orbCount =
        mode === "ball"
          ? params.orbs || 5
          : Math.max(8, Math.round(18 * density));
      for (let i = 0; i < orbCount; i++) {
        particles.push({
          x: w * (0.1 + Math.random() * 0.8),
          y: h * (0.12 + Math.random() * 0.76),
          vx: (Math.random() - 0.5) * (mode === "ball" ? 1.35 : 0.8),
          vy:
            mode === "jacobs"
              ? -(1.4 + Math.random() * 1.2)
              : (Math.random() - 0.5) * (mode === "ball" ? 1.15 : 0.75),
          r: mode === "ball" ? 18 + Math.random() * 14 : 4 + Math.random() * 6,
          phase: Math.random() * Math.PI * 2,
          progress: i / Math.max(1, orbCount),
          tone: i % 3,
        });
      }
    } else if (engine === "physics") {
      const mode = params.mode || "tokamak";
      if (mode === "lorentz") {
        const trailCount = Math.max(
          8,
          Math.round((params.trails || 22) * Math.min(1.3, density)),
        );
        for (let i = 0; i < trailCount; i++) {
          const lx = (Math.random() - 0.5) * 16 + 0.1;
          const ly = (Math.random() - 0.5) * 16 + 0.1;
          const lz = 12 + Math.random() * 24;
          const history = [];
          let cx = lx,
            cy = ly,
            cz = lz;
          const dt = 0.0065;
          for (let s = 0; s < 26; s++) {
            const dx = 10 * (cy - cx);
            const dy = cx * (28 - cz) - cy;
            const dz = cx * cy - (8 / 3) * cz;
            cx += dx * dt;
            cy += dy * dt;
            cz += dz * dt;
            history.push({ x: cx, y: cy, z: cz });
          }
          particles.push({ lx: cx, ly: cy, lz: cz, history, tone: i % 3 });
        }
      } else if (mode === "collider") {
        const trackCount = Math.max(12, Math.round(28 * density));
        for (let i = 0; i < trackCount; i++) {
          particles.push({
            angle:
              (i / trackCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25,
            curvature: (i % 2 === 0 ? 1 : -1) * (0.012 + Math.random() * 0.026),
            speed: 0.014 + Math.random() * 0.018,
            progress: Math.random(),
            maxR: Math.min(w, h) * (0.24 + Math.random() * 0.24),
            tone: i % 3,
          });
        }
      } else {
        const count = Math.max(14, Math.round(32 * density));
        for (let i = 0; i < count; i++) {
          particles.push({
            x: Math.random() * w,
            y: Math.random() * h,
            angle: (i / count) * Math.PI * 2,
            phase: Math.random() * Math.PI * 2,
            speed: 0.015 + Math.random() * 0.025,
            r: 3.5 + Math.random() * 6,
            tone: i % 3,
          });
        }
      }
    } else if (engine === "future2126") {
      const count = Math.max(16, Math.round(36 * density));
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 1.1,
          vy: (Math.random() - 0.5) * 1.1,
          angle: (i / count) * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          speed: 0.012 + Math.random() * 0.024,
          r: 3 + Math.random() * 7,
          sides: 5 + (i % 4),
          tone: i % 3,
        });
      }
    } else if (engine === "weather_storm") {
      const mode = params.mode || "debris_tornado";
      const count = Math.max(36, Math.round(92 * density));
      const pickDebrisKind = (i) => {
        if (mode === "leaf_gale")
          return i % 10 < 7 ? "leaf" : i % 10 < 9 ? "twig" : "rain";
        if (mode === "urban_debris")
          return ["paper", "leaf", "bag", "paper", "twig", "spark", "rain"][
            i % 7
          ];
        if (mode === "junkyard_vortex")
          return ["tin", "spark", "tin", "twig", "paper", "spark"][i % 6];
        if (mode === "canopy_tempest")
          return ["leaf", "leaf", "twig", "hail", "leaf", "rain"][i % 6];
        if (mode === "cyber_typhoon")
          return ["paper", "leaf", "spark", "bag", "rain", "paper"][i % 6];
        if (mode === "debris_tornado" || mode === "tornado")
          return ["leaf", "paper", "tin", "twig", "bag", "spark", "rain"][
            i % 7
          ];
        if (
          mode === "hail_mammatus" ||
          mode === "diamond_squall" ||
          mode === "ice_storm" ||
          mode === "thundersnow"
        ) {
          return i % 3 === 0 ? "rain" : i % 5 === 0 ? "leaf" : "hail";
        }
        if (
          mode === "haboob" ||
          mode === "volcanic_storm" ||
          mode === "venus_storm"
        ) {
          return i % 3 === 0 ? "spark" : i % 2 === 0 ? "tin" : "leaf";
        }
        return ["rain", "rain", "leaf", "spark", "twig", "paper"][i % 6];
      };
      for (let i = 0; i < count; i++) {
        const kind = pickDebrisKind(i);
        const elev = Math.random();
        particles.push({
          kind,
          x: Math.random() * w,
          y: Math.random() * h,
          vx:
            (3.5 + Math.random() * 7.5) *
            (mode === "hurricane" ||
            mode === "jupiter_spot" ||
            mode === "saturn_hex"
              ? Math.random() - 0.5
              : 1),
          vy:
            kind === "hail" || kind === "rain"
              ? 7 + Math.random() * 11
              : (Math.random() - 0.42) * 3.8,
          size:
            kind === "paper"
              ? 9 + Math.random() * 9
              : kind === "tin"
                ? 8 + Math.random() * 8
                : kind === "leaf"
                  ? 6 + Math.random() * 7
                  : 5 + Math.random() * 6,
          yaw: Math.random() * Math.PI * 2,
          pitch: Math.random() * Math.PI * 2,
          roll: Math.random() * Math.PI * 2,
          vyaw: (Math.random() - 0.5) * 0.14,
          vpitch: 0.04 + Math.random() * 0.12,
          vroll: (Math.random() - 0.5) * 0.11,
          flutterPhase: Math.random() * Math.PI * 2,
          elev,
          orbitAngle: (i / count) * Math.PI * 2 + Math.random(),
          orbitSpeed: (0.025 + Math.random() * 0.045) * (1.2 - elev * 0.5),
          tone: i % 3,
        });
      }
    }

    return {
      id: opt.id,
      opt,
      engine,
      params,
      particles,
      ripples,
      lightningBolts,
      meteors,
    };
  }

  function drawBokehSprite(ctx, sprite, x, y, r, fallbackRgb, alpha) {
    if (alpha <= 0.005) return;
    if (sprite) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = prevAlpha;
      return;
    }
    const [cr, cg, cb] = fallbackRgb;
    ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha * 0.35})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrystalSnowflake(ctx, x, y, r, angle, rgb, alpha) {
    const [cr, cg, cb] = rgb;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha})`;
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.stroke();
      ctx.rotate(Math.PI / 3);
    }
    ctx.restore();
  }

  function drawBotanicalShape(ctx, kind, x, y, r, angle, rgb, alpha) {
    const [cr, cg, cb] = rgb;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha})`;
    ctx.beginPath();
    if (kind === "petal") {
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 0.9, -r * 0.5, r * 0.85, r * 0.7, 0, r);
      ctx.bezierCurveTo(-r * 0.85, r * 0.7, -r * 0.9, -r * 0.5, 0, -r);
    } else if (kind === "leaf") {
      ctx.moveTo(0, -r * 1.25);
      ctx.quadraticCurveTo(r * 0.85, 0, 0, r * 1.25);
      ctx.quadraticCurveTo(-r * 0.85, 0, 0, -r * 1.25);
    } else {
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.7, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.7, 0);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  function drawSingleLayer(ctx, layer, w, h, rawScale, profile) {
    const { engine, params, particles, ripples, lightningBolts, meteors } =
      layer;
    const mod = rt.activeLayerMods?.[layer.id] || {};
    const opacityMul =
      typeof mod.opacity === "number"
        ? Math.max(0.1, Math.min(1.5, mod.opacity / 100))
        : 1;
    const speedMul =
      typeof mod.speed === "number"
        ? Math.max(0.25, Math.min(3.0, mod.speed))
        : 1;
    const scale = rawScale * opacityMul;
    const savedTick = rt.frameTick;
    if (speedMul !== 1) rt.frameTick = Math.round(savedTick * speedMul);

    const customRgb =
      typeof mod.color === "string" && /^#[0-9a-fA-F]{6}$/.test(mod.color)
        ? rt.parseColorRgb(mod.color)
        : null;
    const { isDark, highlight } = rt.cachedColors;
    const accent = customRgb || rt.cachedColors.accent;
    const secondary = customRgb
      ? rt.shiftHarmony(customRgb, 48)
      : rt.cachedColors.secondary;
    const tertiary = customRgb
      ? rt.shiftHarmony(customRgb, -52)
      : rt.cachedColors.tertiary;
    const [ar, ag, ab] = accent;
    const [sr, sg, sb] = secondary;
    const [tr, tg, tb] = tertiary;
    const [hr, hg, hb] = highlight;
    const toneRgb = (tone) =>
      tone === 1 ? secondary : tone === 2 ? tertiary : accent;

    try {
      if (engine === "precip") {
        const isCyber = !!params.cyber;
        ctx.lineCap = "round";
        for (const p of particles) {
          if (p.kind === "bokeh") {
            p.phase += 0.015;
            p.y += p.speed;
            p.x += Math.sin(p.phase) * 0.22;
            if (p.y - p.r > h) {
              p.y = -p.r;
              p.x = Math.random() * w;
            }
            const sp =
              p.tone === 0
                ? rt.spriteBank?.orbPrimary
                : rt.spriteBank?.orbSecondary;
            drawBokehSprite(
              ctx,
              sp,
              p.x,
              p.y,
              p.r,
              p.tone === 0 ? accent : secondary,
              Math.min(0.42, p.alpha * scale),
            );
            continue;
          }
          if (profile.interactive) rt.applyPointerForce(p, 1.8);
          const [cr, cg, cb] = isCyber
            ? toneRgb(p.tone)
            : params.warm
              ? [255, 200, 115]
              : isDark
                ? [
                    Math.round((ar + 175) / 2),
                    Math.round((ag + 210) / 2),
                    Math.round((ab + 255) / 2),
                  ]
                : [65, 115, 180];
          const x2 = params.horizontal ? p.x + p.len : p.x + p.drift * 2.4;
          const y2 = params.horizontal ? p.y : p.y + p.len;
          const alpha = Math.min(0.9, p.alpha * scale);

          const grad = ctx.createLinearGradient(p.x, p.y, x2, y2);
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`);
          grad.addColorStop(0.72, `rgba(${cr}, ${cg}, ${cb}, ${alpha * 0.72})`);
          grad.addColorStop(
            1,
            `rgba(${hr}, ${hg}, ${hb}, ${Math.min(1, alpha * 1.15)})`,
          );
          ctx.strokeStyle = grad;
          ctx.lineWidth = p.thick;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          p.x += p.drift;
          p.y += p.speed;
          if (params.horizontal) {
            if (p.x + p.len < 0) {
              p.x = w + p.len;
              p.y = Math.random() * h;
            }
            if (p.x - p.len > w) {
              p.x = -p.len;
              p.y = Math.random() * h;
            }
          } else if (p.y > h) {
            const maxRipples = isCyber ? 34 : 22;
            if (
              params.ripples !== false &&
              rt.activeTier !== "low" &&
              ripples.length < maxRipples &&
              Math.random() < (isCyber ? 0.48 : 0.32)
            ) {
              ripples.push({
                x: x2,
                y: h - 4 - Math.random() * 34,
                rx: 1.5,
                maxRx: (isCyber ? 16 : 10) + Math.random() * 16,
                alpha: (isCyber ? 0.55 : 0.36) * scale * p.depth,
                tone: p.tone,
              });
            }
            p.y = -p.len - Math.random() * 45;
            p.x = Math.random() * (w + 260) - 130;
          }
        }
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          const [cr, cg, cb] =
            isCyber && rp.tone === 1 ? [sr, sg, sb] : [ar, ag, ab];
          const progress = rp.rx / rp.maxRx;
          const fade = rp.alpha * (1 - progress);
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${fade})`;
          ctx.lineWidth = isCyber ? 1.35 : 1.0;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rp.rx, rp.rx * 0.26, 0, 0, Math.PI * 2);
          ctx.stroke();
          if (progress > 0.25) {
            ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${fade * 0.45})`;
            ctx.beginPath();
            ctx.ellipse(
              rp.x,
              rp.y,
              rp.rx * 0.58,
              rp.rx * 0.15,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
          rp.rx += isCyber ? 0.8 : 0.52;
          if (rp.rx >= rp.maxRx) ripples.splice(i, 1);
        }
        if (params.lightning && profile.lightning) {
          const rate = params.lightningRate || 0.024;
          if (lightningBolts.length < 2 && Math.random() < rate * scale) {
            const bolt = createLightningBolt(w, h);
            lightningBolts.push(bolt);
            ripples.push({
              x: bolt.impactX,
              y: Math.min(h - 10, bolt.impactY),
              rx: 4,
              maxRx: 52,
              alpha: 0.78 * scale,
              tone: 1,
            });
          }
          for (let i = lightningBolts.length - 1; i >= 0; i--) {
            const bolt = lightningBolts[i];
            if (bolt.flash > 0) {
              const flashGrad = ctx.createRadialGradient(
                bolt.impactX,
                bolt.impactY * 0.35,
                10,
                bolt.impactX,
                bolt.impactY * 0.5,
                w * 0.75,
              );
              flashGrad.addColorStop(
                0,
                `rgba(${hr}, ${hg}, ${hb}, ${bolt.flash * scale * 0.36})`,
              );
              flashGrad.addColorStop(
                0.5,
                `rgba(${ar}, ${ag}, ${ab}, ${bolt.flash * scale * 0.16})`,
              );
              flashGrad.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
              ctx.fillStyle = flashGrad;
              ctx.fillRect(0, 0, w, h);
            }
            for (const seg of bolt.segments) {
              ctx.strokeStyle = seg.branch
                ? `rgba(${sr}, ${sg}, ${sb}, ${bolt.alpha * 0.35})`
                : `rgba(${ar}, ${ag}, ${ab}, ${bolt.alpha * 0.48})`;
              ctx.lineWidth = seg.branch ? 4.2 : 7.5;
              ctx.beginPath();
              ctx.moveTo(seg.x1, seg.y1);
              ctx.lineTo(seg.x2, seg.y2);
              ctx.stroke();
            }
            for (const seg of bolt.segments) {
              ctx.strokeStyle = seg.branch
                ? `rgba(${hr}, ${hg}, ${hb}, ${bolt.alpha * 0.78})`
                : `rgba(255, 255, 255, ${bolt.alpha})`;
              ctx.lineWidth = seg.branch ? 1.1 : 2.1;
              ctx.beginPath();
              ctx.moveTo(seg.x1, seg.y1);
              ctx.lineTo(seg.x2, seg.y2);
              ctx.stroke();
            }
            bolt.alpha -= 0.085;
            bolt.flash = Math.max(0, bolt.flash - 0.045);
            if (bolt.alpha <= 0) lightningBolts.splice(i, 1);
          }
        }
      } else if (engine === "mist") {
        const t = rt.frameTick * 0.012;
        const waveCount = params.waveCount ?? 2;
        for (let layerIdx = 0; layerIdx < waveCount; layerIdx++) {
          const [cr, cg, cb] = toneRgb(layerIdx % 3);
          const baseY = h * (0.54 + layerIdx * 0.14);
          const mistGrad = ctx.createLinearGradient(0, baseY - 110, 0, h);
          mistGrad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`);
          mistGrad.addColorStop(
            0.45,
            `rgba(${cr}, ${cg}, ${cb}, ${0.075 * scale})`,
          );
          mistGrad.addColorStop(
            1,
            `rgba(${cr}, ${cg}, ${cb}, ${0.02 * scale})`,
          );
          ctx.fillStyle = mistGrad;
          ctx.beginPath();
          ctx.moveTo(0, h);
          const step = Math.max(40, Math.floor(w / 12));
          for (let x = 0; x <= w + step; x += step) {
            const y =
              baseY +
              Math.sin(x * 0.0035 + t + layerIdx * 1.7) * 34 +
              Math.cos(x * 0.0018 - t * 0.8) * 22;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
        }
        for (const p of particles) {
          if (profile.interactive) rt.applyPointerForce(p, 0.9);
          p.phase += 0.01;
          p.x += p.vx + Math.sin(p.phase) * 0.32;
          p.y += p.vy;
          if (p.x - p.r > w) p.x = -p.r;
          if (p.x + p.r < 0) p.x = w + p.r;
          if (p.y + p.r < 0) {
            p.y = h + p.r * 0.6;
            p.x = Math.random() * w;
          }
          const a = Math.min(
            0.42,
            p.alpha * 2.4 * scale * (0.82 + 0.18 * Math.sin(p.phase)),
          );
          const sprite =
            p.tone === 0
              ? rt.spriteBank?.cloudPrimary
              : p.tone === 1
                ? rt.spriteBank?.cloudSecondary
                : rt.spriteBank?.cloudMist;
          drawBokehSprite(ctx, sprite, p.x, p.y, p.r, toneRgb(p.tone), a);
        }
      } else if (engine === "glyph") {
        const glyphs = params.charset || rt.DEFAULT_GLYPHS;
        const isUp = params.direction === "up";
        for (const p of particles) {
          const fontSize = p.foreground ? 13 : 10;
          ctx.font = `600 ${fontSize}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
          const [cr, cg, cb] = p.tone === 1 ? [sr, sg, sb] : [ar, ag, ab];
          const streamHeight = p.len * (fontSize + 2);
          if (
            params.beamGlow !== false &&
            p.foreground &&
            p.y > 0 &&
            p.y - streamHeight < h
          ) {
            const beam = ctx.createLinearGradient(
              p.x,
              p.y - streamHeight,
              p.x,
              p.y + 8,
            );
            beam.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`);
            beam.addColorStop(
              0.8,
              `rgba(${cr}, ${cg}, ${cb}, ${0.08 * scale})`,
            );
            beam.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, ${0.22 * scale})`);
            ctx.fillStyle = beam;
            ctx.fillRect(
              p.x - 2,
              p.y - streamHeight,
              fontSize,
              streamHeight + 10,
            );
          }
          for (let j = 0; j < p.len; j++) {
            const gy = isUp
              ? p.y + j * (fontSize + 2)
              : p.y - j * (fontSize + 2);
            if (gy < -20 || gy > h + 20) continue;
            const idx =
              Math.abs(p.seed + j * 7 + Math.floor(p.y * 0.16)) % glyphs.length;
            const ch = glyphs[idx] || "0";
            const head = j === 0;
            const ratio = 1 - j / p.len;
            const alpha = ratio * (p.foreground ? 0.55 : 0.28) * scale;
            ctx.fillStyle = head
              ? `rgba(${hr}, ${hg}, ${hb}, ${Math.min(0.95, (p.foreground ? 0.82 : 0.45) * scale)})`
              : `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.82, alpha)})`;
            ctx.fillText(ch, p.x, gy);
          }
          if (
            params.beamGlow !== false &&
            p.foreground &&
            rt.spriteBank?.orbPrimary
          ) {
            drawBokehSprite(
              ctx,
              rt.spriteBank.orbPrimary,
              p.x + 4,
              p.y - 4,
              11,
              accent,
              0.28 * scale,
            );
          }
          p.y += p.speed;
          if (!isUp && p.y - streamHeight > h) {
            p.y = -Math.random() * 180;
            p.seed = Math.floor(Math.random() * 1000);
          } else if (isUp && p.y + streamHeight < 0) {
            p.y = h + Math.random() * 180;
            p.seed = Math.floor(Math.random() * 1000);
          }
        }
      } else if (engine === "snow") {
        const snowRgb = isDark ? [236, 245, 255] : [95, 128, 175];
        for (const p of particles) {
          if (profile.interactive) rt.applyPointerForce(p, 1.4);
          p.phase += 0.022;
          p.x += Math.sin(p.phase) * p.sway;
          p.y += p.speed;
          if (p.speed >= 0 && p.y > h + 18) {
            p.y = -18;
            p.x = Math.random() * w;
          }
          if (p.speed < 0 && p.y < -18) {
            p.y = h + 18;
            p.x = Math.random() * w;
          }
          if (p.x > w + 18) p.x = -18;
          if (p.x < -18) p.x = w + 18;
          const twinkle = params.sparkle
            ? 0.35 + 0.65 * Math.abs(Math.sin(p.phase * 2.5))
            : 1;
          const a = Math.min(0.92, p.alpha * twinkle * scale);
          if (p.kind === "bokeh") {
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbSnow,
              p.x,
              p.y,
              p.r,
              snowRgb,
              a,
            );
          } else if (p.kind === "crystal") {
            p.angle += p.spin;
            drawCrystalSnowflake(ctx, p.x, p.y, p.r, p.angle, highlight, a);
          } else if (
            p.kind === "petal" ||
            p.kind === "leaf" ||
            p.kind === "diamond"
          ) {
            p.angle += p.spin;
            drawBotanicalShape(
              ctx,
              p.kind,
              p.x,
              p.y,
              p.r * 1.4,
              p.angle,
              toneRgb(p.tone),
              a,
            );
          } else {
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbSnow,
              p.x,
              p.y,
              p.r * 1.8,
              snowRgb,
              a,
            );
          }
        }
      } else if (engine === "ember") {
        if (params.horizonGlow) {
          const horizon = ctx.createLinearGradient(0, h * 0.72, 0, h);
          horizon.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, 0)`);
          horizon.addColorStop(1, `rgba(255, 110, 35, ${0.1 * scale})`);
          ctx.fillStyle = horizon;
          ctx.fillRect(0, h * 0.72, w, h * 0.28);
        }
        ctx.lineCap = "round";
        for (const p of particles) {
          p.px = p.x;
          p.py = p.y;
          if (profile.interactive) rt.applyPointerForce(p, 1.6);
          p.phase += 0.065;
          p.x += p.vx + Math.sin(p.phase) * 0.55;
          p.y -= p.vy;
          if (p.y < -16) {
            p.y = h + 14;
            p.x = Math.random() * w;
            p.px = p.x;
            p.py = p.y + 6;
          }
          const flicker = 0.62 + 0.38 * Math.sin(p.phase * 2.1);
          const a = Math.min(0.95, p.alpha * flicker * scale);
          if (params.bubbleMode) {
            const [cr, cg, cb] = toneRgb(p.tone);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a * 0.75})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = `rgba(${hr}, ${hg}, ${hb}, ${a * 0.55})`;
            ctx.beginPath();
            ctx.arc(
              p.x - p.r * 0.32,
              p.y - p.r * 0.32,
              Math.max(0.8, p.r * 0.24),
              0,
              Math.PI * 2,
            );
            ctx.fill();
          } else {
            const tLen = params.trailLen ?? 3.4;
            if (tLen > 0) {
              const dx = p.x - p.px;
              const dy = p.y - p.py;
              ctx.strokeStyle =
                p.tone === 0
                  ? `rgba(${ar}, ${ag}, ${ab}, ${a * 0.55})`
                  : `rgba(255, 155, 55, ${a * 0.6})`;
              ctx.lineWidth = Math.max(1, p.r * 0.42);
              ctx.beginPath();
              ctx.moveTo(p.x - dx * tLen, p.y - dy * tLen);
              ctx.lineTo(p.x, p.y);
              ctx.stroke();
            }
            const sp =
              p.tone === 0 ? rt.spriteBank?.orbPrimary : rt.spriteBank?.orbWarm;
            drawBokehSprite(ctx, sp, p.x, p.y, p.r * 2.1, [255, 150, 50], a);
          }
        }
      } else if (engine === "stars") {
        if (params.milkyWay) {
          drawBokehSprite(
            ctx,
            rt.spriteBank?.cloudPrimary,
            w * 0.35,
            h * 0.62,
            Math.max(w, h) * 0.32,
            accent,
            0.14 * scale,
          );
          drawBokehSprite(
            ctx,
            rt.spriteBank?.cloudSecondary,
            w * 0.68,
            h * 0.32,
            Math.max(w, h) * 0.3,
            secondary,
            0.14 * scale,
          );
        }
        const cDist = params.constellationDist || 0;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.phase += p.speed;
          if (p.vx || p.vy) {
            p.x = (p.x + p.vx + w) % w;
            p.y = (p.y + p.vy + h) % h;
          }
          const twinkle = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(p.phase));
          const a = Math.min(0.95, p.alpha * twinkle * scale);
          if (cDist > 0 && i % 2 === 0) {
            for (let j = i + 1; j < Math.min(particles.length, i + 10); j++) {
              const q = particles[j];
              const dx = p.x - q.x,
                dy = p.y - q.y;
              const d = Math.sqrt(dx * dx + dy * dy);
              if (d < cDist) {
                ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(1 - d / cDist) * 0.25 * scale})`;
                ctx.lineWidth = 0.85;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(q.x, q.y);
                ctx.stroke();
              }
            }
          }
          if (p.flare) {
            const sp =
              p.tone === 1
                ? rt.spriteBank?.starSecondary
                : rt.spriteBank?.starPrimary;
            drawBokehSprite(
              ctx,
              sp,
              p.x,
              p.y,
              p.r,
              p.tone === 1 ? secondary : accent,
              a,
            );
          } else {
            const [cr, cg, cb] =
              p.tone === 1 ? secondary : p.tone === 2 ? tertiary : highlight;
            ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${a})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const meteorRate = params.meteorRate ?? 0.018;
        if (
          meteorRate > 0 &&
          meteors.length < 3 &&
          Math.random() < meteorRate * scale
        ) {
          meteors.push({
            x: w * (0.2 + Math.random() * 0.7),
            y: h * (0.04 + Math.random() * 0.32),
            vx: -9 - Math.random() * 6,
            vy: 4.5 + Math.random() * 3.5,
            len: 65 + Math.random() * 55,
            alpha: 0.95,
          });
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          const tailX = m.x - m.vx * (m.len / 12);
          const tailY = m.y - m.vy * (m.len / 12);
          const grad = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
          grad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, 0)`);
          grad.addColorStop(
            0.65,
            `rgba(${ar}, ${ag}, ${ab}, ${m.alpha * 0.5 * scale})`,
          );
          grad.addColorStop(1, `rgba(255, 255, 255, ${m.alpha * scale})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.8;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
          drawBokehSprite(
            ctx,
            rt.spriteBank?.starPrimary,
            m.x,
            m.y,
            10,
            highlight,
            m.alpha * scale,
          );
          m.x += m.vx;
          m.y += m.vy;
          m.alpha -= 0.032;
          if (m.alpha <= 0 || m.x < -100 || m.y > h + 100) meteors.splice(i, 1);
        }
      } else if (engine === "orbs") {
        for (const p of particles) {
          if (profile.interactive) rt.applyPointerForce(p, 1.3);
          p.phase += p.pulseSpeed;
          if (p.trail.length) {
            p.trail.pop();
            p.trail.unshift({ x: p.x, y: p.y });
          }
          p.x += p.vx + Math.cos(p.phase * 0.7) * 0.42;
          p.y += p.vy + (params.rising ? 0 : Math.sin(p.phase * 0.9) * 0.42);
          if (p.x < -28) p.x = w + 28;
          if (p.x > w + 28) p.x = -28;
          if (p.y < -28) p.y = h + 28;
          if (p.y > h + 28) p.y = -28;
          const pulse = 0.24 + 0.76 * (0.5 + 0.5 * Math.sin(p.phase));
          const a = Math.min(0.92, 0.68 * pulse * scale);
          const sp =
            p.tone === 0
              ? rt.spriteBank?.orbPrimary
              : p.tone === 1
                ? rt.spriteBank?.orbSecondary
                : rt.spriteBank?.orbTertiary;
          const fallback = toneRgb(p.tone);
          for (let tIdx = 0; tIdx < p.trail.length; tIdx++) {
            const pt = p.trail[tIdx];
            drawBokehSprite(
              ctx,
              sp,
              pt.x,
              pt.y,
              p.r * (0.65 - tIdx * 0.12),
              fallback,
              a * (0.28 - tIdx * 0.06),
            );
          }
          drawBokehSprite(ctx, sp, p.x, p.y, p.r * 1.45, fallback, a);
        }
      } else if (engine === "nebula") {
        const cx =
          profile.interactive && rt.pointer.active
            ? w * 0.5 + (rt.pointer.x - w * 0.5) * 0.24
            : w * 0.5;
        const cy =
          profile.interactive && rt.pointer.active
            ? h * 0.5 + (rt.pointer.y - h * 0.5) * 0.24
            : h * 0.5;
        const maxDist = Math.max(w, h) * 0.72;
        const mode = params.mode || "warp";
        drawBokehSprite(
          ctx,
          rt.spriteBank?.cloudPrimary,
          cx,
          cy,
          190,
          accent,
          0.22 * scale,
        );

        if (layer.id === "black_hole") {
          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.55 * scale})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cx, cy, 38, 0, Math.PI * 2);
          ctx.stroke();
        }

        for (const p of particles) {
          if (p.kind === "cloud") {
            p.phase += 0.008;
            p.x += p.vx + Math.cos(p.phase) * 0.28;
            p.y += p.vy + Math.sin(p.phase) * 0.28;
            if (p.x - p.r > w) p.x = -p.r;
            if (p.x + p.r < 0) p.x = w + p.r;
            if (p.y - p.r > h) p.y = -p.r;
            if (p.y + p.r < 0) p.y = h + p.r;
            const a = Math.min(
              0.45,
              p.alpha * 2.2 * scale * (0.8 + 0.2 * Math.sin(p.phase)),
            );
            const sp = p.secondary
              ? rt.spriteBank?.cloudSecondary
              : rt.spriteBank?.cloudPrimary;
            drawBokehSprite(
              ctx,
              sp,
              p.x,
              p.y,
              p.r,
              p.secondary ? secondary : accent,
              a,
            );
          } else if (mode === "orbit") {
            const spin = params.spinSpeed || 0.018;
            const prevAngle = p.angle;
            p.angle += spin * (140 / Math.max(45, p.dist));
            const tilt = 0.52;
            const x1 = cx + Math.cos(prevAngle) * p.dist;
            const y1 = cy + Math.sin(prevAngle) * p.dist * tilt;
            const x2 = cx + Math.cos(p.angle) * p.dist;
            const y2 = cy + Math.sin(p.angle) * p.dist * tilt;
            const [cr, cg, cb] = toneRgb(p.tone);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.9, p.alpha * scale)})`;
            ctx.lineWidth = p.r;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          } else {
            const prevDist = p.dist;
            const step = p.speed * (0.55 + p.dist / 210);
            p.dist += step;
            const streakLen = step * 2.8 + p.r * 3;
            const x1 =
              cx + Math.cos(p.angle) * Math.max(4, prevDist - streakLen);
            const y1 =
              cy + Math.sin(p.angle) * Math.max(4, prevDist - streakLen);
            const x2 = cx + Math.cos(p.angle) * p.dist;
            const y2 = cy + Math.sin(p.angle) * p.dist;
            const [cr, cg, cb] = toneRgb(p.tone);
            const a = Math.min(
              0.95,
              p.alpha * scale * Math.min(1, p.dist / 85),
            );
            const grad = ctx.createLinearGradient(x1, y1, x2, y2);
            grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`);
            grad.addColorStop(0.7, `rgba(${cr}, ${cg}, ${cb}, ${a * 0.7})`);
            grad.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, ${a})`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = p.r;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            if (p.dist > maxDist) {
              p.dist = 6 + Math.random() * 42;
              p.angle = Math.random() * Math.PI * 2;
            }
          }
        }
      } else if (engine === "aurora") {
        const ribbons = Math.min(
          params.ribbons || profile.ribbons || 4,
          (profile.ribbons || 4) + 1,
        );
        const t = rt.frameTick * 0.016;
        const stepX = Math.max(28, Math.floor(w / 16));
        for (let r = 0; r < ribbons; r++) {
          const baseY = h * (0.2 + r * 0.12);
          const curtainHeight =
            h * ((params.curtainHeight || 0.25) + (r % 2) * 0.05);
          const amp = 24 + r * 9;
          const [cr, cg, cb] = params.warm ? [255, 145, 55] : toneRgb(r % 3);
          const [cr2, cg2, cb2] = toneRgb((r + 1) % 3);
          const a = Math.min(0.36, (0.22 - r * 0.022) * scale);

          const curtainGrad = ctx.createLinearGradient(
            0,
            baseY - curtainHeight * 0.65,
            0,
            baseY + curtainHeight * 0.55,
          );
          curtainGrad.addColorStop(0, `rgba(${cr2}, ${cg2}, ${cb2}, 0)`);
          curtainGrad.addColorStop(
            0.38,
            `rgba(${cr2}, ${cg2}, ${cb2}, ${a * 0.45})`,
          );
          curtainGrad.addColorStop(0.76, `rgba(${cr}, ${cg}, ${cb}, ${a})`);
          curtainGrad.addColorStop(
            0.9,
            `rgba(${hr}, ${hg}, ${hb}, ${a * 0.65})`,
          );
          curtainGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);

          const lowerPts = [];
          const upperPts = [];
          for (let x = 0; x <= w + stepX; x += stepX) {
            const pointerLift =
              profile.interactive && rt.pointer.active
                ? Math.exp(-Math.pow((x - rt.pointer.x) / 220, 2)) *
                  ((rt.pointer.y - h * 0.45) * 0.18)
                : 0;
            const wave =
              Math.sin(x * 0.0042 + t + r * 1.35) * amp +
              Math.cos(x * 0.0021 - t * 0.75 + r) * (amp * 0.62) +
              pointerLift;
            const ly = baseY + wave;
            const uy =
              ly -
              curtainHeight * (0.72 + 0.28 * Math.sin(x * 0.003 - t * 0.5 + r));
            lowerPts.push({ x, y: ly });
            upperPts.push({ x, y: uy });
          }

          ctx.fillStyle = curtainGrad;
          ctx.beginPath();
          ctx.moveTo(upperPts[0].x, upperPts[0].y);
          for (let i = 1; i < upperPts.length; i++)
            ctx.lineTo(upperPts[i].x, upperPts[i].y);
          for (let i = lowerPts.length - 1; i >= 0; i--)
            ctx.lineTo(lowerPts[i].x, lowerPts[i].y);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${a * 0.55})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(lowerPts[0].x, lowerPts[0].y);
          for (let i = 1; i < lowerPts.length; i++)
            ctx.lineTo(lowerPts[i].x, lowerPts[i].y);
          ctx.stroke();
        }
        for (const p of particles) {
          if (profile.interactive) rt.applyPointerForce(p, 1.2);
          p.phase += 0.032;
          p.x += Math.sin(p.phase) * 0.45;
          p.y -= p.vy;
          if (p.y < -16) {
            p.y = h + 16;
            p.x = Math.random() * w;
          }
          const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase));
          const a = Math.min(0.92, p.alpha * twinkle * scale);
          const sp =
            p.tone === 0
              ? rt.spriteBank?.starPrimary
              : p.tone === 1
                ? rt.spriteBank?.starSecondary
                : rt.spriteBank?.orbTertiary;
          drawBokehSprite(ctx, sp, p.x, p.y, p.r, toneRgb(p.tone), a);
        }
      } else if (engine === "grid") {
        const horizonY = h * 0.56;
        const vx =
          profile.interactive && rt.pointer.active
            ? w * 0.5 + (rt.pointer.x - w * 0.5) * 0.18
            : w * 0.5;
        if (params.sun) {
          const sunR = Math.min(w, h) * 0.14;
          const sunGrad = ctx.createLinearGradient(
            vx,
            horizonY - sunR * 1.8,
            vx,
            horizonY,
          );
          sunGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, ${0.52 * scale})`);
          sunGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, ${0.12 * scale})`);
          ctx.fillStyle = sunGrad;
          ctx.beginPath();
          ctx.arc(vx, horizonY - sunR * 0.55, sunR, Math.PI, 0);
          ctx.fill();
        }
        ctx.lineWidth = 1.1;
        const rayCount = 16;
        for (let i = -rayCount; i <= rayCount; i++) {
          const ratio = i / rayCount;
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(1 - Math.abs(ratio) * 0.65) * 0.32 * scale})`;
          ctx.beginPath();
          ctx.moveTo(vx + ratio * w * 0.12, horizonY);
          ctx.lineTo(vx + ratio * w * 1.45, h);
          ctx.stroke();
          if (params.ceiling) {
            ctx.beginPath();
            ctx.moveTo(vx + ratio * w * 0.12, h - horizonY);
            ctx.lineTo(vx + ratio * w * 1.45, 0);
            ctx.stroke();
          }
        }
        const offset = (rt.frameTick * 0.022 * (params.speed || 1)) % 1;
        for (let r = 0; r < 10; r++) {
          const p = Math.pow((r + offset) / 10, 2.1);
          const y = horizonY + p * (h - horizonY);
          ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${p * 0.42 * scale})`;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      } else if (engine === "network") {
        const linkDist = params.linkDist || 140;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (profile.interactive) rt.applyPointerForce(p, 1.3);
          p.phase += 0.03;
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > w) p.vx *= -1;
          if (p.y < 0 || p.y > h) p.vy *= -1;
          for (let j = i + 1; j < particles.length; j++) {
            const q = particles[j];
            const dx = q.x - p.x,
              dy = q.y - p.y;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < linkDist) {
              const linkAlpha = (1 - d / linkDist) * 0.38 * scale;
              ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${linkAlpha})`;
              ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.stroke();
              if (params.pulses && (i + j) % 5 === 0) {
                const pulseT = (rt.frameTick * 0.018 + i * 0.2) % 1;
                const px = p.x + dx * pulseT;
                const py = p.y + dy * pulseT;
                drawBokehSprite(
                  ctx,
                  rt.spriteBank?.orbSecondary,
                  px,
                  py,
                  5.5,
                  secondary,
                  linkAlpha * 1.8,
                );
              }
            }
          }
          const sp =
            p.tone === 0
              ? rt.spriteBank?.orbPrimary
              : rt.spriteBank?.orbSecondary;
          drawBokehSprite(
            ctx,
            sp,
            p.x,
            p.y,
            p.r * 3.2,
            toneRgb(p.tone),
            0.65 * scale,
          );
        }
      } else if (engine === "waves") {
        const waveCount = params.waveCount || 5;
        const amp = params.amp || 24;
        const t = rt.frameTick * (params.speed || 0.018);
        const stepX = Math.max(24, Math.floor(w / 24));
        for (let i = 0; i < waveCount; i++) {
          const baseY = h * (0.32 + (i / waveCount) * 0.55);
          const [cr, cg, cb] = toneRgb(i % 3);
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.22 + (i / waveCount) * 0.25) * scale})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let x = 0; x <= w + stepX; x += stepX) {
            const y =
              baseY +
              Math.sin(x * 0.0045 + t + i * 0.9) * amp +
              Math.cos(x * 0.002 - t * 1.2 + i) * (amp * 0.5);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            if (
              params.sparkles &&
              x % (stepX * 4) === 0 &&
              (i + rt.frameTick) % 2 === 0
            ) {
              drawBokehSprite(
                ctx,
                rt.spriteBank?.orbPrimary,
                x,
                y,
                5,
                highlight,
                0.32 * scale,
              );
            }
          }
          ctx.stroke();
        }
      } else if (engine === "geometry") {
        const shape = params.shape || "shards";
        const t = rt.frameTick * 0.015 * (params.speed || 1);
        if (shape === "dots" || shape === "hex") {
          const spacing = shape === "hex" ? 64 : 48;
          for (let x = spacing / 2; x < w; x += spacing) {
            for (let y = spacing / 2; y < h; y += spacing) {
              const wave = 0.5 + 0.5 * Math.sin(x * 0.006 + y * 0.006 - t * 2);
              const a = (0.08 + wave * 0.28) * scale;
              if (shape === "dots") {
                ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${a})`;
                ctx.beginPath();
                ctx.arc(x, y, 1.5 + wave * 1.6, 0, Math.PI * 2);
                ctx.fill();
              } else {
                ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${a * 0.75})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                for (let s = 0; s < 6; s++) {
                  const ang = (s * Math.PI) / 3;
                  const hx = x + Math.cos(ang) * (spacing * 0.38);
                  const hy = y + Math.sin(ang) * (spacing * 0.38);
                  if (s === 0) ctx.moveTo(hx, hy);
                  else ctx.lineTo(hx, hy);
                }
                ctx.closePath();
                ctx.stroke();
              }
            }
          }
        } else if (shape === "mandala") {
          const cx = w * 0.5,
            cy = h * 0.5;
          for (let r = 1; r <= 5; r++) {
            const rad = r * Math.min(w, h) * 0.075;
            const petals = 8 + r * 4;
            const [cr, cg, cb] = toneRgb(r % 3);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(t * (r % 2 === 0 ? 0.4 : -0.4));
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.28 * scale})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let p = 0; p <= petals; p++) {
              const ang = (p / petals) * Math.PI * 2;
              const pr = rad * (0.78 + 0.22 * Math.cos(ang * (petals / 2)));
              const px = Math.cos(ang) * pr;
              const py = Math.sin(ang) * pr;
              if (p === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          }
        } else {
          for (const p of particles) {
            if (profile.interactive) rt.applyPointerForce(p, 1.2);
            p.x += p.vx;
            p.y += p.vy;
            p.angle += p.spin;
            if (p.y + p.r < 0) {
              p.y = h + p.r;
              p.x = Math.random() * w;
            }
            if (p.x - p.r > w) p.x = -p.r;
            if (p.x + p.r < 0) p.x = w + p.r;
            const [cr, cg, cb] = toneRgb(p.tone);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${p.alpha * scale})`;
            ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${p.alpha * 0.18 * scale})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let s = 0; s < p.sides; s++) {
              const ang = (s / p.sides) * Math.PI * 2;
              const vx = Math.cos(ang) * p.r;
              const vy = Math.sin(ang) * p.r;
              if (s === 0) ctx.moveTo(vx, vy);
              else ctx.lineTo(vx, vy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (engine === "beams") {
        for (const p of particles) {
          if (p.kind === "beam") {
            p.phase += p.speed;
            const swayX = p.x + Math.sin(p.phase) * 55;
            const [cr, cg, cb] = toneRgb(p.tone);
            const a = (0.09 + 0.06 * Math.sin(p.phase)) * scale;
            ctx.save();
            ctx.translate(swayX, 0);
            ctx.rotate(p.angle + Math.sin(p.phase * 0.7) * 0.05);
            const g = ctx.createLinearGradient(0, 0, 0, h * 1.25);
            g.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, ${a * 1.4})`);
            g.addColorStop(0.5, `rgba(${cr}, ${cg}, ${cb}, ${a})`);
            g.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
            ctx.fillStyle = g;
            ctx.fillRect(-p.width / 2, -40, p.width, h * 1.35);
            ctx.restore();
          } else {
            p.phase += 0.025;
            p.y += p.vy;
            p.x += Math.sin(p.phase) * 0.35;
            if (p.y < -12) {
              p.y = h + 12;
              p.x = Math.random() * w;
            }
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              p.x,
              p.y,
              p.r,
              highlight,
              0.38 * scale,
            );
          }
        }
      } else if (engine === "dna") {
        const strands = params.strands || 2;
        const t = rt.frameTick * (params.speed || 0.025);
        const cy = h * 0.5;
        const amp = Math.min(h * 0.22, 130);
        const nodes = 28;
        for (let i = 0; i < nodes; i++) {
          const x = (i / (nodes - 1)) * w;
          const basePhase = i * 0.34 - t;
          const pts = [];
          for (let s = 0; s < strands; s++) {
            const ang = basePhase + (s * Math.PI * 2) / strands;
            const y = cy + Math.sin(ang) * amp;
            const z = Math.cos(ang);
            pts.push({ x, y, z, tone: s % 3 });
          }
          if (params.rungs && pts.length >= 2) {
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.24 * scale})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            ctx.lineTo(pts[1].x, pts[1].y);
            ctx.stroke();
          }
          for (const pt of pts) {
            const r = 5.5 + (pt.z + 1) * 3.5;
            const sp =
              pt.tone === 0
                ? rt.spriteBank?.orbPrimary
                : pt.tone === 1
                  ? rt.spriteBank?.orbSecondary
                  : rt.spriteBank?.orbTertiary;
            drawBokehSprite(
              ctx,
              sp,
              pt.x,
              pt.y,
              r,
              toneRgb(pt.tone),
              (0.35 + (pt.z + 1) * 0.25) * scale,
            );
          }
        }
      } else if (engine === "circuit") {
        for (const p of particles) {
          const [cr, cg, cb] = toneRgb(p.tone);
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.22 * scale})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (let i = 0; i < p.segs.length; i++) {
            const pt = p.segs[i];
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.stroke();
          p.progress = (p.progress + p.speed) % 1;
          const totalSegs = p.segs.length - 1;
          const exact = p.progress * totalSegs;
          const idx = Math.min(totalSegs - 1, Math.floor(exact));
          const frac = exact - idx;
          const a = p.segs[idx],
            b = p.segs[idx + 1];
          const px = a.x + (b.x - a.x) * frac;
          const py = a.y + (b.y - a.y) * frac;
          drawBokehSprite(
            ctx,
            rt.spriteBank?.orbPrimary,
            px,
            py,
            7.5,
            highlight,
            0.78 * scale,
          );
        }
      } else if (engine === "radar") {
        const cx = w * 0.5,
          cy = h * 0.5;
        const rings = params.rings || 5;
        const maxR = Math.min(w, h) * 0.42;
        const t = rt.frameTick * (params.speed || 0.012);
        for (let r = 1; r <= rings; r++) {
          const rad = (r / rings) * maxR;
          const [cr, cg, cb] = toneRgb(r % 3);
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.26 * scale})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
          if (params.planets) {
            const ang = t * (rings - r + 1) * 0.45 + r * 1.3;
            const px = cx + Math.cos(ang) * rad;
            const py = cy + Math.sin(ang) * rad;
            drawBokehSprite(
              ctx,
              rt.spriteBank?.starPrimary,
              px,
              py,
              8 + (r % 3) * 2.5,
              highlight,
              0.82 * scale,
            );
          }
        }
        if (params.sweep) {
          const sweepAng = t * 2.2;
          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.55 * scale})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(
            cx + Math.cos(sweepAng) * maxR,
            cy + Math.sin(sweepAng) * maxR,
          );
          ctx.stroke();
        }
      } else if (engine === "portal") {
        const cx =
          profile.interactive && rt.pointer.active
            ? w * 0.5 + (rt.pointer.x - w * 0.5) * 0.22
            : w * 0.5;
        const cy =
          profile.interactive && rt.pointer.active
            ? h * 0.5 + (rt.pointer.y - h * 0.5) * 0.22
            : h * 0.5;
        const rings = params.rings || 8;
        const maxR = Math.min(w, h) * 0.45;
        const t = (rt.frameTick * 0.012 * (params.speed || 1)) % 1;
        for (let r = 0; r < rings; r++) {
          const prog = (r / rings + t) % 1;
          const rad = prog * maxR;
          const [cr, cg, cb] = toneRgb(r % 3);
          const a = Math.sin(prog * Math.PI) * 0.45 * scale;
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (engine === "tesla") {
        const mode = params.mode || "coil";
        const t = rt.frameTick * 0.04;
        const drawPlasmaArc = (
          x1,
          y1,
          x2,
          y2,
          jitterAmp,
          tone,
          branchDepth = 1,
        ) => {
          const dx = x2 - x1,
            dy = y2 - y1;
          const dist = Math.hypot(dx, dy) || 1;
          const steps = Math.max(6, Math.min(20, Math.floor(dist / 24)));
          const nx = -dy / dist,
            ny = dx / dist;
          const pts = [{ x: x1, y: y1 }];
          for (let s = 1; s < steps; s++) {
            const u = s / steps;
            const env = Math.sin(u * Math.PI);
            const wave =
              Math.sin(u * 12 + t * 2.3 + s * 1.7) * 0.55 +
              (Math.random() - 0.5) * 0.95;
            const offset = wave * jitterAmp * env;
            pts.push({
              x: x1 + dx * u + nx * offset,
              y: y1 + dy * u + ny * offset,
            });
          }
          pts.push({ x: x2, y: y2 });
          const [cr, cg, cb] = toneRgb(tone);
          // Outer ionized violet/accent plasma sheath
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.26 * scale})`;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
            else ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
          // Mid corona filament
          ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${0.58 * scale})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          // White-hot core channel
          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.92 * scale})`;
          ctx.lineWidth = 1.0;
          ctx.stroke();

          if (branchDepth > 0 && steps >= 8) {
            const bIdx = Math.floor(steps * (0.35 + (rt.frameTick % 5) * 0.08));
            const bp = pts[bIdx];
            if (bp) {
              const bAng = Math.atan2(dy, dx) + (tone % 2 === 0 ? 0.65 : -0.65);
              const bLen = dist * 0.34;
              drawPlasmaArc(
                bp.x,
                bp.y,
                bp.x + Math.cos(bAng) * bLen,
                bp.y + Math.sin(bAng) * bLen,
                jitterAmp * 0.55,
                (tone + 1) % 3,
                branchDepth - 1,
              );
            }
          }
        };

        if (mode === "globe") {
          const cx = w * 0.5,
            cy = h * 0.5;
          const globeR = Math.min(w, h) * 0.41;
          // Outer dielectric glass sphere rim
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.32 * scale})`;
          ctx.lineWidth = params.reactor ? 3.2 : 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, globeR, 0, Math.PI * 2);
          ctx.stroke();
          if (params.reactor) {
            ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${0.42 * scale})`;
            ctx.lineWidth = 6;
            for (let seg = 0; seg < 10; seg++) {
              const a0 = (seg / 10) * Math.PI * 2 + t * 0.08;
              ctx.beginPath();
              ctx.arc(cx, cy, globeR * 0.86, a0, a0 + 0.38);
              ctx.stroke();
            }
          }
          drawBokehSprite(
            ctx,
            rt.spriteBank?.orbPrimary,
            cx,
            cy,
            42,
            accent,
            0.78 * scale,
          );
          const tendrils = params.tendrils || 12;
          for (let i = 0; i < tendrils; i++) {
            const ang =
              (i / tendrils) * Math.PI * 2 +
              Math.sin(t * 0.3 + i) * 0.25 +
              t * 0.06;
            let tx = cx + Math.cos(ang) * globeR;
            let ty = cy + Math.sin(ang) * globeR;
            if (profile.interactive && rt.pointer.active && i < 3) {
              const pdx = rt.pointer.x - cx,
                pdy = rt.pointer.y - cy;
              const pDist = Math.min(globeR, Math.hypot(pdx, pdy) || 1);
              const pAng = Math.atan2(pdy, pdx) + (i - 1) * 0.06;
              tx = cx + Math.cos(pAng) * pDist;
              ty = cy + Math.sin(pAng) * pDist;
            }
            drawPlasmaArc(cx, cy, tx, ty, 24, i % 3, 1);
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbSecondary,
              tx,
              ty,
              13,
              secondary,
              0.75 * scale,
            );
          }
        } else if (mode === "jacobs") {
          const cx = w * 0.5;
          const botY = h * 0.9,
            topY = h * 0.08;
          // V-shaped copper/rod electrodes
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.38 * scale})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx - 28, botY);
          ctx.lineTo(cx - w * 0.24, topY);
          ctx.moveTo(cx + 28, botY);
          ctx.lineTo(cx + w * 0.24, topY);
          ctx.stroke();
          const arcCount = params.arcs || 3;
          for (let i = 0; i < arcCount; i++) {
            const prog = (rt.frameTick * 0.0065 + i / arcCount) % 1;
            const y = botY - prog * (botY - topY);
            const halfSpan = 28 + prog * (w * 0.24 - 28);
            const bow = Math.sin(prog * Math.PI) * 38;
            drawPlasmaArc(cx - halfSpan, y, cx, y - bow, 16, i % 3, 0);
            drawPlasmaArc(cx, y - bow, cx + halfSpan, y, 16, (i + 1) % 3, 0);
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              cx - halfSpan,
              y,
              11,
              highlight,
              0.7 * scale,
            );
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              cx + halfSpan,
              y,
              11,
              highlight,
              0.7 * scale,
            );
          }
        } else if (mode === "ball") {
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (profile.interactive) rt.applyPointerForce(p, -0.9);
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 40 || p.x > w - 40) p.vx *= -1;
            if (p.y < 40 || p.y > h - 40) p.vy *= -1;
            drawBokehSprite(
              ctx,
              i % 2 === 0
                ? rt.spriteBank?.orbPrimary
                : rt.spriteBank?.orbSecondary,
              p.x,
              p.y,
              p.r * 1.9,
              toneRgb(p.tone),
              0.75 * scale,
            );
            for (let j = i + 1; j < particles.length; j++) {
              const q = particles[j];
              if (Math.hypot(q.x - p.x, q.y - p.y) < Math.min(w, h) * 0.42) {
                drawPlasmaArc(p.x, p.y, q.x, q.y, 18, (i + j) % 3, 1);
              }
            }
            if (profile.interactive && rt.pointer.active && i < 2) {
              drawPlasmaArc(p.x, p.y, rt.pointer.x, rt.pointer.y, 22, i % 3, 1);
            }
          }
        } else if (mode === "cage") {
          const spacing = 78;
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.15 * scale})`;
          ctx.lineWidth = 1;
          for (let x = spacing / 2; x < w; x += spacing) {
            for (let y = spacing / 2; y < h; y += spacing) {
              ctx.beginPath();
              ctx.arc(x, y, 3, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          const arcs = params.arcs || 5;
          for (let i = 0; i < arcs; i++) {
            const x1 = (i * 211 + rt.frameTick * 3) % w;
            const y1 = (i * 149 + rt.frameTick * 2) % h;
            const ang = t * 0.4 + i * 1.7;
            const span = 120 + (i % 3) * 55;
            drawPlasmaArc(
              x1,
              y1,
              x1 + Math.cos(ang) * span,
              y1 + Math.sin(ang) * span,
              20,
              i % 3,
              1,
            );
          }
        } else {
          // Default "coil" mode: Tesla Coil Plasma Arcs & Wardenclyffe Magnifying Transmitter
          const coilCount = params.coils || 2;
          const arcCount = params.arcs || 7;
          for (let c = 0; c < coilCount; c++) {
            const cx = w * ((c + 1) / (coilCount + 1));
            const cy = h * (c % 2 === 0 ? 0.28 : 0.72);
            // Toroid terminal rings
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.48 * scale})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx, cy, 18, 0, Math.PI * 2);
            ctx.stroke();
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              cx,
              cy,
              34,
              accent,
              0.82 * scale,
            );

            const perCoil = Math.max(3, Math.ceil(arcCount / coilCount));
            for (let a = 0; a < perCoil; a++) {
              const ang =
                (a / perCoil) * Math.PI * 2 +
                t * 0.14 * (c % 2 === 0 ? 1 : -1) +
                Math.sin(t * 0.5 + a) * 0.35;
              const reach =
                Math.min(w, h) *
                (params.mega ? 0.46 : 0.34) *
                (0.7 + 0.3 * Math.sin(t * 0.9 + a * 2.1));
              let tx = cx + Math.cos(ang) * reach;
              let ty = cy + Math.sin(ang) * reach;
              if (profile.interactive && rt.pointer.active && a === 0) {
                tx = rt.pointer.x;
                ty = rt.pointer.y;
              }
              drawPlasmaArc(
                cx,
                cy,
                tx,
                ty,
                params.mega ? 34 : 24,
                (c + a) % 3,
                1,
              );
              drawBokehSprite(
                ctx,
                rt.spriteBank?.starPrimary,
                tx,
                ty,
                12,
                highlight,
                0.72 * scale,
              );
            }
          }
          // Inter-coil resonance arc
          if (coilCount >= 2) {
            drawPlasmaArc(
              w / (coilCount + 1),
              h * 0.28,
              (w * 2) / (coilCount + 1),
              h * 0.72,
              32,
              1,
              1,
            );
          }
        }
      } else if (engine === "physics") {
        const mode = params.mode || "tokamak";
        const t = rt.frameTick * 0.025;
        const cx = w * 0.5,
          cy = h * 0.5;

        if (mode === "tokamak") {
          const R = Math.min(w, h) * 0.27;
          const rMinor = Math.min(w, h) * 0.11;
          const lines = 14;
          for (let l = 0; l < lines; l++) {
            const [cr, cg, cb] = toneRgb(l % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.34 * scale})`;
            ctx.lineWidth = params.cryo ? 1.8 : 1.4;
            ctx.beginPath();
            const steps = 64;
            for (let s = 0; s <= steps; s++) {
              const phi = (s / steps) * Math.PI * 2;
              const theta = phi * 3 + (l / lines) * Math.PI * 2 + t;
              const rad = R + rMinor * Math.cos(theta);
              const x = cx + rad * Math.cos(phi);
              const y =
                cy +
                rad * Math.sin(phi) * 0.62 +
                rMinor * Math.sin(theta) * 0.48;
              if (s === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
          for (const p of particles) {
            p.angle += p.speed;
            const phi = p.angle;
            const theta = phi * 3 + p.phase + t * 1.5;
            const rad = R + rMinor * Math.cos(theta);
            const px = cx + rad * Math.cos(phi);
            const py =
              cy + rad * Math.sin(phi) * 0.62 + rMinor * Math.sin(theta) * 0.48;
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              px,
              py,
              p.r * 1.8,
              toneRgb(p.tone),
              0.78 * scale,
            );
          }
        } else if (mode === "lorentz") {
          const scaleXY = Math.min(w, h) * 0.0145;
          const dt = 0.0055;
          for (const p of particles) {
            const dx = 10 * (p.ly - p.lx);
            const dy = p.lx * (28 - p.lz) - p.ly;
            const dz = p.lx * p.ly - (8 / 3) * p.lz;
            p.lx += dx * dt;
            p.ly += dy * dt;
            p.lz += dz * dt;
            p.history.push({ x: p.lx, y: p.ly, z: p.lz });
            if (p.history.length > 28) p.history.shift();
            const [cr, cg, cb] = toneRgb(p.tone);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.48 * scale})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let i = 0; i < p.history.length; i++) {
              const pt = p.history[i];
              const sx = cx + pt.x * scaleXY * 1.35;
              const sy = cy + (pt.z - 25) * scaleXY * 1.1;
              if (i === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
            const head = p.history[p.history.length - 1];
            if (head) {
              drawBokehSprite(
                ctx,
                rt.spriteBank?.orbPrimary,
                cx + head.x * scaleXY * 1.35,
                cy + (head.z - 25) * scaleXY * 1.1,
                8,
                highlight,
                0.85 * scale,
              );
            }
          }
        } else if (mode === "collider") {
          // Detector calorimeter rings & beamline
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.18 * scale})`;
          ctx.lineWidth = 1;
          for (let r = 1; r <= 3; r++) {
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(w, h) * 0.13 * r, 0, Math.PI * 2);
            ctx.stroke();
          }
          drawBokehSprite(
            ctx,
            rt.spriteBank?.starPrimary,
            cx,
            cy,
            26,
            highlight,
            0.85 * scale,
          );
          for (const p of particles) {
            p.progress = (p.progress + p.speed) % 1;
            const [cr, cg, cb] = toneRgb(p.tone);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(1 - p.progress * 0.5) * 0.62 * scale})`;
            ctx.lineWidth = params.qcd ? 2.2 : 1.5;
            ctx.beginPath();
            const steps = 28;
            let tipX = cx,
              tipY = cy;
            for (let s = 0; s <= steps; s++) {
              const u = (s / steps) * p.progress;
              const rad = u * p.maxR;
              const ang = p.angle + u * u * p.curvature * 55;
              tipX = cx + Math.cos(ang) * rad;
              tipY = cy + Math.sin(ang) * rad;
              if (s === 0) ctx.moveTo(tipX, tipY);
              else ctx.lineTo(tipX, tipY);
            }
            ctx.stroke();
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbSecondary,
              tipX,
              tipY,
              7,
              highlight,
              0.78 * scale,
            );
          }
        } else if (mode === "cherenkov") {
          const hexR = 68;
          for (let row = -2; row <= 2; row++) {
            for (let col = -3; col <= 3; col++) {
              const hx = cx + col * hexR * 1.5 + (row % 2) * hexR * 0.75;
              const hy = cy + row * hexR * 1.3;
              const pulse =
                0.55 + 0.45 * Math.sin(t * 2 + row * 0.8 + col * 0.6);
              drawBokehSprite(
                ctx,
                rt.spriteBank?.orbPrimary,
                hx,
                hy,
                38 * pulse,
                accent,
                0.42 * scale,
              );
              ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.32 * pulse * scale})`;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(hx, hy, 18 + pulse * 14, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        } else if (mode === "ferrofluid") {
          const cols = 11,
            rows = 7;
          const stepX = w / (cols + 1),
            stepY = h / (rows + 1);
          const mx =
            profile.interactive && rt.pointer.active
              ? rt.pointer.x
              : cx + Math.cos(t) * w * 0.22;
          const my =
            profile.interactive && rt.pointer.active
              ? rt.pointer.y
              : cy + Math.sin(t) * h * 0.22;
          for (let r = 1; r <= rows; r++) {
            for (let c = 1; c <= cols; c++) {
              const bx = c * stepX,
                by = r * stepY;
              const dx = mx - bx,
                dy = my - by;
              const dist = Math.hypot(dx, dy) || 1;
              const pull = Math.max(0.2, 1 - dist / (Math.max(w, h) * 0.55));
              const spikeLen = 12 + pull * 36;
              const ang = Math.atan2(dy, dx);
              const tipX = bx + Math.cos(ang) * spikeLen;
              const tipY = by + Math.sin(ang) * spikeLen;
              const perpX = -Math.sin(ang) * (4 + pull * 6);
              const perpY = Math.cos(ang) * (4 + pull * 6);
              const [cr, cg, cb] = toneRgb((r + c) % 3);
              ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.22 + pull * 0.45) * scale})`;
              ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${(0.35 + pull * 0.5) * scale})`;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(bx + perpX, by + perpY);
              ctx.lineTo(tipX, tipY);
              ctx.lineTo(bx - perpX, by - perpY);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }
        } else if (mode === "lissajous") {
          const curves = params.curves || 2;
          const rx = Math.min(w, h) * 0.34,
            ry = Math.min(w, h) * 0.3;
          for (let c = 0; c < curves; c++) {
            const [cr, cg, cb] = toneRgb(c % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.52 * scale})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            const freqX = 3 + c,
              freqY = 2 + c;
            const delta = t * (0.7 + c * 0.25);
            const steps = 140;
            for (let s = 0; s <= steps; s++) {
              const u = (s / steps) * Math.PI * 2;
              const x = cx + Math.sin(freqX * u + delta) * rx;
              const y = cy + Math.sin(freqY * u) * ry;
              if (s === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
            const headU = (t * 1.4) % (Math.PI * 2);
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              cx + Math.sin(freqX * headU + delta) * rx,
              cy + Math.sin(freqY * headU) * ry,
              10,
              highlight,
              0.85 * scale,
            );
          }
        } else if (mode === "gravwave") {
          // Spacetime quadrupolar strain grid + orthogonal interferometer arms
          const step = 56;
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.24 * scale})`;
          ctx.lineWidth = 1;
          for (let y = step; y < h; y += step) {
            ctx.beginPath();
            for (let x = 0; x <= w; x += 28) {
              const dist = Math.hypot(x - cx, y - cy);
              const strain =
                Math.sin(dist * 0.035 - t * 2.4) * (params.warpBubble ? 16 : 9);
              const wy = y + strain * Math.cos(Math.atan2(y - cy, x - cx) * 2);
              if (x === 0) ctx.moveTo(x, wy);
              else ctx.lineTo(x, wy);
            }
            ctx.stroke();
          }
          // LIGO orthogonal laser beams
          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.58 * scale})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(w, cy);
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, h);
          ctx.stroke();
        } else if (mode === "hawking") {
          const rShadow = Math.min(w, h) * 0.11;
          // Relativistic accretion disk ellipses
          for (let d = 1; d <= 5; d++) {
            const [cr, cg, cb] = toneRgb(d % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.62 - d * 0.08) * scale})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.ellipse(
              cx,
              cy,
              rShadow * (1.35 + d * 0.38),
              rShadow * (0.35 + d * 0.1),
              -0.22,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
          // Photon sphere ring
          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.88 * scale})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy, rShadow, 0, Math.PI * 2);
          ctx.stroke();
          // Hawking quantum pair radiation escaping horizon
          for (const p of particles) {
            p.phase += p.speed;
            const rad = rShadow + ((p.phase * 45) % (Math.min(w, h) * 0.32));
            const px = cx + Math.cos(p.angle + t * 0.3) * rad;
            const py = cy + Math.sin(p.angle + t * 0.3) * rad;
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              px,
              py,
              6.5,
              highlight,
              0.75 * scale,
            );
          }
        }
      } else if (engine === "future2126") {
        const mode = params.mode || "tesseract";
        const t = rt.frameTick * 0.024;
        const cx = w * 0.5,
          cy = h * 0.5;
        const mx = profile.interactive && rt.pointer.active ? rt.pointer.x : cx;
        const my = profile.interactive && rt.pointer.active ? rt.pointer.y : cy;

        if (mode === "tesseract") {
          // 16-vertex, 32-edge 4D Hypercube rotated across XW, YW, ZW and XY planes with stereographic projection
          const size = Math.min(w, h) * 0.22;
          const tiltX = ((mx - cx) / Math.max(1, w)) * 1.2;
          const tiltY = ((my - cy) / Math.max(1, h)) * 1.2;
          const aXW = t * 0.9 + tiltX;
          const aYW = t * 0.65 + tiltY;
          const aZW = t * 0.45;
          const aXY = t * 0.35;
          const verts2D = [];
          for (let i = 0; i < 16; i++) {
            let x = i & 1 ? 1 : -1;
            let y = i & 2 ? 1 : -1;
            let z = i & 4 ? 1 : -1;
            let w4 = i & 8 ? 1 : -1;
            // XW rotation
            let nx = x * Math.cos(aXW) - w4 * Math.sin(aXW);
            let nw = x * Math.sin(aXW) + w4 * Math.cos(aXW);
            x = nx;
            w4 = nw;
            // YW rotation
            let ny = y * Math.cos(aYW) - w4 * Math.sin(aYW);
            nw = y * Math.sin(aYW) + w4 * Math.cos(aYW);
            y = ny;
            w4 = nw;
            // ZW rotation
            let nz = z * Math.cos(aZW) - w4 * Math.sin(aZW);
            nw = z * Math.sin(aZW) + w4 * Math.cos(aZW);
            z = nz;
            w4 = nw;
            // XY rotation
            nx = x * Math.cos(aXY) - y * Math.sin(aXY);
            ny = x * Math.sin(aXY) + y * Math.cos(aXY);
            x = nx;
            y = ny;
            // 4D -> 3D -> 2D stereographic projection
            const wFactor = 1 / (2.7 - w4 * 0.65);
            const zFactor = 1 / (3.1 - z * wFactor * 0.6);
            const px = cx + x * wFactor * zFactor * size * 3.1;
            const py = cy + y * wFactor * zFactor * size * 3.1;
            verts2D.push({ x: px, y: py, w4 });
          }
          for (let i = 0; i < 16; i++) {
            for (let bit = 0; bit < 4; bit++) {
              const j = i ^ (1 << bit);
              if (i < j) {
                const [cr, cg, cb] = toneRgb(bit % 3);
                ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.52 * scale})`;
                ctx.lineWidth = bit === 3 ? 2.1 : 1.4;
                ctx.beginPath();
                ctx.moveTo(verts2D[i].x, verts2D[i].y);
                ctx.lineTo(verts2D[j].x, verts2D[j].y);
                ctx.stroke();
              }
            }
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              verts2D[i].x,
              verts2D[i].y,
              7 + (verts2D[i].w4 + 1) * 3.5,
              toneRgb(i % 3),
              0.72 * scale,
            );
          }
        } else if (mode === "calabi_yau") {
          // 11D Calabi-Yau manifold cross-section: 6-fold complex Riemann sheets
          const rad = Math.min(w, h) * 0.3;
          const folds = 6;
          for (let k = 0; k < folds; k++) {
            const [cr, cg, cb] = toneRgb(k % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.46 * scale})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            const phase = (k / folds) * Math.PI * 2 + t * 0.4;
            const steps = 90;
            for (let s = 0; s <= steps; s++) {
              const u = (s / steps) * Math.PI * 2;
              const rMod =
                rad *
                (0.45 +
                  0.55 *
                    Math.cos(folds * 0.5 * u + t) *
                    Math.sin(u * 2 + phase));
              const x =
                cx + Math.cos(u + phase) * rMod + Math.sin(u * 3 - t) * 28;
              const y =
                cy + Math.sin(u + phase) * rMod + Math.cos(u * 3 + t) * 28;
              if (s === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        } else if (mode === "quasicrystal") {
          // 5-fold Penrose aperiodic quasicrystal rings & golden-ratio vertices
          const phi = 1.61803398875;
          const baseR = Math.min(w, h) * 0.065;
          for (let shell = 1; shell <= 5; shell++) {
            const r = baseR * Math.pow(phi, shell * 0.68);
            const sym = 10;
            const [cr, cg, cb] = toneRgb(shell % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.42 * scale})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            for (let k = 0; k <= sym; k++) {
              const ang =
                (k / sym) * Math.PI * 2 +
                (shell % 2 === 0 ? t * 0.3 : -t * 0.3);
              const wave = 1 + 0.14 * Math.cos(5 * ang + t * 2);
              const px = cx + Math.cos(ang) * r * wave;
              const py = cy + Math.sin(ang) * r * wave;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
              if (k < sym)
                drawBokehSprite(
                  ctx,
                  rt.spriteBank?.orbPrimary,
                  px,
                  py,
                  6,
                  toneRgb(k % 3),
                  0.55 * scale,
                );
            }
            ctx.stroke();
          }
        } else if (mode === "klein") {
          // Non-orientable figure-8 Klein bottle immersion ribs
          const scaleR = Math.min(w, h) * 0.12;
          const ribs = 16;
          for (let r = 0; r < ribs; r++) {
            const u = (r / ribs) * Math.PI * 2 + t * 0.35;
            const [cr, cg, cb] = toneRgb(r % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.44 * scale})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (let s = 0; s <= 48; s++) {
              const v = (s / 48) * Math.PI * 2;
              const rad =
                2.2 +
                Math.cos(u * 0.5) * Math.sin(v) -
                Math.sin(u * 0.5) * Math.sin(2 * v) * 0.5;
              const x = cx + rad * Math.cos(u) * scaleR;
              const y =
                cy +
                (rad * Math.sin(u) * 0.75 +
                  Math.cos(u * 0.5) * Math.sin(2 * v) * 0.6) *
                  scaleR;
              if (s === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        } else if (mode === "retrocausal") {
          // Closed timelike curves: particles + future ghost echo ahead of trajectory
          for (let c = 1; c <= 3; c++) {
            const [cr, cg, cb] = toneRgb(c % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.32 * scale})`;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(w, h) * (0.12 * c), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          for (const p of particles) {
            p.angle += p.speed;
            const r = Math.min(w, h) * (0.14 + (p.tone + 1) * 0.08);
            const nowX = cx + Math.cos(p.angle) * r;
            const nowY = cy + Math.sin(p.angle * 2) * r * 0.65;
            const futAngle = p.angle + 0.42;
            const futX = cx + Math.cos(futAngle) * r;
            const futY = cy + Math.sin(futAngle * 2) * r * 0.65;
            const [cr, cg, cb] = toneRgb(p.tone);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.38 * scale})`;
            ctx.beginPath();
            ctx.moveTo(nowX, nowY);
            ctx.lineTo(futX, futY);
            ctx.stroke();
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              futX,
              futY,
              p.r * 1.4,
              highlight,
              0.35 * scale,
            );
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              nowX,
              nowY,
              p.r * 2.1,
              toneRgb(p.tone),
              0.85 * scale,
            );
          }
        } else {
          // Matrioshka Brain, Supersolid, Spacetime Origami, Anyon Braid, Metamaterial Cloak, Omega Point & Xenotech Biolith
          const rings = 5;
          for (let m = 1; m <= rings; m++) {
            const [cr, cg, cb] = toneRgb(m % 3);
            const rad = Math.min(w, h) * (0.07 * m);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.42 * scale})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            const segs =
              mode === "origami_metric" ? 8 : mode === "xenotech" ? 6 : 48;
            for (let s = 0; s <= segs; s++) {
              const a =
                (s / segs) * Math.PI * 2 + (m % 2 === 0 ? t * 0.4 : -t * 0.4);
              const mod = 1 + 0.16 * Math.sin(a * (m + 2) + t * 2);
              const px = mx + Math.cos(a) * rad * mod;
              const py = my + Math.sin(a) * rad * mod;
              if (s === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          for (const p of particles) {
            p.angle += p.speed;
            const orbitR =
              Math.min(w, h) * (0.09 + ((p.phase * 0.5 + t * 0.2) % 0.34));
            const px = mx + Math.cos(p.angle + p.phase) * orbitR;
            const py =
              my +
              Math.sin(p.angle * (mode === "anyon_braid" ? 1.5 : 1) + p.phase) *
                orbitR;
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              px,
              py,
              p.r * 2,
              toneRgb(p.tone),
              0.78 * scale,
            );
          }
        }
      } else if (engine === "weather_storm") {
        const mode = params.mode || "debris_tornado";
        const t = rt.frameTick * 0.032;
        const isVortex = [
          "tornado",
          "debris_tornado",
          "junkyard_vortex",
          "waterspout",
        ].includes(mode);
        const isCyclone = ["hurricane", "jupiter_spot", "saturn_hex"].includes(
          mode,
        );
        const cx =
          profile.interactive && rt.pointer.active
            ? w * 0.5 + (rt.pointer.x - w * 0.5) * 0.32
            : w * 0.5;
        const cy =
          profile.interactive && rt.pointer.active
            ? h * 0.5 + (rt.pointer.y - h * 0.5) * 0.25
            : h * 0.5;

        // 1. Macro-scale storm structure (Funnels, Eyewalls, Red Sprites, Mammatus, or Aurora Curtains)
        if (isVortex) {
          const funnels = mode === "waterspout" ? 2 : 1;
          for (let f = 0; f < funnels; f++) {
            const baseX =
              cx + (funnels === 2 ? (f === 0 ? -w * 0.16 : w * 0.16) : 0);
            const rings = 34;
            for (let r = 0; r < rings; r++) {
              const u = r / (rings - 1); // 0 = top wall cloud, 1 = ground touch-down
              const sway =
                Math.sin(t * 1.4 + u * 5.2 + f * 2) * (18 + (1 - u) * 32);
              const fx = baseX + sway;
              const fy = h * (0.04 + u * 0.9);
              const radX =
                (mode === "debris_tornado" ? 165 : 115) *
                  Math.pow(1 - u * 0.76, 1.35) +
                14;
              const radY = radX * 0.26;
              const [cr, cg, cb] = toneRgb((r + f) % 3);
              ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.18 + (1 - u) * 0.26) * scale})`;
              ctx.lineWidth = mode === "debris_tornado" ? 2.4 : 1.7;
              ctx.beginPath();
              ctx.ellipse(
                fx,
                fy,
                radX,
                radY,
                Math.sin(t + u * 3) * 0.08,
                0,
                Math.PI * 2,
              );
              ctx.stroke();
            }
            // Ground debris cloud bowl
            drawBokehSprite(
              ctx,
              rt.spriteBank?.cloudPrimary,
              baseX + Math.sin(t * 1.4 + 5.2) * 18,
              h * 0.92,
              130,
              secondary,
              0.48 * scale,
            );
          }
        } else if (isCyclone) {
          const maxR = Math.min(w, h) * 0.45;
          const arms = mode === "saturn_hex" ? 6 : 5;
          for (let a = 0; a < arms; a++) {
            const [cr, cg, cb] = toneRgb(a % 3);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.38 * scale})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            if (mode === "saturn_hex") {
              const ringR = maxR * (0.32 + a * 0.11);
              for (let s = 0; s <= 6; s++) {
                const ang =
                  (s / 6) * Math.PI * 2 + t * 0.35 * (a % 2 === 0 ? 1 : -0.7);
                const px = cx + Math.cos(ang) * ringR;
                const py = cy + Math.sin(ang) * ringR;
                if (s === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
            } else {
              for (let s = 0; s <= 65; s++) {
                const u = s / 65;
                const r = maxR * (0.12 + u * 0.88);
                const ang = (a / arms) * Math.PI * 2 + u * 4.5 - t * 0.95;
                const px =
                  cx + Math.cos(ang) * r * (mode === "jupiter_spot" ? 1.35 : 1);
                const py =
                  cy + Math.sin(ang) * r * (mode === "jupiter_spot" ? 0.72 : 1);
                if (s === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
            }
            ctx.stroke();
          }
          drawBokehSprite(
            ctx,
            rt.spriteBank?.orbPrimary,
            cx,
            cy,
            38,
            highlight,
            0.42 * scale,
          );
        } else if (mode === "red_sprites") {
          // Ionospheric ELVES ring + Mesospheric crimson jellyfish sprites + Blue starter jets
          ctx.strokeStyle = `rgba(255, 58, 92, ${0.42 * scale})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(
            cx,
            h * 0.1,
            w * (0.28 + 0.08 * Math.sin(t * 2)),
            18,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          for (let sp = 0; sp < 5; sp++) {
            const sx = w * (0.16 + sp * 0.17) + Math.sin(t * 1.7 + sp) * 24;
            const sy = h * (0.16 + (sp % 2) * 0.05);
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbSecondary,
              sx,
              sy,
              36,
              [255, 48, 88],
              0.78 * scale,
            );
            ctx.strokeStyle = `rgba(255, 72, 110, ${0.68 * scale})`;
            ctx.lineWidth = 1.6;
            for (let tnd = -3; tnd <= 3; tnd++) {
              ctx.beginPath();
              ctx.moveTo(sx + tnd * 5, sy);
              ctx.quadraticCurveTo(
                sx + tnd * 14 + Math.sin(t * 3 + tnd) * 8,
                sy + 55,
                sx + tnd * 20,
                sy + 115,
              );
              ctx.stroke();
            }
          }
        } else if (
          mode === "hail_mammatus" ||
          mode === "aurora_squall" ||
          mode === "haboob"
        ) {
          // Mammatus cloud pouches / Haboob rolling sand front / Sub-auroral storm curtain
          for (let m = 0; m < 9; m++) {
            const mx = (m / 8) * w + Math.sin(t * 0.8 + m) * 28;
            const my =
              mode === "haboob"
                ? h * (0.35 + 0.18 * Math.sin(m + t * 0.5))
                : h * 0.12 + Math.cos(t + m) * 16;
            drawBokehSprite(
              ctx,
              m % 2 === 0
                ? rt.spriteBank?.cloudPrimary
                : rt.spriteBank?.cloudSecondary,
              mx,
              my,
              110,
              toneRgb(m % 3),
              0.36 * scale,
            );
          }
        }

        // 2. Frequent branching storm lightning & transformer arc flashes
        if (profile.lightning) {
          const boltCap = rt.activeTier === "extreme" ? 4 : 2;
          const boltRate =
            (mode === "volcanic_storm" ||
            mode === "debris_tornado" ||
            mode === "derecho"
              ? 0.065
              : 0.038) * scale;
          if (lightningBolts.length < boltCap && Math.random() < boltRate) {
            lightningBolts.push(createLightningBolt(w, h));
          }
          for (let i = lightningBolts.length - 1; i >= 0; i--) {
            const bolt = lightningBolts[i];
            for (const seg of bolt.segments) {
              ctx.strokeStyle = seg.branch
                ? `rgba(${sr}, ${sg}, ${sb}, ${bolt.alpha * 0.55})`
                : `rgba(${hr}, ${hg}, ${hb}, ${bolt.alpha * 0.92})`;
              ctx.lineWidth = seg.branch ? 1.8 : 3.4;
              ctx.beginPath();
              ctx.moveTo(seg.x1, seg.y1);
              ctx.lineTo(seg.x2, seg.y2);
              ctx.stroke();
            }
            bolt.alpha -= 0.075;
            if (bolt.alpha <= 0) lightningBolts.splice(i, 1);
          }
        }

        // 3. 3D-Tumbling Storm Debris (Leaves, Flying Newspapers/Flyers, Twigs, Roof Tin Shingles, Trash Wrappers, Hail & Sparks)
        const windGust = 1 + 0.35 * Math.sin(t * 1.3);
        for (const p of particles) {
          if (profile.interactive) rt.applyPointerForce(p, 2.2);
          p.yaw += p.vyaw;
          p.pitch += p.vpitch;
          p.roll += p.vroll;
          p.flutterPhase += 0.11;

          if (isVortex) {
            p.orbitAngle += p.orbitSpeed * windGust;
            p.elev = (p.elev - 0.0035 + 1) % 1;
            const funnelR =
              (mode === "debris_tornado" ? 195 : 140) *
                Math.pow(1 - p.elev * 0.72, 1.2) +
              18 +
              Math.sin(p.flutterPhase) * 16;
            const sway =
              Math.sin(t * 1.4 + p.elev * 5.2) * (18 + (1 - p.elev) * 32);
            p.x = cx + sway + Math.cos(p.orbitAngle) * funnelR;
            p.y =
              h * (0.05 + p.elev * 0.89) +
              Math.sin(p.orbitAngle) * funnelR * 0.26;
          } else if (isCyclone) {
            p.orbitAngle += p.orbitSpeed * 0.85;
            const rad = Math.min(w, h) * (0.08 + p.elev * 0.42);
            p.x =
              cx +
              Math.cos(p.orbitAngle) *
                rad *
                (mode === "jupiter_spot" ? 1.35 : 1);
            p.y =
              cy +
              Math.sin(p.orbitAngle) *
                rad *
                (mode === "jupiter_spot" ? 0.72 : 1);
          } else {
            p.x += p.vx * windGust + Math.cos(p.flutterPhase) * 1.6;
            p.y +=
              p.vy +
              (p.kind === "leaf" || p.kind === "paper" || p.kind === "bag"
                ? Math.sin(p.flutterPhase) * 1.9
                : 0);
            if (p.x > w + 40) p.x = -35;
            if (p.x < -40) p.x = w + 35;
            if (p.y > h - 10) {
              if (p.kind === "hail" && p.vy > 2) {
                p.y = h - 12;
                p.vy = -p.vy * 0.46;
                if (ripples.length < 28) {
                  ripples.push({
                    x: p.x,
                    y: h - 8,
                    rx: 2,
                    maxRx: 14,
                    alpha: 0.65 * scale,
                    tone: p.tone,
                  });
                }
              } else {
                p.y = -20;
                p.x = Math.random() * w;
                if (p.kind === "hail") p.vy = 8 + Math.random() * 10;
              }
            }
            if (p.y < -30) p.y = h - 15;
          }

          const [cr, cg, cb] = toneRgb(p.tone);
          const cosPitch = Math.cos(p.pitch);
          const scale3dY = Math.max(0.18, Math.abs(cosPitch));
          const sz = p.size;

          if (p.kind === "rain") {
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.55 * scale})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 1.9, p.y + 18);
            ctx.stroke();
          } else if (p.kind === "leaf") {
            // 3D-tumbling serrated autumn/canopy leaf with midrib stem
            const leafRgb =
              mode === "leaf_gale" || mode === "urban_debris"
                ? p.tone === 0
                  ? [238, 122, 44]
                  : p.tone === 1
                    ? [214, 62, 48]
                    : [232, 182, 52]
                : [cr, cg, cb];
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.yaw);
            ctx.scale(1, scale3dY);
            ctx.fillStyle = `rgba(${leafRgb[0]}, ${leafRgb[1]}, ${leafRgb[2]}, ${0.84 * scale})`;
            ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.42 * scale})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(0, -sz * 1.3);
            ctx.lineTo(sz * 0.55, -sz * 0.65);
            ctx.lineTo(sz * 0.95, -sz * 0.25);
            ctx.lineTo(sz * 0.48, sz * 0.2);
            ctx.lineTo(sz * 0.72, sz * 0.75);
            ctx.lineTo(0, sz * 1.15);
            ctx.lineTo(-sz * 0.72, sz * 0.75);
            ctx.lineTo(-sz * 0.48, sz * 0.2);
            ctx.lineTo(-sz * 0.95, -sz * 0.25);
            ctx.lineTo(-sz * 0.55, -sz * 0.65);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, -sz * 1.25);
            ctx.lineTo(0, sz * 1.45);
            ctx.stroke();
            ctx.restore();
          } else if (p.kind === "paper") {
            // Fluttering newspaper / flyer sheet with curled corner & printed lines
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.yaw);
            ctx.scale(1, scale3dY);
            const pw = sz * 1.25,
              ph = sz * 0.92;
            const curl = Math.sin(p.flutterPhase) * 3.2;
            ctx.fillStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.76 * scale})`;
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.65 * scale})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(-pw, -ph);
            ctx.lineTo(pw - 3, -ph + curl);
            ctx.lineTo(pw, ph);
            ctx.lineTo(-pw, ph - curl * 0.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Printed headline & text lines on the flying paper
            ctx.beginPath();
            ctx.moveTo(-pw * 0.65, -ph * 0.4);
            ctx.lineTo(pw * 0.55, -ph * 0.4);
            ctx.moveTo(-pw * 0.65, 0);
            ctx.lineTo(pw * 0.65, 0);
            ctx.moveTo(-pw * 0.65, ph * 0.4);
            ctx.lineTo(pw * 0.35, ph * 0.4);
            ctx.stroke();
            ctx.restore();
          } else if (p.kind === "tin") {
            // Corrugated roof shingle / metallic scrap shard with specular glint
            const glint =
              Math.abs(cosPitch) > 0.86 || lightningBolts.length > 0;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.yaw);
            ctx.scale(1, scale3dY);
            ctx.fillStyle = glint
              ? `rgba(${hr}, ${hg}, ${hb}, ${0.92 * scale})`
              : `rgba(${cr}, ${cg}, ${cb}, ${0.68 * scale})`;
            ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.75 * scale})`;
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(-sz, -sz * 0.55);
            ctx.lineTo(sz * 0.85, -sz * 0.75);
            ctx.lineTo(sz * 1.1, sz * 0.45);
            ctx.lineTo(-sz * 0.6, sz * 0.8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          } else if (p.kind === "twig") {
            // Spinning forked wooden branch / twig
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.yaw);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.78 * scale})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-sz * 1.35, 0);
            ctx.lineTo(sz * 1.35, 0);
            ctx.moveTo(sz * 0.15, 0);
            ctx.lineTo(sz * 0.85, -sz * 0.68);
            ctx.stroke();
            ctx.restore();
          } else if (p.kind === "bag") {
            // Billowing translucent wind-blown wrapper / plastic bag
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.yaw);
            ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${0.32 * scale})`;
            ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.55 * scale})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(0, 0, sz * 0.95, 0, Math.PI * 1.35);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          } else if (p.kind === "hail") {
            // Faceted ice hailstone / diamond shard
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.yaw);
            ctx.fillStyle = `rgba(${hr}, ${hg}, ${hb}, ${0.85 * scale})`;
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.72 * scale})`;
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            for (let s = 0; s < 6; s++) {
              const a = (s / 6) * Math.PI * 2;
              const r = sz * (s % 2 === 0 ? 0.85 : 0.65);
              if (s === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          } else {
            // Transformer / powerline arc spark
            drawBokehSprite(
              ctx,
              rt.spriteBank?.orbPrimary,
              p.x,
              p.y,
              sz * 1.35,
              highlight,
              0.88 * scale,
            );
          }
        }

        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          const progress = rp.rx / rp.maxRx;
          ctx.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, ${rp.alpha * (1 - progress)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rp.rx, rp.rx * 0.3, 0, 0, Math.PI * 2);
          ctx.stroke();
          rp.rx += 0.95;
          if (rp.rx >= rp.maxRx) ripples.splice(i, 1);
        }
      }
    } finally {
      rt.frameTick = savedTick;
    }
  }

  return { createLightningBolt, seedSingleLayer, drawSingleLayer };
}
