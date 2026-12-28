import * as THREE from 'three';
import { tungstenLutSample, type RenderQuality } from './renderQuality.ts';

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  return { canvas, ctx };
}

function canvasTexture(canvas: HTMLCanvasElement, srgb: boolean, quality: RenderQuality): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = quality.anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Weave normal plus faint stain/wear so the felt is not a flat green sheet. */
export function buildFeltDetailMaps(quality: RenderQuality): {
  normal: THREE.CanvasTexture;
  wear: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = quality.textureSize;
  const normal = makeCanvas(size);
  const wear = makeCanvas(size);
  const rough = makeCanvas(size);
  const nrm = normal.ctx.createImageData(size, size);
  const wr = wear.ctx.createImageData(size, size);
  const rg = rough.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const weave = Math.sin(x * 0.55) * 0.5 + Math.sin(y * 0.62) * 0.5;
      const fiber = hash(x * 0.37, y * 0.41) - 0.5;
      const nx = weave * 0.35 + fiber * 0.25;
      const ny = Math.cos(y * 0.48) * 0.28 + fiber * 0.2;
      nrm.data[i] = Math.round(128 + nx * 70);
      nrm.data[i + 1] = Math.round(128 + ny * 70);
      nrm.data[i + 2] = 255;
      nrm.data[i + 3] = 255;
      const stain = hash(Math.floor(x / 18), Math.floor(y / 16));
      const ring = Math.abs(Math.sin(x * 0.01 + y * 0.013)) ;
      const dark = stain > 0.82 ? 28 : stain > 0.7 ? 12 : 0;
      wr.data[i] = 18 + dark;
      wr.data[i + 1] = 28 + dark * 0.4;
      wr.data[i + 2] = 16;
      wr.data[i + 3] = Math.round(18 + dark * 1.4 + ring * 8);
      const r = 210 + Math.round(fiber * 18) - (stain > 0.8 ? 16 : 0);
      rg.data[i] = r;
      rg.data[i + 1] = r;
      rg.data[i + 2] = r;
      rg.data[i + 3] = 255;
    }
  }
  normal.ctx.putImageData(nrm, 0, 0);
  wear.ctx.putImageData(wr, 0, 0);
  rough.ctx.putImageData(rg, 0, 0);
  const normalTex = canvasTexture(normal.canvas, false, quality);
  normalTex.repeat.set(7, 4);
  const wearTex = canvasTexture(wear.canvas, true, quality);
  wearTex.repeat.set(1, 1);
  wearTex.wrapS = wearTex.wrapT = THREE.ClampToEdgeWrapping;
  const roughTex = canvasTexture(rough.canvas, false, quality);
  roughTex.repeat.set(6, 3);
  return { normal: normalTex, wear: wearTex, roughness: roughTex };
}

export function buildPaperGrain(quality: RenderQuality): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const size = Math.min(256, quality.textureSize);
  const normal = makeCanvas(size);
  const rough = makeCanvas(size);
  const nrm = normal.ctx.createImageData(size, size);
  const rg = rough.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const g = hash(x, y) - 0.5;
      nrm.data[i] = Math.round(128 + g * 36);
      nrm.data[i + 1] = Math.round(128 + (hash(x + 3, y + 7) - 0.5) * 36);
      nrm.data[i + 2] = 255;
      nrm.data[i + 3] = 255;
      const edge = x < 6 || y < 6 || x > size - 7 || y > size - 7;
      const r = edge ? 210 : 78 + Math.round(g * 20);
      rg.data[i] = r;
      rg.data[i + 1] = r;
      rg.data[i + 2] = r;
      rg.data[i + 3] = 255;
    }
  }
  normal.ctx.putImageData(nrm, 0, 0);
  rough.ctx.putImageData(rg, 0, 0);
  return {
    normal: canvasTexture(normal.canvas, false, quality),
    roughness: canvasTexture(rough.canvas, false, quality),
  };
}

