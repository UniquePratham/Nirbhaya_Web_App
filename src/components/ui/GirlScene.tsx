'use client';

import React, { useRef, useState, useMemo, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

/**
 * A small schoolgirl, built from geometry.
 *
 * The landing page used to embed a stock Spline scene of a black robot — a
 * 6.4 MB runtime plus a remote download, and the same asset every shadcn
 * "spotlight" demo ships. This replaces it with a character that belongs to
 * the product.
 *
 * Proportions follow a stylised child rather than a doll: a head about a fifth
 * of the total height, a short torso, and limbs with real taper. The face is
 * built from separate parts — sclera, iris, pupil, catchlight, brow, lash line
 * — so it reads as a face rather than two dots. Hair is a swept cap plus a
 * fringe of individual strands, a braid, and a ribbon.
 *
 * She looks at the pointer, blinks on a random interval, breathes, shifts her
 * weight, and waves when you hover her. All of it runs in useFrame, so there
 * are no React re-renders per frame.
 */

type Mood = 'idle' | 'wave' | 'happy';

const SKIN = '#f2c9a8';
const SKIN_SHADE = '#e0b092';
const SKIN_BLUSH = '#e88f9e';
const HAIR = '#2f1d14';
const HAIR_MID = '#3d271b';
const HAIR_HI = '#4a3122';
const UNIFORM = '#c56ca1';
const UNIFORM_DARK = '#a9558a';
const COLLAR = '#fdfbfc';
const RIBBON = '#b8457f';
const SOCK = '#fdfbfc';
const SHOE = '#3b2b33';
const IRIS = '#5b3a24';
const PUPIL = '#1a1210';
const LASH = '#241610';
const BROW = '#3a2418';

/** A tapered limb: a capsule with a slight scale so it is not a plain tube. */
function Limb({
  from,
  to,
  radius,
  color,
  taper = 0.82,
}: {
  from: [number, number, number];
  to: [number, number, number];
  radius: number;
  color: string;
  taper?: number;
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    return { position: mid, quaternion: q, length: len };
  }, [from, to]);

  return (
    <mesh position={position} quaternion={quaternion} castShadow>
      <capsuleGeometry args={[radius * taper, Math.max(0.01, length - radius), 8, 16]} />
      <meshStandardMaterial color={color} roughness={0.68} />
    </mesh>
  );
}

