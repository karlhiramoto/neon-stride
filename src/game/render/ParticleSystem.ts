import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

/**
 * Zero-allocation pooled InstancedMesh particle engine.
 * Powers urethane powerslide sparks, Snap Boost bursts, landing rings,
 * shield impact shards, and speed streaks.
 */
export class ParticleSystem {
  readonly mesh: THREE.InstancedMesh;
  private readonly capacity: number;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly scratchVel = new THREE.Vector3();

  constructor(capacity = 420) {
    this.capacity = capacity;
    // Wide leading head at +Z (aligned with +vel via lookAt) tapering to a razor tail at -Z
    const geom = new THREE.CylinderGeometry(0.022, 0.004, 0.42, 4);
    geom.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geom, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < capacity; i += 1) {
      this.slots.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 14,
        color: new THREE.Color(0x00f5ff),
      });
      this.mesh.setMatrixAt(i, this.zeroMatrix);
      this.mesh.setColorAt(i, new THREE.Color(0x00f5ff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private spawn(
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    size: number,
    maxLife: number,
    gravity = 16,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    if (!slot) return;
    slot.active = true;
    slot.pos.copy(origin);
    slot.vel.copy(vel);
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.size = size;
    slot.gravity = gravity;
    slot.color.setHex(colorHex);
  }

  emitSparks(origin: THREE.Vector3, backDir: THREE.Vector3, charge: number, count = 4): void {
    const colorHex = charge >= 0.85 ? 0xffb800 : charge >= 0.45 ? 0xff2bd6 : 0x00f5ff;
    for (let i = 0; i < count; i += 1) {
      const spreadX = (Math.random() - 0.5) * 4.5;
      const spreadY = 1.6 + Math.random() * 4.2;
      const spreadZ = (Math.random() - 0.5) * 4.5;
      this.scratchVel.set(
        backDir.x * (6 + Math.random() * 6) + spreadX,
        backDir.y * 2 + spreadY,
        backDir.z * (6 + Math.random() * 6) + spreadZ,
      );
      this.spawn(origin, this.scratchVel, colorHex, 0.85 + charge * 0.95, 0.26 + Math.random() * 0.24, 17);
    }
  }

  emitBurst(origin: THREE.Vector3, colorHex: number, count = 18, speed = 8): void {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const elev = (Math.random() - 0.15) * 0.9;
      this.scratchVel.set(
        Math.cos(a) * speed * (0.6 + Math.random() * 0.6),
        1.5 + elev * speed,
        Math.sin(a) * speed * (0.6 + Math.random() * 0.6),
      );
      this.spawn(origin, this.scratchVel, colorHex, 1.15, 0.35 + Math.random() * 0.25, 11);
    }
  }

  emitSpeedStreak(origin: THREE.Vector3, dir: THREE.Vector3, colorHex: number): void {
    this.scratchVel.copy(dir).multiplyScalar(-34);
    this.spawn(origin, this.scratchVel, colorHex, 0.55, 0.22, 0);
  }

  update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.capacity; i += 1) {
      const s = this.slots[i];
      if (!s || !s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.mesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      s.vel.y -= s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);
      const t = s.life / s.maxLife;
      this.dummy.position.copy(s.pos);
      this.dummy.lookAt(s.pos.x + s.vel.x, s.pos.y + s.vel.y, s.pos.z + s.vel.z);
      const sc = s.size * t;
      this.dummy.scale.set(sc, sc, sc * (1.2 + (1 - t) * 1.4));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, s.color);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      const s = this.slots[i];
      if (!s) continue;
      s.active = false;
      s.life = 0;
      this.mesh.setMatrixAt(i, this.zeroMatrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
