import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  BrickColor,
  BrickSetData,
  colorHex,
} from "@shared/brick";
import { BrickFallback2D } from "./BrickFallback2D";

interface SceneState {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  brickGroup: THREE.Group;
  ghostRunGroup: THREE.Group;
  meshes: Map<string, THREE.Group>;
  ghostMeshes: Map<string, THREE.Mesh>;
  stepByBrick: Map<string, number>;
  ghostMaterials: Map<BrickColor, THREE.MeshStandardMaterial>;
  solidMaterials: Map<BrickColor, THREE.MeshStandardMaterial>;
  animations: Map<string, { from: number; to: number; start: number }>;
  lastPlaced: number;
  activeColor: BrickColor | null;
  applyVisibility: (
    placed: number,
    active: number | null,
    animateNew: boolean
  ) => void;
  frame: number;
  fit: () => void;
  dispose: () => void;
}

export interface BrickSceneProps {
  data: BrickSetData;
  /** Number of leading steps already assembled. */
  placedStepCount?: number;
  /** Current step shown as a pulsing ghost (not yet placed). */
  activeStepIndex?: number | null;
  /** Bricks assembled by the best-run ghost at the current moment. */
  ghostBrickIds?: string[];
  highlightColor?: BrickColor | null;
  onGhostBrickClick?: (brickId: string) => void;
  interactive?: boolean;
  autoRotate?: boolean;
  className?: string;
  resetSignal?: number;
  ariaLabel?: string;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function makeGhostMaterial(color: BrickColor): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex(color)),
    emissive: new THREE.Color(colorHex(color)),
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.4,
    roughness: 0.35,
    metalness: 0,
    depthWrite: false,
  });
}