export function buildLeatherMaps(quality: RenderQuality): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const size = Math.min(512, quality.textureSize);
  const normal = makeCanvas(size);
  const rough = makeCanvas(size);
  const nrm = normal.ctx.createImageData(size, size);
  const rg = rough.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const stitch = Math.abs((x % 28) - 14) < 1.2 || Math.abs((y % 36) - 18) < 1.1;
      const pore = hash(x * 0.8, y * 0.8) - 0.5;
      nrm.data[i] = Math.round(128 + (stitch ? 40 : pore * 22));
      nrm.data[i + 1] = Math.round(128 + (stitch ? -28 : pore * 18));
      nrm.data[i + 2] = 255;
      nrm.data[i + 3] = 255;
      const r = stitch ? 150 : 92 + Math.round(pore * 24);
      rg.data[i] = r;
      rg.data[i + 1] = r;
      rg.data[i + 2] = r;
      rg.data[i + 3] = 255;
    }
  }
  normal.ctx.putImageData(nrm, 0, 0);
  rough.ctx.putImageData(rg, 0, 0);
  const normalTex = canvasTexture(normal.canvas, false, quality);
  normalTex.repeat.set(3, 2);
  const roughTex = canvasTexture(rough.canvas, false, quality);
  roughTex.repeat.set(3, 2);
  return { normal: normalTex, roughness: roughTex };
}

export function buildChipMaps(quality: RenderQuality): {
  edgeNormal: THREE.CanvasTexture;
  faceRoughness: THREE.CanvasTexture;
  edgeRoughness: THREE.CanvasTexture;
} {
  const size = Math.min(256, quality.textureSize);
  const edge = makeCanvas(size);
  const face = makeCanvas(size);
  const side = makeCanvas(size);
  edge.ctx.fillStyle = '#8080ff';
  edge.ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 18; i++) {
    const y = Math.round((i + 0.5) * (size / 18));
    edge.ctx.fillStyle = i % 2 === 0 ? '#9a78ff' : '#6870e0';
    edge.ctx.fillRect(0, y, size, 2);
  }
  face.ctx.fillStyle = '#3a3a3a';
  face.ctx.fillRect(0, 0, size, size);
  side.ctx.fillStyle = '#b0b0b0';
  side.ctx.fillRect(0, 0, size, size);
  return {
    edgeNormal: canvasTexture(edge.canvas, false, quality),
    faceRoughness: canvasTexture(face.canvas, false, quality),
    edgeRoughness: canvasTexture(side.canvas, false, quality),
  };
}

export function buildTungstenLut(size = 16): THREE.Data3DTexture {
  const data = new Uint8Array(size * size * size * 4);
  let p = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const sample = tungstenLutSample(r / (size - 1), g / (size - 1), b / (size - 1));
        data[p++] = Math.round(sample.r * 255);
        data[p++] = Math.round(sample.g * 255);
        data[p++] = Math.round(sample.b * 255);
        data[p++] = 255;
      }
    }
  }
  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

const FRESNEL_PARS = `
  varying vec3 vTableWorldNormal;
  varying vec3 vTableWorldPos;
`;

/** Soft rim on card edges and chip rims so they separate from the felt. */
export function applyRimLight(mat: THREE.MeshStandardMaterial, strength = 0.22): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rimStrength = { value: strength };
    shader.uniforms.rimColor = { value: new THREE.Color(0xffe2b0) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FRESNEL_PARS}`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vTableWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
         vTableWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float rimStrength;
         uniform vec3 rimColor;
         varying vec3 vTableWorldNormal;
         varying vec3 vTableWorldPos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `float rim = pow(1.0 - clamp(dot(normalize(vTableWorldNormal), normalize(cameraPosition - vTableWorldPos)), 0.0, 1.0), 2.4);
         gl_FragColor.rgb += rimColor * rim * rimStrength;
         #include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `rim-${strength}`;
  mat.needsUpdate = true;
}

/** Wrap lighting so the first-person hands keep a soft skin falloff. */
export function applySkinWrap(mat: THREE.MeshPhysicalMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
       float wrap = 0.42;
       reflectedLight.directDiffuse += vec3(0.18, 0.07, 0.04) * wrap;`
    );
  };
  mat.customProgramCacheKey = () => 'skin-wrap';
  mat.needsUpdate = true;
}

export const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    grain: { value: 0.03 },
    vignette: { value: 0.2 },
    time: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float grain;
    uniform float vignette;
    uniform float time;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7)) + time) * 43758.5453);
    }
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float n = hash(vUv * vec2(1920.0, 1080.0)) - 0.5;
      color.rgb += n * grain;
      vec2 vc = vUv * 2.0 - 1.0;
      float vig = smoothstep(1.35, 0.35, dot(vc, vc));
      color.rgb *= mix(1.0, vig, vignette);
      gl_FragColor = color;
    }
  `,
};
