import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, forwardRef, useImperativeHandle, Component, type ReactNode } from "react";
import * as THREE from "three";

function canUseWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
  } catch { return false; }
}

class WebGLErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) {
      return (
        <div className="flex items-center justify-center h-full bg-[#0a0e1a] text-muted-foreground text-sm font-mono tracking-wide">
          <div className="border border-white/10 p-6 rounded-lg bg-black/40 backdrop-blur-sm text-center">
            <p className="text-amber-500 mb-2">WebGL Initialization Failed</p>
            <p className="text-xs opacity-70">The 3D viewer requires a WebGL-capable environment.</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type TrailerConfig = {
  trailerLength: number;
  trailerWidth: number;
  deckHeight: number;
  maxPayload: number;
  numAxles: number;
  maxTransportHeight?: number;
  maxTransportWidth?: number;
};

type PlacedElementDims = { length: number; width: number; height: number; weightTonnes: number };

type PlacedElementShape = {
  taperRatio?: number;
  wallThickness?: number;
  flangeThickness?: number;
};

export type PlacedElement = {
  id: string;
  elementId: number;
  elementName: string;
  elementType: string;
  dims: PlacedElementDims;
  shape?: PlacedElementShape;
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  flipped: boolean;
  label?: string;
  color?: string;
};

export type ViewPreset = "iso" | "top" | "side" | "front";

type DragState = {
  id: string;
  offsetX: number;
  offsetZ: number;
  eLen: number;
  eWid: number;
};

export interface TrailerViewer3DRef {
  exportGLTF: (filename: string) => void;
}

export interface TrailerViewer3DProps {
  trailer: TrailerConfig;
  placements: PlacedElement[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onDragEnd?: () => void;
  viewPreset: ViewPreset;
}

function effectiveDims(el: PlacedElement) {
  const rotated = el.rotationDeg === 90 || el.rotationDeg === 270;
  return { eLen: rotated ? el.dims.width : el.dims.length, eWid: rotated ? el.dims.length : el.dims.width };
}

function DragHandler({ drag, trailer, onMove, onEnd }: {
  drag: DragState | null;
  trailer: TrailerConfig;
  onMove: (id: string, x: number, y: number) => void;
  onEnd: () => void;
}) {
  const { gl, camera, raycaster } = useThree();
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -(trailer.deckHeight + 0.001)), [trailer.deckHeight]);
  const pt = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!drag) return;
    const el = gl.domElement;
    const rect = el.getBoundingClientRect();
    const snap = (v: number) => Math.round(v / 0.05) * 0.05;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

    const onPointerMove = (e: PointerEvent) => {
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
      if (raycaster.ray.intersectPlane(plane, pt)) {
        const nx2 = snap(clamp((pt.z - drag.offsetZ) + trailer.trailerLength / 2 - drag.eLen / 2, 0, trailer.trailerLength - drag.eLen));
        const ny2 = snap(clamp((pt.x - drag.offsetX) + trailer.trailerWidth / 2 - drag.eWid / 2, 0, trailer.trailerWidth - drag.eWid));
        onMove(drag.id, nx2, ny2);
      }
    };
    const onPointerUp = () => onEnd();

    el.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      el.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [drag, gl, camera, raycaster, plane, pt, trailer, onMove, onEnd]);

  return null;
}

function CameraController({ preset, trailer, controlsRef }: {
  preset: ViewPreset;
  trailer: TrailerConfig;
  controlsRef: React.RefObject<any>;
}) {
  const { camera } = useThree();
  useEffect(() => {
    const L = trailer.trailerLength, W = trailer.trailerWidth, H = trailer.deckHeight;
    const presets: Record<ViewPreset, [number, number, number]> = {
      iso: [W * 2, L * 0.75, L * 1.1],
      top: [0.001, Math.max(L, W) * 1.6, 0.001],
      side: [-(W * 4 + 4), H + 2, 0],
      front: [0, H + 3, L * 1.4],
    };
    const [x, y, z] = presets[preset];
    camera.position.set(x, y, z);
    camera.lookAt(0, H * 0.5, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, H * 0.5, 0);
      controlsRef.current.update();
    }
  }, [preset, camera, trailer, controlsRef]);
  return null;
}

