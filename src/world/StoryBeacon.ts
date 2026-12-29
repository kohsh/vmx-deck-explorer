import * as THREE from 'three';
import type { Vec3Tuple } from '../types.ts';

export interface StoryBeaconRig {
  group: THREE.Group;
  setTarget(pos: Vec3Tuple | null, colorHex?: number): void;
  update(dt: number, elapsed: number, playerPos: Vec3Tuple): void;
  dispose(): void;
}

const DEFAULT_BEACON_COLOR = 0x22d3ee;
const GOLD_ACCENT_COLOR = 0xfbbf24;
const BREADCRUMB_COUNT = 14;
const DIAMOND_HEIGHT_OFFSET = 3.2;
const GROUND_RING_Y = 0.08;
const BREADCRUMB_Y = 0.22;

function createChevronGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  // Sleek directional chevron pointing along +Y in 2D shape space;
  // after rotateX(-PI/2), +Y maps to -Z, so we build pointing along -Y
  // so after rotateX(-PI/2) the tip points cleanly along +Z.
  shape.moveTo(0, -0.34);
  shape.lineTo(0.28, 0.14);
  shape.lineTo(0.16, 0.24);
  shape.lineTo(0, -0.04);
  shape.lineTo(-0.16, 0.24);
  shape.lineTo(-0.28, 0.14);
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