export function BrickScene({
  data,
  placedStepCount = 0,
  activeStepIndex = null,
  ghostBrickIds,
  highlightColor = null,
  onGhostBrickClick,
  interactive = true,
  autoRotate = false,
  className,
  resetSignal = 0,
  ariaLabel = "Interactive 3D preview of the brick set",
}: BrickSceneProps) {
  const reducedMotion = usePrefersReducedMotion();
  const allowAutoRotate = autoRotate && !reducedMotion;
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SceneState | null>(null);
  const autoRotateRef = useRef(allowAutoRotate);
  autoRotateRef.current = allowAutoRotate;
  const [failed, setFailed] = useState(false);
  const propsRef = useRef({ placedStepCount, activeStepIndex, highlightColor, onGhostBrickClick });
  propsRef.current = { placedStepCount, activeStepIndex, highlightColor, onGhostBrickClick };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setFailed(false);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.setAttribute("aria-label", ariaLabel);
    renderer.domElement.setAttribute("role", "img");
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 5;
    controls.maxDistance = 46;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.autoRotate = allowAutoRotate;
    controls.autoRotateSpeed = 0.55;
    controls.enabled = interactive;

    // Lights
    const hemi = new THREE.HemisphereLight(0xfff8e7, 0x93a0b4, 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.35);
    key.position.set(7, 13, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0008;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdce6ff, 0.55);
    fill.position.set(-8, 6, -6);
    scene.add(fill);

    // Soft contact shadow on the paper floor.
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.37;
    floor.receiveShadow = true;
    scene.add(floor);

    const brickGroup = new THREE.Group();
    const ghostRunGroup = new THREE.Group();
    scene.add(brickGroup, ghostRunGroup);

    const bodyGeometry = new RoundedBoxGeometry(0.96, 0.96, 0.96, 3, 0.09);
    const studGeometry = new THREE.CylinderGeometry(0.27, 0.27, 0.14, 20);
    const solidMaterials = new Map<BrickColor, THREE.MeshStandardMaterial>();
    const ghostMaterials = new Map<BrickColor, THREE.MeshStandardMaterial>();
    const meshes = new Map<string, THREE.Group>();
    const ghostMeshes = new Map<string, THREE.Mesh>();
    const stepByBrick = new Map<string, number>();

    for (const step of data.steps) {
      for (const id of step.brickIds) stepByBrick.set(id, step.index);
    }

    const getSolid = (color: BrickColor) => {
      let material = solidMaterials.get(color);
      if (!material) {
        material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(colorHex(color)),
          roughness: 0.38,
          metalness: 0.03,
        });
        solidMaterials.set(color, material);
      }
      return material;
    };
    const getGhost = (color: BrickColor) => {
      let material = ghostMaterials.get(color);
      if (!material) {
        material = makeGhostMaterial(color);
        ghostMaterials.set(color, material);
      }
      return material;
    };

    const offsetX = (data.grid.w - 1) / 2;
    const offsetZ = (data.grid.d - 1) / 2;

    for (const brick of data.bricks) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(bodyGeometry, getSolid(brick.color));
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData.brickId = brick.id;
      const stud = new THREE.Mesh(studGeometry, getSolid(brick.color));
      stud.position.y = 0.55;
      stud.castShadow = true;
      group.add(body, stud);
      group.position.set(brick.x - offsetX, brick.z + 0.5, brick.y - offsetZ);
      group.visible = false;
      group.userData.brickId = brick.id;
      group.userData.targetY = brick.z + 0.5;
      brickGroup.add(group);
      meshes.set(brick.id, group);

      const ghost = new THREE.Mesh(
        bodyGeometry,
        new THREE.MeshStandardMaterial({
          color: new THREE.Color("#7ea2ff"),
          emissive: new THREE.Color("#2447D8"),
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          roughness: 0.4,
        })
      );
      ghost.position.copy(group.position);
      ghost.visible = false;
      ghostRunGroup.add(ghost);
      ghostMeshes.set(brick.id, ghost);
    }

    // Baseplate + stud grid.
    if (data.baseplate) {
      const bw = data.baseplate.w;
      const bd = data.baseplate.d;
      const plateMaterial = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex(data.baseplate.color)),
        roughness: 0.62,
        metalness: 0.02,
      });
      const plate = new THREE.Mesh(
        new RoundedBoxGeometry(bw, 0.35, bd, 4, 0.1),
        plateMaterial
      );
      plate.position.y = -0.175;
      plate.receiveShadow = true;
      plate.castShadow = true;
      scene.add(plate);

      const studs = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.27, 0.27, 0.1, 16),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color("#6d7480"),
          roughness: 0.55,
        }),
        bw * bd
      );
      const matrix = new THREE.Matrix4();
      let index = 0;
      for (let x = 0; x < bw; x++) {
        for (let z = 0; z < bd; z++) {
          matrix.setPosition(x - (bw - 1) / 2, 0.05, z - (bd - 1) / 2);
          studs.setMatrixAt(index++, matrix);
        }
      }
      studs.instanceMatrix.needsUpdate = true;
      studs.receiveShadow = true;
      scene.add(studs);
    }

    const fit = () => {
      const radius =
        Math.max(data.grid.w, data.grid.d, data.grid.h * 1.35) * 0.62 + 2.4;
      const distance = radius / Math.tan((camera.fov * Math.PI) / 360) * 1.18;
      camera.position.set(distance * 0.72, distance * 0.62, distance * 0.92);
      controls.target.set(0, Math.max(0.6, data.grid.h * 0.32), 0);
      controls.minDistance = Math.max(4, radius * 0.6);
      controls.maxDistance = distance * 2.2;
      camera.near = Math.max(0.1, distance / 100);
      camera.far = distance * 12;
      camera.updateProjectionMatrix();
      controls.update();
    };
    fit();

    const resize = () => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth === 0 || clientHeight === 0) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    // Pointer picking for the current-step ghosts.
    let pointerStart: { x: number; y: number } | null = null;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const hitGhost = (event: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const active = propsRef.current.activeStepIndex;
      if (active === null || active === undefined) return null;
      const targets: THREE.Mesh[] = [];
      for (const [id, group] of meshes) {
        if (group.visible && stepByBrick.get(id) === active) {
          targets.push(group.children[0] as THREE.Mesh);
        }
      }
      const hits = raycaster.intersectObjects(targets, false);
      return hits[0]?.object.userData.brickId ?? null;
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerStart = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!pointerStart) return;
      const moved =
        Math.abs(event.clientX - pointerStart.x) +
        Math.abs(event.clientY - pointerStart.y);
      pointerStart = null;
      if (moved > 7) return;
      const id = hitGhost(event);
      if (id) propsRef.current.onGhostBrickClick?.(id);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!propsRef.current.onGhostBrickClick) return;
      renderer.domElement.style.cursor = hitGhost(event) ? "pointer" : "grab";
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    const autoRotateState = { timer: 0 as number | undefined };
    const onControlStart = () => {
      controls.autoRotate = false;
      if (autoRotateState.timer) window.clearTimeout(autoRotateState.timer);
    };
    const onControlEnd = () => {
      if (!autoRotateRef.current) return;
      autoRotateState.timer = window.setTimeout(() => {
        controls.autoRotate = true;
      }, 2600);
    };
    controls.addEventListener("start", onControlStart);
    controls.addEventListener("end", onControlEnd);

    const state: SceneState = {
      scene,
      camera,
      renderer,
      controls,
      brickGroup,
      ghostRunGroup,
      meshes,
      ghostMeshes,
      stepByBrick,
      ghostMaterials,
      solidMaterials,
      animations: new Map(),
      lastPlaced: placedStepCount,
      activeColor: null,
      applyVisibility: (placed, active, animateNew) =>
        applyVisibility(placed, active, animateNew),
      frame: 0,
      fit,
      dispose: () => {
        cancelAnimationFrame(state.frame);
        observer.disconnect();
        renderer.domElement.removeEventListener("pointerdown", onPointerDown);
        renderer.domElement.removeEventListener("pointerup", onPointerUp);
        renderer.domElement.removeEventListener("pointermove", onPointerMove);
        controls.removeEventListener("start", onControlStart);
        controls.removeEventListener("end", onControlEnd);
        controls.dispose();
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
          if (Array.isArray(material)) material.forEach((m) => m.dispose());
          else material?.dispose();
        });
        renderer.dispose();
        renderer.domElement.remove();
      },
    };
    sceneRef.current = state;

    const applyVisibility = (
      placed: number,
      active: number | null,
      animateNew: boolean
    ) => {
      for (const [id, group] of meshes) {
        const step = stepByBrick.get(id) ?? 0;
        const isPlaced = step < placed;
        const isActive = step === active;
        group.visible = isPlaced || isActive;
        if (isPlaced) {
          const brick = data.bricks.find((entry) => entry.id === id);
          if (brick) {
            const material = getSolid(brick.color);
            (group.children[0] as THREE.Mesh).material = material;
            (group.children[1] as THREE.Mesh).material = material;
          }
          if (animateNew && step >= state.lastPlaced) {
            group.position.y = (group.userData.targetY as number) + 2.2;
            group.scale.setScalar(0.7);
            state.animations.set(id, {
              from: (group.userData.targetY as number) + 2.2,
              to: group.userData.targetY as number,
              start: performance.now(),
            });
          }
        } else if (isActive) {
          const brick = data.bricks.find((entry) => entry.id === id);
          if (brick) {
            const material = getGhost(brick.color);
            (group.children[0] as THREE.Mesh).material = material;
            (group.children[1] as THREE.Mesh).material = material;
          }
        }
      }
      state.lastPlaced = placed;
      state.activeColor =
        active !== null && data.steps[active] ? data.steps[active].color : null;
    };

    applyVisibility(placedStepCount, activeStepIndex, false);

    const clock = new THREE.Clock();
    const render = () => {
      state.frame = requestAnimationFrame(render);
      const now = performance.now();
      for (const [id, animation] of state.animations) {
        const progress = Math.min(1, (now - animation.start) / 380);
        const group = meshes.get(id);
        if (!group) {
          state.animations.delete(id);
          continue;
        }
        const eased = easeOutBack(progress);
        group.position.y = animation.from + (animation.to - animation.from) * eased;
        group.scale.setScalar(0.7 + 0.3 * eased);
        if (progress >= 1) {
          group.position.y = animation.to;
          group.scale.setScalar(1);
          state.animations.delete(id);
        }
      }
      const elapsed = clock.getElapsedTime();
      const highlight = propsRef.current.highlightColor;
      for (const [color, material] of ghostMaterials) {
        const isActive = color === state.activeColor;
        const boosted = isActive && highlight === color;
        material.opacity = boosted ? 0.68 : isActive ? 0.4 : 0.28;
        material.emissiveIntensity =
          0.2 + (boosted ? 0.28 : 0.12) * Math.sin(elapsed * 4.2);
      }
      controls.update();
      renderer.render(scene, camera);
    };
    render();

    return () => {
      state.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Visibility + drop animation on step changes.
  useEffect(() => {
    const state = sceneRef.current;
    if (!state) return;
    state.applyVisibility(placedStepCount, activeStepIndex, true);
  }, [placedStepCount, activeStepIndex]);

  // Ghost-run overlay.
  useEffect(() => {
    const state = sceneRef.current;
    if (!state) return;
    const ids = new Set(ghostBrickIds ?? []);
    for (const [id, mesh] of state.ghostMeshes) {
      const step = state.stepByBrick.get(id) ?? 0;
      mesh.visible = ids.has(id) && step >= placedStepCount;
    }
  }, [ghostBrickIds, placedStepCount]);

  // Camera reset.
  useEffect(() => {
    if (resetSignal > 0) sceneRef.current?.fit();
  }, [resetSignal]);

  // Keep autoRotate in sync.
  useEffect(() => {
    if (sceneRef.current) sceneRef.current.controls.autoRotate = allowAutoRotate;
  }, [allowAutoRotate]);

  // Keep interaction in sync.
  useEffect(() => {
    if (sceneRef.current) sceneRef.current.controls.enabled = interactive;
  }, [interactive]);

  return (
    <div className={className ?? "h-full w-full"}>
      <div ref={containerRef} className="relative h-full w-full">
        {failed && (
          <div className="absolute inset-0 p-2">
            <BrickFallback2D
              data={data}
              placedStepCount={placedStepCount}
              activeStepIndex={activeStepIndex}
              ghostBrickIds={ghostBrickIds}
              onGhostBrickClick={onGhostBrickClick}
              ariaLabel={ariaLabel}
            />
          </div>
        )}
      </div>
    </div>
  );
}
