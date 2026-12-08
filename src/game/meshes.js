import * as THREE from 'three';
import { DIRS, PARTS, CHEMICALS } from './constants.js';

export const TILE_SIZE = 1.6;

export function gridToWorld(gx, gz, cols, rows, y = 0) {
  const offsetX = ((cols - 1) * TILE_SIZE) / 2;
  const offsetZ = ((rows - 1) * TILE_SIZE) / 2;
  return new THREE.Vector3(gx * TILE_SIZE - offsetX, y, gz * TILE_SIZE - offsetZ);
}

export function createTileMesh(color = 0x1a2234, height = 0.18, emissive = 0x000000) {
  const geo = new THREE.BoxGeometry(TILE_SIZE * 0.94, height, TILE_SIZE * 0.94);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    metalness: 0.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

export function createWallMesh(variant = 'solid') {
  const group = new THREE.Group();
  const isLocked = variant === 'locked';
  const isGate = variant === 'gate';
  const color = isLocked ? 0x991b1b : isGate ? 0x78350f : 0x263147;
  const emissive = isLocked ? 0xef4444 : isGate ? 0xd97706 : 0x0b1120;

  const block = new THREE.Mesh(
    new THREE.BoxGeometry(TILE_SIZE * 0.92, 1.35, TILE_SIZE * 0.92),
    new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: isLocked || isGate ? 0.45 : 0.15,
      roughness: 0.4,
      metalness: 0.45,
    })
  );
  block.position.y = 0.68;
  block.castShadow = true;
  block.receiveShadow = true;
  group.add(block);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.12, TILE_SIZE * 0.96),
    new THREE.MeshStandardMaterial({
      color: isLocked ? 0xfca5a5 : isGate ? 0xfbbf24 : 0x475569,
      metalness: 0.6,
      roughness: 0.25,
    })
  );
  trim.position.y = 1.38;
  group.add(trim);
  return group;
}

export function createScientistMesh() {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.32, 0.72, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
  );
  body.position.y = 0.46;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.5 })
  );
  head.position.y = 0.98;
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.12, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  visor.position.set(0, 1.0, 0.17);
  group.add(visor);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.38, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xff4500, roughness: 0.4 })
  );
  pack.position.set(0, 0.55, -0.22);
  group.add(pack);

  return group;
}

export function createLootMesh(kind, id) {
  const group = new THREE.Group();
  const isChem = kind === 'chem';
  const color = isChem ? CHEMICALS[id].color : PARTS[id].color;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.04, 8, 24),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  group.add(ring);

  const bob = new THREE.Group();
  bob.position.y = 0.58;

  if (isChem) {
    // Inner glowing liquid
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.19, 0.26, 14),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.85,
        roughness: 0.15,
      })
    );
    liquid.position.y = -0.05;

    // Transparent glass vial shell
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.22, 0.42, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.36,
        roughness: 0.08,
        metalness: 0.1,
      })
    );
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 })
    );
    cap.position.y = 0.25;
    bob.add(liquid, glass, cap);
  } else {
    const mini = createPartGeometryGroup(id, 0, null);
    mini.scale.setScalar(0.42);
    mini.position.y = -0.18;
    bob.add(mini);
  }

  group.add(bob);
  group.userData.bob = bob;
  return group;
}

export function createGearGeometry(teeth = 12, innerR = 0.22, outerR = 0.46, depth = 0.14) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.42;
    const a3 = a0 + step * 0.65;
    const rBase = outerR * 0.82;
    const p0x = Math.cos(a0) * rBase;
    const p0y = Math.sin(a0) * rBase;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);
    shape.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * rBase, Math.sin(a3) * rBase);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  geo.center();
  return geo;
}

