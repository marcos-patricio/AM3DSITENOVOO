'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { Grid3X3, RotateCcw, Eye, Box, Loader2 } from 'lucide-react';
import type { CadPartMesh } from '@/lib/studio/cad/types';
import { FILAMENT_PRESETS } from '@/lib/studio/constants';

export interface Model3DViewerProps {
  parts?: CadPartMesh[];
  modelUrl?: string | null;
  modelFormat?: 'stl' | '3mf';
  dark?: boolean;
  heightClassName?: string;
  activeColor?: string;
  onColorChange?: (hex: string) => void;
  showColorPicker?: boolean;
  boundsLabel?: string;
}

type ViewPreset = 'iso' | 'top' | 'front' | 'side';

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }
  });
}

export default function Model3DViewer({
  parts,
  modelUrl,
  modelFormat = 'stl',
  dark = false,
  heightClassName = 'h-[360px] md:h-[480px]',
  activeColor = '#f97316',
  onColorChange,
  showColorPicker = true,
  boundsLabel,
}: Model3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const singleMeshMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const [wireframe, setWireframe] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [measuredDims, setMeasuredDims] = useState<string | null>(null);

  const cameraDistanceRef = useRef(95);
  const targetPointRef = useRef(new THREE.Vector3(0, 0, 0));

  const applyViewPreset = (preset: ViewPreset) => {
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;
    const d = cameraDistanceRef.current;
    const t = targetPointRef.current;

    if (preset === 'iso') cam.position.set(t.x + d * 0.72, t.y + d * 0.65, t.z + d * 0.78);
    if (preset === 'top') cam.position.set(t.x, t.y + d * 1.15, t.z + 0.01);
    if (preset === 'front') cam.position.set(t.x, t.y + d * 0.16, t.z + d * 1.15);
    if (preset === 'side') cam.position.set(t.x + d * 1.15, t.y + d * 0.16, t.z);

    controls.target.copy(t);
    controls.update();
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(dark ? '#111114' : '#f4f4f6');

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 360;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 2000);
    camera.position.set(70, 62, 76);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setLoadError('Visualização 3D indisponível neste navegador. Você pode baixar os arquivos normalmente.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
    dirLight.position.set(60, 110, 75);
    scene.add(dirLight);
    scene.add(new THREE.AmbientLight(0xffffff, 0.45));

    const grid = new THREE.GridHelper(
      220,
      22,
      dark ? 0xffad47 : 0xf97316,
      dark ? 0x2c2c34 : 0xd4d4d8
    );
    grid.position.y = -0.02;
    scene.add(grid);
    gridRef.current = grid;

    const group = new THREE.Group();
    scene.add(group);
    modelGroupRef.current = group;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 550;
    controls.minDistance = 12;
    controlsRef.current = controls;

    let rafId = 0;
    let lastTime = performance.now();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Keep smooth damped controls frame-independent
      controls.dampingFactor = THREE.MathUtils.damp(controls.dampingFactor, 0.08, 12, dt);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      disposeObject3D(group);
      envTex.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
  }, [dark]);

  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group) return;
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.wireframe = wireframe;
      }
    });
  }, [wireframe]);

  useEffect(() => {
    if (singleMeshMatRef.current) {
      singleMeshMatRef.current.color.set(activeColor);
    }
  }, [activeColor]);

  // Helper to center & rest Z-up CAD mesh flat onto Three.js Y-up print bed (y=0)
  const fitAndCenterGroup = (group: THREE.Group, rotateZUpToYUp: boolean) => {
    if (rotateZUpToYUp) {
      group.rotation.x = -Math.PI / 2;
    } else {
      group.rotation.x = 0;
    }
    group.position.set(0, 0, 0);
    group.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      group.position.set(-center.x, -box.min.y, -center.z);
      group.updateMatrixWorld(true);

      setMeasuredDims(`${size.x.toFixed(1)} × ${size.z.toFixed(1)} × ${size.y.toFixed(1)} mm`);

      const maxDim = Math.max(size.x, size.y, size.z, 20);
      cameraDistanceRef.current = maxDim * 1.85;
      targetPointRef.current.set(0, size.y * 0.42, 0);
      applyViewPreset('iso');
    }
  };

  // Load procedural Manifold parts
  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group || !parts) return;

    disposeObject3D(group);
    group.clear();
    singleMeshMatRef.current = null;

    for (const part of parts) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(part.normals, 3));
      geom.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geom.computeBoundingBox();

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(part.color || activeColor),
        roughness: 0.42,
        metalness: 0.08,
        wireframe,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = part.name;
      group.add(mesh);
    }

    fitAndCenterGroup(group, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts]);

  // Load remote signed STL / 3MF file
  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group || !modelUrl) return;

    let cancelled = false;
    setLoadingFile(true);
    setLoadError(null);

    (async () => {
      try {
        if (modelFormat === '3mf') {
          const loader = new ThreeMFLoader();
          const loaded = await loader.loadAsync(modelUrl);
          if (cancelled) {
            disposeObject3D(loaded);
            return;
          }
          disposeObject3D(group);
          group.clear();
          singleMeshMatRef.current = null;
          group.add(loaded);
          fitAndCenterGroup(group, true);
        } else {
          const loader = new STLLoader();
          const geom = await loader.loadAsync(modelUrl);
          if (cancelled) {
            geom.dispose();
            return;
          }
          geom.computeVertexNormals();
          disposeObject3D(group);
          group.clear();
          const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(activeColor),
            roughness: 0.42,
            metalness: 0.08,
            wireframe,
          });
          singleMeshMatRef.current = mat;
          group.add(new THREE.Mesh(geom, mat));
          fitAndCenterGroup(group, true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Não foi possível renderizar o arquivo 3D.');
        }
      } finally {
        if (!cancelled) setLoadingFile(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl, modelFormat]);

  const barBg = dark
    ? 'bg-[#1a1a1f]/90 border-white/10 text-white'
    : 'bg-white/90 border-gray-200 text-gray-800';

  const btnCls = dark
    ? 'px-2 py-1 rounded-lg text-[11px] font-medium hover:bg-white/10 text-white/80 hover:text-white transition-colors'
    : 'px-2 py-1 rounded-lg text-[11px] font-medium hover:bg-orange-50 text-gray-600 hover:text-primary transition-colors';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border ${
        dark ? 'border-white/10 bg-[#111114]' : 'border-gray-200 bg-[#f4f4f6]'
      } ${heightClassName}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top overlay: Dimensions & Camera presets */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md ${barBg}`}>
          <Box className="h-3.5 w-3.5 text-primary" />
          <span>{boundsLabel || measuredDims || 'Escala Real (mm)'}</span>
        </div>

        <div className={`pointer-events-auto flex items-center gap-0.5 rounded-xl border p-1 backdrop-blur-md ${barBg}`}>
          <button type="button" onClick={() => applyViewPreset('iso')} className={btnCls} title="Vista Isométrica">
            Iso
          </button>
          <button type="button" onClick={() => applyViewPreset('top')} className={btnCls} title="Vista Superior">
            Topo
          </button>
          <button type="button" onClick={() => applyViewPreset('front')} className={btnCls} title="Vista Frontal">
            Frente
          </button>
          <button type="button" onClick={() => applyViewPreset('side')} className={btnCls} title="Vista Lateral">
            Lado
          </button>
          <span className={dark ? 'mx-0.5 h-3.5 w-px bg-white/10' : 'mx-0.5 h-3.5 w-px bg-gray-200'} />
          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            className={`${btnCls} ${wireframe ? 'text-primary font-bold' : ''}`}
            title="Alternar Wireframe"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`${btnCls} ${showGrid ? 'text-primary font-bold' : ''}`}
            title="Alternar Mesa / Grid"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyViewPreset('iso')}
            className={btnCls}
            title="Resetar Câmera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Filament color preview selector for single STL */}
      {showColorPicker && !parts && (
        <div className={`absolute bottom-3 left-3 flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 backdrop-blur-md ${barBg}`}>
          <span className="text-[10px] uppercase tracking-wider opacity-60 mr-1">Cor STL</span>
          {FILAMENT_PRESETS.slice(0, 6).map((preset) => (
            <button
              key={preset.hex}
              type="button"
              title={preset.name}
              onClick={() => onColorChange?.(preset.hex)}
              className={`h-4 w-4 rounded-full border transition-transform ${
                activeColor.toLowerCase() === preset.hex.toLowerCase()
                  ? 'scale-125 border-primary ring-2 ring-primary/30'
                  : 'border-white/30'
              }`}
              style={{ backgroundColor: preset.hex }}
            />
          ))}
        </div>
      )}

      {loadingFile && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 text-white backdrop-blur-xs">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="mt-2 text-xs font-medium">Carregando malha 3D...</p>
        </div>
      )}

      {loadError && (
        <div className="absolute bottom-3 right-3 rounded-xl border border-red-500/30 bg-red-950/85 px-3 py-1.5 text-[11px] text-red-100">
          {loadError}
        </div>
      )}
    </div>
  );
}
