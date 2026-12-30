import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { TrackSpline } from '../core/TrackSpline';
import { FIXED_DT, type PaletteId, type SkateStyleId, type SkaterState, type TrailStyleId } from '../core/types';
import type { ModeObstacleRender, ModeRenderSnapshot } from '../modes/MiniGameMode';
import { CameraRig } from './CameraRig';
import { ParticleSystem } from './ParticleSystem';
import { PALETTE_MAP, SkaterMesh } from './SkaterMesh';

export type BloomQuality = 'auto' | 'high' | 'low' | 'off';

const RINK_RIBBON_SEGS = 200;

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
  vec3 deepIndigo = vec3(0.022, 0.012, 0.075);
  vec3 twilightViolet = vec3(0.11, 0.032, 0.22);
  vec3 horizonMagenta = vec3(0.32, 0.055, 0.28);
  vec3 col = mix(deepIndigo, horizonMagenta, smoothstep(0.42, 0.50, h));
  col = mix(col, twilightViolet, smoothstep(0.50, 0.65, h));
  col = mix(col, deepIndigo, smoothstep(0.65, 0.94, h));

  // Crisp anti-aliased pinpoint stars (circular UV distance, no blocky squares)
  float starMask = smoothstep(0.62, 0.86, h);
  vec2 suv = dir.xz / max(0.28, abs(dir.y) + 0.15) * 26.0;
  vec2 cell = floor(suv);
  vec2 f = fract(suv) - 0.5;
  float rnd = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  if (rnd > 0.972 && dir.y > 0.12) {
    vec2 jitter = vec2(fract(rnd * 17.3) - 0.5, fract(rnd * 29.7) - 0.5) * 0.5;
    float d = length(f - jitter);
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.4 + rnd * 90.0);
    float dotStar = smoothstep(0.09, 0.015, d);
    col += vec3(0.75, 0.88, 1.0) * dotStar * starMask * twinkle * 0.72;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const SUN_FRAGMENT = `
varying vec2 vUv;
void main() {
  float y = vUv.y;
  // Calibrated retro sunset gradient — vivid amber to magenta without clipping white
  vec3 top = vec3(0.96, 0.66, 0.16);
  vec3 mid = vec3(0.92, 0.24, 0.44);
  vec3 bot = vec3(0.55, 0.05, 0.46);
  vec3 col = mix(bot, mid, smoothstep(0.0, 0.54, y));
  col = mix(col, top, smoothstep(0.46, 1.0, y));
  // Subtle vaporwave scanline cuts in lower half
  float cut = 1.0;
  if (y < 0.52) {
    float band = fract(y * 12.0);
    float width = mix(0.42, 0.06, y / 0.52);
    cut = step(width, band);
  }
  float d = length(vUv - vec2(0.5));
  float alpha = smoothstep(0.5, 0.478, d) * cut;
  gl_FragColor = vec4(col * 1.06, alpha);
}`;