export function createPartGeometryGroup(partId, dirIndex = 0, infusion = null) {
  const group = new THREE.Group();
  const part = PARTS[partId];
  const accentColor = infusion ? infusion.color : part.color;

  // Heavy machined baseplate
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(TILE_SIZE * 0.84, 0.12, TILE_SIZE * 0.84),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: infusion ? infusion.color : 0x000000,
      emissiveIntensity: infusion ? 0.25 : 0,
      roughness: 0.4,
      metalness: 0.65,
    })
  );
  base.position.y = 0.06;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Direction indicator arrow on front (+Z local)
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.24, 4),
    new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.7 })
  );
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.15, 0.56);
  group.add(arrow);

  if (partId === 'spring') {
    // True 3D helical steel coil using CatmullRomCurve3 + TubeGeometry
    const coilPts = [];
    const turns = 4.5;
    const segs = 48;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const angle = t * Math.PI * 2 * turns;
      const radius = 0.3;
      coilPts.push(new THREE.Vector3(Math.cos(angle) * radius, 0.14 + t * 0.52, Math.sin(angle) * radius));
    }
    const coilCurve = new THREE.CatmullRomCurve3(coilPts);
    const coilMesh = new THREE.Mesh(
      new THREE.TubeGeometry(coilCurve, 64, 0.045, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 })
    );
    coilMesh.castShadow = true;
    group.add(coilMesh);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.35,
        metalness: 0.5,
        roughness: 0.3,
      })
    );
    cap.position.y = 0.7;
    cap.castShadow = true;
    group.add(cap);

    group.userData.springCoil = coilMesh;
    group.userData.springCap = cap;
  } else if (partId === 'fan') {
    // Cylindrical motor shroud + rear motor + 5 tilted airfoil blades + animated wind streaks
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.45, 0.44, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x334155, side: THREE.DoubleSide, metalness: 0.75, roughness: 0.25 })
    );
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.56, -0.15);
    shroud.castShadow = true;

    const motor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.36, 14),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 })
    );
    motor.rotation.x = Math.PI / 2;
    motor.position.set(0, 0.56, -0.22);
    group.add(shroud, motor);

    const rotor = new THREE.Group();
    rotor.position.set(0, 0.56, -0.05);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = a;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.34, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x10b981, emissiveIntensity: 0.4, metalness: 0.4 })
      );
      blade.position.y = 0.2;
      blade.rotation.y = 0.4; // Pitched blade angle!
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    group.add(rotor);
    group.userData.rotor = rotor;

    // Animated airflow wind ribbons
    const windStreaks = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const streak = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.04, 0.45),
        new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.55 })
      );
      streak.position.set((i - 1) * 0.22, 0.52 + (i % 2) * 0.12, 0.45 + i * 0.25);
      windStreaks.add(streak);
    }
    group.add(windStreaks);
    group.userData.windStreaks = windStreaks;
  } else if (partId === 'conveyor') {
    // Side rails + rollers + animated moving slats
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.3 });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 1.32), railMat);
    railL.position.set(-0.48, 0.2, 0);
    const railR = railL.clone();
    railR.position.x = 0.48;
    group.add(railL, railR);

    const rollers = [];
    for (const rz of [-0.56, 0, 0.56]) {
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.88, 14),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 })
      );
      roller.rotation.z = Math.PI / 2;
      roller.position.set(0, 0.2, rz);
      group.add(roller);
      rollers.push(roller);
    }
    group.userData.rollers = rollers;

    const treads = [];
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.05, 0.16),
        new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.45 })
      );
      slat.position.set(0, 0.3, -0.45 + i * 0.3);
      group.add(slat);
      treads.push(slat);
    }
    group.userData.treads = treads;
  } else if (partId === 'ramp') {
    // Sloped steel ramp deck + side rails + support struts
    const slopeGroup = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.1, 1.48),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.3 })
    );
    deck.rotation.x = -0.36; // Slopes UP along +Z
    deck.position.set(0, 0.36, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    slopeGroup.add(deck);

    const railMat = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.3 });
    for (const sx of [-0.54, 0.54]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.48), railMat);
      rail.rotation.x = -0.36;
      rail.position.set(sx, 0.44, 0);
      slopeGroup.add(rail);
    }

    const strut = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.48, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })
    );
    strut.position.set(0, 0.32, 0.48);
    slopeGroup.add(strut);
    group.add(slopeGroup);
  } else if (partId === 'magnet') {
    // Curved U-shaped electromagnet with copper windings & pulsing field rings
    const yoke = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.095, 12, 24, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.55, roughness: 0.3 })
    );
    yoke.position.set(0, 0.62, -0.15);
    yoke.rotation.x = Math.PI / 2;
    yoke.rotation.z = Math.PI;
    group.add(yoke);

    const coilMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    for (const sx of [-0.32, 0.32]) {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.24, 14), coilMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(sx, 0.62, 0.05);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.14), shoeMat);
      shoe.position.set(sx, 0.62, 0.24);
      group.add(coil, shoe);
    }

    const magRings = [];
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.26 + i * 0.14, 0.025, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.65 })
      );
      r.position.set(0, 0.62, 0.45 + i * 0.28);
      group.add(r);
      magRings.push(r);
    }
    group.userData.magRings = magRings;
  } else if (partId === 'gear') {
    // Precision interlocking toothed gear + central axle
    const gearGeo = createGearGeometry(12, 0.16, 0.54, 0.16);
    const wheel = new THREE.Mesh(
      gearGeo,
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.78, roughness: 0.24 })
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.position.y = 0.26;
    wheel.castShadow = true;

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.36, 14),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85 })
    );
    axle.position.y = 0.26;
    group.add(wheel, axle);
    group.userData.gearWheel = wheel;
  } else if (partId === 'switch') {
    // Industrial relay box + pivoting lever arm + LED indicator
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.24, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x3b0764, metalness: 0.5, roughness: 0.35 })
    );
    box.position.y = 0.22;
    group.add(box);

    const lever = new THREE.Group();
    lever.position.set(0, 0.34, 0);
    lever.rotation.x = -0.45;
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85 })
    );
    arm.position.y = 0.26;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5 })
    );
    knob.position.y = 0.54;
    lever.add(arm, knob);
    group.add(lever);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.8 })
    );
    led.position.set(0.22, 0.36, 0.22);
    group.add(led);

    group.userData.lever = lever;
    group.userData.knob = knob;
    group.userData.led = led;
  }

  // Chemical glass vial attached on side if infused
  if (infusion) {
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.04, 8, 28),
      new THREE.MeshStandardMaterial({ color: infusion.color, emissive: infusion.color, emissiveIntensity: 0.9 })
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.14;
    group.add(aura);

    const sideVial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.09, 0.28, 10),
      new THREE.MeshStandardMaterial({ color: infusion.color, emissive: infusion.color, emissiveIntensity: 0.75 })
    );
    sideVial.position.set(-0.48, 0.28, -0.42);
    group.add(sideVial);
  }

  group.rotation.y = DIRS[dirIndex].yaw;
  return group;
}

