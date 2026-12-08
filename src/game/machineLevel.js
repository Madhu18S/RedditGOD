import * as THREE from 'three';
import {
  DIRS,
  PARTS,
  CHEMICALS,
  CHALLENGES,
  resolveMixture,
} from './constants.js';
import { PhysicsWorld, eulerToRapierQuat } from './physics.js';
import {
  TILE_SIZE,
  createTileMesh,
  createPartGeometryGroup,
  createWireMesh,
  createPowerCoreMesh,
  createBasketGoalMesh,
  animateMachineMesh,
} from './meshes.js';
import { createBlackBoxRecord } from './blackbox.js';
import { sfx } from './audio.js';

export class MachineLevel {
  constructor(app) {
    this.app = app;
    this.cols = 8;
    this.rows = 6;
    this.group = new THREE.Group();
    this.challengeIdx = 0;
    this.placed = []; // { uid, x, y, z, partId, dir, param, infusionId, mesh, triggered }
    this.wires = []; // { fromUid, toUid, mesh }
    this.selectedTool = { mode: 'part', id: 'conveyor' }; // 'part' | 'chem' | 'wire' | 'erase' | 'select'
    this.selectedPartUid = null;
    this.wireStartUid = null;
    this.rotateDir = 1; // East
    this.placeHeight = 0;
    this.cursorGrid = { gx: 0, gz: 3 };
    this.cursorMesh = null;

    this.physics = null;
    this.running = false;
    this.replaying = false;
    this.replayFrames = [];
    this.replayIdx = 0;
    this.ballBody = null;
    this.ballMesh = null;
    this.animated = [];
    this.simTime = 0;
    this.trajectory = [];
    this.activatedSwitches = new Set();
    this.vaultOpen = false;
    this.won = false;
    this.uidCounter = 1;
  }

  getChallenge() {
    return CHALLENGES[this.challengeIdx] || CHALLENGES[0];
  }

  init(challengeIndex = this.challengeIdx, keepPlaced = false) {
    this.stopSimulation();
    this.challengeIdx = challengeIndex;
    if (!keepPlaced) {
      this.placed = [];
      this.wires = [];
      this.selectedPartUid = null;
      this.wireStartUid = null;
    }
    this.won = false;
    this.buildArenaVisuals();
  }

  buildArenaVisuals() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.animated = [];
    this.challengeVisuals = {};

    // Arena Grid Floor (8x6 tiles -> X in [-5.6, +5.6], Z in [-4.0, +4.0])
    for (let gz = 0; gz < this.rows; gz++) {
      for (let gx = 0; gx < this.cols; gx++) {
        const wx = (gx - (this.cols - 1) / 2) * TILE_SIZE;
        const wz = (gz - (this.rows - 1) / 2) * TILE_SIZE;
        const tile = createTileMesh((gx + gz) % 2 === 0 ? 0x1e293b : 0x161f30, 0.16);
        tile.position.set(wx, -0.08, wz);
        tile.userData.arenaTile = { x: wx, z: wz };
        this.group.add(tile);
      }
    }