/** One eye: sclera, iris, pupil, catchlight, lash line and brow. */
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

  useFrame((_, delta) => {
    if (group.current) {
      const tx = look.current.x * 0.012;
      const ty = look.current.y * 0.008;
      group.current.position.x += (side * 0.088 + tx - group.current.position.x) * Math.min(1, delta * 12);
      group.current.position.y += (0.015 + ty - group.current.position.y) * Math.min(1, delta * 12);
    }
    if (lid.current) {
      lid.current.scale.y = blinkRef.current;
    }
  });

  return (
    <group ref={group} position={[side * 0.088, 0.015, 0.245]}>
      {/* Sclera — slightly flattened so it sits in the socket */}
      <mesh scale={[1, 0.92, 0.55]}>
        <sphereGeometry args={[0.052, 24, 24]} />
        <meshStandardMaterial color="#fdfaf8" roughness={0.28} />
      </mesh>
      {/* Iris */}
      <mesh position={[0, 0, 0.026]} scale={[1, 1, 0.5]}>
        <sphereGeometry args={[0.031, 24, 24]} />
        <meshStandardMaterial color={IRIS} roughness={0.22} />
      </mesh>
      {/* Pupil */}
      <mesh position={[0, 0, 0.038]} scale={[1, 1, 0.4]}>
        <sphereGeometry args={[0.016, 20, 20]} />
        <meshStandardMaterial color={PUPIL} roughness={0.15} />
      </mesh>
      {/* Catchlight — the single detail that makes an eye look alive */}
      <mesh position={[0.011, 0.012, 0.045]}>
        <sphereGeometry args={[0.0075, 12, 12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* Upper lash line */}
      <mesh position={[0, 0.036, 0.03]} rotation={[0.25, 0, 0]}>
        <torusGeometry args={[0.05, 0.006, 8, 20, Math.PI]} />
        <meshStandardMaterial color={LASH} roughness={0.5} />
      </mesh>
      {/* Eyelid, scaled on blink */}
      <mesh ref={lid} position={[0, 0.004, 0.036]} scale={[1, 0, 1]}>
        <circleGeometry args={[0.056, 24]} />
        <meshStandardMaterial color={SKIN} roughness={0.66} />
      </mesh>
      {/* Brow */}
      <mesh position={[0, 0.082, 0.028]} rotation={[0, 0, side * -0.12]}>
        <capsuleGeometry args={[0.0075, 0.052, 6, 12]} />
        <meshStandardMaterial color={BROW} roughness={0.7} />
      </mesh>
    </group>
  );
}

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

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;

    const targetY = THREE.MathUtils.clamp(pointer.current.x * 0.5, -0.5, 0.5);
    const targetX = THREE.MathUtils.clamp(-pointer.current.y * 0.3, -0.3, 0.3);
    g.rotation.y += (targetY - g.rotation.y) * Math.min(1, delta * 6);
    g.rotation.x += (targetX - g.rotation.x) * Math.min(1, delta * 6);

    look.current.x = pointer.current.x;
    look.current.y = pointer.current.y;

    nextBlink.current -= delta;
    if (nextBlink.current <= 0) {
      blink.current = 1;
      nextBlink.current = 2.4 + Math.random() * 3.6;
    }
    if (blink.current > 0) {
      blink.current = Math.max(0, blink.current - delta * 9);
    }

    const tilt = mood === 'wave' ? Math.sin(state.clock.elapsedTime * 5) * 0.05 : 0;
    g.rotation.z += (tilt - g.rotation.z) * Math.min(1, delta * 5);
  });

  return (
    <group ref={group} position={[0, 1.16, 0]}>
      {/* Skull — slightly taller than wide, jaw tapered by a second sphere */}
      <mesh castShadow scale={[1, 1.06, 0.96]}>
        <sphereGeometry args={[0.3, 40, 40]} />
        <meshStandardMaterial color={SKIN} roughness={0.66} />
      </mesh>
      {/* Jaw / chin */}
      <mesh position={[0, -0.13, 0.03]} scale={[0.82, 0.72, 0.86]}>
        <sphereGeometry args={[0.24, 32, 32]} />
        <meshStandardMaterial color={SKIN} roughness={0.66} />
      </mesh>

      {/* Ears */}
      <mesh position={[0.295, -0.01, 0]} scale={[0.5, 1, 0.7]}>
        <sphereGeometry args={[0.062, 20, 20]} />
        <meshStandardMaterial color={SKIN_SHADE} roughness={0.7} />
      </mesh>
      <mesh position={[-0.295, -0.01, 0]} scale={[0.5, 1, 0.7]}>
        <sphereGeometry args={[0.062, 20, 20]} />
        <meshStandardMaterial color={SKIN_SHADE} roughness={0.7} />
      </mesh>

      <Eye side={1} blinkRef={blink} look={look} />
      <Eye side={-1} blinkRef={blink} look={look} />

      {/* Nose — a small wedge, not a sphere */}
      <mesh position={[0, -0.055, 0.285]} rotation={[0.35, 0, 0]} scale={[0.7, 1, 0.7]}>
        <coneGeometry args={[0.022, 0.05, 12]} />
        <meshStandardMaterial color={SKIN_SHADE} roughness={0.7} />
      </mesh>

      {/* Mouth — a soft smile */}
      <mesh position={[0, -0.135, 0.268]} rotation={[0.15, 0, Math.PI]}>
        <torusGeometry args={[0.042, 0.009, 8, 24, Math.PI]} />
        <meshStandardMaterial color="#a85a63" roughness={0.55} />
      </mesh>

      {/* Cheeks */}
      <mesh position={[0.17, -0.075, 0.235]} scale={[1, 0.8, 0.4]}>
        <sphereGeometry args={[0.055, 20, 20]} />
        <meshStandardMaterial color={SKIN_BLUSH} roughness={0.9} transparent opacity={0.42} />
      </mesh>
      <mesh position={[-0.17, -0.075, 0.235]} scale={[1, 0.8, 0.4]}>
        <sphereGeometry args={[0.055, 20, 20]} />
        <meshStandardMaterial color={SKIN_BLUSH} roughness={0.9} transparent opacity={0.42} />
      </mesh>

      {/* Hair: swept cap */}
      <mesh position={[0, 0.035, -0.012]} scale={[1.07, 1.05, 1.07]}>
        <sphereGeometry args={[0.3, 40, 40, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshStandardMaterial color={HAIR} roughness={0.74} />
      </mesh>

      {/* Fringe: individual strands across the forehead */}
      {useMemo(
        () =>
          Array.from({ length: 9 }, (_, i) => {
            const t = (i - 4) / 4;
            return {
              key: i,
              x: t * 0.2,
              y: 0.245 - Math.abs(t) * 0.03,
              z: 0.235 - Math.abs(t) * 0.03,
              rot: t * 0.5,
              len: 0.1 - Math.abs(t) * 0.025,
            };
          }),
        []
      ).map((s) => (
        <mesh key={s.key} position={[s.x, s.y, s.z]} rotation={[0.28, 0, s.rot]}>
          <capsuleGeometry args={[0.026, s.len, 6, 12]} />
          <meshStandardMaterial color={HAIR_MID} roughness={0.74} />
        </mesh>
      ))}

      {/* Side locks framing the face */}
      <mesh position={[0.255, -0.06, 0.06]} rotation={[0, 0, 0.22]}>
        <capsuleGeometry args={[0.045, 0.3, 8, 16]} />
        <meshStandardMaterial color={HAIR} roughness={0.74} />
      </mesh>
      <mesh position={[-0.255, -0.06, 0.06]} rotation={[0, 0, -0.22]}>
        <capsuleGeometry args={[0.045, 0.3, 8, 16]} />
        <meshStandardMaterial color={HAIR} roughness={0.74} />
      </mesh>

      {/* Braid down the back */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, -0.02 - i * 0.085, -0.27]} scale={[1 - i * 0.12, 1, 1 - i * 0.12]}>
          <sphereGeometry args={[0.062, 20, 20]} />
          <meshStandardMaterial color={i % 2 ? HAIR_MID : HAIR} roughness={0.74} />
        </mesh>
      ))}

      {/* Ribbon */}
      <group position={[0.2, 0.235, 0.1]} rotation={[0, 0, -0.55]}>
        <mesh>
          <sphereGeometry args={[0.032, 16, 16]} />
          <meshStandardMaterial color={RIBBON} roughness={0.45} />
        </mesh>
        <mesh position={[0.062, 0.012, 0]} scale={[1.5, 0.85, 0.55]}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshStandardMaterial color={RIBBON} roughness={0.45} />
        </mesh>
        <mesh position={[-0.062, 0.012, 0]} scale={[1.5, 0.85, 0.55]}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshStandardMaterial color={RIBBON} roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
}