export function createStoryBeacon(): StoryBeaconRig {
  const group = new THREE.Group();
  group.name = 'StoryWaypointBeacon';
  group.visible = false;

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  // ── 1. Floating Objective Diamond + Counter-Rotating Halo Rings ──────────
  const beaconAnchor = new THREE.Group();
  beaconAnchor.name = 'StoryBeaconAnchor';
  group.add(beaconAnchor);

  const diamondGroup = new THREE.Group();
  diamondGroup.position.set(0, DIAMOND_HEIGHT_OFFSET, 0);
  beaconAnchor.add(diamondGroup);

  const diamondGeom = new THREE.OctahedronGeometry(0.55, 0);
  disposableGeometries.push(diamondGeom);

  const diamondMat = new THREE.MeshStandardMaterial({
    color: DEFAULT_BEACON_COLOR,
    emissive: DEFAULT_BEACON_COLOR,
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.55,
    flatShading: true,
    transparent: true,
    opacity: 0.94,
  });
  disposableMaterials.push(diamondMat);

  const diamondMesh = new THREE.Mesh(diamondGeom, diamondMat);
  diamondMesh.scale.set(0.86, 1.18, 0.86);
  diamondGroup.add(diamondMesh);

  // Subtle golden wireframe shell around the faceted diamond
  const diamondWireGeom = new THREE.EdgesGeometry(diamondGeom);
  disposableGeometries.push(diamondWireGeom);

  const diamondWireMat = new THREE.LineBasicMaterial({
    color: GOLD_ACCENT_COLOR,
    transparent: true,
    opacity: 0.85,
  });
  disposableMaterials.push(diamondWireMat);

  const diamondWire = new THREE.LineSegments(diamondWireGeom, diamondWireMat);
  diamondWire.scale.set(0.9, 1.22, 0.9);
  diamondGroup.add(diamondWire);

  // Inner luminous core for crisp golden-cyan glow
  const coreGeom = new THREE.OctahedronGeometry(0.24, 0);
  disposableGeometries.push(coreGeom);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0.9,
  });
  disposableMaterials.push(coreMat);

  const coreMesh = new THREE.Mesh(coreGeom, coreMat);
  coreMesh.scale.set(0.85, 1.15, 0.85);
  diamondGroup.add(coreMesh);

  // Counter-rotating halo ring A (golden)
  const haloAGeom = new THREE.TorusGeometry(0.88, 0.026, 10, 48);
  disposableGeometries.push(haloAGeom);

  const haloAMat = new THREE.MeshBasicMaterial({
    color: GOLD_ACCENT_COLOR,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  disposableMaterials.push(haloAMat);

  const haloRingA = new THREE.Mesh(haloAGeom, haloAMat);
  haloRingA.rotation.x = Math.PI * 0.38;
  diamondGroup.add(haloRingA);

  // Counter-rotating halo ring B (cyan / target accent)
  const haloBGeom = new THREE.TorusGeometry(1.06, 0.02, 10, 48);
  disposableGeometries.push(haloBGeom);

  const haloBMat = new THREE.MeshBasicMaterial({
    color: DEFAULT_BEACON_COLOR,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  disposableMaterials.push(haloBMat);

  const haloRingB = new THREE.Mesh(haloBGeom, haloBMat);
  haloRingB.rotation.x = -Math.PI * 0.34;
  haloRingB.rotation.y = Math.PI * 0.25;
  diamondGroup.add(haloRingB);

  // Subtle vertical light tether linking floating diamond to floor target
  const beamGeom = new THREE.CylinderGeometry(0.028, 0.12, 2.75, 12, 1, true);
  disposableGeometries.push(beamGeom);

  const beamMat = new THREE.MeshBasicMaterial({
    color: DEFAULT_BEACON_COLOR,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposableMaterials.push(beamMat);

  const beamMesh = new THREE.Mesh(beamGeom, beamMat);
  beamMesh.position.set(0, 1.5, 0);
  beaconAnchor.add(beamMesh);

  // ── 2. Pulsing Ground Target Ring ────────────────────────────────────────
  const groundGroup = new THREE.Group();
  groundGroup.position.set(0, GROUND_RING_Y, 0);
  group.add(groundGroup);

  const baseRingGeom = new THREE.RingGeometry(0.92, 1.05, 48);
  baseRingGeom.rotateX(-Math.PI / 2);
  disposableGeometries.push(baseRingGeom);

  const baseRingMat = new THREE.MeshBasicMaterial({
    color: DEFAULT_BEACON_COLOR,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposableMaterials.push(baseRingMat);

  const baseRingMesh = new THREE.Mesh(baseRingGeom, baseRingMat);
  groundGroup.add(baseRingMesh);

  const pulseRingGeom = new THREE.RingGeometry(0.94, 1.08, 48);
  pulseRingGeom.rotateX(-Math.PI / 2);
  disposableGeometries.push(pulseRingGeom);

  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: GOLD_ACCENT_COLOR,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposableMaterials.push(pulseRingMat);

  const pulseRingMesh = new THREE.Mesh(pulseRingGeom, pulseRingMat);
  pulseRingMesh.position.y = 0.005;
  groundGroup.add(pulseRingMesh);

  // ── 3. Animated Floor Breadcrumb Guide Trail (14 directional chevrons) ───
  const trailGroup = new THREE.Group();
  trailGroup.name = 'StoryBreadcrumbTrail';
  group.add(trailGroup);

  const chevronGeom = createChevronGeometry();
  disposableGeometries.push(chevronGeom);

  const chevrons: THREE.Mesh[] = [];
  const chevronMats: THREE.MeshBasicMaterial[] = [];

  for (let i = 0; i < BREADCRUMB_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: DEFAULT_BEACON_COLOR,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposableMaterials.push(mat);

    const mesh = new THREE.Mesh(chevronGeom, mat);
    mesh.position.y = BREADCRUMB_Y;
    mesh.visible = false;
    trailGroup.add(mesh);

    chevrons.push(mesh);
    chevronMats.push(mat);
  }

  // ── Pre-allocated runtime state (zero allocations in update()) ───────────
  let hasTarget = false;
  let targetX = 0;
  let targetY = 0;
  let targetZ = 0;
  let smoothedTrailFade = 0;
  let spinAccum = 0;

  const activeColor = new THREE.Color(DEFAULT_BEACON_COLOR);
  const goldColor = new THREE.Color(GOLD_ACCENT_COLOR);
  const blendedColor = new THREE.Color();

  function applyColor(colorHex: number): void {
    activeColor.setHex(colorHex);
    blendedColor.copy(activeColor).lerp(goldColor, 0.28);

    diamondMat.color.copy(blendedColor);
    diamondMat.emissive.copy(activeColor);
    haloBMat.color.copy(activeColor);
    beamMat.color.copy(activeColor);
    baseRingMat.color.copy(activeColor);

    for (let i = 0; i < BREADCRUMB_COUNT; i++) {
      const t = i / (BREADCRUMB_COUNT - 1);
      chevronMats[i].color.copy(activeColor).lerp(goldColor, t * 0.45);
    }
  }

  applyColor(DEFAULT_BEACON_COLOR);

  function setTarget(pos: Vec3Tuple | null, colorHex?: number): void {
    if (!pos) {
      hasTarget = false;
      group.visible = false;
      smoothedTrailFade = 0;
      for (let i = 0; i < BREADCRUMB_COUNT; i++) {
        chevrons[i].visible = false;
      }
      return;
    }

    hasTarget = true;
    targetX = pos.x;
    targetY = pos.y;
    targetZ = pos.z;

    beaconAnchor.position.set(targetX, targetY, targetZ);
    groundGroup.position.set(targetX, GROUND_RING_Y, targetZ);

    applyColor(colorHex ?? DEFAULT_BEACON_COLOR);
    group.visible = true;
  }

  function update(dt: number, elapsed: number, playerPos: Vec3Tuple): void {
    if (!hasTarget) return;

    const clampedDt = dt > 0.1 ? 0.1 : dt < 0 ? 0 : dt;
    spinAccum += clampedDt;

    // 1. Bob & spin the floating objective diamond + counter-rotating halos
    const bob = Math.sin(elapsed * 2.4) * 0.24;
    diamondGroup.position.y = DIAMOND_HEIGHT_OFFSET + bob;

    diamondMesh.rotation.y = spinAccum * 1.15;
    diamondWire.rotation.y = spinAccum * 1.15;
    coreMesh.rotation.y = -spinAccum * 1.65;
    diamondMat.emissiveIntensity = 0.62 + 0.24 * Math.sin(elapsed * 3.1);

    haloRingA.rotation.z = spinAccum * 1.35;
    haloRingA.rotation.y = Math.sin(elapsed * 0.9) * 0.35;

    haloRingB.rotation.z = -spinAccum * 1.05;
    haloRingB.rotation.y = Math.PI * 0.25 + Math.cos(elapsed * 0.8) * 0.3;

    beamMesh.position.y = (DIAMOND_HEIGHT_OFFSET + bob) * 0.48;
    beamMat.opacity = 0.11 + 0.05 * Math.sin(elapsed * 2.6);

    // 2. Pulsing ground target ring
    const pulsePhase = (elapsed * 0.72) % 1;
    const pulseScale = 0.85 + pulsePhase * 1.35;
    pulseRingMesh.scale.set(pulseScale, 1, pulseScale);
    pulseRingMat.opacity = (1 - pulsePhase) * (1 - pulsePhase) * 0.62;

    const basePulse = 1 + Math.sin(elapsed * 2.8) * 0.05;
    baseRingMesh.scale.set(basePulse, 1, basePulse);
    baseRingMat.opacity = 0.52 + 0.18 * Math.sin(elapsed * 2.8);

    // 3. Animated floor breadcrumb trail from ~3.5 units ahead of player toward target
    const dx = targetX - playerPos.x;
    const dz = targetZ - playerPos.z;
    const dist = Math.hypot(dx, dz);

    // Smooth proximity fade: fades out smoothly within 8 units of the target
    let desiredFade = 0;
    if (dist > 4.5) {
      const normalized = (dist - 4.5) / 3.5; // 0 at 4.5m -> 1 at 8.0m
      desiredFade = normalized >= 1 ? 1 : normalized * normalized * (3 - 2 * normalized);
    }

    const fadeLerp = clampedDt * 6.5;
    smoothedTrailFade += (desiredFade - smoothedTrailFade) * (fadeLerp > 1 ? 1 : fadeLerp);

    if (smoothedTrailFade < 0.01 || dist < 4.2) {
      for (let i = 0; i < BREADCRUMB_COUNT; i++) {
        chevrons[i].visible = false;
      }
      return;
    }

    const invDist = 1 / dist;
    const dirX = dx * invDist;
    const dirZ = dz * invDist;

    // Perpendicular lateral vector for a subtle organic floor arc
    const perpX = -dirZ;
    const perpZ = dirX;

    const startOffset = 3.5;
    const endOffset = 1.9;
    const span = dist - startOffset - endOffset;
    if (span <= 0.4) {
      for (let i = 0; i < BREADCRUMB_COUNT; i++) {
        chevrons[i].visible = false;
      }
      return;
    }

    const p0x = playerPos.x + dirX * startOffset;
    const p0z = playerPos.z + dirZ * startOffset;
    const p2x = targetX - dirX * endOffset;
    const p2z = targetZ - dirZ * endOffset;

    const curveBow = Math.min(1.5, span * 0.075) * Math.sin(elapsed * 0.45) * 0.35 + Math.min(1.2, span * 0.055);
    const p1x = (p0x + p2x) * 0.5 + perpX * curveBow;
    const p1z = (p0z + p2z) * 0.5 + perpZ * curveBow;

    for (let i = 0; i < BREADCRUMB_COUNT; i++) {
      const t = i / (BREADCRUMB_COUNT - 1);
      const omt = 1 - t;

      // Quadratic Bezier position
      const bx = omt * omt * p0x + 2 * omt * t * p1x + t * t * p2x;
      const bz = omt * omt * p0z + 2 * omt * t * p1z + t * t * p2z;

      // Quadratic Bezier tangent
      const tx = 2 * omt * (p1x - p0x) + 2 * t * (p2x - p1x);
      const tz = 2 * omt * (p1z - p0z) + 2 * t * (p2z - p1z);

      // Travelling light pulse wave flowing player -> waypoint
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 5.2 - i * 0.58);
      // Soft feathering at start and end of the breadcrumb chain
      const edgeFade = Math.sin(Math.PI * (0.08 + t * 0.84));

      const chevron = chevrons[i];
      chevron.visible = true;
      chevron.position.set(bx, BREADCRUMB_Y + wave * 0.05, bz);
      chevron.rotation.y = Math.atan2(tx, tz);

      const s = 0.78 + wave * 0.34;
      chevron.scale.set(s, 1, s);

      chevronMats[i].opacity = smoothedTrailFade * edgeFade * (0.28 + wave * 0.62);
    }
  }

  function dispose(): void {
    for (let i = 0; i < disposableGeometries.length; i++) {
      disposableGeometries[i].dispose();
    }
    for (let i = 0; i < disposableMaterials.length; i++) {
      disposableMaterials[i].dispose();
    }
  }

  return {
    group,
    setTarget,
    update,
    dispose,
  };
}
