import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

let rapierReady = null;

export async function ensureRapier() {
  if (!rapierReady) {
    rapierReady = RAPIER.init();
  }
  await rapierReady;
  return RAPIER;
}

export class PhysicsWorld {
  constructor(gravityY = -16) {
    this.world = new RAPIER.World({ x: 0.0, y: gravityY, z: 0.0 });
    this.entries = []; // { body, mesh }
  }

  addFixedBox(pos, halfExtents, options = {}) {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z);
    if (options.quat) {
      bodyDesc.setRotation(options.quat);
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setFriction(options.friction ?? 0.45)
      .setRestitution(options.restitution ?? 0.25);
    if (options.sensor) colDesc.setSensor(true);
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  addKinematicBox(pos, halfExtents, options = {}) {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y, pos.z);
    if (options.quat) bodyDesc.setRotation(options.quat);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setFriction(options.friction ?? 0.4)
      .setRestitution(options.restitution ?? 0.2);
    const collider = this.world.createCollider(colDesc, body);
    if (options.mesh) this.entries.push({ body, mesh: options.mesh });
    return { body, collider };
  }

  addDynamicSphere(pos, radius, options = {}) {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinearDamping(options.linearDamping ?? 0.12)
      .setAngularDamping(options.angularDamping ?? 0.2)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.ball(radius)
      .setDensity(options.density ?? 1.2)
      .setFriction(options.friction ?? 0.35)
      .setRestitution(options.restitution ?? 0.55);
    const collider = this.world.createCollider(colDesc, body);
    if (options.mesh) this.entries.push({ body, mesh: options.mesh });
    return { body, collider };
  }

  addDynamicBox(pos, halfExtents, options = {}) {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinearDamping(options.linearDamping ?? 0.6)
      .setAngularDamping(options.angularDamping ?? 0.8);
    if (options.lockRotations) {
      bodyDesc.lockRotations();
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setDensity(options.density ?? 1.5)
      .setFriction(options.friction ?? 0.5)
      .setRestitution(options.restitution ?? 0.2);
    const collider = this.world.createCollider(colDesc, body);
    if (options.mesh) this.entries.push({ body, mesh: options.mesh });
    return { body, collider };
  }

  step(dt) {
    this.world.timestep = Math.min(1 / 30, Math.max(1 / 120, dt));
    this.world.step();
    this.syncMeshes();
  }

  syncMeshes() {
    for (const item of this.entries) {
      const t = item.body.translation();
      const r = item.body.rotation();
      item.mesh.position.set(t.x, t.y, t.z);
      item.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  removeBody(body) {
    if (!body) return;
    this.entries = this.entries.filter((e) => e.body !== body);
    try {
      this.world.removeRigidBody(body);
    } catch {
      // Ignore already removed body
    }
  }

  dispose() {
    this.entries = [];
    this.world.free();
  }
}

export function eulerToRapierQuat(yawRad, pitchRad = 0, rollRad = 0) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchRad, yawRad, rollRad));
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}
