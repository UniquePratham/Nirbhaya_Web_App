'use client';

import React, { useRef, useState, useEffect, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF, ContactShadows, Environment } from '@react-three/drei';
import * as THREE from 'three';

/**
 * A stylised anime girl, loaded from a GLB.
 *
 * Model: "Anime Girl in T-Pose", CC0 1.0 (public domain), 19,300 triangles.
 * The source texture is a teal skirt and white top; the teal has been rotated
 * to the app's pink in the atlas itself, so no runtime tinting is needed and
 * the skin and hair keep their original tones.
 *
 * The model has no skeleton and no animations — it is a single static mesh.
 * So the life comes from the whole object rather than bones: she breathes,
 * shifts her weight, and leans toward the pointer. That reads as attention
 * without needing a rig.
 */

const MODEL = '/models/girl.glb';

type Mood = 'idle' | 'greet';

function Model({ mood, modelRef }: { mood: Mood; modelRef: React.MutableRefObject<THREE.Object3D | null> }) {
  const { scene } = useGLTF(MODEL);
  const inner = useRef<THREE.Group>(null);
  const lean = useRef({ x: 0, y: 0 });
  const greet = useRef(0);

  useEffect(() => {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat) return;
      mat.roughness = 0.78;
      mat.metalness = 0;
      mat.envMapIntensity = 0.5;
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.needsUpdate = true;
    });
  }, [scene]);

  useFrame((state, delta) => {
    const g = inner.current;
    if (!g) return;

    const t = state.clock.elapsedTime;

    // Damp the pointer so the lean is smooth rather than snapping.
    const k = Math.min(1, delta * 4);
    lean.current.x += (state.pointer.x - lean.current.x) * k;
    lean.current.y += (state.pointer.y - lean.current.y) * k;

    // Lean toward the pointer. Small angles: she is a person, not a bobblehead.
    g.rotation.y = lean.current.x * 0.28;
    g.rotation.x = -lean.current.y * 0.1;

    // Breathing: a slow vertical scale, plus a gentle sway.
    const breath = 1 + Math.sin(t * 1.5) * 0.008;
    g.scale.y = breath;
    g.rotation.z = Math.sin(t * 0.8) * 0.012;

    // A small hop-and-settle when greeted.
    if (mood === 'greet') {
      greet.current = Math.min(1, greet.current + delta * 3);
    } else {
      greet.current = Math.max(0, greet.current - delta * 3);
    }
    const hop = Math.sin(greet.current * Math.PI) * 0.035;
    g.position.y = hop;
  });

  return (
    <group ref={inner}>
      <primitive
        object={scene}
        ref={(o: THREE.Object3D) => {
          modelRef.current = o;
        }}
      />
    </group>
  );
}

/** Frames the model from its own bounds, once they are real. */
function Framer({ target }: { target: React.MutableRefObject<THREE.Object3D | null> }) {
  const { camera } = useThree();
  const tries = useRef(0);

  useFrame(() => {
    if (tries.current > 30 || !target.current) return;
    tries.current += 1;

    const box = new THREE.Box3().setFromObject(target.current);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 0.01) return;

    const centre = box.getCenter(new THREE.Vector3());
    const fov = (camera as THREE.PerspectiveCamera).fov * (Math.PI / 180);
    // Fit the height with a little headroom.
    const dist = (size.y / 2) / Math.tan(fov / 2) * 1.25;

    camera.position.set(0, centre.y, dist);
    camera.lookAt(0, centre.y, 0);
    camera.updateProjectionMatrix();
  });

  return null;
}

export default function GirlScene({ className }: { className?: string }) {
  const [mood, setMood] = useState<Mood>('idle');
  const [hint, setHint] = useState(true);
  const modelRef = useRef<THREE.Object3D | null>(null);

  const engage = () => {
    setMood('greet');
    setHint(false);
  };

  return (
    <div
      className={className}
      onPointerEnter={engage}
      onPointerDown={engage}
      onPointerLeave={() => setMood('idle')}
      role="img"
      aria-label="A stylised 3D character. Move your pointer and she leans toward it."
      style={{ cursor: 'pointer', touchAction: 'manipulation', position: 'relative' }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0, 3], fov: 30 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={1.1} />
        <directionalLight
          position={[2.2, 3.4, 2.6]}
          intensity={2.0}
          color="#fff6ee"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-2.6, 1.6, 1.2]} intensity={0.8} color="#e8f0ff" />
        <directionalLight position={[0, 2.2, -3]} intensity={1.1} color="#ffe0ef" />
        <Suspense fallback={null}>
          <Model mood={mood} modelRef={modelRef} />
          <Framer target={modelRef} />
          <ContactShadows position={[0, -0.02, 0]} opacity={0.22} scale={2.4} blur={2.4} far={1.2} />
          <Environment preset="apartment" />
        </Suspense>
      </Canvas>

      {hint && (
        <div
          className="pointer-events-none absolute top-2 left-0 right-0 text-center"
          style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}
        >
          Move your pointer — she follows it
        </div>
      )}
    </div>
  );
}

useGLTF.preload(MODEL);