export function createWireMesh(fromPos, toPos, active = false) {
  const mid = fromPos.clone().lerp(toPos, 0.5);
  mid.y += 1.1;
  const curve = new THREE.CatmullRomCurve3([
    fromPos.clone().add(new THREE.Vector3(0, 0.35, 0)),
    mid,
    toPos.clone().add(new THREE.Vector3(0, 0.35, 0)),
  ]);
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, 0.04, 8, false),
    new THREE.MeshStandardMaterial({
      color: active ? 0x4ade80 : 0xfacc15,
      emissive: active ? 0x22c55e : 0xca8a04,
      emissiveIntensity: active ? 1.0 : 0.6,
    })
  );
  return mesh;
}

export function createPowerCoreMesh(radius = 0.32) {
  const group = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 20, 20),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      metalness: 0.65,
      roughness: 0.18,
    })
  );
  sphere.castShadow = true;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.25, 0.035, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.85 })
  );
  group.add(sphere, ring);
  group.userData.spin = ring;
  return group;
}

export function createBasketGoalMesh() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.14, 2.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })
  );
  pole.position.y = -1.25;

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.65, 0.07, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.75 })
  );
  rim.rotation.x = Math.PI / 2;

  const net = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.42, 0.65, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.35,
      wireframe: true,
    })
  );
  net.position.y = -0.32;
  group.add(pole, rim, net);
  return group;
}

