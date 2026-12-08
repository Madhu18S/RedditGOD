import * as THREE from 'three';
import { DIRS, PARTS, CHEMICALS, APOCALYPSE_EVENTS } from './constants.js';
import { PhysicsWorld } from './physics.js';
import {
  TILE_SIZE,
  createTileMesh,
  createPartGeometryGroup,
  createZombieMesh,
  animateMachineMesh,
} from './meshes.js';
import { sfx } from './audio.js';

export class ApocalypseLevel {
  constructor(app) {
    this.app = app;
    this.cols = 7;
    this.rows = 8;
    this.group = new THREE.Group();
    this.physics = null;
    this.eventIdx = 0;
    this.deployed = []; // { uid, x, y, z, partId, dir, param, infusionId, mesh, hp, frozen, heated }
    this.threats = []; // zombies, flood debris, or falling meteors (with Rapier bodies)
    this.animated = [];
    this.bunkerHP = 5;
    this.maxBunkerHP = 5;
    this.waveActive = false;
    this.waveTime = 0;
    this.waveDuration = 22;
    this.spawnTimer = 0;
    this.waterLevel = 0;
    this.eliminated = 0;
    this.destroyedMachines = 0;
    this.emergencyMode = null;
    this.emergencyCooldown = 0;
    this.gameOver = false;
  }

  getEvent() {
    return APOCALYPSE_EVENTS[this.eventIdx] || APOCALYPSE_EVENTS[0];
  }

  init(eventIndex = this.eventIdx) {
    this.clear();
    this.eventIdx = eventIndex;
    this.physics = new PhysicsWorld(-14);
    this.bunkerHP = 5;
    this.waveActive = false;
    this.waveTime = 0;
    this.spawnTimer = 0;
    this.waterLevel = 0;
    this.eliminated = 0;
    this.destroyedMachines = 0;
    this.emergencyMode = null;
    this.emergencyCooldown = 0;
    this.gameOver = false;

    this.buildArena();
    this.deploySavedMachines();
  }