function Body({ mood }: { mood: Mood }) {
  const armR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    if (armR.current) {
      const target = mood === 'wave' ? -2.25 + Math.sin(t * 8) * 0.3 : -0.1 + Math.sin(t * 1.3) * 0.04;
      armR.current.rotation.z += (target - armR.current.rotation.z) * Math.min(1, delta * 7);
    }
    if (armL.current) {
      const target = 0.1 + Math.sin(t * 1.3 + 1.1) * 0.04;
      armL.current.rotation.z += (target - armL.current.rotation.z) * Math.min(1, delta * 7);
    }
    // Breathing: a small vertical scale on the torso.
    if (torso.current) {
      const breath = 1 + Math.sin(t * 1.7) * 0.012;
      torso.current.scale.y += (breath - torso.current.scale.y) * Math.min(1, delta * 3);
    }
  });

  return (
    <group position={[0, 0.52, 0]}>
      <group ref={torso}>
        {/* Torso — a rounded box reads as a body, not a cone */}
        <RoundedBox args={[0.34, 0.42, 0.22]} radius={0.09} smoothness={4} castShadow position={[0, 0.1, 0]}>
          <meshStandardMaterial color={UNIFORM} roughness={0.72} />
        </RoundedBox>

        {/* Skirt — a short pleated flare */}
        <mesh position={[0, -0.16, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.34, 0.26, 24, 1, true]} />
          <meshStandardMaterial color={UNIFORM} roughness={0.72} side={THREE.DoubleSide} />
        </mesh>
        {/* Pleat lines */}
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.sin(a) * 0.27, -0.16, Math.cos(a) * 0.27]}
              rotation={[0, a, 0]}
            >
              <boxGeometry args={[0.006, 0.25, 0.02]} />
              <meshStandardMaterial color={UNIFORM_DARK} roughness={0.75} />
            </mesh>
          );
        })}

        {/* Collar */}
        <mesh position={[0, 0.31, 0.02]} rotation={[0.1, 0, 0]}>
          <cylinderGeometry args={[0.13, 0.15, 0.05, 24]} />
          <meshStandardMaterial color={COLLAR} roughness={0.6} />
        </mesh>
        {/* Neck ribbon */}
        <mesh position={[0, 0.27, 0.115]} rotation={[0.2, 0, 0]}>
          <boxGeometry args={[0.07, 0.05, 0.02]} />
          <meshStandardMaterial color={RIBBON} roughness={0.45} />
        </mesh>
      </group>

      {/* Neck */}
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.062, 0.07, 0.1, 20]} />
        <meshStandardMaterial color={SKIN_SHADE} roughness={0.68} />
      </mesh>

      {/* Arms — upper and fore, with a hand */}
      <group ref={armR} position={[0.185, 0.26, 0]}>
        <Limb from={[0, 0, 0]} to={[0.02, -0.17, 0]} radius={0.045} color={SKIN} />
        <Limb from={[0.02, -0.17, 0]} to={[0.03, -0.32, 0.01]} radius={0.038} color={SKIN} />
        <mesh position={[0.03, -0.35, 0.012]} scale={[0.85, 1, 0.7]}>
          <sphereGeometry args={[0.05, 20, 20]} />
          <meshStandardMaterial color={SKIN} roughness={0.66} />
        </mesh>
        {/* Short sleeve */}
        <mesh position={[0, -0.03, 0]}>
          <cylinderGeometry args={[0.062, 0.058, 0.1, 20]} />
          <meshStandardMaterial color={UNIFORM} roughness={0.72} />
        </mesh>
      </group>
      <group ref={armL} position={[-0.185, 0.26, 0]}>
        <Limb from={[0, 0, 0]} to={[-0.02, -0.17, 0]} radius={0.045} color={SKIN} />
        <Limb from={[-0.02, -0.17, 0]} to={[-0.03, -0.32, 0.01]} radius={0.038} color={SKIN} />
        <mesh position={[-0.03, -0.35, 0.012]} scale={[0.85, 1, 0.7]}>
          <sphereGeometry args={[0.05, 20, 20]} />
          <meshStandardMaterial color={SKIN} roughness={0.66} />
        </mesh>
        <mesh position={[0, -0.03, 0]}>
          <cylinderGeometry args={[0.062, 0.058, 0.1, 20]} />
          <meshStandardMaterial color={UNIFORM} roughness={0.72} />
        </mesh>
      </group>

      {/* Legs — thigh, calf, sock, shoe */}
      {[1, -1].map((side) => (
        <group key={side} position={[side * 0.085, -0.3, 0]}>
          <Limb from={[0, 0, 0]} to={[0, -0.2, 0]} radius={0.052} color={SKIN_SHADE} />
          <Limb from={[0, -0.2, 0]} to={[0, -0.38, 0]} radius={0.042} color={SKIN_SHADE} />
          {/* Knee sock */}
          <mesh position={[0, -0.32, 0]}>
            <cylinderGeometry args={[0.046, 0.042, 0.14, 20]} />
            <meshStandardMaterial color={SOCK} roughness={0.8} />
          </mesh>
          {/* Shoe */}
          <mesh position={[0, -0.42, 0.03]} scale={[0.9, 0.7, 1.35]} castShadow>
            <sphereGeometry args={[0.055, 20, 20]} />
            <meshStandardMaterial color={SHOE} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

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
    const bob = Math.sin(state.clock.elapsedTime * 1.5) * 0.012;
    root.current.position.y += (bob - root.current.position.y) * Math.min(1, delta * 4);
    // Weight shift
    const sway = Math.sin(state.clock.elapsedTime * 0.9) * 0.012;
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
        camera={{ position: [0, 0.63, 3.7], fov: 34 }}
        gl={{ antialias: true, alpha: true }}
        // The character spans y -0.24 to 1.50, so its centre is 0.63. The
        // default camera looks at the origin, which cropped her head.
        onCreated={({ camera }) => camera.lookAt(0, 0.63, 0)}
      >
        <ambientLight intensity={0.7} />
        <directionalLight
          position={[2.2, 3.6, 2.8]}
          intensity={2.1}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-2.6, 1.8, -1.6]} intensity={0.6} color="#ffe3f0" />
        <pointLight position={[0, 0.4, 2]} intensity={0.35} color="#fff4f8" />
        <Suspense fallback={null}>
          <Character mood={mood} />
          <ContactShadows position={[0, -0.62, 0]} opacity={0.28} scale={2.6} blur={2.4} far={1.2} />
          <Environment preset="apartment" />
        </Suspense>
      </Canvas>
    </div>
  );
}