export function createZombieMesh(type = 'shambler') {
  const group = new THREE.Group();
  const isBrute = type === 'brute';
  const isRunner = type === 'runner';
  const scale = isBrute ? 1.25 : isRunner ? 0.88 : 1.0;

  const bodyColor = isBrute ? 0x9333ea : isRunner ? 0xf97316 : 0x22c55e;
  const headColor = isBrute ? 0xc084fc : isRunner ? 0xfdba74 : 0x86efac;

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.46 * scale, 0.62 * scale, 0.34 * scale),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.6 })
  );
  torso.position.y = 0.05 * scale;
  torso.castShadow = true;

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.36 * scale, 0.36 * scale, 0.36 * scale),
    new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.5 })
  );
  head.position.y = 0.55 * scale;
  head.castShadow = true;

  const eyes = new THREE.Mesh(
    new THREE.BoxGeometry(0.28 * scale, 0.08 * scale, 0.06 * scale),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.0 })
  );
  eyes.position.set(0, 0.58 * scale, 0.18 * scale);
  group.add(torso, head, eyes);

  if (isBrute) {
    const armor = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.24, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.25 })
    );
    armor.position.y = 0.25;
    group.add(armor);
  }

  return group;
}

export function animateMachineMesh(mesh, dt, time) {
  if (mesh.userData.rotor) {
    const speedMult = mesh.userData.speedMult ?? 1;
    mesh.userData.rotor.rotation.z += dt * 11 * speedMult;
  }
  if (mesh.userData.windStreaks) {
    mesh.userData.windStreaks.children.forEach((s, i) => {
      s.position.z = ((time * 3 + i * 0.4) % 1.4) + 0.2;
    });
  }
  if (mesh.userData.treads) {
    mesh.userData.treads.forEach((slat, i) => {
      slat.position.z = (((time * 1.4 + i * 0.32) % 1.28) - 0.64);
    });
  }
  if (mesh.userData.rollers) {
    mesh.userData.rollers.forEach((r) => {
      r.rotation.x += dt * 6;
    });
  }
  if (mesh.userData.gearWheel) {
    const dir = mesh.userData.gearDir ?? 1;
    mesh.userData.gearWheel.rotation.z += dt * 2.5 * dir;
  }
  if (mesh.userData.magRings) {
    mesh.userData.magRings.forEach((r, i) => {
      const pulse = ((time * 1.8 + i * 0.5) % 1);
      r.position.z = 0.35 + pulse * 0.9;
      r.material.opacity = 1 - pulse;
    });
  }
  if (mesh.userData.springCoil && mesh.userData.springTimer > 0) {
    mesh.userData.springTimer = Math.max(0, mesh.userData.springTimer - dt);
    const stretch = 1 + Math.sin(mesh.userData.springTimer * 24) * 0.45 * (mesh.userData.springTimer / 0.4);
    mesh.userData.springCoil.scale.y = stretch;
    mesh.userData.springCap.position.y = 0.16 + 0.54 * stretch;
  }
  if (mesh.userData.bob) {
    mesh.userData.bob.position.y = 0.58 + Math.sin(time * 3 + mesh.position.x) * 0.08;
    mesh.userData.bob.rotation.y += dt * 1.8;
  }
  if (mesh.userData.spin) {
    mesh.userData.spin.rotation.x += dt * 2.5;
    mesh.userData.spin.rotation.y += dt * 3.1;
  }
}

export class ParticleFX {
  constructor(parent) {
    this.parent = parent;
    this.particles = [];
  }

  burst(pos, color = 0xff5722, count = 16, spread = 3.2) {
    const geo = new THREE.SphereGeometry(0.09, 6, 6);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * spread,
        Math.random() * spread * 0.9 + 0.9,
        (Math.random() - 0.5) * spread
      );
      this.parent.add(m);
      this.particles.push({ mesh: m, vel, life: 0.65 + Math.random() * 0.25 });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 7.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = Math.max(0, p.life * 1.4);
      if (p.life <= 0) {
        this.parent.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }
}