const GROUND_GRID_FRAGMENT = `
varying vec3 vWorldPos;
uniform vec2 uOffset;
void main() {
  vec2 rel = vWorldPos.xz - uOffset;
  vec2 p = vWorldPos.xz * 0.14;
  vec2 g = abs(fract(p - 0.5) - 0.5) / max(vec2(0.002), fwidth(p));
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  float dist = length(rel);
  float fade = exp(-dist * 0.0068);
  vec3 base = vec3(0.028, 0.014, 0.085);
  vec3 lineCol = mix(vec3(0.68, 0.12, 0.58), vec3(0.08, 0.52, 0.72), clamp(abs(rel.x) / 110.0, 0.0, 1.0));
  vec3 col = base + lineCol * line * fade * 0.55;
  gl_FragColor = vec4(col, 1.0);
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
  private readonly groundMesh: THREE.Mesh;
  private readonly groundMat: THREE.ShaderMaterial;
  private readonly sunMesh: THREE.Mesh;
  private readonly horizonGroup = new THREE.Group();
  private readonly mountainGroup = new THREE.Group();
  private readonly trackGroup = new THREE.Group();
  private readonly rinkGroup = new THREE.Group();
  private readonly rinkDynamicGroup = new THREE.Group();
  private readonly rinkRibbonGroup = new THREE.Group();
  private lastRinkRibbonSig = '';
  private rinkTravTube: THREE.Mesh | null = null;
  private rinkTravTotalIndices = 0;
  private readonly obstacleGroup = new THREE.Group();
  private readonly skidGroup = new THREE.Group();
  private readonly garagePodiumGroup = new THREE.Group();
  private readonly garageKeyLight = new THREE.PointLight(0xfff0fa, 6.5, 16, 1.4);
  private readonly garageRimLight = new THREE.PointLight(0x00f5ff, 9.5, 16, 1.4);
  private readonly eqTowers: THREE.Mesh[] = [];
  private builtSpline: TrackSpline | null = null;
  private builtRinkKey = '';
  private lastRinkDynamicSig = '';
  private readonly scratchAliveIds = new Set<number>();
  private readonly scratchBackDir = new THREE.Vector3();
  private readonly scratchSparkPos = new THREE.Vector3();

  private readonly obstaclePool = new Map<number, THREE.Group>();
  private readonly skidPool: THREE.Mesh[] = [];
  private sparkAccum = 0;
  private readonly skidGeom = new THREE.PlaneGeometry(0.11, 1.05);
  private readonly skidTex: THREE.CanvasTexture;
  private readonly skidMat: THREE.MeshBasicMaterial;
  private readonly aoTex: THREE.CanvasTexture;
  private readonly aoMat: THREE.MeshBasicMaterial;
  private readonly aoGeom = new THREE.CircleGeometry(1, 20);
  private readonly finaleGlowTex: THREE.CanvasTexture;
  private readonly sharedTextures: ReadonlySet<THREE.Texture>;
  private readonly rampTex: THREE.CanvasTexture;
  private readonly lowBarTex: THREE.CanvasTexture;
  private readonly beatGateTex: THREE.CanvasTexture;

  // Shared obstacle materials
  private readonly matPylon: THREE.MeshStandardMaterial;
  private readonly matLaser: THREE.MeshStandardMaterial;
  private readonly matDuckFrame: THREE.MeshStandardMaterial;
  private readonly matDuckTrim: THREE.MeshBasicMaterial;
  private readonly matLowBar: THREE.MeshStandardMaterial;
  private readonly matLowBarHazard: THREE.MeshStandardMaterial;
  private readonly matDrone: THREE.MeshStandardMaterial;
  private readonly matRamp: THREE.MeshStandardMaterial;
  private readonly matGate: THREE.MeshStandardMaterial;
  private readonly matGateTrim: THREE.MeshStandardMaterial;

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
    this.renderer.toneMappingExposure = 0.99;

    this.scene.fog = new THREE.FogExp2(0x11072c, 0.0068);

    this.cameraRig = new CameraRig(this.width, this.height);

    // Lighting lifted for crisp skater silhouette & rich twilight mountains (no crushed blacks)
    const hemi = new THREE.HemisphereLight(0xaad6ff, 0xa832c4, 1.45);
    this.scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffb8ec, 1.35);
    keyLight.position.set(16, 28, 18);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x4ef4ff, 1.25);
    rimLight.position.set(-18, 12, -22);
    this.scene.add(rimLight);
    const rearFill = new THREE.DirectionalLight(0x9bc4ff, 1.15);
    rearFill.position.set(0, 9, 24);
    this.scene.add(rearFill);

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

    // Grounded dark indigo horizon grid plane beneath the mountains & highway
    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: GROUND_GRID_FRAGMENT,
      uniforms: { uOffset: { value: new THREE.Vector2(0, 0) } },
      depthWrite: true,
    });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(920, 920), this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.set(0, -3.4, -80);
    this.horizonGroup.add(this.groundMesh);

    // Vaporwave sun anchored cleanly above the horizon line
    const sunMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: SUN_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(148, 148), sunMat);
    this.sunMesh.position.set(0, 62, -350);
    this.horizonGroup.add(this.sunMesh);

    // Flanking wireframe neon mountain ranges (in dedicated group so steep downhill keeps them grounded!)
    this.buildHorizonMountains();
    this.horizonGroup.add(this.mountainGroup);
    this.scene.add(this.horizonGroup);

    // Dynamic world groups
    this.scene.add(this.trackGroup);
    this.rinkGroup.add(this.rinkRibbonGroup);
    this.rinkGroup.add(this.rinkDynamicGroup);
    this.rinkGroup.visible = false;
    this.scene.add(this.rinkGroup);
    this.scene.add(this.obstacleGroup);
    this.scene.add(this.skidGroup);

    // Sleek neon circular turntable podium for the Skate Garage showcase
    const daisBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.82, 0.16, 64),
      new THREE.MeshStandardMaterial({
        color: 0x18103e,
        emissive: 0x120a33,
        emissiveIntensity: 0.65,
        roughness: 0.58,
        metalness: 0.35,
      }),
    );
    daisBase.position.y = -0.09;
    const daisOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.58, 0.032, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
    );
    daisOuterRing.rotation.x = Math.PI / 2;
    daisOuterRing.position.y = -0.01;
    const daisInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.02, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xff2bd6 }),
    );
    daisInnerRing.rotation.x = Math.PI / 2;
    daisInnerRing.position.y = -0.005;
    const daisShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 32),
      new THREE.MeshBasicMaterial({
        color: 0x02010a,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    daisShadow.rotation.x = -Math.PI / 2;
    daisShadow.position.y = 0.006;
    this.garageKeyLight.position.set(2.4, 2.8, 3.8);
    this.garageRimLight.position.set(-2.8, 2.4, -3.4);
    this.garagePodiumGroup.add(daisBase, daisOuterRing, daisInnerRing, daisShadow, this.garageKeyLight, this.garageRimLight);
    this.garagePodiumGroup.visible = false;
    this.scene.add(this.garagePodiumGroup);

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

    // Shared obstacle materials calibrated for distinct silhouettes & zero bloom blowout
    this.matPylon = new THREE.MeshStandardMaterial({
      color: 0xff2bd6,
      emissive: 0xc01498,
      emissiveIntensity: 0.72,
      roughness: 0.28,
    });
    this.matLaser = new THREE.MeshStandardMaterial({
      color: 0xff3055,
      emissive: 0xd91032,
      emissiveIntensity: 0.72,
      roughness: 0.62,
      metalness: 0.08,
    });
    // High-contrast obsidian steel backing & bright cyan-white rim trim so duck_bar pops against pink sunset stripes
    this.matDuckFrame = new THREE.MeshStandardMaterial({
      color: 0x090418,
      emissive: 0x040210,
      emissiveIntensity: 0.25,
      roughness: 0.52,
      metalness: 0.45,
    });
    this.matDuckTrim = new THREE.MeshBasicMaterial({ color: 0xe6fbff });
    // Procedural hazard-striped neon texture for low jump barriers (kills flat specular dot!)
    const lbCanvas = document.createElement('canvas');
    lbCanvas.width = 256;
    lbCanvas.height = 64;
    const lctx = lbCanvas.getContext('2d');
    if (lctx) {
      lctx.fillStyle = '#241508';
      lctx.fillRect(0, 0, 256, 64);
      lctx.fillStyle = '#ffb800';
      for (let sx = -64; sx < 320; sx += 36) {
        lctx.beginPath();
        lctx.moveTo(sx, 64);
        lctx.lineTo(sx + 18, 64);
        lctx.lineTo(sx + 40, 0);
        lctx.lineTo(sx + 22, 0);
        lctx.closePath();
        lctx.fill();
      }
      lctx.fillStyle = '#ff3055';
      lctx.fillRect(0, 0, 256, 10);
    }
    this.lowBarTex = new THREE.CanvasTexture(lbCanvas);
    this.lowBarTex.colorSpace = THREE.SRGBColorSpace;
    this.lowBarTex.wrapS = THREE.RepeatWrapping;
    this.lowBarTex.wrapT = THREE.ClampToEdgeWrapping;

    this.matLowBar = new THREE.MeshStandardMaterial({
      color: 0xffb800,
      emissive: 0xcc8200,
      emissiveIntensity: 0.72,
      roughness: 0.62,
      metalness: 0.08,
    });
    this.matLowBarHazard = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.lowBarTex,
      emissive: 0xffffff,
      emissiveMap: this.lowBarTex,
      emissiveIntensity: 0.58,
      roughness: 0.72,
      metalness: 0.05,
    });
    this.matDrone = new THREE.MeshStandardMaterial({
      color: 0xff6b00,
      emissive: 0xff4500,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.55,
    });
    // Procedural soft-alpha streak texture for powerslide plasma marks (zero hard planks!)
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 64;
    sCanvas.height = 128;
    const sctx = sCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(32, 64, 2, 32, 64, 58);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 64, 128);
    }
    this.skidTex = new THREE.CanvasTexture(sCanvas);
    this.skidTex.colorSpace = THREE.SRGBColorSpace;
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0xff2bd6,
      map: this.skidTex,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Shared radial contact-AO shadow texture for cones, gates, ramps & barriers
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 64;
    aoCanvas.height = 64;
    const actx = aoCanvas.getContext('2d');
    if (actx) {
      const grad = actx.createRadialGradient(32, 32, 4, 32, 32, 32);
      grad.addColorStop(0, 'rgba(2,1,8,0.96)');
      grad.addColorStop(0.55, 'rgba(2,1,8,0.62)');
      grad.addColorStop(1, 'rgba(2,1,8,0)');
      actx.fillStyle = grad;
      actx.fillRect(0, 0, 64, 64);
    }
    this.aoTex = new THREE.CanvasTexture(aoCanvas);
    this.aoMat = new THREE.MeshBasicMaterial({
      map: this.aoTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.94,
    });
    this.aoGeom.rotateX(-Math.PI / 2);

    // Soft radial alpha-feathered golden glow halo for Figure Finale stage
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = 128;
    fgCanvas.height = 128;
    const fgCtx = fgCanvas.getContext('2d');
    if (fgCtx) {
      const grad = fgCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 224, 110, 0.55)');
      grad.addColorStop(0.32, 'rgba(255, 184, 40, 0.28)');
      grad.addColorStop(0.68, 'rgba(255, 140, 20, 0.08)');
      grad.addColorStop(1, 'rgba(255, 140, 0, 0.0)');
      fgCtx.fillStyle = grad;
      fgCtx.fillRect(0, 0, 128, 128);
    }
    this.finaleGlowTex = new THREE.CanvasTexture(fgCanvas);
    this.finaleGlowTex.colorSpace = THREE.SRGBColorSpace;

    // Procedural glowing launch chevron texture for jump ramps
    const rCanvas = document.createElement('canvas');
    rCanvas.width = 128;
    rCanvas.height = 128;
    const rctx = rCanvas.getContext('2d');
    if (rctx) {
      rctx.fillStyle = '#072447';
      rctx.fillRect(0, 0, 128, 128);
      rctx.strokeStyle = '#00f5ff';
      rctx.lineWidth = 10;
      for (let y = 26; y <= 110; y += 36) {
        rctx.beginPath();
        rctx.moveTo(20, y + 18);
        rctx.lineTo(64, y - 6);
        rctx.lineTo(108, y + 18);
        rctx.stroke();
      }
      rctx.strokeStyle = 'rgba(255, 184, 0, 0.8)';
      rctx.lineWidth = 4;
      rctx.strokeRect(4, 4, 120, 120);
    }
    this.rampTex = new THREE.CanvasTexture(rCanvas);
    this.rampTex.colorSpace = THREE.SRGBColorSpace;

    this.matRamp = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.rampTex,
      emissive: 0x0088bb,
      emissiveMap: this.rampTex,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      transparent: true,
      opacity: 0.94,
    });
    this.matGate = new THREE.MeshStandardMaterial({
      color: 0x20e88c,
      emissive: 0x12c978,
      emissiveIntensity: 0.85,
      roughness: 0.22,
    });
    // Crisp glowing centered pass-through chevron banner (pointing UP/THROUGH, never sideways!)
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 512;
    bgCanvas.height = 64;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      bgCtx.fillStyle = '#04231c';
      bgCtx.fillRect(0, 0, 512, 64);
      bgCtx.strokeStyle = '#39ffaa';
      bgCtx.lineWidth = 7;
      for (let x = 44; x < 490; x += 64) {
        bgCtx.beginPath();
        bgCtx.moveTo(x - 18, 44);
        bgCtx.lineTo(x, 20);
        bgCtx.lineTo(x + 18, 44);
        bgCtx.stroke();
      }
      bgCtx.fillStyle = '#a8ffda';
      bgCtx.fillRect(0, 0, 512, 5);
      bgCtx.fillRect(0, 59, 512, 5);
    }
    this.beatGateTex = new THREE.CanvasTexture(bgCanvas);
    this.beatGateTex.colorSpace = THREE.SRGBColorSpace;
    this.beatGateTex.wrapS = THREE.RepeatWrapping;
    this.beatGateTex.wrapT = THREE.ClampToEdgeWrapping;
    this.matGateTrim = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.beatGateTex,
      emissive: 0x39ffaa,
      emissiveMap: this.beatGateTex,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.1,
    });

    // Pre-allocate skid mark mesh pool
    this.skidGeom.rotateX(-Math.PI / 2);
    for (let i = 0; i < 160; i += 1) {
      const m = new THREE.Mesh(this.skidGeom, this.skidMat);
      m.visible = false;
      this.skidPool.push(m);
      this.skidGroup.add(m);
    }

    this.sharedTextures = new Set<THREE.Texture>([
      this.skidTex,
      this.aoTex,
      this.finaleGlowTex,
      this.rampTex,
      this.lowBarTex,
      this.beatGateTex,
    ]);

    this.setupComposer();
  }

  private buildHorizonMountains(): void {
    const mountainMat = new THREE.MeshBasicMaterial({
      color: 0xd938c8,
      wireframe: true,
      transparent: true,
      opacity: 0.54,
    });
    const peakFillMat = new THREE.MeshBasicMaterial({
      color: 0x1c0f45,
    });

    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 11; i += 1) {
        const radius = 38 + (i % 3) * 20;
        const height = 40 + ((i * 23) % 44);
        const cone = new THREE.ConeGeometry(radius, height, 6);
        const fill = new THREE.Mesh(cone, peakFillMat);
        const wire = new THREE.Mesh(cone, mountainMat);
        wire.scale.setScalar(1.01);
        const group = new THREE.Group();
        group.add(fill, wire);
        // Keep mountain bases sunk cleanly below ground plane (-3.4)
        group.position.set(
          side * (108 + (i % 2) * 34),
          height * 0.5 - 5.2,
          -280 + i * 28,
        );
        this.mountainGroup.add(group);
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
      this.bloomQuality === 'high' ? 0.4 : 0.34,
      0.42,
      0.68,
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
        if (obj instanceof THREE.InstancedMesh) {
          obj.dispose();
        }
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          geoms.add(obj.geometry);
          if (disposeMaterials) {
            const list = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of list) {
              mats.add(m);
              if ('map' in m && m.map instanceof THREE.Texture) texs.add(m.map);
              if ('emissiveMap' in m && m.emissiveMap instanceof THREE.Texture) texs.add(m.emissiveMap);
            }
          }
        }
      });
    }
    for (const t of texs) {
      if (this.sharedTextures.has(t)) continue;
      t.dispose();
    }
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

    // Prepend 30m lead-in deck behind s=0 so Hub screens show zero severed road cut edge
    const f0 = frames[0];
    let hasLeadIn = false;
    if (f0) {
      hasLeadIn = true;
      const hw0 = f0.width * 0.5;
      const backX = f0.pos.x - f0.tangent.x * 30;
      const backY = f0.pos.y - f0.tangent.y * 30;
      const backZ = f0.pos.z - f0.tangent.z * 30;
      const blx = backX - f0.right.x * hw0;
      const bly = backY - f0.right.y * hw0;
      const blz = backZ - f0.right.z * hw0;
      const brx = backX + f0.right.x * hw0;
      const bry = backY + f0.right.y * hw0;
      const brz = backZ + f0.right.z * hw0;
      positions.push(blx, bly, blz, brx, bry, brz);
      uvs.push(0, -3, 1, -3);
    }
    const vertOffset = hasLeadIn ? 1 : 0;
    if (hasLeadIn && count > 0) {
      indices.push(0, 1, 2, 1, 3, 2);
    }

    const bollardStations: Array<{
      px: number;
      py: number;
      pz: number;
      tx: number;
      ty: number;
      tz: number;
      yaw: number;
      side: number;
    }> = [];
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

      if (i < count - 1) {
        const a = (i + vertOffset) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }

      // Sculpted slim 3.6m neon streetlamps outside track edge every 40m (strong curve verticality & depth!)
      if (i > 0 && i % 10 === 0) {
        const fYaw = Math.atan2(f.tangent.x, -f.tangent.z);
        for (const side of [-1, 1]) {
          const postX = f.pos.x + f.right.x * (side * (hw + 2.1));
          const postY = f.pos.y + f.right.y * (side * (hw + 2.1));
          const postZ = f.pos.z + f.right.z * (side * (hw + 2.1));
          bollardStations.push({
            px: postX,
            py: postY + 1.8,
            pz: postZ,
            tx: postX - f.right.x * side * 0.25,
            ty: postY + 3.55,
            tz: postZ - f.right.z * side * 0.25,
            yaw: -fYaw,
            side,
          });
        }
      }
    }

    if (bollardStations.length > 0) {
      const collarMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.18, 0.24, 0.22, 6),
        new THREE.MeshBasicMaterial({ color: 0x3b2478 }),
        bollardStations.length,
      );
      const poleMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.08, 0.11, 3.6, 6),
        new THREE.MeshBasicMaterial({ color: 0x2a1858 }),
        bollardStations.length,
      );
      const tipMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.45, 0.14, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
        bollardStations.length,
      );
      const dummy = new THREE.Object3D();
      const cyan = new THREE.Color(0x00e5ff);
      const magenta = new THREE.Color(0xff2bd6);
      for (let b = 0; b < bollardStations.length; b += 1) {
        const st = bollardStations[b];
        if (!st) continue;
        dummy.position.set(st.px, st.py - 1.69, st.pz);
        dummy.rotation.set(0, st.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        collarMesh.setMatrixAt(b, dummy.matrix);

        dummy.position.set(st.px, st.py, st.pz);
        dummy.updateMatrix();
        poleMesh.setMatrixAt(b, dummy.matrix);

        dummy.position.set(st.tx, st.ty, st.tz);
        dummy.updateMatrix();
        tipMesh.setMatrixAt(b, dummy.matrix);
        tipMesh.setColorAt(b, st.side < 0 ? cyan : magenta);
      }
      collarMesh.instanceMatrix.needsUpdate = true;
      poleMesh.instanceMatrix.needsUpdate = true;
      tipMesh.instanceMatrix.needsUpdate = true;
      if (tipMesh.instanceColor) tipMesh.instanceColor.needsUpdate = true;
      this.trackGroup.add(collarMesh, poleMesh, tipMesh);
    }

    const roadGeom = new THREE.BufferGeometry();
    roadGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeom.setIndex(indices);
    roadGeom.computeVertexNormals();

    // Sleek matte-sheen asphalt deck with dashed cyan lane dividers (no horizontal grid bleed!)
    const gridCanvas = document.createElement('canvas');
    gridCanvas.width = 256;
    gridCanvas.height = 256;
    const gctx = gridCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#120d2f';
      gctx.fillRect(0, 0, 256, 256);

      // Subtle shoulder gradient & tactile micro-sheen asphalt grain
      const shoulder = gctx.createLinearGradient(0, 0, 256, 0);
      shoulder.addColorStop(0, 'rgba(0, 229, 255, 0.14)');
      shoulder.addColorStop(0.08, 'rgba(18, 13, 47, 0)');
      shoulder.addColorStop(0.5, 'rgba(56, 38, 110, 0.12)');
      shoulder.addColorStop(0.92, 'rgba(18, 13, 47, 0)');
      shoulder.addColorStop(1, 'rgba(255, 43, 214, 0.14)');
      gctx.fillStyle = shoulder;
      gctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 420; i += 1) {
        const px = (i * 97) % 256;
        const py = (i * 53) % 256;
        gctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,229,255,0.024)';
        gctx.fillRect(px, py, 2, 2);
      }

      // Crisp solid outer edge curb lines
      gctx.fillStyle = 'rgba(0, 229, 255, 0.78)';
      gctx.fillRect(0, 0, 5, 256);
      gctx.fillStyle = 'rgba(255, 43, 214, 0.78)';
      gctx.fillRect(251, 0, 5, 256);

      // Clean longitudinal dashed lane dividers
      gctx.fillStyle = 'rgba(0, 229, 255, 0.44)';
      for (const lx of [84, 170]) {
        gctx.fillRect(lx, 12, 4, 84);
        gctx.fillRect(lx, 140, 4, 84);
      }
      gctx.fillStyle = 'rgba(160, 132, 255, 0.25)';
      gctx.fillRect(126, 28, 3, 48);
      gctx.fillRect(126, 156, 3, 48);
    }
    const tex = new THREE.CanvasTexture(gridCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0x5c68a8,
      emissiveMap: tex,
      emissiveIntensity: 0.42,
      roughness: 0.76,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    this.trackGroup.add(new THREE.Mesh(roadGeom, roadMat));
  }

  private buildCyberRink(hw: number, hl: number): void {
    const keep = this.rinkDynamicGroup;
    const keepRibbon = this.rinkRibbonGroup;
    const geoms = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    for (let i = this.rinkGroup.children.length - 1; i >= 0; i -= 1) {
      const child = this.rinkGroup.children[i];
      if (!child || child === keep || child === keepRibbon) continue;
      child.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) {
          obj.dispose();
        }
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          geoms.add(obj.geometry);
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of list) {
            mats.add(m);
            if ('map' in m && m.map instanceof THREE.Texture) texs.add(m.map);
            if ('emissiveMap' in m && m.emissiveMap instanceof THREE.Texture) texs.add(m.emissiveMap);
          }
        }
      });
      this.rinkGroup.remove(child);
    }
    for (const g of geoms) g.dispose();
    for (const t of texs) {
      if (this.sharedTextures.has(t)) continue;
      t.dispose();
    }
    for (const m of mats) m.dispose();

    // Satin-matte dark indigo cyber-rink surface (clean readability, zero corner glare)
    const rCanvas = document.createElement('canvas');
    rCanvas.width = 512;
    rCanvas.height = 512;
    const ctx = rCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0e0a2b';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
      ctx.lineWidth = 2;
      for (let p = 0; p <= 512; p += 64) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(512, p);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 43, 214, 0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(256, 256, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.42)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 256);
      ctx.lineTo(512, 256);
      ctx.stroke();
    }
    const rTex = new THREE.CanvasTexture(rCanvas);
    rTex.colorSpace = THREE.SRGBColorSpace;
    const floorMat = new THREE.MeshStandardMaterial({
      map: rTex,
      emissive: 0x18104a,
      emissiveMap: rTex,
      emissiveIntensity: 0.78,
      roughness: 0.56,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, hl * 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.rinkGroup.add(floor);

    // Perimeter neon glass boards
    const wallH = 1.1;
    const matCyan = new THREE.MeshStandardMaterial({
      color: 0x0b364f,
      emissive: 0x008fb3,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.68,
      roughness: 0.25,
    });
    const matMag = new THREE.MeshStandardMaterial({
      color: 0x451042,
      emissive: 0xc220a8,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.68,
      roughness: 0.25,
    });
    const north = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, wallH, 0.35), matCyan);
    north.position.set(0, wallH * 0.5, -hl);
    const south = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, wallH, 0.35), matCyan);
    south.position.set(0, wallH * 0.5, hl);
    const west = new THREE.Mesh(new THREE.BoxGeometry(0.35, wallH, hl * 2), matMag);
    west.position.set(-hw, wallH * 0.5, 0);
    const east = new THREE.Mesh(new THREE.BoxGeometry(0.35, wallH, hl * 2), matMag);
    east.position.set(hw, wallH * 0.5, 0);
    this.rinkGroup.add(north, south, west, east);

    // Sculpted grounded corner arena stanchions (plinth + tapered shaft + glowing halo cap)
    const baseGeom = new THREE.CylinderGeometry(0.68, 0.85, 0.4, 8);
    baseGeom.translate(0, 0.2, 0);
    const pylonGeom = new THREE.CylinderGeometry(0.24, 0.36, 7.6, 8);
    pylonGeom.translate(0, 4.0, 0);
    const capGeom = new THREE.TorusGeometry(0.55, 0.1, 8, 20);
    capGeom.rotateX(Math.PI / 2);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x1b2452,
      emissive: 0x104568,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });
    const capMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * (hw + 0.65);
        const pz = sz * (hl + 0.65);
        const b = new THREE.Mesh(baseGeom, pylonMat);
        b.position.set(px, 0, pz);
        const p = new THREE.Mesh(pylonGeom, pylonMat);
        p.position.set(px, 0, pz);
        const c = new THREE.Mesh(capGeom, capMat);
        c.position.set(px, 7.75, pz);
        this.rinkGroup.add(b, p, c);
      }
    }

    // Procedural cyber-stadium skyline window facade texture
    const wCanvas = document.createElement('canvas');
    wCanvas.width = 64;
    wCanvas.height = 128;
    const wctx = wCanvas.getContext('2d');
    if (wctx) {
      wctx.fillStyle = '#170f3b';
      wctx.fillRect(0, 0, 64, 128);
      for (let row = 6; row < 120; row += 10) {
        for (let col = 6; col < 58; col += 12) {
          const lit = ((row * 7 + col * 13) % 11) > 4;
          if (!lit) continue;
          wctx.fillStyle =
            (row + col) % 3 === 0
              ? 'rgba(0, 229, 255, 0.42)'
              : (row * col) % 5 === 0
                ? 'rgba(255, 184, 0, 0.34)'
                : 'rgba(255, 43, 214, 0.34)';
          wctx.fillRect(col, row, 7, 4);
        }
      }
    }
    const wTex = new THREE.CanvasTexture(wCanvas);
    wTex.colorSpace = THREE.SRGBColorSpace;

    // Instanced cyber-stadium skyline towers framing the Figure arena (open dead-north gap for sun!)
    const towerAngles: number[] = [];
    const totalSlots = 32;
    for (let i = 0; i < totalSlots; i += 1) {
      const ang = (i / totalSlots) * Math.PI * 2;
      // Leave ±26° dead-north (-PI/2 = 1.5*PI) clear so vaporwave sun stays unobstructed!
      const distFromNorth = Math.abs(Math.atan2(Math.sin(ang + Math.PI * 0.5), Math.cos(ang + Math.PI * 0.5)));
      if (distFromNorth < 0.45) continue;
      towerAngles.push(ang);
    }
    const towerMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ map: wTex, fog: true }),
      towerAngles.length,
    );
    const trimMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.04, 0.14, 1.04),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true }),
      towerAngles.length,
    );
    const dummy = new THREE.Object3D();
    const cCyan = new THREE.Color(0x00c8e8);
    const cMag = new THREE.Color(0xd926b8);
    for (let i = 0; i < towerAngles.length; i += 1) {
      const ang = towerAngles[i] ?? 0;
      const rad = Math.max(hw, hl) + 22 + (i % 3) * 8;
      const w = 4.2 + (i % 4) * 1.4;
      const h = 8.5 + ((i * 13) % 16);
      const tx = Math.cos(ang) * rad * 1.25;
      const tz = Math.sin(ang) * rad * 1.05;
      dummy.position.set(tx, h * 0.5 - 2, tz);
      dummy.rotation.set(0, -ang + Math.PI * 0.5, 0);
      dummy.scale.set(w, h, 3.6);
      dummy.updateMatrix();
      towerMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, h - 2.1, tz);
      dummy.scale.set(w, 1, 3.6);
      dummy.updateMatrix();
      trimMesh.setMatrixAt(i, dummy.matrix);
      trimMesh.setColorAt(i, i % 2 === 0 ? cCyan : cMag);
    }
    towerMesh.instanceMatrix.needsUpdate = true;
    trimMesh.instanceMatrix.needsUpdate = true;
    if (trimMesh.instanceColor) trimMesh.instanceColor.needsUpdate = true;
    this.rinkGroup.add(towerMesh, trimMesh);
  }

  private syncRinkElements(snapshot: ModeRenderSnapshot, elapsedSec: number, reducedMotion = false): void {
    const stage = snapshot.figureStage;

    // Build sleek choreographed laser ribbon ONCE per routine and update draw range (zero GC churn!)
    const ribbonSig = stage ? `${stage.routineId}:${stage.pathPoints.length}:${stage.accentPrimary}` : '';
    if (ribbonSig !== this.lastRinkRibbonSig) {
      this.lastRinkRibbonSig = ribbonSig;
      this.clearGroup(this.rinkRibbonGroup);
      this.rinkTravTube = null;
      this.rinkTravTotalIndices = 0;
      if (stage && stage.pathPoints.length >= 4) {
        const allPts = stage.pathPoints.map((p) => new THREE.Vector3(p.x, 0.065, p.z));
        const curve = new THREE.CatmullRomCurve3(allPts, false);
        const aheadGeom = new THREE.TubeGeometry(curve, RINK_RIBBON_SEGS, 0.055, 6, false);
        this.rinkRibbonGroup.add(
          new THREE.Mesh(
            aheadGeom,
            new THREE.MeshBasicMaterial({
              color: new THREE.Color(stage.accentSecondary),
              transparent: true,
              opacity: 0.32,
              depthWrite: false,
            }),
          ),
        );
        const travGeom = new THREE.TubeGeometry(curve, RINK_RIBBON_SEGS, 0.085, 6, false);
        this.rinkTravTotalIndices = travGeom.index ? travGeom.index.count : 0;
        travGeom.setDrawRange(0, 0);
        const travMesh = new THREE.Mesh(
          travGeom,
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(stage.accentPrimary),
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
          }),
        );
        travMesh.position.y = 0.025;
        this.rinkTravTube = travMesh;
        this.rinkRibbonGroup.add(travMesh);
      }
    }
    if (stage && this.rinkTravTube && this.rinkTravTotalIndices > 0) {
      const radialTris = 6 * 6;
      const segsDone = Math.floor(stage.pathProgress * RINK_RIBBON_SEGS);
      this.rinkTravTube.geometry.setDrawRange(0, Math.min(this.rinkTravTotalIndices, segsDone * radialTris));
    }

    const sig = snapshot.rinkElements
      .map((el) => `${el.kind}:${el.x.toFixed(1)},${el.z.toFixed(1)}:${el.active ? 1 : 0}:${el.closed ? 1 : 0}:${el.points.length}:${Math.round(el.progress * 20)}`)
      .join('|');
    if (sig !== this.lastRinkDynamicSig) {
      this.lastRinkDynamicSig = sig;
      this.clearGroup(this.rinkDynamicGroup);

      for (const el of snapshot.rinkElements) {
        if (el.kind === 'ribbon' && !stage && el.points.length >= 2) {
          const pts = el.points.map((p) => new THREE.Vector3(p.x, 0.09, p.z));
          const first = pts[0];
          if (el.closed && first) pts.push(first.clone());
          const curve = new THREE.CatmullRomCurve3(pts, false);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 128, 0.14, 8, false),
            new THREE.MeshBasicMaterial({
              color: el.progress >= 0.8 ? 0xffb800 : 0x00e5ff,
              transparent: true,
              opacity: 0.82,
            }),
          );
          this.rinkDynamicGroup.add(tube);
        } else if (el.kind === 'launch_arc') {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(el.radius * 0.78, el.radius, 36),
            new THREE.MeshBasicMaterial({
              color: el.active ? 0xff2bd6 : 0x45204d,
              transparent: true,
              opacity: el.active ? 0.68 : 0.18,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(el.x, 0.08, el.z);
          this.rinkDynamicGroup.add(ring);
          if (el.active) {
            const inner = new THREE.Mesh(
              new THREE.RingGeometry(el.radius * 0.35, el.radius * 0.5, 32),
              new THREE.MeshBasicMaterial({
                color: 0x00e5ff,
                transparent: true,
                opacity: 0.76,
                side: THREE.DoubleSide,
              }),
            );
            inner.rotation.x = -Math.PI / 2;
            inner.position.set(el.x, 0.09, el.z);
            this.rinkDynamicGroup.add(inner);
          }
        } else if (el.kind === 'spotlight') {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(el.radius * 0.84, el.radius, 36),
            new THREE.MeshBasicMaterial({
              color: !el.active ? 0x45204d : el.progress > 0 ? 0xffb800 : 0xff2bd6,
              transparent: true,
              opacity: el.active ? 0.82 : 0.22,
              side: THREE.DoubleSide,
            }),
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(el.x, 0.09, el.z);
          this.rinkDynamicGroup.add(ring);
          if (el.active) {
            const pool = new THREE.Mesh(
              new THREE.RingGeometry(0.45, el.radius * 0.78, 40),
              new THREE.MeshBasicMaterial({
                color: el.progress > 0 ? 0xffb800 : 0xff2bd6,
                transparent: true,
                opacity: 0.24,
                side: THREE.DoubleSide,
                depthWrite: false,
              }),
            );
            pool.rotation.x = -Math.PI / 2;
            pool.position.set(el.x, 0.07, el.z);
            pool.userData['pulse'] = true;
            this.rinkDynamicGroup.add(pool);

            const inner = new THREE.Mesh(
              new THREE.RingGeometry(el.radius * 0.36, el.radius * 0.5, 36),
              new THREE.MeshBasicMaterial({
                color: el.progress > 0 ? 0xffe066 : 0xff85e6,
                transparent: true,
                opacity: 0.75,
                side: THREE.DoubleSide,
                depthWrite: false,
              }),
            );
            inner.rotation.x = -Math.PI / 2;
            inner.position.set(el.x, 0.095, el.z);
            this.rinkDynamicGroup.add(inner);

            const holoRing = new THREE.Mesh(
              new THREE.TorusGeometry(el.radius * 0.62, 0.06, 8, 40),
              new THREE.MeshBasicMaterial({
                color: el.progress > 0 ? 0xffd24d : 0xff62d6,
                transparent: true,
                opacity: 0.78,
                depthWrite: false,
              }),
            );
            holoRing.rotation.x = Math.PI / 2;
            holoRing.position.set(el.x, 0.72, el.z);
            this.rinkDynamicGroup.add(holoRing);
          }
        } else if (el.kind === 'finale') {
          const halo = new THREE.Mesh(
            new THREE.CircleGeometry(el.radius * 1.25, 56),
            new THREE.MeshBasicMaterial({
              map: this.finaleGlowTex,
              color: 0xffffff,
              transparent: true,
              opacity: el.active ? 0.62 : 0.24,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            }),
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.set(0, 0.072, 0);
          halo.userData['baseOpacity'] = el.active ? 0.62 : 0.24;
          halo.userData['pulse'] = el.active;
          this.rinkDynamicGroup.add(halo);
          const rim = new THREE.Mesh(
            new THREE.RingGeometry(el.radius * 0.92, el.radius * 0.98, 56),
            new THREE.MeshBasicMaterial({
              color: 0xffd84d,
              transparent: true,
              opacity: el.active ? 0.62 : 0.2,
              depthWrite: false,
              side: THREE.DoubleSide,
            }),
          );
          rim.rotation.x = -Math.PI / 2;
          rim.position.set(0, 0.098, 0);
          this.rinkDynamicGroup.add(rim);
          if (el.active) {
            const sunburst = new THREE.Mesh(
              new THREE.TorusGeometry(el.radius * 0.7, 0.055, 8, 56),
              new THREE.MeshBasicMaterial({
                color: 0xffe07a,
                transparent: true,
                opacity: 0.74,
                depthWrite: false,
              }),
            );
            sunburst.rotation.x = Math.PI / 2;
            sunburst.position.set(0, 0.6, 0);
            this.rinkDynamicGroup.add(sunburst);
          }
        }
      }

      // Add subtle gold spiral floor arcs for active hold cues
      if (stage) {
        for (const m of stage.cueMarkers) {
          if (m.kind !== 'hold' || !m.active) continue;
          const arc = new THREE.Mesh(
            new THREE.RingGeometry(m.radius * 0.58, m.radius * 0.86, 28),
            new THREE.MeshBasicMaterial({
              color: 0xffb800,
              transparent: true,
              opacity: 0.64,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          arc.rotation.x = -Math.PI / 2;
          arc.position.set(m.x, 0.075, m.z);
          this.rinkDynamicGroup.add(arc);
        }
      }
    }

    const beatLift = reducedMotion ? 0 : Math.max(0, 1 - snapshot.beatPhase * 4) * 0.08;
    const hitLift = stage ? stage.hitPulseStrength * 0.12 : 0;
    const pulseWave = 0.05 * Math.sin(elapsedSec * 4.2) + beatLift + hitLift;
    for (const child of this.rinkDynamicGroup.children) {
      if (child.userData['pulse'] && child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
        const base = typeof child.userData['baseOpacity'] === 'number' ? child.userData['baseOpacity'] : 0.2;
        child.material.opacity = Math.min(0.85, base + pulseWave);
      }
    }
  }

  private buildObstacleMesh(obs: ModeObstacleRender): THREE.Group {
    const g = new THREE.Group();
    const addAo = (rx: number, rz = rx, x = 0, z = 0) => {
      const s = new THREE.Mesh(this.aoGeom, this.aoMat);
      s.scale.set(rx, 1, rz);
      s.position.set(x, 0.025, z);
      g.add(s);
    };
    if (obs.kind === 'pylon') {
      addAo(obs.halfWidth * 1.65);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(obs.halfWidth * 0.72, obs.halfWidth * 0.85, 0.22, 6), this.matPylon);
      base.position.y = 0.11;
      g.add(base);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(obs.halfWidth * 0.62, obs.heightTop - 0.15, 6), this.matPylon);
      cone.position.y = obs.heightTop * 0.5 + 0.08;
      g.add(cone);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(obs.halfWidth * 0.34, obs.halfWidth * 0.42, 0.22, 6), this.matLowBar);
      collar.position.y = obs.heightTop * 0.48;
      g.add(collar);
    } else if (obs.kind === 'duck_bar') {
      addAo(obs.halfWidth * 1.15, 1.1);
      // Dark obsidian steel backing frame cuts sharply across pink-striped vaporwave sun
      const backPlate = new THREE.Mesh(
        new THREE.BoxGeometry(obs.halfWidth * 2 + 0.14, 0.58, 0.22),
        this.matDuckFrame,
      );
      backPlate.position.set(0, obs.heightBottom + 0.26, -0.04);
      g.add(backPlate);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, 0.34, 0.36), this.matLaser);
      beam.position.y = obs.heightBottom + 0.22;
      g.add(beam);
      // Crisp cyan-white top & bottom framing strips for instant high-speed readability
      for (const ty of [obs.heightBottom - 0.02, obs.heightBottom + 0.54]) {
        const edgeTrim = new THREE.Mesh(
          new THREE.BoxGeometry(obs.halfWidth * 2 + 0.18, 0.075, 0.42),
          this.matDuckTrim,
        );
        edgeTrim.position.y = ty;
        g.add(edgeTrim);
      }
      const topBack = new THREE.Mesh(
        new THREE.BoxGeometry(obs.halfWidth * 2 + 0.12, 0.34, 0.22),
        this.matDuckFrame,
      );
      topBack.position.set(0, obs.heightTop - 0.12, -0.04);
      g.add(topBack);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, 0.22, 0.28), this.matLaser);
      topBeam.position.y = obs.heightTop - 0.12;
      g.add(topBeam);
      // Downward warning chevron spikes clearly signaling "DUCK UNDER" (sits proud of edgeTrim)
      for (const sx of [-obs.halfWidth * 0.55, 0, obs.halfWidth * 0.55]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.46, 4), this.matLowBar);
        spike.rotation.x = Math.PI;
        spike.position.set(sx, obs.heightBottom + 0.66, 0.22);
        g.add(spike);
      }
      for (const side of [-1, 1]) {
        addAo(0.55, 0.55, side * (obs.halfWidth - 0.16), 0);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, obs.heightTop, 0.34), this.matPylon);
        post.position.set(side * (obs.halfWidth - 0.16), obs.heightTop * 0.5, 0);
        g.add(post);
      }
    } else if (obs.kind === 'low_bar') {
      addAo(obs.halfWidth * 1.38, 1.55);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(obs.halfWidth * 2, obs.heightTop, 0.42),
        [
          this.matLowBar,
          this.matLowBar,
          this.matLowBar,
          this.matLowBar,
          this.matLowBarHazard,
          this.matLowBarHazard,
        ],
      );
      bar.position.y = obs.heightTop * 0.5;
      g.add(bar);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2 + 0.06, 0.14, 0.46), this.matLaser);
      trim.position.y = obs.heightTop;
      g.add(trim);
    } else if (obs.kind === 'drone') {
      addAo(1.1);
      const yMid = (obs.heightBottom + obs.heightTop) * 0.5;
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), this.matDrone);
      body.position.y = yMid;
      g.add(body);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 6, 18), this.matLaser);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = yMid;
      g.add(ring);
      const ringV = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.06, 6, 18), this.matLowBar);
      ringV.position.y = yMid;
      g.add(ringV);
    } else if (obs.kind === 'ramp') {
      addAo(obs.halfWidth * 1.08, 1.9);
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2, 0.2, 3.2), this.matRamp);
      wedge.position.y = 0.32;
      wedge.rotation.x = 0.22;
      g.add(wedge);
    } else if (obs.kind === 'beat_gate' || obs.kind === 'slalom') {
      const colorMat = obs.kind === 'slalom' ? this.matLowBar : this.matGate;
      for (const side of [-1, 1]) {
        const px = side * obs.halfWidth;
        addAo(0.92, 0.92, px, 0);
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.24, 8), colorMat);
        plinth.position.set(px, 0.12, 0);
        g.add(plinth);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 3.5, 8), colorMat);
        post.position.set(px, 1.75, 0);
        g.add(post);
      }
      if (obs.kind === 'beat_gate') {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2 + 0.36, 0.34, 0.24), [
          this.matGate,
          this.matGate,
          this.matGate,
          this.matGate,
          this.matGateTrim,
          this.matGateTrim,
        ]);
        arch.position.y = 3.52;
        g.add(arch);
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(obs.halfWidth * 1.9, 0.2), this.matGate);
        strip.rotation.x = -Math.PI / 2;
        strip.position.y = 0.04;
        g.add(strip);
      } else {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(obs.halfWidth * 2 + 0.36, 0.22, 0.22), colorMat);
        arch.position.y = 3.5;
        g.add(arch);
      }
    }
    return g;
  }

  private disposeObstacleGroup(group: THREE.Group): void {
    const geoms = new Set<THREE.BufferGeometry>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry !== this.aoGeom) geoms.add(obj.geometry);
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
    resultsMode?: boolean;
    reducedMotion: boolean;
    emittingVfx?: boolean;
    ghostState?: { pos: THREE.Vector3; yaw: number; visible: boolean; pose?: number };
  }): void {
    const { dt, elapsedSec, skater, snapshot, attractMode, attractPaused, garageMode, reducedMotion } = params;
    const emitVfx = params.emittingVfx !== false && !attractMode && !reducedMotion;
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

    if (snapshot.mode === 'figure') {
      const rKey = `${snapshot.rinkHalfWidth}x${snapshot.rinkHalfLength}`;
      if (rKey !== this.builtRinkKey) {
        this.builtRinkKey = rKey;
        this.lastRinkDynamicSig = '';
        this.buildCyberRink(snapshot.rinkHalfWidth, snapshot.rinkHalfLength);
      }
    }

    // Place skater mesh in world coordinates
    const trackFrame = snapshot.spline ? snapshot.spline.sample(skater.s) : null;
    for (const t of this.skaterMesh.getTrailObjects()) {
      t.visible = !garageMode;
    }
    this.garagePodiumGroup.visible = garageMode;
    if (garageMode) {
      this.skaterMesh.root.position.set(0, 0, 0);
      this.skaterMesh.root.rotation.set(0, 0, 0);
      this.skaterMesh.setGroundSlope(0, 0);
      // Drive athletic mid-push inline showcase pose (uL ≈ 0.58: bent glide right knee, lateral left push) without mutating trails
      this.skaterMesh.updatePose(
        {
          ...skater,
          pose: 'stride',
          y: 0,
          speed: 20,
          grounded: true,
          ducking: false,
          powersliding: false,
          flowActive: false,
          wipeoutTimer: 0,
          leanAngle: 0.08,
          airSpinRad: 0,
          totalAirSpinDeg: 0,
          stridePhase: Math.PI * 1.16,
          slideCharge: 0,
        },
        0.35,
        false,
        FIXED_DT,
        true,
      );
      this.horizonGroup.position.set(0, 0, 0);
      this.groundMesh.position.y = -0.02;
      this.mountainGroup.position.y = 0;
      this.sunMesh.position.y = 62;
      const uOff = this.groundMat.uniforms['uOffset'];
      if (uOff && uOff.value instanceof THREE.Vector2) {
        uOff.value.set(0, 0);
      }
      this.trackGroup.visible = false;
      this.rinkGroup.visible = false;
      this.obstacleGroup.visible = false;
      this.skidGroup.visible = false;
      this.garagePodiumGroup.visible = true;
    } else if (snapshot.mode === 'figure') {
      this.trackGroup.visible = false;
      this.obstacleGroup.visible = false;
      this.rinkGroup.visible = true;
      this.skidGroup.visible = true;
      this.garagePodiumGroup.visible = false;

      this.skaterMesh.root.position.set(skater.x, skater.y, skater.z);
      this.skaterMesh.root.rotation.set(0, -skater.heading, 0);
      this.skaterMesh.setGroundSlope(0, 0);
      this.skaterMesh.updatePose(skater, snapshot.beatPhase, true, dt);
      // Showcase iconic synthwave sun & mountains behind the arena skyline
      this.horizonGroup.position.set(0, -1.6, -135);
      this.groundMesh.position.y = -3.4;
      this.mountainGroup.position.y = 0;
      this.sunMesh.position.y = 54;
      const uOff = this.groundMat.uniforms['uOffset'];
      if (uOff && uOff.value instanceof THREE.Vector2) {
        uOff.value.set(0, 0);
      }
      this.syncRinkElements(snapshot, elapsedSec, reducedMotion);

      // Emit sparks at a fixed 60 Hz cadence so >= 120 Hz displays never wrap the 420-slot pool
      this.sparkAccum += dt;
      const danceEmit =
        skater.powersliding ||
        skater.danceMove === 'hydroblade' ||
        skater.danceMove === 'spiral' ||
        skater.danceMove === 'finale_pose';
      if (danceEmit && skater.grounded && emitVfx && this.sparkAccum >= 1 / 60) {
        this.sparkAccum = Math.min(this.sparkAccum - 1 / 60, 1 / 60);
        this.scratchBackDir.set(-Math.sin(skater.heading), 0.25, Math.cos(skater.heading));
        this.scratchSparkPos.set(skater.x, skater.y + 0.12, skater.z);
        const charge = skater.danceMove === 'finale_pose' ? 1.0 : Math.max(0.55, skater.slideCharge);
        this.particles.emitSparks(this.scratchSparkPos, this.scratchBackDir, charge, charge >= 0.8 ? 7 : 5);
      } else if (!danceEmit) {
        this.sparkAccum = 0;
      }

      const marks = snapshot.skidMarks;
      for (let i = 0; i < this.skidPool.length; i += 1) {
        const sm = this.skidPool[i];
        if (!sm) continue;
        const m = marks[marks.length - 1 - i];
        if (!m) {
          sm.visible = false;
          continue;
        }
        const ageFade = Math.max(0.25, 1 - i / 120);
        sm.visible = true;
        sm.position.set(m.x, m.y + 0.015, m.z);
        sm.rotation.set(0, -m.heading, 0);
        sm.scale.set(ageFade, 1, 0.8 + ageFade * 0.45);
      }
    } else if (snapshot.spline && trackFrame) {
      this.trackGroup.visible = true;
      this.rinkGroup.visible = false;
      this.obstacleGroup.visible = true;
      this.skidGroup.visible = true;
      this.garagePodiumGroup.visible = false;

      const wp = snapshot.spline.trackToWorld(skater.s, skater.lateral, skater.y);
      this.skaterMesh.root.position.set(wp.x, wp.y, wp.z);
      const yaw = Math.atan2(trackFrame.tangent.x, -trackFrame.tangent.z);
      this.skaterMesh.root.rotation.set(0, -yaw, 0);
      this.skaterMesh.setGroundSlope(trackFrame.slope, trackFrame.bankAngle);
      this.skaterMesh.updatePose(skater, snapshot.beatPhase, true, dt);

      // Anchor horizon 1:1 horizontally & vertically; sink canyon floor & mountains TOGETHER on steep downhill descents
      this.horizonGroup.position.set(wp.x, wp.y, wp.z);
      const downhillDrop = snapshot.mode === 'downhill' ? -58 : 0;
      this.groundMesh.position.y = -3.4 + downhillDrop;
      this.mountainGroup.position.y = downhillDrop;
      this.sunMesh.position.y = snapshot.mode === 'downhill' ? 28 : 62;
      const uOff = this.groundMat.uniforms['uOffset'];
      if (uOff && uOff.value instanceof THREE.Vector2) {
        uOff.value.set(wp.x, wp.z);
      }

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
        mesh.rotation.set(f.slope, -oYaw, -f.bankAngle);
        mesh.visible =
          !(obs.hit && obs.kind !== 'ramp') &&
          !(obs.kind === 'beat_gate' && obs.s - skater.s < -0.4);
      }
      for (const [id, mesh] of this.obstaclePool) {
        if (!this.scratchAliveIds.has(id)) {
          this.disposeObstacleGroup(mesh);
          this.obstacleGroup.remove(mesh);
          this.obstaclePool.delete(id);
        }
      }

      // Emit crisp directional powerslide sparks (fixed 60 Hz cadence) + high-speed wind streaks
      this.sparkAccum += dt;
      if (skater.powersliding && skater.grounded && emitVfx) {
        if (this.sparkAccum >= 1 / 60) {
          this.sparkAccum = Math.min(this.sparkAccum - 1 / 60, 1 / 60);
          this.scratchBackDir.set(-trackFrame.tangent.x, 0.25, -trackFrame.tangent.z);
          this.scratchSparkPos.set(wp.x, wp.y + 0.12, wp.z);
          this.particles.emitSparks(this.scratchSparkPos, this.scratchBackDir, skater.slideCharge, skater.slideCharge >= 0.7 ? 8 : 6);
        }
      } else if ((skater.snapBoostTimer > 0 || skater.speed >= 26) && emitVfx) {
        if (this.sparkAccum >= 1 / 60) {
          this.sparkAccum = Math.min(this.sparkAccum - 1 / 60, 1 / 60);
          const boost = skater.snapBoostTimer > 0;
          const streakColor = boost ? 0xffb800 : 0x00e5ff;
          const count = boost ? 2 : 1;
          for (let k = 0; k < count; k += 1) {
            this.scratchSparkPos.set(
              wp.x + (Math.random() - 0.5) * 8.5,
              wp.y + 0.7 + Math.random() * 2.5,
              wp.z + (Math.random() - 0.5) * 2.0,
            );
            this.scratchBackDir.set(trackFrame.tangent.x, trackFrame.tangent.y, trackFrame.tangent.z);
            this.particles.emitSpeedStreak(this.scratchSparkPos, this.scratchBackDir, streakColor);
          }
        }
      } else {
        this.sparkAccum = 0;
      }

      // Update soft longitudinal plasma skid streaks oriented along each mark's own travel tangent & slope
      const marks = snapshot.skidMarks;
      const trackYaw = Math.atan2(trackFrame.tangent.x, -trackFrame.tangent.z);
      for (let i = 0; i < this.skidPool.length; i += 1) {
        const sm = this.skidPool[i];
        if (!sm) continue;
        const idx = marks.length - 1 - i;
        const m = marks[idx];
        if (!m) {
          sm.visible = false;
          continue;
        }
        const prev = marks[idx - 1];
        let segYaw = trackYaw;
        let segSlope = trackFrame.slope;
        if (prev) {
          const dx = m.x - prev.x;
          const dy = m.y - prev.y;
          const dz = m.z - prev.z;
          const hDist = Math.hypot(dx, dz);
          if (hDist > 0.05 && hDist < 8.0) {
            segYaw = Math.atan2(dx, -dz);
            segSlope = Math.atan2(dy, hDist);
          }
        }
        const ageFade = Math.max(0.25, 1 - i / 120);
        sm.visible = true;
        sm.position.set(m.x, m.y + 0.02, m.z);
        sm.rotation.order = 'YXZ';
        sm.rotation.set(segSlope, -segYaw, 0);
        sm.scale.set(ageFade, 1, 0.8 + ageFade * 0.45);
      }
    }

    // Ghost skater visibility, proximity fade (keeps hero silhouette clean), & pose animation
    if (params.ghostState && params.ghostState.visible) {
      this.ghostMesh.root.visible = true;
      this.ghostMesh.root.position.copy(params.ghostState.pos);
      this.ghostMesh.root.rotation.set(0, params.ghostState.yaw, 0);
      // Ghost proximity fade (fade out cleanly when overlapping hero in Figure rink)
      const ghostDist = params.ghostState.pos.distanceTo(this.skaterMesh.root.position);
      const tProx = Math.max(0, Math.min(1, (ghostDist - 2.2) / 3.8));
      const baseScale = snapshot.mode === 'figure' ? 0.55 : 1.0;
      this.ghostMesh.setGhostOpacityScale((snapshot.mode === 'figure' ? tProx : 0.22 + 0.78 * tProx) * baseScale);
      if (params.ghostState.pose !== undefined) {
        this.ghostMesh.applyPoseCode(params.ghostState.pose, elapsedSec * 5.8);
      }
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
      resultsMode: params.resultsMode,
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
    this.clearGroup(this.rinkRibbonGroup);
    this.clearGroup(this.rinkDynamicGroup);
    this.clearGroup(this.rinkGroup);
    this.clearGroup(this.mountainGroup);
    this.clearGroup(this.horizonGroup);
    this.clearGroup(this.garagePodiumGroup);
    this.garageKeyLight.dispose();
    this.garageRimLight.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.groundMat.dispose();
    this.skaterMesh.dispose();
    this.ghostMesh.dispose();
    this.particles.dispose();
    this.renderer.dispose();
    this.skidGeom.dispose();
    this.skidMat.dispose();
    this.skidTex.dispose();
    this.aoGeom.dispose();
    this.aoMat.dispose();
    this.aoTex.dispose();
    this.finaleGlowTex.dispose();
    this.rampTex.dispose();
    this.lowBarTex.dispose();
    this.beatGateTex.dispose();
    this.matPylon.dispose();
    this.matLaser.dispose();
    this.matDuckFrame.dispose();
    this.matDuckTrim.dispose();
    this.matLowBar.dispose();
    this.matLowBarHazard.dispose();
    this.matDrone.dispose();
    this.matRamp.dispose();
    this.matGate.dispose();
    this.matGateTrim.dispose();
  }
}