function SceneCapture({ sceneRef }: { sceneRef: React.MutableRefObject<THREE.Scene | null> }) {
  const { scene } = useThree();
  useEffect(() => { sceneRef.current = scene; }, [scene, sceneRef]);
  return null;
}

function TrailerMesh({ trailer, cgPos }: { trailer: TrailerConfig; cgPos: THREE.Vector3 | null }) {
  const L = trailer.trailerLength, W = trailer.trailerWidth, H = trailer.deckHeight;
  const deckT = 0.14;
  const wheelR = Math.max(H * 0.32, 0.25);

  return (
    <group>
      {/* Ground plane with subtle grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[L + 30, L + 30]} />
        <meshStandardMaterial color="#080c14" roughness={0.9} metalness={0.1} />
      </mesh>
      
      <gridHelper args={[L + 10, (L + 10) * 2, "#1e293b", "#0f172a"]} position={[0, -0.005, 0]} />

      {/* Deck */}
      <mesh position={[0, H - deckT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, deckT, L]} />
        <meshStandardMaterial color="#2d3748" roughness={0.8} metalness={0.2} />
      </mesh>

      {/* Deck surface markings (grid) */}
      <mesh position={[0, H + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, L]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.3} wireframe />
      </mesh>

      {/* Side rails */}
      {([-1, 1] as const).map((side) => (
        <mesh key={side} position={[side * (W / 2 + 0.03), H + 0.05, 0]} castShadow>
          <boxGeometry args={[0.06, 0.1, L]} />
          <meshStandardMaterial color="#1a202c" roughness={0.6} metalness={0.5} />
        </mesh>
      ))}

      {/* Front/rear beams */}
      {([-1, 1] as const).map((end) => (
        <mesh key={end} position={[0, H - deckT / 2, end * (L / 2 + 0.03)]} castShadow>
          <boxGeometry args={[W + 0.12, deckT, 0.06]} />
          <meshStandardMaterial color="#1a202c" roughness={0.6} metalness={0.5} />
        </mesh>
      ))}

      {/* Chassis beam */}
      <mesh position={[0, H * 0.3, 0]} castShadow>
        <boxGeometry args={[W * 0.2, H * 0.12, L]} />
        <meshStandardMaterial color="#171923" roughness={0.7} metalness={0.4} />
      </mesh>

      {/* Wheels */}
      {Array.from({ length: trailer.numAxles }).map((_, i) => {
        const span = trailer.numAxles > 1 ? 0.6 * L : 0;
        const z = trailer.numAxles > 1 ? (i / (trailer.numAxles - 1)) * span + 0.15 * L - L / 2 : 0;
        return (
          <group key={i} position={[0, wheelR * 0.5, z]}>
            {/* Axle */}
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.06, 0.06, W + 1.2, 8]} />
              <meshStandardMaterial color="#4a5568" roughness={0.5} metalness={0.8} />
            </mesh>
            {/* Tyres */}
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * (W / 2 + 0.42), 0, 0]}>
                <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                  <cylinderGeometry args={[wheelR, wheelR, 0.28, 24]} />
                  <meshStandardMaterial color="#0a0a0a" roughness={0.9} metalness={0.1} />
                </mesh>
                {/* Rim */}
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[wheelR * 0.55, wheelR * 0.55, 0.3, 16]} />
                  <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.7} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}

      {/* Cab silhouette (stylized/abstract) */}
      <group position={[0, 0, -(L / 2 + 0.5)]}>
        {/* Connection plate */}
        <mesh position={[0, H - 0.1, -0.4]} castShadow>
          <boxGeometry args={[1.2, 0.1, 0.8]} />
          <meshStandardMaterial color="#1a202c" roughness={0.6} metalness={0.6} />
        </mesh>
        
        {/* Cab base */}
        <mesh position={[0, H + 0.5, -2.2]} castShadow>
          <boxGeometry args={[W * 0.85, 2.0, 2.4]} />
          <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.4} />
        </mesh>
        
        {/* Cab top */}
        <mesh position={[0, H + 2.0, -2.2]} castShadow>
          <boxGeometry args={[W * 0.85, 1.0, 1.8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.3} />
        </mesh>
        
        {/* Windshield */}
        <mesh position={[0, H + 2.0, -1.29]} castShadow>
          <boxGeometry args={[W * 0.75, 0.8, 0.05]} />
          <meshStandardMaterial color="#000000" roughness={0.1} metalness={0.9} />
        </mesh>
      </group>

      {/* CG indicator */}
      {cgPos && (
        <group position={cgPos}>
          {/* CG sphere with glow */}
          <mesh>
            <sphereGeometry args={[0.2, 16, 16]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.9} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.3, 12, 12]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.2} />
          </mesh>
          
          {/* Vertical drop line */}
          <mesh position={[0, -(cgPos.y - H) / 2, 0]}>
            <cylinderGeometry args={[0.015, 0.015, cgPos.y - H, 8]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.6} />
          </mesh>
          
          {/* Horizontal cross marker on deck */}
          {([0, Math.PI / 2] as const).map((rot, i) => (
            <mesh key={i} position={[0, -(cgPos.y - H), 0]} rotation={[0, rot, 0]}>
              <boxGeometry args={[0.8, 0.02, 0.02]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.9} />
            </mesh>
          ))}
          
          {/* Target circle on deck */}
          <mesh position={[0, -(cgPos.y - H) + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.3, 0.35, 32]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.8} />
          </mesh>
        </group>
      )}
    </group>
  );
}

