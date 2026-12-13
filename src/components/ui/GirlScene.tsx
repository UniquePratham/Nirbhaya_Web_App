'use client';

import React, { useRef, useState, useMemo, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment } from '@react-three/drei';
import * as THREE from 'three';

/**
 * A small schoolgirl, modelled rather than assembled.
 *
 * The previous version stacked spheres and cones, and it read as exactly that:
 * a snowman with a dress. This one builds the silhouette from lathed profiles
 * and a deformed sphere, so the head has a jaw and a cranium, the torso has a
 * waist, and the skirt flares from a real hem.
 *
 * What makes a face read as a face, in order of importance:
 *   1. The eye is a socket, not a dot — lid, lash line, iris, pupil, catchlight.
 *   2. The head is not a sphere — it narrows to a chin.
 *   3. The mouth is a shape with a lower lip, not a line.
 *   4. Hair has a parting and strands that fall, not a helmet.
 *   5. Nothing is perfectly symmetric.
 *
 * She looks at the pointer, blinks, breathes, shifts her weight, and waves.
 */

type Mood = 'idle' | 'wave' | 'happy';

const SKIN = '#f4cdb0';
const SKIN_DEEP = '#e3b295';
const SKIN_SHADOW = '#d9a488';
const BLUSH = '#e8909c';
const HAIR = '#2b1a12';
const HAIR_MID = '#3a2418';
const HAIR_HI = '#4a3020';
const UNIFORM = '#c56ca1';
const UNIFORM_DEEP = '#a9558a';
const WHITE = '#fdfbfc';
const RIBBON = '#b8457f';
const SHOE = '#332530';
const IRIS = '#6b4526';
const IRIS_DARK = '#3d2614';
const PUPIL = '#140e0b';
const LASH = '#1f130d';

/* -------------------------------------------------------------------------- */
/* Geometry helpers                                                            */
/* -------------------------------------------------------------------------- */

/**
 * A head profile, revolved. The points run from the crown down the front of the
 * face to the chin, then back up the nape. This is what gives a jaw instead of
 * a ball.
 */