    // Perimeter Arena Lip (keeps ball in play visually)
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
    const halfW = (this.cols * TILE_SIZE) / 2;
    const halfD = (this.rows * TILE_SIZE) / 2;
    const borders = [
      { x: 0, z: -halfD - 0.15, w: halfW * 2 + 0.6, d: 0.3 },
      { x: 0, z: halfD + 0.15, w: halfW * 2 + 0.6, d: 0.3 },
      { x: -halfW - 0.15, z: 0, w: 0.3, d: halfD * 2 },
      { x: halfW + 0.15, z: 0, w: 0.3, d: halfD * 2 },
    ];
    for (const b of borders) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.7, b.d), rimMat);
      m.position.set(b.x, 0.25, b.z);
      this.group.add(m);
    }

    const ch = this.getChallenge();

    // Start Drop Tube
    const emitter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.5, 18),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7 })
    );
    emitter.position.set(ch.start.x, ch.start.y + 0.45, ch.start.z);
    this.group.add(emitter);

    // Challenge-specific props
    if (ch.goalType === 'basket') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(ch.barrier.w, ch.barrier.h, ch.barrier.d),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x450a0a, metalness: 0.45 })
      );
      bar.position.set(ch.barrier.x, ch.barrier.y, ch.barrier.z);
      bar.castShadow = true;
      this.group.add(bar);

      const basket = createBasketGoalMesh();
      basket.position.set(ch.goalPos.x, ch.goalPos.y, ch.goalPos.z);
      this.group.add(basket);
    } else if (ch.goalType === 'switches') {
      this.challengeVisuals.switches = ch.switches.map((sw) => {
        const g = createPartGeometryGroup('switch', 1, null);
        g.position.set(sw.x, 0, sw.z);
        this.group.add(g);
        return g;
      });
    } else if (ch.goalType === 'vault') {
      const vSw = createPartGeometryGroup('switch', 1, null);
      vSw.position.set(ch.vaultSwitch.x, 0, ch.vaultSwitch.z);
      this.group.add(vSw);
      this.challengeVisuals.vaultSwitch = vSw;

      const vDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 3.0, 3.6),
        new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.75, roughness: 0.25 })
      );
      vDoor.position.set(ch.vaultDoor.x, ch.vaultDoor.y, ch.vaultDoor.z);
      vDoor.castShadow = true;
      this.group.add(vDoor);
      this.challengeVisuals.vaultDoor = vDoor;

      const goalPad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.75, 0.18, 22),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.85 })
      );
      goalPad.position.set(ch.goalPos.x, 0.1, ch.goalPos.z);
      this.group.add(goalPad);
    }

    // Power Core Ball Preview
    this.ballMesh = createPowerCoreMesh(0.32);
    this.ballMesh.position.set(ch.start.x, ch.start.y, ch.start.z);
    this.group.add(this.ballMesh);
    this.animated.push(this.ballMesh);

    // 3D WASD Build Cursor
    const cursorGroup = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.76, 4),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    frame.rotation.x = -Math.PI / 2;
    frame.rotation.z = Math.PI / 4;
    const cArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.28, 4),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    cArrow.rotation.x = Math.PI / 2;
    cArrow.position.set(0, 0.08, 0.72);
    cursorGroup.add(frame, cArrow);
    this.cursorMesh = cursorGroup;
    this.group.add(cursorGroup);
    this.updateCursorMesh();

    // Render placed parts + support pillars + wires
    this.rebuildPlacedMeshes();
  }

  getCursorWorld() {
    const wx = (this.cursorGrid.gx - (this.cols - 1) / 2) * TILE_SIZE;
    const wz = (this.cursorGrid.gz - (this.rows - 1) / 2) * TILE_SIZE;
    return { x: wx, z: wz };
  }

  updateCursorMesh() {
    if (!this.cursorMesh) return;
    const { x, z } = this.getCursorWorld();
    this.cursorMesh.position.set(x, this.placeHeight + 0.06, z);
    this.cursorMesh.rotation.y = DIRS[this.rotateDir].yaw;
  }

  moveCursor(dx, dz) {
    if (this.running) return;
    this.cursorGrid.gx = Math.max(0, Math.min(this.cols - 1, this.cursorGrid.gx + dx));
    this.cursorGrid.gz = Math.max(0, Math.min(this.rows - 1, this.cursorGrid.gz + dz));
    const { x, z } = this.getCursorWorld();
    const hit = this.placed.find((p) => Math.hypot(p.x - x, p.z - z) < 0.7);
    this.selectedPartUid = hit ? hit.uid : null;
    this.updateCursorMesh();
    this.rebuildPlacedMeshes();
    sfx.step();
    this.app.renderHUD();
  }

  placeOrRotateAtCursor() {
    if (this.running) return;
    const { x, z } = this.getCursorWorld();
    const hit = this.placed.find(
      (p) => Math.hypot(p.x - x, p.z - z) < 0.7 && Math.abs(p.y - this.placeHeight) < 0.4
    );
    if (hit) {
      hit.dir = (hit.dir + 1) % 4;
      this.rotateDir = hit.dir;
      this.selectedPartUid = hit.uid;
      this.updateCursorMesh();
      this.rebuildPlacedMeshes();
      sfx.place();
      this.app.renderHUD();
      return;
    }
    this.onArenaClick(x, z, null, false);
  }

  removeAtCursor() {
    if (this.running) return;
    const { x, z } = this.getCursorWorld();
    const hit = this.placed.find((p) => Math.hypot(p.x - x, p.z - z) < 0.7);
    if (hit) {
      this.removePartByUid(hit.uid);
    } else {
      this.app.toast('No component at cursor tile to remove.');
    }
  }

  clearAllPlaced() {
    this.stopSimulation();
    for (const p of [...this.placed]) {
      this.app.inventory.parts[p.partId] = (this.app.inventory.parts[p.partId] || 0) + 1;
      if (p.infusionId) this.app.refundChemOrMix(p.infusionId);
    }
    this.placed = [];
    this.wires = [];
    this.selectedPartUid = null;
    this.rebuildPlacedMeshes();
    sfx.place();
    this.app.toast('🧹 Cleared arena & refunded all parts!');
    this.app.renderHUD();
  }

  togglePlayReset() {
    if (this.running) {
      this.stopSimulation();
      this.app.toast('↺ Core reset to Start');
      this.app.renderHUD();
    } else {
      this.runSimulation();
    }
  }

  rebuildPlacedMeshes() {
    // Clean old part/wire meshes
    for (const p of this.placed) {
      if (p.mesh) {
        this.group.remove(p.mesh);
        this.animated = this.animated.filter((a) => a !== p.mesh);
      }
      if (p.pillarMesh) this.group.remove(p.pillarMesh);
      if (p.selectRing) this.group.remove(p.selectRing);
    }
    for (const w of this.wires) {
      if (w.mesh) this.group.remove(w.mesh);
    }

    for (const p of this.placed) {
      const inf = p.infusionId ? this.getInfusionVisual(p.infusionId) : null;
      const mesh = createPartGeometryGroup(p.partId, p.dir, inf);
      mesh.position.set(p.x, p.y, p.z);
      mesh.userData.partUid = p.uid;
      if (p.partId === 'fan') mesh.userData.speedMult = p.param.speed || 1;
      if (p.partId === 'gear') mesh.userData.gearDir = p.param.ratio >= 0 ? 1 : -1;

      this.group.add(mesh);
      p.mesh = mesh;
      this.animated.push(mesh);

      if (p.y > 0.05) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.24, p.y, 10),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65 })
        );
        pillar.position.set(p.x, p.y / 2, p.z);
        this.group.add(pillar);
        p.pillarMesh = pillar;
      }

      if (p.uid === this.selectedPartUid || p.uid === this.wireStartUid) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.68, 0.8, 28),
          new THREE.MeshBasicMaterial({
            color: p.uid === this.wireStartUid ? 0xfacc15 : 0x38bdf8,
            side: THREE.DoubleSide,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p.x, p.y + 0.04, p.z);
        this.group.add(ring);
        p.selectRing = ring;
      }
    }

    for (const w of this.wires) {
      const from = this.placed.find((p) => p.uid === w.fromUid);
      const to = this.placed.find((p) => p.uid === w.toUid);
      if (from && to) {
        const wm = createWireMesh(
          new THREE.Vector3(from.x, from.y, from.z),
          new THREE.Vector3(to.x, to.y, to.z),
          false
        );
        this.group.add(wm);
        w.mesh = wm;
      }
    }
  }

  getInfusionVisual(infusionId) {
    if (CHEMICALS[infusionId]) return CHEMICALS[infusionId];
    if (infusionId.includes('+')) {
      const [a, b] = infusionId.split('+');
      if (CHEMICALS[a] && CHEMICALS[b]) return resolveMixture(a, b);
    }
    return null;
  }

  onArenaClick(wx, wz, hitPartUid, isRightClick = false) {
    if (this.running || this.replaying) return;

    // Right-click removes clicked part
    if (isRightClick && hitPartUid) {
      this.removePartByUid(hitPartUid);
      return;
    }

    if (this.selectedTool.mode === 'erase') {
      if (hitPartUid) this.removePartByUid(hitPartUid);
      return;
    }

    // Electrical Wiring Mode
    if (this.selectedTool.mode === 'wire') {
      if (!hitPartUid) {
        this.wireStartUid = null;
        this.rebuildPlacedMeshes();
        return;
      }
      const clicked = this.placed.find((p) => p.uid === hitPartUid);
      if (!this.wireStartUid) {
        if (clicked.partId !== 'switch') {
          this.app.toast('Start wiring from a Relay Switch first!');
          return;
        }
        this.wireStartUid = clicked.uid;
        this.rebuildPlacedMeshes();
        this.app.toast('Now click any target mechanism to connect the wire!');
      } else {
        if (clicked.uid === this.wireStartUid) {
          this.wireStartUid = null;
        } else {
          const exists = this.wires.some(
            (w) => w.fromUid === this.wireStartUid && w.toUid === clicked.uid
          );
          if (!exists) {
            this.wires.push({ fromUid: this.wireStartUid, toUid: clicked.uid, mesh: null });
            sfx.zap();
            this.app.toast('🔌 Wired Switch → Mechanism!');
          }
          this.wireStartUid = null;
        }
        this.rebuildPlacedMeshes();
        this.app.renderHUD();
      }
      return;
    }

    // Chemical Attachment Mode
    if (this.selectedTool.mode === 'chem') {
      if (!hitPartUid) {
        this.app.toast('Click a placed 3D component to attach the chemical!');
        return;
      }
      const target = this.placed.find((p) => p.uid === hitPartUid);
      const chemId = this.selectedTool.id;
      if (!this.app.consumeChemOrMix(chemId)) {
        this.app.toast('Out of that chemical!');
        return;
      }
      if (target.infusionId) {
        this.app.refundChemOrMix(target.infusionId);
      }
      target.infusionId = chemId;
      this.selectedPartUid = target.uid;
      this.rebuildPlacedMeshes();
      const vis = this.getInfusionVisual(chemId);
      this.app.particles.burst(new THREE.Vector3(target.x, target.y + 0.5, target.z), vis?.color || 0xc084fc, 16);
      sfx.brew();
      this.app.toast(`Attached ${vis?.name || chemId} to ${PARTS[target.partId].name}!`);
      this.app.renderHUD();
      return;
    }

    // Select/Rotate existing part if clicked
    if (hitPartUid) {
      const existing = this.placed.find((p) => p.uid === hitPartUid);
      if (this.selectedPartUid === existing.uid && this.selectedTool.mode === 'part') {
        existing.dir = (existing.dir + 1) % 4;
        this.rotateDir = existing.dir;
        sfx.place();
      } else {
        this.selectedPartUid = existing.uid;
      }
      this.rebuildPlacedMeshes();
      this.app.renderHUD();
      return;
    }

    // Place new component on arena tile
    if (this.selectedTool.mode === 'part' && wx !== undefined) {
      const partId = this.selectedTool.id;
      if ((this.app.inventory.parts[partId] || 0) <= 0) {
        this.app.toast(`Out of ${PARTS[partId].name}! Remove one or scavenge more in Level 1.`);
        return;
      }
      // Check if spot occupied at same height
      const occupied = this.placed.some(
        (p) => Math.hypot(p.x - wx, p.z - wz) < 0.8 && Math.abs(p.y - this.placeHeight) < 0.4
      );
      if (occupied) {
        this.app.toast('Spot occupied at this elevation! Adjust Height (Q/E) or pick another tile.');
        return;
      }

      this.app.inventory.parts[partId] -= 1;
      const uid = 'u' + this.uidCounter++;
      const def = PARTS[partId];
      this.placed.push({
        uid,
        x: wx,
        y: this.placeHeight,
        z: wz,
        partId,
        dir: this.rotateDir,
        param: { ...def.defaultParam },
        infusionId: null,
        mesh: null,
        triggered: false,
      });
      this.selectedPartUid = uid;
      this.rebuildPlacedMeshes();
      sfx.place();
      this.app.renderHUD();
    }
  }

  removePartByUid(uid) {
    const idx = this.placed.findIndex((p) => p.uid === uid);
    if (idx === -1) return;
    const p = this.placed[idx];
    this.app.inventory.parts[p.partId] = (this.app.inventory.parts[p.partId] || 0) + 1;
    if (p.infusionId) this.app.refundChemOrMix(p.infusionId);
    this.placed.splice(idx, 1);
    this.wires = this.wires.filter((w) => w.fromUid !== uid && w.toUid !== uid);
    if (this.selectedPartUid === uid) this.selectedPartUid = null;
    this.rebuildPlacedMeshes();
    sfx.place();
    this.app.renderHUD();
  }

  rotateSelectedOrTool() {
    if (this.selectedPartUid) {
      const p = this.placed.find((item) => item.uid === this.selectedPartUid);
      if (p) {
        p.dir = (p.dir + 1) % 4;
        this.rotateDir = p.dir;
        this.updateCursorMesh();
        this.rebuildPlacedMeshes();
        sfx.place();
        this.app.renderHUD();
        return;
      }
    }
    this.rotateDir = (this.rotateDir + 1) % 4;
    this.updateCursorMesh();
    sfx.place();
    this.app.renderHUD();
  }

  adjustElevation(delta) {
    if (this.selectedPartUid) {
      const p = this.placed.find((item) => item.uid === this.selectedPartUid);
      if (p) {
        p.y = Math.max(0, Math.min(2.4, Number((p.y + delta).toFixed(1))));
        this.placeHeight = p.y;
        this.updateCursorMesh();
        this.rebuildPlacedMeshes();
        sfx.place();
        this.app.renderHUD();
        return;
      }
    }
    this.placeHeight = Math.max(0, Math.min(2.4, Number((this.placeHeight + delta).toFixed(1))));
    this.updateCursorMesh();
    this.app.renderHUD();
  }

  stopSimulation() {
    this.running = false;
    this.replaying = false;
    if (this.physics) {
      this.physics.dispose();
      this.physics = null;
    }
    this.ballBody = null;
    const ch = this.getChallenge();
    if (this.ballMesh) {
      this.ballMesh.position.set(ch.start.x, ch.start.y, ch.start.z);
      this.ballMesh.quaternion.identity();
    }
    if (this.challengeVisuals?.vaultDoor) {
      this.challengeVisuals.vaultDoor.position.set(ch.vaultDoor.x, ch.vaultDoor.y, ch.vaultDoor.z);
    }
    if (this.challengeVisuals?.switches) {
      this.challengeVisuals.switches.forEach((s) => {
        if (s.userData.lever) s.userData.lever.rotation.x = -0.45;
        if (s.userData.led) s.userData.led.material.color.setHex(0xef4444);
      });
    }
    for (const p of this.placed) {
      p.triggered = false;
      p.overdrive = false;
      if (p.mesh?.userData?.lever) p.mesh.userData.lever.rotation.x = -0.45;
      if (p.mesh?.userData?.led) p.mesh.userData.led.material.color.setHex(0xef4444);
    }
  }

  runSimulation() {
    this.stopSimulation();
    this.running = true;
    this.won = false;
    this.simTime = 0;
    this.trajectory = [];
    this.activatedSwitches.clear();
    this.vaultOpen = false;

    this.physics = new PhysicsWorld(-16);
    const ch = this.getChallenge();

    // Arena Floor & Rim Physics
    const halfW = (this.cols * TILE_SIZE) / 2;
    const halfD = (this.rows * TILE_SIZE) / 2;
    this.physics.addFixedBox({ x: 0, y: -0.08, z: 0 }, { x: halfW, y: 0.08, z: halfD }, { friction: 0.35, restitution: 0.4 });
    this.physics.addFixedBox({ x: 0, y: 0.5, z: -halfD - 0.15 }, { x: halfW + 0.4, y: 0.8, z: 0.15 });
    this.physics.addFixedBox({ x: 0, y: 0.5, z: halfD + 0.15 }, { x: halfW + 0.4, y: 0.8, z: 0.15 });
    this.physics.addFixedBox({ x: -halfW - 0.15, y: 0.5, z: 0 }, { x: 0.15, y: 0.8, z: halfD });
    this.physics.addFixedBox({ x: halfW + 0.15, y: 0.5, z: 0 }, { x: 0.15, y: 0.8, z: halfD });

    // Challenge Barriers / Vault Door
    if (ch.goalType === 'basket') {
      this.physics.addFixedBox(
        ch.barrier,
        { x: ch.barrier.w / 2, y: ch.barrier.h / 2, z: ch.barrier.d / 2 },
        { restitution: 0.45 }
      );
      // Basket rim colliders (4 small walls around hoop, open inside!)
      const gp = ch.goalPos;
      this.physics.addFixedBox({ x: gp.x, y: gp.y - 0.35, z: gp.z }, { x: 0.5, y: 0.08, z: 0.5 });
    } else if (ch.goalType === 'vault') {
      this.vaultDoorBody = this.physics.addKinematicBox(
        ch.vaultDoor,
        { x: 0.25, y: 1.5, z: 1.8 },
        { mesh: this.challengeVisuals.vaultDoor }
      ).body;
    }

    // Placed Part Physics Colliders
    for (const p of this.placed) {
      const yaw = DIRS[p.dir].yaw;
      const isCryo = p.infusionId?.includes('cryogel');
      const isFlex = p.infusionId?.includes('flexium');
      const friction = isCryo ? 0.02 : 0.35;
      const restitution = isFlex ? 1.35 : 0.45;

      if (p.partId === 'ramp') {
        // Sloped deck oriented along facing dir
        const q = eulerToRapierQuat(yaw, -0.36, 0);
        this.physics.addFixedBox(
          { x: p.x, y: p.y + 0.34, z: p.z },
          { x: 0.58, y: 0.06, z: 0.76 },
          { quat: q, friction, restitution }
        );
      } else {
        // Base deck collider
        this.physics.addFixedBox(
          { x: p.x, y: p.y + 0.12, z: p.z },
          { x: 0.65, y: 0.12, z: 0.65 },
          { friction, restitution }
        );
      }
    }

    // Dynamic Power Core Sphere
    const ballRes = this.physics.addDynamicSphere(
      { x: ch.start.x, y: ch.start.y, z: ch.start.z },
      0.32,
      { mesh: this.ballMesh, density: 1.2, friction: 0.25, restitution: 0.55 }
    );
    this.ballBody = ballRes.body;
    this.ballCollider = ballRes.collider;

    sfx.zap();
    this.app.renderHUD();
  }

  stepPhysicsAndInteractions(dt) {
    if (!this.running || !this.physics || !this.ballBody) return;

    this.simTime += dt;
    const bp = this.ballBody.translation();
    const bv = this.ballBody.linvel();
    const ballVec = new THREE.Vector3(bp.x, bp.y, bp.z);

    if (Math.floor(this.simTime * 20) > this.trajectory.length) {
      this.trajectory.push({ x: Number(bp.x.toFixed(2)), y: Number(bp.y.toFixed(2)), z: Number(bp.z.toFixed(2)) });
    }

    let inAerogelLift = false;

    // Apply real physical forces from every placed component!
    for (const p of this.placed) {
      const dir = DIRS[p.dir];
      const dx = bp.x - p.x;
      const dy = bp.y - (p.y + 0.45);
      const dz = bp.z - p.z;
      const horizDist = Math.hypot(dx, dz);
      const totalDist = Math.hypot(dx, dy, dz);

      const chem = p.infusionId || '';
      const catBoost = chem.includes('catalyst7') ? 1.55 : 1.0;
      const wireBoost = p.overdrive ? 1.6 : 1.0;
      const mult = catBoost * wireBoost;

      // 1. Coil Spring: launches upward & forward on physical contact
      if (p.partId === 'spring' && horizDist < 0.72 && Math.abs(dy) < 0.65) {
        if (!p._cool || this.simTime - p._cool > 0.35) {
          p._cool = this.simTime;
          const tension = (p.param.tension || 1.2) * mult * (chem.includes('flexium') ? 1.45 : 1.0);
          const pyroExtra = chem.includes('pyrofluid') ? 4.5 : 0;
          this.ballBody.setLinvel(
            {
              x: dir.dx * (6.2 * tension + pyroExtra),
              y: 10.5 * tension,
              z: dir.dz * (6.2 * tension + pyroExtra),
            },
            true
          );
          p.triggered = true;
          if (p.mesh) p.mesh.userData.springTimer = 0.4;
          sfx.spring();
          this.app.particles.burst(ballVec, chem ? 0xc084fc : 0xf59e0b, 12);
        }
      }

      // 2. Conveyor Belt: applies continuous surface velocity along arrow
      if (p.partId === 'conveyor' && horizDist < 0.78 && Math.abs(dy) < 0.65) {
        const spd = (p.param.beltSpeed || 1.2) * 5.2 * mult * (chem.includes('cryogel') ? 1.4 : 1.0);
        this.ballBody.setLinvel({ x: dir.dx * spd, y: bv.y, z: dir.dz * spd }, true);
        p.triggered = true;
      }

      // 3. Steel Ramp: slight forward slope boost if Pyro/Cryo infused
      if (p.partId === 'ramp' && horizDist < 0.85 && Math.abs(dy) < 0.85) {
        const boost = (p.param.angle || 1.0) * 14 * mult;
        this.ballBody.addForce({ x: dir.dx * boost, y: 2.0, z: dir.dz * boost }, true);
        p.triggered = true;
      }

      // 4. Turbo Fan: aerodynamic force stream projecting 3.4 units in facing direction!
      if (p.partId === 'fan') {
        const proj = dx * dir.dx + dz * dir.dz;
        const perp = Math.abs(dx * dir.dz - dz * dir.dx);
        if (proj >= -0.3 && proj <= 3.6 && perp < 0.9 && Math.abs(bp.y - (p.y + 0.65)) < 1.35) {
          const fSpd = (p.param.speed || 1.2) * 26 * mult;
          const lift = chem.includes('aerogel') ? 22 : 4.5;
          if (chem.includes('aerogel')) inAerogelLift = true;
          this.ballBody.addForce({ x: dir.dx * fSpd, y: lift, z: dir.dz * fSpd }, true);
          p.triggered = true;
        }
      }

      // 5. Pulse Magnet: inverse-distance attraction (+1) or repulsion (-1)
      if (p.partId === 'magnet' && totalDist > 0.25 && totalDist < 3.6) {
        const pol = p.param.polarity ?? 1;
        const voltBoost = chem.includes('volt9') ? 1.85 : 1.0;
        const strength = (28 * mult * voltBoost * pol) / Math.max(0.6, totalDist);
        this.ballBody.addForce(
          { x: (-dx / totalDist) * strength, y: (-dy / totalDist) * strength * 0.5, z: (-dz / totalDist) * strength },
          true
        );
        p.triggered = true;
      }

      // 6. Mech Gear: imparts rotational tangential kick when contacted
      if (p.partId === 'gear' && horizDist < 0.82 && Math.abs(dy) < 0.65) {
        const ratio = (p.param.ratio || 1.2) * 22 * mult;
        this.ballBody.addForce({ x: dir.dx * ratio, y: 2.0, z: dir.dz * ratio }, true);
        p.triggered = true;
      }

      // 7. Relay Switch: flips physical lever & energizes wired targets!
      if (p.partId === 'switch' && horizDist < 0.78 && Math.abs(dy) < 0.7 && !p.triggered) {
        p.triggered = true;
        if (p.mesh?.userData?.lever) p.mesh.userData.lever.rotation.x = 0.5;
        if (p.mesh?.userData?.led) p.mesh.userData.led.material.color.setHex(0x4ade80);
        sfx.zap();
        this.app.particles.burst(ballVec, 0x4ade80, 14);
        for (const w of this.wires) {
          if (w.fromUid === p.uid) {
            const target = this.placed.find((item) => item.uid === w.toUid);
            if (target) {
              target.overdrive = true;
              if (w.mesh) w.mesh.material.color.setHex(0x4ade80);
            }
          }
        }
      }
    }

    this.ballBody.setGravityScale(inAerogelLift ? 0.35 : 1.0, true);
    this.physics.step(dt);

    // Check Challenge Win Conditions!
    const ch = this.getChallenge();
    if (ch.goalType === 'basket') {
      const d = Math.hypot(bp.x - ch.goalPos.x, bp.y - ch.goalPos.y, bp.z - ch.goalPos.z);
      if (d < 0.85) {
        this.handleWin();
      }
    } else if (ch.goalType === 'switches') {
      ch.switches.forEach((sw, idx) => {
        if (Math.hypot(bp.x - sw.x, bp.z - sw.z) < 0.85 && bp.y < 1.2) {
          if (!this.activatedSwitches.has(idx)) {
            this.activatedSwitches.add(idx);
            const sm = this.challengeVisuals.switches[idx];
            if (sm?.userData?.lever) sm.userData.lever.rotation.x = 0.5;
            if (sm?.userData?.led) sm.userData.led.material.color.setHex(0x4ade80);
            sfx.zap();
            this.app.particles.burst(new THREE.Vector3(sw.x, 0.6, sw.z), 0x4ade80, 14);
          }
        }
      });
      const hasChem = this.placed.some((p) => p.infusionId);
      if (this.activatedSwitches.size === ch.switches.length) {
        if (!hasChem) {
          this.app.toast('All 3 switches hit — attach at least 1 Chemical to pass Chemical Chaos!');
          this.running = false;
        } else {
          this.handleWin();
        }
      }
    } else if (ch.goalType === 'vault') {
      if (!this.vaultOpen && Math.hypot(bp.x - ch.vaultSwitch.x, bp.z - ch.vaultSwitch.z) < 0.85) {
        this.vaultOpen = true;
        const vs = this.challengeVisuals.vaultSwitch;
        if (vs?.userData?.lever) vs.userData.lever.rotation.x = 0.5;
        if (vs?.userData?.led) vs.userData.led.material.color.setHex(0x4ade80);
        this.vaultDoorBody.setNextKinematicTranslation({
          x: ch.vaultDoor.x,
          y: 4.5,
          z: ch.vaultDoor.z,
        });
        sfx.win();
        this.app.toast('🔓 Vault Door opened! Roll Core onto the green Pad!');
      }
      if (this.vaultOpen && Math.hypot(bp.x - ch.goalPos.x, bp.z - ch.goalPos.z) < 0.9 && bp.y < 1.1) {
        this.handleWin();
      }
    }

    // Timeout safety reset notice after 14s
    if (this.simTime > 14 && this.running) {
      this.running = false;
      sfx.fail();
      this.app.toast('Simulation timed out (14s). Adjust component positions/angles & retry!');
    }
  }

  handleWin() {
    if (this.won) return;
    this.won = true;
    this.running = false;
    sfx.win();
    const gp = this.ballBody.translation();
    this.app.particles.burst(new THREE.Vector3(gp.x, gp.y, gp.z), 0x4ade80, 32, 4.5);

    const ch = this.getChallenge();
    const count = Math.max(1, this.placed.length);
    const efficiency = Math.max(15, Math.min(100, Math.round((ch.parComponents / count) * 75)));
    const reliability = this.simTime < 9 ? 100 : 82;
    const uniqueTypes = new Set(this.placed.map((p) => p.partId)).size;
    const chemCount = this.placed.filter((p) => p.infusionId).length;
    const creativity = Math.min(100, uniqueTypes * 18 + chemCount * 16 + this.wires.length * 15);
    const rareUsed =
      this.placed.filter((p) => PARTS[p.partId].rare).length +
      this.placed.filter((p) => p.infusionId && (CHEMICALS[p.infusionId]?.rare || p.infusionId.includes('+'))).length;
    const conservation = Math.max(20, 100 - rareUsed * 15);

    const metrics = {
      efficiency,
      reliability,
      creativity,
      conservation,
      total: efficiency + reliability + creativity + conservation,
    };

    const blackBox = createBlackBoxRecord({
      title: `${ch.title.split('—')[1]?.trim() || 'Contraption'} (${count} parts)`,
      challengeId: ch.id,
      placedParts: this.placed,
      wires: this.wires,
      metrics,
      trajectory: this.trajectory,
    });

    this.app.saveBlackBoxAndBlueprint(blackBox);
    this.app.showMachineWinModal(blackBox);
  }

  loadBlackBoxIntoEditor(bb) {
    this.stopSimulation();
    const idx = CHALLENGES.findIndex((c) => c.id === bb.challengeId);
    if (idx >= 0) this.challengeIdx = idx;

    this.placed = bb.parts.map((p, i) => ({
      uid: p.uid || 'bb' + i,
      x: p.x,
      y: p.y || 0,
      z: p.z,
      partId: p.partId,
      dir: p.dir ?? 1,
      param: { ...(p.param || PARTS[p.partId].defaultParam) },
      infusionId: p.infusionId || null,
      mesh: null,
      triggered: false,
    }));
    this.wires = (bb.wires || []).map((w) => ({ ...w, mesh: null }));
    this.selectedPartUid = null;
    this.buildArenaVisuals();
    this.app.toast(`📦 Loaded Black Box: "${bb.title}"`);
    this.app.renderHUD();
  }

  playBlackBoxTrajectory(bb) {
    this.loadBlackBoxIntoEditor(bb);
    if (bb.trajectory && bb.trajectory.length > 2) {
      this.replaying = true;
      this.replayFrames = bb.trajectory;
      this.replayIdx = 0;
      this.app.toast('🎬 Playing Black Box recorded trajectory...');
    } else {
      this.runSimulation();
    }
  }

  update(dt, time) {
    if (this.replaying && this.replayFrames.length > 0) {
      const f = this.replayFrames[Math.floor(this.replayIdx)];
      if (f && this.ballMesh) {
        this.ballMesh.position.set(f.x, f.y, f.z);
      }
      this.replayIdx += dt * 20;
      if (this.replayIdx >= this.replayFrames.length) {
        this.replaying = false;
        this.app.toast('Black Box replay finished!');
      }
    } else if (this.running) {
      this.stepPhysicsAndInteractions(dt);
    }

    for (const m of this.animated) {
      animateMachineMesh(m, dt, time);
    }
  }

  clear() {
    this.stopSimulation();
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.animated = [];
  }
}