type ElementShape = "hcyl" | "vcyl" | "frustum" | "dtee" | "uchan" | "lshape" | "stair" | "box";

function shapeOf(type: string): ElementShape {
  switch (type) {
    case "pipe":
    case "jacking_pipe":
    case "pile":
      return "hcyl";
    case "manhole_ring":
    case "manhole_base":
    case "chamber":
    case "catch_pit":
      return "vcyl";
    case "cone_section":
      return "frustum";
    case "double_tee":
      return "dtee";
    case "u_drain":
      return "uchan";
    case "l_wall":
      return "lshape";
    case "staircase":
      return "stair";
    default:
      return "box";
  }
}

function buildGeometry(type: string, w: number, h: number, l: number, sp?: PlacedElementShape): THREE.BufferGeometry {
  const W = Math.max(0.02, w), H = Math.max(0.02, h), L = Math.max(0.02, l);
  const shape = shapeOf(type);

  if (shape === "hcyl") {
    const r = Math.min(W, H) / 2;
    const g = new THREE.CylinderGeometry(r, r, L, 32);
    g.rotateX(Math.PI / 2);
    return g;
  }
  if (shape === "vcyl") {
    const r = Math.min(W, L) / 2;
    return new THREE.CylinderGeometry(r, r, H, 32);
  }
  if (shape === "frustum") {
    const rB = Math.min(W, L) / 2;
    const ratio = sp?.taperRatio != null ? Math.min(1, Math.max(0.05, sp.taperRatio)) : 0.55;
    return new THREE.CylinderGeometry(rB * ratio, rB, H, 32);
  }
  if (shape === "box") {
    return new THREE.BoxGeometry(W, H, L);
  }

  const w2 = W / 2, h2 = H / 2;
  const profile = new THREE.Shape();
  let depth = L; 

  if (shape === "dtee") {
    const ft = sp?.flangeThickness != null ? Math.min(H * 0.6, Math.max(H * 0.05, sp.flangeThickness)) : H * 0.28;
    const sw = W * 0.16, sx = W * 0.26;
    profile.moveTo(-w2, h2);
    profile.lineTo(w2, h2);
    profile.lineTo(w2, h2 - ft);
    profile.lineTo(sx + sw / 2, h2 - ft);
    profile.lineTo(sx + sw / 2, -h2);
    profile.lineTo(sx - sw / 2, -h2);
    profile.lineTo(sx - sw / 2, h2 - ft);
    profile.lineTo(-sx + sw / 2, h2 - ft);
    profile.lineTo(-sx + sw / 2, -h2);
    profile.lineTo(-sx - sw / 2, -h2);
    profile.lineTo(-sx - sw / 2, h2 - ft);
    profile.lineTo(-w2, h2 - ft);
    profile.closePath();
  } else if (shape === "uchan") {
    const t = Math.min(
      sp?.wallThickness != null ? Math.max(0.01, sp.wallThickness) : Math.min(W, H) * 0.18,
      Math.min(W, H) * 0.45,
    );
    profile.moveTo(-w2, -h2);
    profile.lineTo(w2, -h2);
    profile.lineTo(w2, h2);
    profile.lineTo(w2 - t, h2);
    profile.lineTo(w2 - t, -h2 + t);
    profile.lineTo(-w2 + t, -h2 + t);
    profile.lineTo(-w2 + t, h2);
    profile.lineTo(-w2, h2);
    profile.closePath();
  } else if (shape === "lshape") {
    const ts = W * 0.32, tb = H * 0.22;
    profile.moveTo(-w2, -h2);
    profile.lineTo(w2, -h2);
    profile.lineTo(w2, -h2 + tb);
    profile.lineTo(-w2 + ts, -h2 + tb);
    profile.lineTo(-w2 + ts, h2);
    profile.lineTo(-w2, h2);
    profile.closePath();
  } else {
    const l2 = L / 2;
    const steps = 5, dl = L / steps, dh = H / steps;
    profile.moveTo(-l2, -h2);
    profile.lineTo(l2, -h2);
    profile.lineTo(l2, h2);
    let x = l2, y = h2;
    for (let i = 0; i < steps; i++) {
      x -= dl; profile.lineTo(x, y);
      y -= dh; profile.lineTo(x, y);
    }
    profile.closePath();
    depth = W;
  }

  const g = new THREE.ExtrudeGeometry(profile, { depth, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
  if (shape === "stair") g.rotateY(Math.PI / 2); 
  g.center();
  return g;
}

function useElementGeometry(type: string, w: number, h: number, l: number, sp?: PlacedElementShape) {
  const spKey = sp ? JSON.stringify(sp) : "";
  const geometry = useMemo(() => buildGeometry(type, w, h, l, sp), [type, w, h, l, spKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry), [geometry]);
  useEffect(() => () => { geometry.dispose(); edges.dispose(); }, [geometry, edges]);
  return { geometry, edges };
}

function ElementMesh({ el, trailer, selected, onSelect, onDragStart }: {
  el: PlacedElement;
  trailer: TrailerConfig;
  selected: boolean;
  onSelect: (id: string) => void;
  onDragStart: (drag: DragState) => void;
}) {
  const { eLen, eWid } = effectiveDims(el);
  const eH = el.dims.height;
  const threeX = el.y + eWid / 2 - trailer.trailerWidth / 2;
  const threeY = trailer.deckHeight + el.z + eH / 2;
  const threeZ = el.x + eLen / 2 - trailer.trailerLength / 2;
  const col = el.color ?? "#3b82f6";
  const { geometry, edges } = useElementGeometry(el.elementType, eWid, eH, eLen, el.shape);

  const rotY = (el.rotationDeg * Math.PI) / 180;

  return (
    <group position={[threeX, threeY, threeZ]} rotation={[0, rotY, 0]}>
      <mesh
        geometry={geometry}
        onPointerDown={(e) => {
          e.stopPropagation();
          onDragStart({ id: el.id, offsetX: e.point.x - threeX, offsetZ: e.point.z - threeZ, eLen, eWid });
        }}
        onClick={(e) => { e.stopPropagation(); onSelect(el.id); }}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial 
          color={selected ? "#fbbf24" : col} 
          transparent 
          opacity={selected ? 0.95 : 0.85} 
          roughness={0.7}
          metalness={0.1}
          emissive={selected ? "#fbbf24" : "#000000"}
          emissiveIntensity={selected ? 0.2 : 0}
        />
      </mesh>
      
      {selected && (
        <lineSegments geometry={edges}>
          <lineBasicMaterial color="#ffffff" linewidth={2} />
        </lineSegments>
      )}
      {!selected && (
        <lineSegments geometry={edges}>
          <lineBasicMaterial color="#ffffff" transparent opacity={0.15} />
        </lineSegments>
      )}
    </group>
  );
}

function calcCG(placements: PlacedElement[], trailer: TrailerConfig): THREE.Vector3 | null {
  if (placements.length === 0) return null;
  let wt = 0, wx = 0, wy = 0, wz = 0;
  for (const el of placements) {
    const { eLen, eWid } = effectiveDims(el);
    const w = el.dims.weightTonnes;
    wt += w;
    const cgThreeX = el.y + eWid / 2 - trailer.trailerWidth / 2;
    const cgThreeY = trailer.deckHeight + el.z + el.dims.height / 2;
    const cgThreeZ = el.x + eLen / 2 - trailer.trailerLength / 2;
    wx += cgThreeX * w; wy += cgThreeY * w; wz += cgThreeZ * w;
  }
  if (wt === 0) return null;
  return new THREE.Vector3(wx / wt, wy / wt, wz / wt);
}

function Scene({ trailer, placements, selectedId, onSelect, onMove, onDragEnd, viewPreset, sceneRef, dragging, onDragStart }: {
  trailer: TrailerConfig;
  placements: PlacedElement[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onDragEnd: () => void;
  viewPreset: ViewPreset;
  sceneRef: React.MutableRefObject<THREE.Scene | null>;
  dragging: DragState | null;
  onDragStart: (drag: DragState) => void;
}) {
  const controlsRef = useRef<any>(null);
  const cgPos = useMemo(() => calcCG(placements, trailer), [placements, trailer]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight 
        position={[10, 20, 15]} 
        intensity={1.2} 
        castShadow 
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={50}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={15}
        shadow-camera-bottom={-15}
        shadow-bias={-0.0001}
      />
      <directionalLight position={[-10, 10, -10]} intensity={0.3} color="#90cdf4" />
      <hemisphereLight args={["#ffffff", "#0f172a", 0.4]} />

      <TrailerMesh trailer={trailer} cgPos={cgPos} />

      {placements.map((el) => (
        <ElementMesh
          key={el.id}
          el={el}
          trailer={trailer}
          selected={selectedId === el.id}
          onSelect={onSelect}
          onDragStart={onDragStart}
        />
      ))}

      {/* Invisible plane to catch clicks for deselection */}
      <mesh
        position={[0, -0.5, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={() => onSelect(null)}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      <DragHandler drag={dragging} trailer={trailer} onMove={onMove} onEnd={onDragEnd} />
      <CameraController preset={viewPreset} trailer={trailer} controlsRef={controlsRef} />
      <SceneCapture sceneRef={sceneRef} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!dragging}
        enableDamping
        dampingFactor={0.05}
        minDistance={2}
        maxDistance={80}
        maxPolarAngle={Math.PI / 2 - 0.05} // don't go below ground
        target={[0, trailer.deckHeight * 0.5, 0]}
      />
    </>
  );
}

type TrailerViewer3DAllProps = TrailerViewer3DProps & {
  dragging: DragState | null;
  onDragStart: (drag: DragState) => void;
  onDragEndInternal: () => void;
};

export const TrailerViewer3D = forwardRef<TrailerViewer3DRef, TrailerViewer3DAllProps>(function TrailerViewer3D({ trailer, placements, selectedId, onSelect, onMove, viewPreset, dragging, onDragStart, onDragEndInternal }, ref) {
  const sceneRef = useRef<THREE.Scene | null>(null);

  useImperativeHandle(ref, () => ({
    exportGLTF: async (filename: string) => {
      if (!sceneRef.current) return;
      const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
      const exporter = new GLTFExporter();
      exporter.parse(
        sceneRef.current,
        (result) => {
          const content = typeof result === "string" ? result : JSON.stringify(result);
          const blob = new Blob([content], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
        },
        (err) => console.error("GLTF export error:", err),
        { binary: false }
      );
    },
  }));

  if (!canUseWebGL()) {
    return (
      <div className="flex items-center justify-center h-full bg-[#0a0e1a] text-muted-foreground text-sm font-mono">
        <div className="border border-white/10 p-6 rounded-lg bg-black/40 backdrop-blur-sm">
          WebGL support is required for the 3D viewer.
        </div>
      </div>
    );
  }

  return (
    <WebGLErrorBoundary>
      <div className="w-full h-full relative cursor-move">
        <Canvas
          camera={{ position: [trailer.trailerWidth * 2, trailer.trailerLength * 0.75, trailer.trailerLength * 1.1], fov: 45 }}
          shadows
          style={{ background: "transparent" }}
          gl={{ antialias: true, alpha: false }}
        >
          <color attach="background" args={["#080c14"]} />
          <fog attach="fog" args={["#080c14", 10, 100]} />
          <Scene
            trailer={trailer}
            placements={placements}
            selectedId={selectedId}
            onSelect={onSelect}
            onMove={onMove}
            onDragEnd={onDragEndInternal}
            viewPreset={viewPreset}
            sceneRef={sceneRef}
            dragging={dragging}
            onDragStart={onDragStart}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
});
