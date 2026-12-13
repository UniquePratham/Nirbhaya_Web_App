'use client';

import React, { useRef, useState, useEffect, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF, useAnimations, ContactShadows, Environment } from '@react-three/drei';
import * as THREE from 'three';

/**
 * A small schoolgirl, loaded from a rigged GLB.
 *
 * The model is Kenney's "Mini Characters" female C, released CC0 (public
 * domain) — https://kenney.nl/assets/mini-characters. It ships with a skeleton
 * and 32 animations, so she can idle, wave and turn her head properly instead
 * of being a stack of primitives.
 *
 * The source texture is a single 8.7 KB colormap. Rather than edit the atlas,
 * the material is tinted at load time: the texture is desaturated and pushed
 * toward the app's pink, so the whole character reads as part of the product
 * while keeping the shading detail the atlas provides.
 *
 * She follows the pointer with her head, plays `idle` at rest, and switches to
 * `emote-yes` (a nod) when you hover her.
 */

const MODEL = '/models/girl.glb';

/** The app's palette, applied to the model's single colormap material. */
const TINT = new THREE.Color('#c56ca1');
const TINT_DARK = new THREE.Color('#8f3f6d');
const SKIN = new THREE.Color('#f4cdb0');

type Mood = 'idle' | 'wave';

function Model({ mood, modelRef }: { mood: Mood; modelRef: React.MutableRefObject<THREE.Object3D | null> }) {
  const group = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(MODEL);
  const { actions, mixer } = useAnimations(animations, group);
  const { camera } = useThree();
  const headBone = useRef<THREE.Object3D | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const smooth = useRef({ x: 0, y: 0 });

  // Recolour once, on load.
  //
  // The atlas is a palette strip shared by the head and the body, so editing
  // the image recolours her face as well as her clothes. Instead the texture
  // is kept for shading and a per-mesh colour multiplies it: the body mesh
  // gets the pink, the head mesh keeps its own skin and hair tones.
  useEffect(() => {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || !mat.map) return;

      const isHead = mesh.name.toLowerCase().indexOf("head") !== -1;

      // The two meshes share one material, so clone before touching it.
      const own = mat.clone() as THREE.MeshStandardMaterial;
      own.map = mat.map;
      own.map.colorSpace = THREE.SRGBColorSpace;
      own.roughness = 0.72;
      own.metalness = 0;
      own.envMapIntensity = 0.6;
      own.color = new THREE.Color("#ffffff");

      if (!isHead) {
        // The body atlas is blue and orange. Multiplying pink over blue gives
        // purple, so the texture is desaturated in the shader and the pink
        // carries the hue on its own.
        own.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <map_fragment>",
            [
              "#ifdef USE_MAP",
              "  vec4 sampledDiffuseColor = texture2D( map, vMapUv );",
              "  float grey = dot( sampledDiffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );",
              "  sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, vec3( grey ), 0.85 );",
              "  diffuseColor *= sampledDiffuseColor;",
              "#endif",
            ].join("\n")
          );
        };
        own.color = new THREE.Color("#e8a8c4");
      }

      own.needsUpdate = true;
      mesh.material = own;

      own.needsUpdate = true;
      mesh.material = own;
    });

    scene.traverse((o) => {
      if (o.name === 'head') headBone.current = o;
    });
  }, [scene]);

  // Play the right clip for the current mood.
  useEffect(() => {
    const idle = actions['idle'];
    const nod = actions['emote-yes'];
    if (!idle) return;

    idle.reset().fadeIn(0.3).play();

    if (mood === 'wave' && nod) {
      nod.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.2).play();
      nod.clampWhenFinished = true;
    }

    return () => {
      idle.fadeOut(0.2);
      if (nod) nod.fadeOut(0.2);
    };
  }, [mood, actions]);

  useFrame((state, delta) => {
    // The mixer writes the head bone's rotation from scratch every frame, so
    // the pointer offset has to be added *after* it, and it has to be an
    // additive offset rather than a damped assignment — a damped assignment
    // gets reset to the animation's value each frame and never accumulates.
    if (mixer) mixer.update(delta);

    pointer.current.x = state.pointer.x;
    pointer.current.y = state.pointer.y;

    // Damp the pointer itself so the turn is smooth.
    const k = Math.min(1, delta * 6);
    smooth.current.x += (pointer.current.x - smooth.current.x) * k;
    smooth.current.y += (pointer.current.y - smooth.current.y) * k;

    if (headBone.current) {
      headBone.current.rotation.y += THREE.MathUtils.clamp(smooth.current.x * 0.6, -0.6, 0.6);
      headBone.current.rotation.x += THREE.MathUtils.clamp(-smooth.current.y * 0.32, -0.32, 0.32);
    }
  });

  return (
    <group ref={group}>
      <primitive object={scene} ref={(o: THREE.Object3D) => { modelRef.current = o; }} />
    </group>
  );
}

/** Frames the loaded model, whatever its native scale, and centres it. */
function Framer({ target }: { target: React.MutableRefObject<THREE.Object3D | null> }) {
  const { camera } = useThree();
  const tries = useRef(0);

  useFrame(() => {
    // A skinned mesh has no useful bounding box until its bind pose is set,
    // so keep measuring for a few frames rather than locking in the first
    // (empty) result.
    if (tries.current > 30 || !target.current) return;
    tries.current += 1;

    const box = new THREE.Box3().setFromObject(target.current);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 0.01) return;

    const centre = box.getCenter(new THREE.Vector3());
    const height = size.y;
    const fov = (camera as THREE.PerspectiveCamera).fov * (Math.PI / 180);
    const dist = (height / 2) / Math.tan(fov / 2) * 1.45;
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

  // The hint disappears the first time she is touched.
  const engage = () => {
    setMood('wave');
    setHint(false);
  };

  return (
    <div
      className={className}
      onPointerEnter={engage}
      onPointerDown={engage}
      onPointerLeave={() => setMood('idle')}
      role="img"
      aria-label="A friendly 3D schoolgirl. Move your pointer and she looks at you; tap her and she nods."
      style={{ cursor: 'pointer', touchAction: 'manipulation', position: 'relative' }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0, 3], fov: 32 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight
          position={[2.2, 3.4, 2.6]}
          intensity={2.2}
          color="#fff6ee"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-2.6, 1.6, 1.2]} intensity={0.7} color="#e8f0ff" />
        <directionalLight position={[0, 2.2, -3]} intensity={1.0} color="#ffe0ef" />
        <Suspense fallback={null}>
          <Model mood={mood} modelRef={modelRef} />
          <Framer target={modelRef} />
          <ContactShadows position={[0, -0.02, 0]} opacity={0.25} scale={2.2} blur={2.2} far={1.2} />
          <Environment preset="apartment" />
        </Suspense>
      </Canvas>

      {/* A one-line hint, so it is obvious she responds. */}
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
