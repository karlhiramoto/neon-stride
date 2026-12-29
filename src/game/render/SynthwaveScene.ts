import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { TrackSpline } from '../core/TrackSpline';
import type { PaletteId, SkateStyleId, SkaterState, TrailStyleId } from '../core/types';
import type { ModeObstacleRender, ModeRenderSnapshot } from '../modes/MiniGameMode';
import { CameraRig } from './CameraRig';
import { ParticleSystem } from './ParticleSystem';
import { PALETTE_MAP, SkaterMesh } from './SkaterMesh';

export type BloomQuality = 'auto' | 'high' | 'low' | 'off';

const SKY_VERTEX = `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SKY_FRAGMENT = `
varying vec3 vWorldPos;
uniform float uTime;
void main() {
  vec3 dir = normalize(vWorldPos);
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 deepIndigo = vec3(0.028, 0.014, 0.09);
  vec3 twilightViolet = vec3(0.16, 0.04, 0.30);
  vec3 horizonMagenta = vec3(0.55, 0.08, 0.42);
  vec3 col = mix(horizonMagenta, twilightViolet, smoothstep(0.45, 0.66, h));
  col = mix(col, deepIndigo, smoothstep(0.62, 0.96, h));
  // Subtle twinkling star band high overhead
  float starMask = smoothstep(0.68, 0.92, h);
  float gx = floor(dir.x * 160.0);
  float gz = floor(dir.z * 160.0);
  float rnd = fract(sin(gx * 127.1 + gz * 311.7) * 43758.5453);
  if (rnd > 0.992) {
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + rnd * 120.0);
    col += vec3(0.75, 0.92, 1.0) * starMask * twinkle;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const SUN_FRAGMENT = `
varying vec2 vUv;
void main() {
  float y = vUv.y;
  vec3 top = vec3(1.0, 0.86, 0.25);
  vec3 mid = vec3(1.0, 0.28, 0.56);
  vec3 bot = vec3(0.68, 0.05, 0.62);
  vec3 col = mix(bot, mid, smoothstep(0.0, 0.52, y));
  col = mix(col, top, smoothstep(0.48, 1.0, y));
  // Classic retro vaporwave scanline cutouts in lower half
  float cut = 1.0;
  if (y < 0.52) {
    float band = fract(y * 14.0);
    float width = mix(0.48, 0.08, y / 0.52);
    cut = step(width, band);
  }
  float d = length(vUv - vec2(0.5));
  float alpha = smoothstep(0.5, 0.475, d) * cut;
  gl_FragColor = vec4(col * 1.45, alpha);
}`;

/**
 * Retro Synthwave / Cyber 3D renderer with adaptive bloom, custom GLSL sky dome
 * and vaporwave sun, wireframe horizon mountains, procedural spline track mesh,
 * equalizer towers, obstacle pooling, glowing urethane skid marks, and Cyber Rink.
 */
export class SynthwaveScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cameraRig: CameraRig;
  readonly skaterMesh: SkaterMesh;
  readonly ghostMesh: SkaterMesh;
  readonly particles: ParticleSystem;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomScale = 1.0;
  private bloomQuality: BloomQuality = 'auto';
  private width = 1280;
  private height = 720;

  private readonly skyMesh: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly sunMesh: THREE.Mesh;
  private readonly horizonGroup = new THREE.Group();
  private readonly trackGroup = new THREE.Group();
  private readonly obstacleGroup = new THREE.Group();
  private readonly skidGroup = new THREE.Group();
  private readonly eqTowers: THREE.Mesh[] = [];
  private builtSpline: TrackSpline | null = null;
  private readonly scratchAliveIds = new Set<number>();
  private readonly scratchBackDir = new THREE.Vector3();
  private readonly scratchSparkPos = new THREE.Vector3();

  private readonly obstaclePool = new Map<number, THREE.Group>();
  private readonly skidPool: THREE.Mesh[] = [];
  private readonly skidGeom = new THREE.PlaneGeometry(0.45, 0.9);
  private readonly skidMat = new THREE.MeshBasicMaterial({
    color: 0xff2bd6,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Shared obstacle materials
  private readonly matPylon: THREE.MeshStandardMaterial;
  private readonly matLaser: THREE.MeshStandardMaterial;
  private readonly matLowBar: THREE.MeshStandardMaterial;
  private readonly matDrone: THREE.MeshStandardMaterial;
  private readonly matRamp: THREE.MeshStandardMaterial;
  private readonly matGate: THREE.MeshStandardMaterial;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene.fog = new THREE.FogExp2(0x0b0521, 0.0048);

    this.cameraRig = new CameraRig(this.width, this.height);

    // Lighting
    const hemi = new THREE.HemisphereLight(0x88bfff, 0xff2bd6, 0.9);
    this.scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffb4e6, 1.35);
    keyLight.position.set(16, 28, 12);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x00f5ff, 0.95);
    rimLight.position.set(-18, 12, -24);
    this.scene.add(rimLight);

    // Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: { uTime: { value: 0 } },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 18), this.skyMat);
    this.scene.add(this.skyMesh);

    // Vaporwave sun anchored relative to horizon group
    const sunMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: SUN_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), sunMat);
    this.sunMesh.position.set(0, 56, -340);
    this.horizonGroup.add(this.sunMesh);

    // Flanking wireframe neon mountain ranges
    this.buildHorizonMountains();
    this.scene.add(this.horizonGroup);

    // Dynamic world groups
    this.scene.add(this.trackGroup);
    this.scene.add(this.obstacleGroup);
    this.scene.add(this.skidGroup);

    // Skater, holographic ghost & pooled sparks
    this.skaterMesh = new SkaterMesh({
      skate: 'urban_inline',
      palette: 'cyber_cyan',
      trail: 'neon_ribbon',
    });
    this.scene.add(this.skaterMesh.root);
    for (const t of this.skaterMesh.getTrailObjects()) {
      this.scene.add(t);
    }

    this.ghostMesh = new SkaterMesh({
      skate: 'urban_inline',
      palette: 'vapor_magenta',
      trail: 'neon_ribbon',
      ghost: true,
    });
    this.ghostMesh.root.visible = false;
    this.scene.add(this.ghostMesh.root);

    this.particles = new ParticleSystem(420);
    this.scene.add(this.particles.mesh);

    // Shared obstacle materials for clear color+shape silhouette readability
    this.matPylon = new THREE.MeshStandardMaterial({
      color: 0xff2bd6,
      emissive: 0xff1ea8,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    this.matLaser = new THREE.MeshStandardMaterial({
      color: 0xff3055,
      emissive: 0xff1838,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    this.matLowBar = new THREE.MeshStandardMaterial({
      color: 0xffb800,
      emissive: 0xff9f00,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    this.matDrone = new THREE.MeshStandardMaterial({
      color: 0xff5a00,
      emissive: 0xff3b00,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.7,
    });
    this.matRamp = new THREE.MeshStandardMaterial({
      color: 0x00f5ff,
      emissive: 0x00d9ff,
      emissiveIntensity: 1.7,
      roughness: 0.2,
      transparent: true,
      opacity: 0.88,
    });
    this.matGate = new THREE.MeshStandardMaterial({
      color: 0x39ff88,
      emissive: 0x26e577,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    });

    // Pre-allocate skid mark mesh pool
    this.skidGeom.rotateX(-Math.PI / 2);
    for (let i = 0; i < 160; i += 1) {
      const m = new THREE.Mesh(this.skidGeom, this.skidMat);
      m.visible = false;
      this.skidPool.push(m);
      this.skidGroup.add(m);
    }

    this.setupComposer();
  }

  private buildHorizonMountains(): void {
    const mountainMat = new THREE.MeshBasicMaterial({
      color: 0xff2bd6,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const peakFillMat = new THREE.MeshBasicMaterial({
      color: 0x0c0424,
    });

    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 9; i += 1) {
        const radius = 36 + (i % 3) * 18;
        const height = 42 + ((i * 23) % 48);
        const cone = new THREE.ConeGeometry(radius, height, 6);
        const fill = new THREE.Mesh(cone, peakFillMat);
        const wire = new THREE.Mesh(cone, mountainMat);
        wire.scale.setScalar(1.01);
        const group = new THREE.Group();
        group.add(fill, wire);
        group.position.set(
          side * (115 + (i % 2) * 32),
          height * 0.35 - 16,
          -260 + i * 24,
        );
        this.horizonGroup.add(group);
      }
    }
  }

  private disposeComposer(): void {
    this.bloomPass?.dispose();
    this.bloomPass = null;
    this.composer?.dispose();
    this.composer = null;
  }

  private setupComposer(): void {
    this.disposeComposer();
    const isCoarseMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || this.width < 768);
    if (this.bloomQuality === 'off') {
      return;
    }

    this.bloomScale =
      this.bloomQuality === 'low' || (this.bloomQuality === 'auto' && isCoarseMobile)
        ? 0.5
        : 1.0;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.cameraRig.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, this.width * this.bloomScale),
        Math.max(1, this.height * this.bloomScale),
      ),
      this.bloomQuality === 'high' ? 0.52 : 0.38,
      0.55,
      0.62,
    );
    this.composer.addPass(this.bloomPass);
  }

  setBloomQuality(quality: BloomQuality): void {
    if (this.bloomQuality === quality) return;
    this.bloomQuality = quality;
    this.setupComposer();
  }

  setSkaterStyle(skate: SkateStyleId, palette: PaletteId, trail: TrailStyleId): void {
    this.skaterMesh.setStyle(skate, palette, trail);
    const pal = PALETTE_MAP[palette];
    this.skidMat.color.setHex(pal.secondary);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.cameraRig.updateAspect(this.width, this.height);
    if (this.composer) {
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(
        Math.max(1, this.width * this.bloomScale),
        Math.max(1, this.height * this.bloomScale),
      );
    }
  }

  private clearGroup(group: THREE.Group, disposeMaterials = true): void {
    const geoms = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    while (group.children.length > 0) {
      const child = group.children.pop();
      if (!child) continue;
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          geoms.add(obj.geometry);
          if (disposeMaterials) {
            const list = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of list) {
              mats.add(m);
              if (m instanceof THREE.MeshStandardMaterial) {
                if (m.map) texs.add(m.map);
                if (m.emissiveMap) texs.add(m.emissiveMap);
              }
            }
          }
        }
      });
    }
    for (const t of texs) t.dispose();
    for (const m of mats) m.dispose();
    for (const g of geoms) g.dispose();
  }

  private buildSplineTrack(spline: TrackSpline): void {
    this.clearGroup(this.trackGroup);
    this.eqTowers.length = 0;

    const frames = spline.frames;
    const count = frames.length;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const leftRailPts: THREE.Vector3[] = [];
    const rightRailPts: THREE.Vector3[] = [];
    const centerLinePts: THREE.Vector3[] = [];

    for (let i = 0; i < count; i += 1) {
      const f = frames[i];
      if (!f) continue;
      const hw = f.width * 0.5;
      const lx = f.pos.x - f.right.x * hw;
      const ly = f.pos.y - f.right.y * hw;
      const lz = f.pos.z - f.right.z * hw;
      const rx = f.pos.x + f.right.x * hw;
      const ry = f.pos.y + f.right.y * hw;
      const rz = f.pos.z + f.right.z * hw;

      positions.push(lx, ly, lz, rx, ry, rz);
      uvs.push(0, f.s * 0.1, 1, f.s * 0.1);

      leftRailPts.push(new THREE.Vector3(lx + f.up.x * 0.42, ly + f.up.y * 0.42, lz + f.up.z * 0.42));
      rightRailPts.push(new THREE.Vector3(rx + f.up.x * 0.42, ry + f.up.y * 0.42, rz + f.up.z * 0.42));
      centerLinePts.push(new THREE.Vector3(f.pos.x + f.up.x * 0.04, f.pos.y + f.up.y * 0.04, f.pos.z + f.up.z * 0.04));

      if (i < count - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }

      // Roadside synthwave equalizer towers every ~64m
      if (i > 2 && i % 16 === 0 && this.eqTowers.length < 40) {
        const side = (i / 16) % 2 === 0 ? -1 : 1;
        const tGeom = new THREE.BoxGeometry(1.4, 8, 1.4);
        const tMat = new THREE.MeshStandardMaterial({
          color: side < 0 ? 0x00f5ff : 0xff2bd6,
          emissive: side < 0 ? 0x00c8ff : 0xff1db8,
          emissiveIntensity: 1.4,
          roughness: 0.25,
        });
        const tower = new THREE.Mesh(tGeom, tMat);
        tower.position.set(
          f.pos.x + f.right.x * side * (hw + 5.5) + f.up.x * 4,
          f.pos.y + f.right.y * side * (hw + 5.5) + f.up.y * 4,
          f.pos.z + f.right.z * side * (hw + 5.5) + f.up.z * 4,
        );
        this.eqTowers.push(tower);
        this.trackGroup.add(tower);
      }
    }

    const roadGeom = new THREE.BufferGeometry();
    roadGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeom.setIndex(indices);
    roadGeom.computeVertexNormals();

    // Neon grid asphalt canvas texture (procedural, zero external files)
    const gridCanvas = document.createElement('canvas');
    gridCanvas.width = 256;
    gridCanvas.height = 256;
    const gctx = gridCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#0c0724';
      gctx.fillRect(0, 0, 256, 256);
      gctx.strokeStyle = 'rgba(0, 245, 255, 0.34)';
      gctx.lineWidth = 2;
      for (let gx = 0; gx <= 256; gx += 64) {
        gctx.beginPath();
        gctx.moveTo(gx, 0);
        gctx.lineTo(gx, 256);
        gctx.stroke();
      }
      gctx.strokeStyle = 'rgba(255, 43, 214, 0.26)';
      for (let gy = 0; gy <= 256; gy += 64) {
        gctx.beginPath();
        gctx.moveTo(0, gy);
        gctx.lineTo(256, gy);
        gctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(gridCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;

    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0x0b0a28,
      emissiveMap: tex,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.45,
      side: THREE.DoubleSide,
    });
    this.trackGroup.add(new THREE.Mesh(roadGeom, roadMat));

    // Glowing cyan/magenta side rails & center guide
    const railL = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(leftRailPts),
      new THREE.LineBasicMaterial({ color: 0x00f5ff }),
    );
    const railR = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(rightRailPts),
      new THREE.LineBasicMaterial({ color: 0xff2bd6 }),
    );
    const centerLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(centerLinePts),
      new THREE.LineBasicMaterial({ color: 0x6236ff, transparent: true, opacity: 0.55 }),
    );
    this.trackGroup.add(railL, railR, centerLine);
  }

  private buildObstacleMesh(obs: ModeObstacleRender): THREE.Group {
    const g = new THREE.Group();
    if (obs.kind === 'pylon') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(obs.halfWidth * 0.72, obs.heightTop, 6), this.matPylon);
      cone.position.y = obs.heightTop * 0.5;
      g.add(cone);
    } else if (obs.kind === 'duck_bar') {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, 0.32, 0.32), this.matLaser);
      beam.position.y = obs.heightBottom + 0.16;
      g.add(beam);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, 0.2, 0.2), this.matLaser);
      topBeam.position.y = obs.heightTop - 0.1;
      g.add(topBeam);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, obs.heightTop, 0.28), this.matPylon);
        post.position.set(side * (obs.halfWidth - 0.14), obs.heightTop * 0.5, 0);
        g.add(post);
      }
    } else if (obs.kind === 'low_bar') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, obs.heightTop, 0.38), this.matLowBar);
      bar.position.y = obs.heightTop * 0.5;
      g.add(bar);
    } else if (obs.kind === 'drone') {
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), this.matDrone);
      body.position.y = (obs.heightBottom + obs.heightTop) * 0.5;
      g.add(body);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 6, 16), this.matLaser);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = body.position.y;
      g.add(ring);
    } else if (obs.kind === 'ramp') {
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, 0.22, 3.2), this.matRamp);
      wedge.position.y = 0.32;
      wedge.rotation.x = 0.22;
      g.add(wedge);
    } else if (obs.kind === 'beat_gate' || obs.kind === 'slalom') {
      const colorMat = obs.kind === 'slalom' ? this.matLowBar : this.matGate;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.5, 8), colorMat);
        post.position.set(side * obs.halfWidth, 1.75, 0);
        g.add(post);
      }
      const arch = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2 + 0.28, 0.18, 0.18), colorMat);
      arch.position.y = 3.5;
      g.add(arch);
    }
    return g;
  }

  private disposeObstacleGroup(group: THREE.Group): void {
    const geoms = new Set<THREE.BufferGeometry>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) geoms.add(obj.geometry);
    });
    for (const g of geoms) g.dispose();
  }

  private clearObstaclePool(): void {
    for (const g of this.obstaclePool.values()) {
      this.disposeObstacleGroup(g);
      this.obstacleGroup.remove(g);
    }
    this.obstaclePool.clear();
  }

  renderFrame(params: {
    dt: number;
    elapsedSec: number;
    skater: SkaterState;
    snapshot: ModeRenderSnapshot;
    attractMode: boolean;
    attractPaused: boolean;
    garageMode: boolean;
    reducedMotion: boolean;
    ghostState?: { pos: THREE.Vector3; yaw: number; visible: boolean };
  }): void {
    const { dt, elapsedSec, skater, snapshot, attractMode, attractPaused, garageMode, reducedMotion } = params;
    const uTime = this.skyMat.uniforms['uTime'];
    if (uTime) uTime.value = elapsedSec;

    if (snapshot.spline && snapshot.spline !== this.builtSpline) {
      this.builtSpline = snapshot.spline;
      this.clearObstaclePool();
      this.buildSplineTrack(snapshot.spline);
    } else if (!snapshot.spline && this.builtSpline) {
      this.builtSpline = null;
      this.clearObstaclePool();
      this.clearGroup(this.trackGroup);
    }

    // Place skater mesh in world coordinates
    const trackFrame = snapshot.spline ? snapshot.spline.sample(skater.s) : null;
    if (garageMode) {
      this.skaterMesh.root.position.set(0, 0, 0);
      this.skaterMesh.root.rotation.set(0, 0, 0);
      this.trackGroup.visible = false;
      this.obstacleGroup.visible = false;
      this.skidGroup.visible = false;
    } else if (snapshot.spline && trackFrame) {
      this.trackGroup.visible = true;
      this.obstacleGroup.visible = true;
      this.skidGroup.visible = true;

      const wp = snapshot.spline.trackToWorld(skater.s, skater.lateral, skater.y);
      this.skaterMesh.root.position.set(wp.x, wp.y, wp.z);
      const yaw = Math.atan2(trackFrame.tangent.x, -trackFrame.tangent.z);
      this.skaterMesh.root.rotation.set(0, -yaw, 0);
      this.skaterMesh.updatePose(skater, snapshot.beatPhase);

      // Anchor horizon 1:1 horizontally so skater never overtakes sun/mountains
      this.horizonGroup.position.set(wp.x, wp.y * 0.85, wp.z);

      // Pulse roadside equalizer towers gently to music beat (<= 3 Hz WCAG safe)
      if (!reducedMotion) {
        const beatScale = 1 + Math.max(0, 1 - snapshot.beatPhase * 3.5) * 0.45;
        for (let i = 0; i < this.eqTowers.length; i += 1) {
          const t = this.eqTowers[i];
          if (!t) continue;
          t.scale.y = beatScale * (0.7 + ((i * 19) % 7) * 0.14);
        }
      }

      // Sync visible obstacles (reuse Set & dispose removed obstacle geometries)
      this.scratchAliveIds.clear();
      for (const obs of snapshot.obstacles) {
        this.scratchAliveIds.add(obs.id);
        let mesh = this.obstaclePool.get(obs.id);
        if (!mesh) {
          mesh = this.buildObstacleMesh(obs);
          mesh.rotation.order = 'YXZ';
          this.obstaclePool.set(obs.id, mesh);
          this.obstacleGroup.add(mesh);
        }
        const f = snapshot.spline.sample(obs.s);
        const op = snapshot.spline.trackToWorld(obs.s, obs.lateral, 0);
        mesh.position.set(op.x, op.y, op.z);
        const oYaw = Math.atan2(f.tangent.x, -f.tangent.z);
        mesh.rotation.set(f.slope, -oYaw, f.bankAngle);
        mesh.visible = !(obs.hit && obs.kind !== 'ramp');
      }
      for (const [id, mesh] of this.obstaclePool) {
        if (!this.scratchAliveIds.has(id)) {
          this.disposeObstacleGroup(mesh);
          this.obstacleGroup.remove(mesh);
          this.obstaclePool.delete(id);
        }
      }

      // Emit powerslide sparks
      if (skater.powersliding && skater.grounded && !attractMode && !reducedMotion) {
        this.scratchBackDir.set(-trackFrame.tangent.x, 0.25, -trackFrame.tangent.z);
        this.scratchSparkPos.set(wp.x, wp.y + 0.12, wp.z);
        this.particles.emitSparks(this.scratchSparkPos, this.scratchBackDir, skater.slideCharge, 3);
      }

      // Update skid mark pool
      const marks = snapshot.skidMarks;
      for (let i = 0; i < this.skidPool.length; i += 1) {
        const sm = this.skidPool[i];
        if (!sm) continue;
        const m = marks[marks.length - 1 - i];
        if (!m) {
          sm.visible = false;
          continue;
        }
        sm.visible = true;
        sm.position.set(m.x, m.y, m.z);
        sm.rotation.set(0, -m.heading, 0);
      }
    }

    // Ghost skater visibility
    if (params.ghostState && params.ghostState.visible) {
      this.ghostMesh.root.visible = true;
      this.ghostMesh.root.position.copy(params.ghostState.pos);
      this.ghostMesh.root.rotation.set(0, params.ghostState.yaw, 0);
    } else {
      this.ghostMesh.root.visible = false;
    }

    this.particles.update(dt);
    this.cameraRig.update({
      width: this.width,
      height: this.height,
      dt,
      skater,
      trackFrame,
      reducedMotion,
      attractMode,
      attractPaused,
      garageMode,
      elapsedSec,
    });
    // Keep sky dome centered on camera so skater never exits sphere mid-run
    this.skyMesh.position.copy(this.cameraRig.camera.position);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.cameraRig.camera);
    }
  }

  dispose(): void {
    this.disposeComposer();
    this.clearObstaclePool();
    this.clearGroup(this.trackGroup);
    this.clearGroup(this.horizonGroup);
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.skaterMesh.dispose();
    this.ghostMesh.dispose();
    this.particles.dispose();
    this.renderer.dispose();
    this.skidGeom.dispose();
    this.skidMat.dispose();
    this.matPylon.dispose();
    this.matLaser.dispose();
    this.matLowBar.dispose();
    this.matDrone.dispose();
    this.matRamp.dispose();
    this.matGate.dispose();
  }
}
