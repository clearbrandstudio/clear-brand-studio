/* Funnel scene module — "buyer psychology in motion".
   Six translucent glass layers form a funnel silhouette; thin emissive rims mark
   cold (slate) → warm (amber) → hot (ember) zones. Particles drift down the cone,
   converging and warming as attention narrows toward the throat.
   All geometry is BufferGeometry-family; no per-frame allocations. */

import * as THREE from 'three';

const TOP_Y = 2.35;
const BOT_Y = -2.35;
const TOP_R = 2.35;
const BOT_R = 0.42;
const LAYER_COUNT = 6;

// funnel profile: radius at normalized depth t (0 top → 1 bottom)
function radiusAt(t) {
  return BOT_R + (TOP_R - BOT_R) * Math.pow(1 - t, 1.55);
}

const ZONE_COLORS = [0x6c8cb8, 0xe3ac4f, 0xd97b4f]; // cold / warm / hot
const zoneOf = (i) => Math.floor(i / (LAYER_COUNT / 3));

function makeGlowTexture(hex) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  const col = new THREE.Color(hex);
  g.addColorStop(0, `rgba(${col.r * 255 | 0},${col.g * 255 | 0},${col.b * 255 | 0},0.85)`);
  g.addColorStop(0.45, `rgba(${col.r * 255 | 0},${col.g * 255 | 0},${col.b * 255 | 0},0.22)`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFunnel({ particleCount = 1200 } = {}) {
  const group = new THREE.Group();
  const disposables = [];

  /* ── glass layers + rims ─────────────────────── */
  const layers = [];
  const segH = ((TOP_Y - BOT_Y) / LAYER_COUNT) * 0.74; // gap between segments

  for (let i = 0; i < LAYER_COUNT; i++) {
    const tMid = (i + 0.5) / LAYER_COUNT;
    const rTop = radiusAt(Math.max(0, tMid - segH / (TOP_Y - BOT_Y) / 2));
    const rBot = radiusAt(Math.min(1, tMid + segH / (TOP_Y - BOT_Y) / 2));

    const geo = new THREE.CylinderGeometry(rTop, rBot, segH, 64, 1, true);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x1a1e26,
      metalness: 0.55,
      roughness: 0.28,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false, // translucent stack — avoid sorting artifacts
      emissive: new THREE.Color(ZONE_COLORS[zoneOf(i)]),
      emissiveIntensity: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = THREE.MathUtils.lerp(TOP_Y, BOT_Y, tMid);
    group.add(mesh);
    disposables.push(geo, mat);

    // rim torus at the segment's bottom edge — the "line work" of the funnel
    const rimGeo = new THREE.TorusGeometry(rBot + 0.015, 0.012, 8, 96);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x0a0b0d,
      emissive: new THREE.Color(ZONE_COLORS[zoneOf(i)]),
      emissiveIntensity: 0.55,
      metalness: 0.8,
      roughness: 0.35,
      transparent: true,
      opacity: 0.9,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = mesh.position.y - segH / 2;
    group.add(rim);
    disposables.push(rimGeo, rimMat);

    layers.push({ mesh, rim, baseY: mesh.position.y, zone: zoneOf(i), phase: i * 1.7 });
  }

  /* ── volumetric-feel glow sprites (no post-processing) ── */
  const warmTex = makeGlowTexture(0xe3ac4f);
  const coolTex = makeGlowTexture(0x6c8cb8);
  disposables.push(warmTex, coolTex);

  const warmGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warmTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5,
  }));
  warmGlow.scale.setScalar(6.5);
  warmGlow.position.y = BOT_Y - 0.4;

  const coolGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: coolTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3,
  }));
  coolGlow.scale.setScalar(7);
  coolGlow.position.y = TOP_Y + 0.6;

  group.add(warmGlow, coolGlow);
  disposables.push(warmGlow.material, coolGlow.material);

  /* ── attention particles ─────────────────────── */
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  // per-particle sim state (flat arrays, no object churn)
  const pAngle = new Float32Array(particleCount);
  const pRadF = new Float32Array(particleCount);   // radius as fraction of profile
  const pSpeed = new Float32Array(particleCount);
  const pY = new Float32Array(particleCount);

  const coldCol = new THREE.Color(0x8fb0d8);
  const warmCol = new THREE.Color(0xe3ac4f);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < particleCount; i++) {
    pAngle[i] = Math.random() * Math.PI * 2;
    pRadF[i] = 0.55 + Math.random() * 0.75;
    pSpeed[i] = 0.16 + Math.random() * 0.34;
    pY[i] = THREE.MathUtils.lerp(TOP_Y, BOT_Y, Math.random());
  }

  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  partGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const partMat = new THREE.PointsMaterial({
    size: 0.035,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(partGeo, partMat);
  group.add(points);
  disposables.push(partGeo, partMat);

  /* ── animation state (targets set from scroll machine) ── */
  const anim = {
    separation: 0.18,   // current
    tSeparation: 0.18,  // target
    dim: 0, tDim: 0,
    glow: 0.5, tGlow: 0.5,
    highlight: -1,      // stage index or -1
    pulseAmt: 0,        // decays after CTA interaction
  };

  function update(elapsed, dt) {
    // damped approach to targets (frame-rate independent)
    const k = 1 - Math.exp(-dt * 2.4);
    anim.separation += (anim.tSeparation - anim.separation) * k;
    anim.dim += (anim.tDim - anim.dim) * k;
    anim.glow += (anim.tGlow - anim.glow) * k;
    anim.pulseAmt *= Math.exp(-dt * 2.2);

    const sep = anim.separation;
    const dimK = 1 - anim.dim * 0.65;

    for (let i = 0; i < LAYER_COUNT; i++) {
      const L = layers[i];
      // separation spreads layers apart from the center of the stack
      const spread = ((i - (LAYER_COUNT - 1) / 2) / LAYER_COUNT) * sep * 2.6;
      // slow breathing — deliberate, expensive-feeling
      const breathe = Math.sin(elapsed * 0.45 + L.phase) * 0.035;

      L.mesh.position.y = L.baseY + spread + breathe;
      L.rim.position.y = L.mesh.position.y - segH / 2;

      const radial = 1 + sep * 0.07;
      L.mesh.scale.set(radial, 1, radial);
      L.rim.scale.setScalar(radial);

      // stage highlight: focused zone lifts emissive + scales slightly
      const isHot = anim.highlight === L.zone;
      const targetEmis = (isHot ? 2.4 : 0.55) * dimK + anim.pulseAmt * 1.6;
      L.rim.material.emissiveIntensity += (targetEmis - L.rim.material.emissiveIntensity) * k;
      L.mesh.material.opacity += ((isHot ? 0.3 : 0.16) * dimK - L.mesh.material.opacity) * k;

      const targetScale = radial * (isHot ? 1.05 : 1);
      L.mesh.scale.x += (targetScale - L.mesh.scale.x) * k;
      L.mesh.scale.z = L.mesh.scale.x;
      L.rim.scale.setScalar(L.mesh.scale.x);
    }

    // glow sprites respond to state + pulse
    warmGlow.material.opacity = (0.28 + anim.glow * 0.5 + anim.pulseAmt * 0.4) * dimK;
    coolGlow.material.opacity = (0.16 + anim.glow * 0.3) * dimK;
    const gs = 6.5 + Math.sin(elapsed * 0.6) * 0.25 + anim.pulseAmt * 1.4;
    warmGlow.scale.setScalar(gs);

    // particles: fall down the cone, converge toward throat, cool → warm
    for (let i = 0; i < particleCount; i++) {
      pY[i] -= pSpeed[i] * dt;
      if (pY[i] < BOT_Y - 0.3) {
        pY[i] = TOP_Y + Math.random() * 0.6;
        pAngle[i] = Math.random() * Math.PI * 2;
        pRadF[i] = 0.55 + Math.random() * 0.75;
      }
      const t = THREE.MathUtils.clamp((TOP_Y - pY[i]) / (TOP_Y - BOT_Y), 0, 1);
      // swirl: angle drifts faster near the throat (conservation-of-coolness)
      pAngle[i] += dt * (0.12 + t * 0.5);
      const r = radiusAt(t) * pRadF[i] * (1 - sep * 0.15);
      positions[i * 3] = Math.cos(pAngle[i]) * r;
      positions[i * 3 + 1] = pY[i];
      positions[i * 3 + 2] = Math.sin(pAngle[i]) * r;

      tmpCol.copy(coldCol).lerp(warmCol, t * t); // warm up as they converge
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    partGeo.attributes.position.needsUpdate = true;
    partGeo.attributes.color.needsUpdate = true;
    partMat.opacity = 0.85 * dimK;
  }

  function pulse() { anim.pulseAmt = Math.min(anim.pulseAmt + 0.9, 1.4); }

  function setTargets({ separation, dim, glow }) {
    if (separation !== undefined) anim.tSeparation = separation;
    if (dim !== undefined) anim.tDim = dim;
    if (glow !== undefined) anim.tGlow = glow;
  }

  function highlightStage(idx) { anim.highlight = idx === undefined ? -1 : idx; }

  function dispose() {
    for (const d of disposables) d.dispose();
  }

  return { group, update, pulse, setTargets, highlightStage, dispose };
}