  buildArena() {
    const halfW = (this.cols * TILE_SIZE) / 2;
    const halfD = (this.rows * TILE_SIZE) / 2;
    this.physics.addFixedBox({ x: 0, y: -0.08, z: 0 }, { x: halfW, y: 0.08, z: halfD }, { friction: 0.4, restitution: 0.3 });

    for (let gz = 0; gz < this.rows; gz++) {
      for (let gx = 0; gx < this.cols; gx++) {
        const wx = (gx - (this.cols - 1) / 2) * TILE_SIZE;
        const wz = (gz - (this.rows - 1) / 2) * TILE_SIZE;
        const isBunker = gz === this.rows - 1;
        const isSpawn = gz === 0;
        const tile = createTileMesh(
          isBunker ? 0x1e3a8a : isSpawn ? 0x450a0a : (gx + gz) % 2 === 0 ? 0x1c1917 : 0x26211f,
          0.16,
          isBunker ? 0x1d4ed8 : isSpawn ? 0x991b1b : 0x000000
        );
        tile.position.set(wx, -0.08, wz);
        tile.userData.apocTile = { x: wx, z: wz };
        this.group.add(tile);
      }
    }

    // Bunker Core & Shield Gate along South edge
    const bunkerZ = ((this.rows - 1) - (this.rows - 1) / 2) * TILE_SIZE;
    this.bunkerZ = bunkerZ;
    this.bunkerGate = new THREE.Mesh(
      new THREE.BoxGeometry(this.cols * TILE_SIZE * 0.95, 0.65, 0.35),
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.bunkerGate.position.set(0, 0.32, bunkerZ + 0.55);
    this.group.add(this.bunkerGate);

    // Rising Floodwater Plane (visible during Great Flood)
    this.waterMesh = new THREE.Mesh(
      new THREE.BoxGeometry(this.cols * TILE_SIZE, 0.12, this.rows * TILE_SIZE),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.waterMesh.position.set(0, -0.4, 0);
    this.waterMesh.visible = this.getEvent().id === 'great_flood';
    this.group.add(this.waterMesh);
  }

  deploySavedMachines() {
    this.deployed = [];
    const saved = this.app.savedBlueprints || [];
    const sourceList = saved.slice(-2);

    if (sourceList.length === 0) {
      // Prototype Defense Grid if player jumped directly to Apocalypse
      const proto = [
        { uid: 'ap1', x: -3.2, y: 0, z: 0.8, partId: 'fan', dir: 0, param: { speed: 1.5 }, infusionId: 'aerogel' },
        { uid: 'ap2', x: 0, y: 0, z: 1.6, partId: 'spring', dir: 0, param: { tension: 1.5 }, infusionId: 'flexium' },
        { uid: 'ap3', x: 3.2, y: 0, z: 0.8, partId: 'magnet', dir: 0, param: { polarity: -1 }, infusionId: 'volt9' },
        { uid: 'ap4', x: -1.6, y: 0, z: 2.6, partId: 'gear', dir: 0, param: { ratio: 1.4 }, infusionId: 'pyrofluid' },
        { uid: 'ap5', x: 1.6, y: 0, z: 2.6, partId: 'switch', dir: 0, param: { power: 1.5 }, infusionId: 'pyrofluid' },
      ];
      proto.forEach((p) => this.addDeployedPart(p));
      return;
    }

    sourceList.forEach((bp, bpIdx) => {
      (bp.parts || []).forEach((p, idx) => {
        const clampedX = Math.max(-4.8, Math.min(4.8, p.x * 0.85));
        const clampedZ = Math.max(-2.5, Math.min(3.4, p.z * 0.65 + (bpIdx === 0 ? 0.4 : 1.8)));
        this.addDeployedPart({
          uid: `d-${bpIdx}-${idx}`,
          x: clampedX,
          y: p.y || 0,
          z: clampedZ,
          partId: p.partId,
          dir: 0, // Aim North toward threats!
          param: { ...(p.param || PARTS[p.partId].defaultParam) },
          infusionId: p.infusionId || null,
          sourceBpId: bp.id,
        });
      });
    });
  }

  addDeployedPart(p) {
    const inf = p.infusionId ? this.app.machineLevel.getInfusionVisual(p.infusionId) : null;
    const mesh = createPartGeometryGroup(p.partId, p.dir, inf);
    mesh.position.set(p.x, p.y, p.z);
    if (p.partId === 'fan') mesh.userData.speedMult = p.param.speed || 1;
    this.group.add(mesh);
    this.animated.push(mesh);

    const heated = (p.infusionId || '').includes('pyrofluid') || (p.infusionId || '').includes('volt9');
    this.deployed.push({
      ...p,
      mesh,
      hp: 3,
      frozen: false,
      heated,
    });
  }

  onTileClick(wx, wz) {
    if (this.gameOver) return;

    if (this.emergencyMode && this.emergencyCooldown <= 0) {
      this.triggerEmergencyStrike(wx, wz, this.emergencyMode);
      this.emergencyMode = null;
      this.app.renderHUD();
      return;
    }

    // Place spare parts from inventory onto Bunker Courtyard!
    if (this.app.machineLevel.selectedTool.mode === 'part') {
      const partId = this.app.machineLevel.selectedTool.id;
      if ((this.app.inventory.parts[partId] || 0) > 0) {
        this.app.inventory.parts[partId] -= 1;
        this.addDeployedPart({
          uid: 'sp-' + Date.now(),
          x: wx,
          y: 0,
          z: wz,
          partId,
          dir: 0,
          param: { ...PARTS[partId].defaultParam },
          infusionId: null,
        });
        sfx.place();
        this.app.renderHUD();
      }
    }
  }

  triggerEmergencyStrike(wx, wz, chemId) {
    this.emergencyCooldown = 4.5;
    const center = new THREE.Vector3(wx, 0.5, wz);
    const col = CHEMICALS[chemId]?.color || 0xff5722;
    this.app.particles.burst(center, col, 28, 4.5);
    if (chemId === 'pyrofluid') sfx.boom();
    else sfx.brew();

    // Unfreeze nearby mechanisms if Pyrofluid
    if (chemId === 'pyrofluid') {
      for (const d of this.deployed) {
        if (Math.hypot(d.x - wx, d.z - wz) < 3.5) {
          d.frozen = false;
          d.heated = true;
        }
      }
    }

    for (const t of this.threats) {
      const tp = t.body.translation();
      if (Math.hypot(tp.x - wx, tp.z - wz) < 3.2) {
        if (chemId === 'pyrofluid') {
          t.hp -= 3;
          t.body.applyImpulse({ x: 0, y: 6, z: -6 }, true);
        } else if (chemId === 'cryogel') {
          t.frozenTimer = 3.0;
          t.hp -= 1;
        } else if (chemId === 'volt9') {
          t.hp -= 2;
          t.armored = false;
        }
      }
    }
    this.app.toast(`☄️ Deployed Emergency ${CHEMICALS[chemId].name}!`);
  }

  startSurvivalWave() {
    if (this.waveActive || this.gameOver) return;
    this.waveActive = true;
    this.waveTime = 0;
    this.spawnTimer = 0.2;
    sfx.zap();
    this.app.toast(`🚨 ${this.getEvent().name.toUpperCase()} STARTED! Survive ${this.waveDuration}s!`);
    this.app.renderHUD();
  }

  spawnThreat() {
    const ev = this.getEvent();
    const laneX = (Math.floor(Math.random() * 5) - 2) * TILE_SIZE;
    const spawnZ = -((this.rows - 1) / 2) * TILE_SIZE;

    if (ev.id === 'meteor_storm') {
      const targetX = (Math.random() - 0.5) * 8.5;
      const targetZ = (Math.random() - 0.2) * 7.0;
      const mesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.48, 0),
        new THREE.MeshStandardMaterial({ color: 0x7c2d12, emissive: 0xea580c, emissiveIntensity: 0.75 })
      );
      mesh.castShadow = true;
      this.group.add(mesh);
      const body = this.physics.addDynamicSphere(
        { x: targetX, y: 9.5, z: targetZ },
        0.48,
        { mesh, density: 2.2, restitution: 0.65 }
      ).body;
      body.setLinvel({ x: (Math.random() - 0.5) * 1.5, y: -5.5, z: 1.5 }, true);
      this.threats.push({ kind: 'meteor', hp: 2, body, mesh, frozenTimer: 0 });
    } else if (ev.id === 'great_flood') {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.75, 12),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0ea5e9, emissiveIntensity: 0.45 })
      );
      this.group.add(mesh);
      const body = this.physics.addDynamicBox(
        { x: laneX, y: 0.65 + this.waterLevel, z: spawnZ },
        { x: 0.42, y: 0.38, z: 0.42 },
        { mesh, density: 0.9 }
      ).body;
      this.threats.push({ kind: 'debris', hp: 3, body, mesh, speed: 2.3, frozenTimer: 0 });
    } else {
      // Zombie Invasion or The Freeze
      const roll = Math.random();
      const type = roll > 0.72 ? 'brute' : roll > 0.45 ? 'runner' : 'shambler';
      const hp = type === 'brute' ? 5 : type === 'runner' ? 2 : 3;
      const speed = type === 'runner' ? 3.2 : type === 'brute' ? 1.5 : 2.1;
      const mesh = createZombieMesh(type);
      this.group.add(mesh);
      const body = this.physics.addDynamicBox(
        { x: laneX, y: 0.65, z: spawnZ },
        { x: 0.32, y: 0.48, z: 0.32 },
        { mesh, density: 1.3, lockRotations: true, friction: 0.25 }
      ).body;
      this.threats.push({ kind: 'zombie', type, hp, armored: type === 'brute', speed, body, mesh, frozenTimer: 0 });
    }
  }

  update(dt, time) {
    if (this.emergencyCooldown > 0) {
      this.emergencyCooldown = Math.max(0, this.emergencyCooldown - dt);
    }

    for (const m of this.animated) {
      animateMachineMesh(m, dt, time);
    }

    if (!this.waveActive || this.gameOver || !this.physics) return;

    this.waveTime += dt;
    this.spawnTimer -= dt;
    const ev = this.getEvent();

    // Environmental effects per Apocalypse type
    if (ev.id === 'great_flood') {
      this.waterLevel = Math.min(1.25, (this.waveTime / this.waveDuration) * 1.35);
      this.waterMesh.position.y = -0.15 + this.waterLevel;
    } else if (ev.id === 'the_freeze') {
      // Periodically chill unheated parts
      if (Math.random() < dt * 0.35 && this.deployed.length > 0) {
        const pick = this.deployed[Math.floor(Math.random() * this.deployed.length)];
        if (!pick.heated && !pick.frozen) {
          pick.frozen = true;
          this.app.toast(`🥶 ${PARTS[pick.partId].name} froze! Use Pyrofluid Drop to thaw.`);
        }
      }
    }

    if (this.spawnTimer <= 0 && this.waveTime < this.waveDuration - 2) {
      this.spawnThreat();
      this.spawnTimer = Math.max(1.1, 2.3 - this.app.cycleCount * 0.25);
    }

    // Apply physical contraption defenses against threats!
    for (let i = this.threats.length - 1; i >= 0; i--) {
      const t = this.threats[i];
      const tp = t.body.translation();
      const tv = t.body.linvel();

      if (t.frozenTimer > 0) {
        t.frozenTimer -= dt;
        t.body.setLinvel({ x: 0, y: tv.y, z: 0 }, true);
      } else if (t.kind !== 'meteor') {
        t.body.setLinvel({ x: tv.x * 0.9, y: tv.y, z: t.speed + (ev.id === 'great_flood' ? 0.6 : 0) }, true);
      }

      // Check interactions with every surviving deployed machine part
      for (const d of this.deployed) {
        if (d.hp <= 0) continue;
        const dist = Math.hypot(tp.x - d.x, tp.z - d.z);
        const yDiff = Math.abs(tp.y - (d.y + 0.5));
        const freezeMult = d.frozen ? 0.25 : 1.0;

        if (t.kind === 'meteor') {
          // Deflect or destroy meteors!
          if (d.partId === 'magnet' && dist < 2.8 && tp.y < 4.5) {
            t.body.addForce({ x: (tp.x - d.x) * 28, y: 22, z: -24 }, true);
            t.hp -= 1;
          } else if (dist < 1.05 && yDiff < 1.1) {
            if (d.partId === 'spring' || d.partId === 'switch' || d.partId === 'ramp') {
              t.body.setLinvel({ x: 0, y: 12, z: -10 }, true);
              t.hp -= 2;
              sfx.spring();
            } else {
              // Meteor smashes non-deflecting part!
              d.hp -= 2;
              t.hp -= 2;
              sfx.boom();
              this.app.particles.burst(new THREE.Vector3(d.x, d.y + 0.5, d.z), 0xf97316, 20);
              if (d.hp <= 0) {
                this.destroyedMachines += 1;
                this.group.remove(d.mesh);
                this.app.toast(`💥 Meteor destroyed ${PARTS[d.partId].name}!`);
              }
            }
          }
        } else {
          // Ground threat (zombie / flood debris)
          if (d.partId === 'fan' && dist < 2.8 && tp.z < d.z + 0.4) {
            const lift = (d.infusionId || '').includes('aerogel') ? 6 : 1;
            t.body.addForce({ x: 0, y: lift, z: -26 * freezeMult }, true);
          } else if (d.partId === 'magnet' && dist < 2.8) {
            t.body.addForce({ x: (d.x - tp.x) * 14 * freezeMult, y: 0, z: (d.z - tp.z) * 14 * freezeMult }, true);
          } else if (dist < 0.95 && yDiff < 1.0) {
            if (!t._hitCool || this.waveTime - t._hitCool > 0.65) {
              t._hitCool = this.waveTime;
              const dmg = (d.partId === 'switch' || d.partId === 'gear' ? 2 : 1) + (d.heated ? 1 : 0);
              t.hp -= dmg;
              if (d.partId === 'spring') {
                t.body.setLinvel({ x: 0, y: 9.5 * freezeMult, z: -6.5 * freezeMult }, true);
                if (d.mesh) d.mesh.userData.springTimer = 0.4;
                sfx.spring();
              } else if (d.partId === 'conveyor') {
                t.body.setLinvel({ x: 0, y: tv.y, z: -5.5 * freezeMult }, true);
              } else if (d.partId === 'switch') {
                sfx.zap();
              }
              this.app.particles.burst(new THREE.Vector3(tp.x, tp.y + 0.4, tp.z), 0xfbbf24, 8);
            }
          }
        }
      }

      // Check threat elimination or Bunker Breach
      if (t.hp <= 0 || tp.y < -2) {
        this.eliminated += 1;
        this.physics.removeBody(t.body);
        this.group.remove(t.mesh);
        this.threats.splice(i, 1);
        continue;
      }

      if (t.kind === 'meteor' && tp.y <= 0.55) {
        // Unblocked meteor impact near bunker
        if (tp.z > 0.5) {
          this.bunkerHP = Math.max(0, this.bunkerHP - 1);
          this.app.toast('☄️ Meteor impact shook the Bunker! -1 HP');
        }
        sfx.boom();
        this.app.particles.burst(new THREE.Vector3(tp.x, 0.5, tp.z), 0xef4444, 18);
        this.physics.removeBody(t.body);
        this.group.remove(t.mesh);
        this.threats.splice(i, 1);
        this.app.renderHUD();
        continue;
      }

      if (t.kind !== 'meteor' && tp.z >= this.bunkerZ - 0.1) {
        this.bunkerHP = Math.max(0, this.bunkerHP - 1);
        sfx.fail();
        this.app.particles.burst(new THREE.Vector3(tp.x, 0.6, this.bunkerZ), 0xef4444, 18);
        this.physics.removeBody(t.body);
        this.group.remove(t.mesh);
        this.threats.splice(i, 1);
        this.app.toast('⚠️ Threat breached the Bunker Gate! -1 HP');
        this.app.renderHUD();
      }
    }

    this.physics.step(dt);

    if (this.bunkerHP <= 0) {
      this.finishApocalypse(false);
    } else if (this.waveTime >= this.waveDuration && this.threats.length === 0) {
      this.finishApocalypse(true);
    }
  }

  finishApocalypse(survived) {
    this.gameOver = true;
    this.waveActive = false;
    if (survived) sfx.win();
    else sfx.fail();

    const retained = this.deployed.filter((d) => d.hp > 0).length;
    this.app.recordApocalypseOutcome(survived, this.destroyedMachines > 0);
    this.app.showApocalypseResultModal(survived, this.eliminated, this.bunkerHP, retained, this.destroyedMachines);
  }

  clear() {
    this.waveActive = false;
    if (this.physics) {
      this.physics.dispose();
      this.physics = null;
    }
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.threats = [];
    this.deployed = [];
    this.animated = [];
  }
}