function useHeadGeometry() {
  return useMemo(() => {
    const pts: THREE.Vector2[] = [];
    // Crown to chin, front of the face (x = radius, y = height)
    const profile: [number, number][] = [
      [0.0, 0.34],
      [0.1, 0.33],
      [0.17, 0.3],
      [0.215, 0.25],
      [0.238, 0.18],
      [0.245, 0.1],
      [0.242, 0.02],
      [0.232, -0.05],
      [0.212, -0.12],
      [0.18, -0.18],
      [0.14, -0.225],
      [0.09, -0.255],
      [0.04, -0.268],
      [0.0, -0.272],
    ];
    for (const [x, y] of profile) pts.push(new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(pts, 48);
    // Squash front-to-back so the skull is deeper than it is wide.
    geo.scale(1, 1, 0.92);
    geo.computeVertexNormals();
    return geo;
  }, []);
}

/** A torso profile: shoulders, waist, hips. */
function useTorsoGeometry() {
  return useMemo(() => {
    const profile: [number, number][] = [
      [0.0, 0.24],
      [0.1, 0.235],
      [0.15, 0.21],
      [0.168, 0.15],
      [0.163, 0.06],
      [0.148, -0.02],
      [0.152, -0.1],
      [0.168, -0.17],
      [0.175, -0.22],
      [0.0, -0.22],
    ];
    const pts = profile.map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(pts, 40);
    geo.scale(1, 1, 0.72);
    geo.computeVertexNormals();
    return geo;
  }, []);
}

/** A skirt: a flared lathe with a hem that curves outward. */
function useSkirtGeometry() {
  return useMemo(() => {
    const profile: [number, number][] = [
      [0.152, 0.0],
      [0.17, -0.04],
      [0.2, -0.1],
      [0.245, -0.17],
      [0.29, -0.23],
      [0.325, -0.27],
      [0.34, -0.285],
    ];
    const pts = profile.map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.scale(1, 1, 0.86);
    geo.computeVertexNormals();
    return geo;
  }, []);
}

/* -------------------------------------------------------------------------- */
/* Eye                                                                         */
/* -------------------------------------------------------------------------- */

function Eye({
  side,
  blinkRef,
  look,
}: {
  side: 1 | -1;
  blinkRef: React.MutableRefObject<number>;
  look: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const group = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Mesh>(null);
  const iris = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (group.current) {
      const tx = side * 0.078 + look.current.x * 0.01;
      const ty = 0.005 + look.current.y * 0.006;
      group.current.position.x += (tx - group.current.position.x) * Math.min(1, delta * 14);
      group.current.position.y += (ty - group.current.position.y) * Math.min(1, delta * 14);
    }
    if (iris.current) {
      iris.current.position.x = look.current.x * 0.008;
      iris.current.position.y = look.current.y * 0.005;
    }
    if (lid.current) lid.current.scale.y = blinkRef.current;
  });

  return (
    <group ref={group} position={[side * 0.078, 0.005, 0.185]}>
      {/* Sclera */}
      <mesh scale={[1, 0.86, 0.5]}>
        <sphereGeometry args={[0.046, 28, 28]} />
        <meshStandardMaterial color="#fbf7f4" roughness={0.22} />
      </mesh>

      <group ref={iris} position={[0, 0, 0]}>
        {/* Iris — two tones so it has depth */}
        <mesh position={[0, 0, 0.019]} scale={[1, 1, 0.45]}>
          <sphereGeometry args={[0.027, 24, 24]} />
          <meshStandardMaterial color={IRIS} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.026]} scale={[1, 1, 0.4]}>
          <sphereGeometry args={[0.019, 20, 20]} />
          <meshStandardMaterial color={IRIS_DARK} roughness={0.16} />
        </mesh>
        {/* Pupil */}
        <mesh position={[0, 0, 0.031]} scale={[1, 1, 0.35]}>
          <sphereGeometry args={[0.011, 18, 18]} />
          <meshStandardMaterial color={PUPIL} roughness={0.1} />
        </mesh>
        {/* Catchlight — the single detail that sells an eye */}
        <mesh position={[0.009, 0.01, 0.036]}>
          <sphereGeometry args={[0.0062, 12, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[-0.007, -0.008, 0.034]}>
          <sphereGeometry args={[0.0032, 10, 10]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
        </mesh>
      </group>

      {/* Upper lash line — thicker at the outer corner */}
      <mesh position={[0, 0.028, 0.026]} rotation={[0.32, 0, 0]}>
        <torusGeometry args={[0.045, 0.0055, 8, 24, Math.PI]} />
        <meshStandardMaterial color={LASH} roughness={0.45} />
      </mesh>
      {/* Outer lash flick */}
      <mesh position={[side * 0.042, 0.03, 0.024]} rotation={[0.3, 0, side * 0.5]}>
        <capsuleGeometry args={[0.0035, 0.016, 4, 8]} />
        <meshStandardMaterial color={LASH} roughness={0.45} />
      </mesh>

      {/* Eyelid, scaled on blink */}
      <mesh ref={lid} position={[0, 0.002, 0.03]} scale={[1, 0, 1]}>
        <circleGeometry args={[0.05, 24]} />
        <meshStandardMaterial color={SKIN} roughness={0.62} />
      </mesh>

      {/* Brow — angled, tapering */}
      <mesh position={[0, 0.072, 0.02]} rotation={[0, 0, side * -0.16]}>
        <capsuleGeometry args={[0.006, 0.05, 6, 12]} />
        <meshStandardMaterial color={HAIR_MID} roughness={0.7} />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Head                                                                        */
/* -------------------------------------------------------------------------- */

function Head({
  pointer,
  mood,
}: {
  pointer: React.MutableRefObject<{ x: number; y: number }>;
  mood: Mood;
}) {
  const group = useRef<THREE.Group>(null);
  const blink = useRef(0);
  const nextBlink = useRef(2 + Math.random() * 3);
  const look = useRef({ x: 0, y: 0 });
  const headGeo = useHeadGeometry();

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;

    const targetY = THREE.MathUtils.clamp(pointer.current.x * 0.55, -0.55, 0.55);
    const targetX = THREE.MathUtils.clamp(-pointer.current.y * 0.32, -0.32, 0.32);
    g.rotation.y += (targetY - g.rotation.y) * Math.min(1, delta * 6);
    g.rotation.x += (targetX - g.rotation.x) * Math.min(1, delta * 6);

    look.current.x = pointer.current.x;
    look.current.y = pointer.current.y;

    nextBlink.current -= delta;
    if (nextBlink.current <= 0) {
      blink.current = 1;
      nextBlink.current = 2.2 + Math.random() * 3.8;
    }
    if (blink.current > 0) blink.current = Math.max(0, blink.current - delta * 9);

    const tilt = mood === 'wave' ? Math.sin(state.clock.elapsedTime * 5) * 0.045 : 0;
    g.rotation.z += (tilt - g.rotation.z) * Math.min(1, delta * 5);
  });

  return (
    <group ref={group} position={[0, 1.2, 0]}>
      {/* Head — lathed profile, so there is a jaw and a cranium */}
      <mesh geometry={headGeo} castShadow>
        <meshStandardMaterial color={SKIN} roughness={0.6} />
      </mesh>

      {/* Ears */}
      {[1, -1].map((s) => (
        <group key={s} position={[s * 0.235, -0.02, -0.01]}>
          <mesh scale={[0.42, 1, 0.62]}>
            <sphereGeometry args={[0.055, 20, 20]} />
            <meshStandardMaterial color={SKIN_DEEP} roughness={0.65} />
          </mesh>
          <mesh position={[s * 0.008, 0, 0.006]} scale={[0.3, 0.6, 0.4]}>
            <sphereGeometry args={[0.04, 16, 16]} />
            <meshStandardMaterial color={SKIN_SHADOW} roughness={0.7} />
          </mesh>
        </group>
      ))}

      <Eye side={1} blinkRef={blink} look={look} />
      <Eye side={-1} blinkRef={blink} look={look} />

      {/* Nose — a small bump that sits proud of the face. Anything sunk into
          the head surface renders as a dark hole. */}
      <mesh position={[0, -0.055, 0.232]} scale={[0.85, 0.75, 0.9]}>
        <sphereGeometry args={[0.019, 20, 20]} />
        <meshStandardMaterial color={SKIN} roughness={0.58} />
      </mesh>

      {/* Mouth — a smile drawn as a row of small spheres along an arc. A
          torus with a thick tube relative to its radius fills in as a disc. */}
      {Array.from({ length: 9 }, (_, i) => {
        const t = (i / 8) * 2 - 1; // -1 .. 1
        return (
          <mesh
            key={i}
            position={[t * 0.026, -0.118 - (1 - t * t) * 0.012, 0.228]}
          >
            <sphereGeometry args={[0.0042, 10, 10]} />
            <meshStandardMaterial color="#a8555f" roughness={0.5} />
          </mesh>
        );
      })}

      {/* Cheeks */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.145, -0.075, 0.185]} scale={[1, 0.75, 0.35]}>
          <sphereGeometry args={[0.05, 20, 20]} />
          <meshStandardMaterial color={BLUSH} roughness={0.95} transparent opacity={0.38} />
        </mesh>
      ))}

      {/* Hair: one cap that follows the skull, cut off just above the brow.
          A second dome on top of it read as a helmet on a helmet. */}
      <mesh position={[0, 0.008, -0.006]} scale={[1.05, 1.04, 1.05]}>
        <sphereGeometry args={[0.258, 48, 48, 0, Math.PI * 2, 0, Math.PI * 0.47]} />
        <meshStandardMaterial color={HAIR} roughness={0.72} />
      </mesh>

      {/* Fringe: a thin swept band that sits on the forehead, above the brow.
          It has to stay above y 0.09 or it covers the eyes and nose. */}
      <mesh position={[0, 0.175, 0.075]} rotation={[0.62, 0, 0.04]} scale={[1, 0.22, 0.5]}>
        <sphereGeometry args={[0.205, 32, 32]} />
        <meshStandardMaterial color={HAIR_MID} roughness={0.72} />
      </mesh>

      {/* Side locks, falling in front of the ears */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.215, -0.09, 0.055]} rotation={[0.05, 0, s * 0.16]}>
          <capsuleGeometry args={[0.042, 0.28, 8, 16]} />
          <meshStandardMaterial color={HAIR} roughness={0.72} />
        </mesh>
      ))}

      {/* Braid down the back. It has to sit clear of the skull, or it shows
          through the face. */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          position={[Math.sin(i * 1.1) * 0.012, -0.06 - i * 0.075, -0.30 - i * 0.006]}
          scale={[1 - i * 0.11, 1, 1 - i * 0.11]}
        >
          <sphereGeometry args={[0.052, 20, 20]} />
          <meshStandardMaterial color={i % 2 ? HAIR_MID : HAIR} roughness={0.72} />
        </mesh>
      ))}

      {/* Ribbon */}
      <group position={[0.175, 0.215, 0.09]} rotation={[0, 0, -0.6]}>
        <mesh>
          <sphereGeometry args={[0.026, 16, 16]} />
          <meshStandardMaterial color={RIBBON} roughness={0.4} />
        </mesh>
        {[1, -1].map((s) => (
          <mesh key={s} position={[s * 0.055, 0.01, 0]} scale={[1.5, 0.9, 0.5]}>
            <sphereGeometry args={[0.04, 16, 16]} />
            <meshStandardMaterial color={RIBBON} roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Body                                                                        */
/* -------------------------------------------------------------------------- */

function Body({ mood }: { mood: Mood }) {
  const armR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const torsoGeo = useTorsoGeometry();
  const skirtGeo = useSkirtGeometry();

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (armR.current) {
      const target = mood === 'wave' ? -2.3 + Math.sin(t * 8) * 0.32 : -0.08 + Math.sin(t * 1.3) * 0.035;
      armR.current.rotation.z += (target - armR.current.rotation.z) * Math.min(1, delta * 7);
    }
    if (armL.current) {
      const target = 0.08 + Math.sin(t * 1.3 + 1.1) * 0.035;
      armL.current.rotation.z += (target - armL.current.rotation.z) * Math.min(1, delta * 7);
    }
    if (torso.current) {
      const breath = 1 + Math.sin(t * 1.7) * 0.011;
      torso.current.scale.y += (breath - torso.current.scale.y) * Math.min(1, delta * 3);
    }
  });

  return (
    <group position={[0, 0.56, 0]}>
      <group ref={torso}>
        {/* Torso — lathed, so there is a waist */}
        <mesh geometry={torsoGeo} castShadow>
          <meshStandardMaterial color={UNIFORM} roughness={0.7} />
        </mesh>

        {/* Skirt */}
        <mesh geometry={skirtGeo} position={[0, -0.16, 0]} castShadow>
          <meshStandardMaterial color={UNIFORM} roughness={0.7} side={THREE.DoubleSide} />
        </mesh>

        {/* Collar */}
        <mesh position={[0, 0.225, 0.01]} rotation={[0.08, 0, 0]}>
          <cylinderGeometry args={[0.105, 0.125, 0.045, 28]} />
          <meshStandardMaterial color={WHITE} roughness={0.55} />
        </mesh>
        {/* Neck ribbon */}
        <mesh position={[0, 0.2, 0.085]} rotation={[0.25, 0, 0]}>
          <boxGeometry args={[0.055, 0.04, 0.016]} />
          <meshStandardMaterial color={RIBBON} roughness={0.4} />
        </mesh>
      </group>

      {/* Neck */}
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.055, 0.062, 0.09, 20]} />
        <meshStandardMaterial color={SKIN_DEEP} roughness={0.62} />
      </mesh>

      {/* Arms */}
      {[
        { ref: armR, side: 1 },
        { ref: armL, side: -1 },
      ].map(({ ref, side }) => (
        <group key={side} ref={ref} position={[side * 0.155, 0.19, 0]}>
          {/* Upper arm */}
          <mesh position={[side * 0.012, -0.075, 0]} rotation={[0, 0, side * -0.06]} castShadow>
            <capsuleGeometry args={[0.036, 0.1, 8, 16]} />
            <meshStandardMaterial color={SKIN} roughness={0.62} />
          </mesh>
          {/* Forearm */}
          <mesh position={[side * 0.022, -0.185, 0.008]} rotation={[0.05, 0, side * -0.04]} castShadow>
            <capsuleGeometry args={[0.031, 0.1, 8, 16]} />
            <meshStandardMaterial color={SKIN} roughness={0.62} />
          </mesh>
          {/* Hand */}
          <mesh position={[side * 0.028, -0.255, 0.012]} scale={[0.8, 1, 0.62]}>
            <sphereGeometry args={[0.042, 20, 20]} />
            <meshStandardMaterial color={SKIN} roughness={0.62} />
          </mesh>
          {/* Sleeve */}
          <mesh position={[0, -0.015, 0]}>
            <cylinderGeometry args={[0.052, 0.048, 0.085, 20]} />
            <meshStandardMaterial color={UNIFORM} roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Legs */}
      {[1, -1].map((side) => (
        <group key={side} position={[side * 0.072, -0.34, 0]}>
          {/* Thigh */}
          <mesh position={[0, -0.06, 0]} castShadow>
            <capsuleGeometry args={[0.044, 0.1, 8, 16]} />
            <meshStandardMaterial color={SKIN_DEEP} roughness={0.64} />
          </mesh>
          {/* Calf */}
          <mesh position={[0, -0.19, 0]} castShadow>
            <capsuleGeometry args={[0.036, 0.1, 8, 16]} />
            <meshStandardMaterial color={SKIN_DEEP} roughness={0.64} />
          </mesh>
          {/* Knee sock */}
          <mesh position={[0, -0.235, 0]}>
            <cylinderGeometry args={[0.04, 0.036, 0.13, 20]} />
            <meshStandardMaterial color={WHITE} roughness={0.82} />
          </mesh>
          {/* Shoe */}
          <mesh position={[0, -0.315, 0.022]} scale={[0.85, 0.62, 1.3]} castShadow>
            <sphereGeometry args={[0.048, 20, 20]} />
            <meshStandardMaterial color={SHOE} roughness={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* -------------------------------------------------------------------------- */

function PointerTracker({ pointer }: { pointer: React.MutableRefObject<{ x: number; y: number }> }) {
  useFrame((state) => {
    pointer.current.x = state.pointer.x;
    pointer.current.y = state.pointer.y;
  });
  return null;
}

function Character({ mood }: { mood: Mood }) {
  const pointer = useRef({ x: 0, y: 0 });
  const root = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (!root.current) return;
    const bob = Math.sin(state.clock.elapsedTime * 1.5) * 0.01;
    root.current.position.y += (bob - root.current.position.y) * Math.min(1, delta * 4);
    const sway = Math.sin(state.clock.elapsedTime * 0.85) * 0.01;
    root.current.rotation.z += (sway - root.current.rotation.z) * Math.min(1, delta * 2);
  });

  return (
    <group ref={root}>
      <PointerTracker pointer={pointer} />
      <Head pointer={pointer} mood={mood} />
      <Body mood={mood} />
    </group>
  );
}

export default function GirlScene({ className }: { className?: string }) {
  const [mood, setMood] = useState<Mood>('idle');

  return (
    <div
      className={className}
      onPointerEnter={() => setMood('wave')}
      onPointerLeave={() => setMood('idle')}
      onClick={() => {
        setMood('happy');
        window.setTimeout(() => setMood('idle'), 1200);
      }}
      role="img"
      aria-label="A friendly 3D schoolgirl waving. Move your pointer and she looks at you."
      style={{ cursor: 'pointer', touchAction: 'manipulation' }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.66, 3.5], fov: 32 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ camera, scene }) => { camera.lookAt(0, 0.66, 0); (window as any).__scene = scene; (window as any).__camera = camera; }}
      >
        <ambientLight intensity={0.55} />
        {/* Key light, warm, from upper right */}
        <directionalLight
          position={[2.4, 3.4, 2.6]}
          intensity={2.4}
          color="#fff6ee"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        {/* Fill, cool, from the left — this is what stops it looking flat */}
        <directionalLight position={[-2.8, 1.4, 1.2]} intensity={0.75} color="#e8f0ff" />
        {/* Rim from behind, separates her from the background */}
        <directionalLight position={[0, 2.2, -3]} intensity={1.1} color="#ffe0ef" />
        {/* Bounce from below */}
        <pointLight position={[0, -0.4, 1.6]} intensity={0.3} color="#fff2f6" />
        <Suspense fallback={null}>
          <Character mood={mood} />
          <ContactShadows position={[0, -0.66, 0]} opacity={0.26} scale={2.4} blur={2.2} far={1.1} />
          <Environment preset="apartment" />
        </Suspense>
      </Canvas>
    </div>
  );
}
