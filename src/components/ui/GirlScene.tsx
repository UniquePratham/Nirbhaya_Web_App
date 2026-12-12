'use client';

import React, { useRef, useState, useMemo, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, ContactShadows, Environment } from '@react-three/drei';
import * as THREE from 'three';

/**
 * A small, friendly 3D character built from primitives.
 *
 * The landing page used to embed a stock Spline scene of a black robot. It was
 * a 6.4 MB runtime plus a remote .splinecode download, it read as menacing on a
 * women's-safety product, and it was the same asset every shadcn "spotlight"
 * demo ships. This replaces it with a character that belongs to the product:
 * a girl in the app's own palette, built from geometry so there is no remote
 * asset and no extra runtime.
 *
 * She follows the pointer with her head and eyes, blinks, waves when you hover
 * her, and bobs gently. Everything is driven by useFrame, so it costs one
 * render loop and no React re-renders.
 */

type Mood = 'idle' | 'wave' | 'happy';

const SKIN = '#f0c3a4';
const SKIN_SHADE = '#e0ab8b';
const HAIR = '#3a2418';
const HAIR_LIGHT = '#4d3122';
const DRESS = '#c56ca1';
const DRESS_DARK = '#a9558a';
const SHOE = '#4a3b52';
const EYE = '#2b1d16';
const BLUSH = '#e88fa8';

/** Head + eyes + hair, tracking the pointer. */
function Head({ pointer, mood }: { pointer: React.MutableRefObject<{ x: number; y: number }>; mood: Mood }) {
  const group = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Mesh>(null);
  const eyeR = useRef<THREE.Mesh>(null);
  const lidL = useRef<THREE.Mesh>(null);
  const lidR = useRef<THREE.Mesh>(null);
  const blink = useRef(0);
  const nextBlink = useRef(2 + Math.random() * 3);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;

    // Head turns toward the pointer, damped and clamped so it never spins.
    const targetY = THREE.MathUtils.clamp(pointer.current.x * 0.45, -0.45, 0.45);
    const targetX = THREE.MathUtils.clamp(-pointer.current.y * 0.28, -0.28, 0.28);
    g.rotation.y += (targetY - g.rotation.y) * Math.min(1, delta * 6);
    g.rotation.x += (targetX - g.rotation.x) * Math.min(1, delta * 6);

    // Eyes lead the head slightly.
    const eyeX = THREE.MathUtils.clamp(pointer.current.x * 0.012, -0.012, 0.012);
    const eyeY = THREE.MathUtils.clamp(-pointer.current.y * 0.008, -0.008, 0.008);
    if (eyeL.current) {
      eyeL.current.position.x += (0.075 + eyeX - eyeL.current.position.x) * Math.min(1, delta * 10);
      eyeL.current.position.y += (0.02 + eyeY - eyeL.current.position.y) * Math.min(1, delta * 10);
    }
    if (eyeR.current) {
      eyeR.current.position.x += (-0.075 + eyeX - eyeR.current.position.x) * Math.min(1, delta * 10);
      eyeR.current.position.y += (0.02 + eyeY - eyeR.current.position.y) * Math.min(1, delta * 10);
    }

    // Blink: squash the eyes for ~120ms every few seconds.
    nextBlink.current -= delta;
    if (nextBlink.current <= 0) {
      blink.current = 1;
      nextBlink.current = 2.5 + Math.random() * 3.5;
    }
    if (blink.current > 0) {
      blink.current = Math.max(0, blink.current - delta * 8);
      const s = blink.current; // 0 = open, 1 = closed
      if (lidL.current) lidL.current.scale.y = s;
      if (lidR.current) lidR.current.scale.y = s;
    }

    // A small happy tilt when she is waving.
    const tilt = mood === 'wave' ? Math.sin(state.clock.elapsedTime * 6) * 0.06 : 0;
    g.rotation.z += (tilt - g.rotation.z) * Math.min(1, delta * 5);
  });

  return (
    <group ref={group} position={[0, 1.02, 0]}>
      {/* Head */}
      <mesh castShadow>
        <sphereGeometry args={[0.34, 32, 32]} />
        <meshStandardMaterial color={SKIN} roughness={0.62} metalness={0} />
      </mesh>

      {/* Cheeks */}
      <mesh position={[0.19, -0.06, 0.26]}>
        <sphereGeometry args={[0.055, 16, 16]} />
        <meshStandardMaterial color={BLUSH} roughness={0.9} transparent opacity={0.55} />
      </mesh>
      <mesh position={[-0.19, -0.06, 0.26]}>
        <sphereGeometry args={[0.055, 16, 16]} />
        <meshStandardMaterial color={BLUSH} roughness={0.9} transparent opacity={0.55} />
      </mesh>

      {/* Eyes */}
      <mesh ref={eyeL} position={[0.075, 0.02, 0.3]}>
        <sphereGeometry args={[0.042, 16, 16]} />
        <meshStandardMaterial color={EYE} roughness={0.25} />
      </mesh>
      <mesh ref={eyeR} position={[-0.075, 0.02, 0.3]}>
        <sphereGeometry args={[0.042, 16, 16]} />
        <meshStandardMaterial color={EYE} roughness={0.25} />
      </mesh>

      {/* Eyelids: flat discs that scale up only while blinking, so the eyes
          stay visible the rest of the time. */}
      <mesh ref={lidL} position={[0.075, 0.02, 0.338]} scale={[1, 0, 1]}>
        <circleGeometry args={[0.052, 20]} />
        <meshStandardMaterial color={SKIN} roughness={0.62} />
      </mesh>
      <mesh ref={lidR} position={[-0.075, 0.02, 0.338]} scale={[1, 0, 1]}>
        <circleGeometry args={[0.052, 20]} />
        <meshStandardMaterial color={SKIN} roughness={0.62} />
      </mesh>

      {/* Smile */}
      <mesh position={[0, -0.1, 0.3]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.055, 0.011, 8, 20, Math.PI]} />
        <meshStandardMaterial color="#8d4a5c" roughness={0.6} />
      </mesh>

      {/* Hair: a cap plus a bun and two side strands */}
      <mesh position={[0, 0.075, -0.015]} scale={[1.06, 1.02, 1.06]}>
        <sphereGeometry args={[0.348, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
        <meshStandardMaterial color={HAIR} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.3, -0.16]}>
        <sphereGeometry args={[0.15, 24, 24]} />
        <meshStandardMaterial color={HAIR_LIGHT} roughness={0.78} />
      </mesh>
      <mesh position={[0.3, -0.02, 0.02]} rotation={[0, 0, 0.35]}>
        <capsuleGeometry args={[0.05, 0.3, 8, 16]} />
        <meshStandardMaterial color={HAIR} roughness={0.78} />
      </mesh>
      <mesh position={[-0.3, -0.02, 0.02]} rotation={[0, 0, -0.35]}>
        <capsuleGeometry args={[0.05, 0.3, 8, 16]} />
        <meshStandardMaterial color={HAIR} roughness={0.78} />
      </mesh>

      {/* Hair bow */}
      <group position={[0.24, 0.24, 0.12]} rotation={[0, 0, -0.5]}>
        <mesh>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial color={DRESS} roughness={0.5} />
        </mesh>
        <mesh position={[0.09, 0.02, 0]} scale={[1.4, 0.8, 0.6]}>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial color={DRESS} roughness={0.5} />
        </mesh>
        <mesh position={[-0.09, 0.02, 0]} scale={[1.4, 0.8, 0.6]}>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial color={DRESS} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/** Torso, arms and legs. The right arm waves when `mood` is 'wave'. */
function Body({ mood }: { mood: Mood }) {
  const armR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (armR.current) {
      const target = mood === 'wave' ? -2.1 + Math.sin(t * 9) * 0.28 : -0.12 + Math.sin(t * 1.4) * 0.05;
      armR.current.rotation.z += (target - armR.current.rotation.z) * Math.min(1, delta * 7);
    }
    if (armL.current) {
      const target = 0.12 + Math.sin(t * 1.4 + 1) * 0.05;
      armL.current.rotation.z += (target - armL.current.rotation.z) * Math.min(1, delta * 7);
    }
  });

  return (
    <group position={[0, 0.42, 0]}>
      {/* Dress */}
      <mesh castShadow position={[0, 0.06, 0]}>
        <coneGeometry args={[0.34, 0.62, 32, 1, true]} />
        <meshStandardMaterial color={DRESS} roughness={0.72} side={THREE.DoubleSide} />
      </mesh>
      {/* Collar */}
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.15, 0.17, 0.08, 24]} />
        <meshStandardMaterial color={DRESS_DARK} roughness={0.7} />
      </mesh>

      {/* Arms */}
      <group ref={armR} position={[0.24, 0.28, 0]}>
        <mesh castShadow position={[0, -0.16, 0]}>
          <capsuleGeometry args={[0.055, 0.26, 8, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.62} />
        </mesh>
        <mesh position={[0, -0.32, 0]}>
          <sphereGeometry args={[0.062, 16, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.62} />
        </mesh>
      </group>
      <group ref={armL} position={[-0.24, 0.28, 0]}>
        <mesh castShadow position={[0, -0.16, 0]}>
          <capsuleGeometry args={[0.055, 0.26, 8, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.62} />
        </mesh>
        <mesh position={[0, -0.32, 0]}>
          <sphereGeometry args={[0.062, 16, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.62} />
        </mesh>
      </group>

      {/* Legs */}
      <mesh castShadow position={[0.1, -0.42, 0]}>
        <capsuleGeometry args={[0.055, 0.2, 8, 16]} />
        <meshStandardMaterial color={SKIN_SHADE} roughness={0.65} />
      </mesh>
      <mesh castShadow position={[-0.1, -0.42, 0]}>
        <capsuleGeometry args={[0.055, 0.2, 8, 16]} />
        <meshStandardMaterial color={SKIN_SHADE} roughness={0.65} />
      </mesh>

      {/* Shoes */}
      <mesh position={[0.1, -0.56, 0.03]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <meshStandardMaterial color={SHOE} roughness={0.6} />
      </mesh>
      <mesh position={[-0.1, -0.56, 0.03]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <meshStandardMaterial color={SHOE} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Reads the pointer and normalises it to -1..1 for the character to follow. */
function PointerTracker({ pointer }: { pointer: React.MutableRefObject<{ x: number; y: number }> }) {
  const { size } = useThree();
  useFrame((state) => {
    pointer.current.x = (state.pointer.x * size.width) / Math.max(size.width, 1);
    pointer.current.y = state.pointer.y;
  });
  return null;
}

function Character({ mood }: { mood: Mood }) {
  const pointer = useRef({ x: 0, y: 0 });
  const root = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (!root.current) return;
    // Gentle idle bob.
    const bob = Math.sin(state.clock.elapsedTime * 1.6) * 0.018;
    root.current.position.y += (bob - root.current.position.y) * Math.min(1, delta * 4);
  });

  return (
    <group ref={root}>
      <PointerTracker pointer={pointer} />
      <Float speed={1.4} rotationIntensity={0.12} floatIntensity={0.28}>
        <Head pointer={pointer} mood={mood} />
        <Body mood={mood} />
      </Float>
    </group>
  );
}

export default function GirlScene({ className }: { className?: string }) {
  const [mood, setMood] = useState<Mood>('idle');

  const handleEnter = () => setMood('wave');
  const handleLeave = () => setMood('idle');
  const handleClick = () => {
    setMood('happy');
    window.setTimeout(() => setMood('idle'), 1200);
  };

  return (
    <div
      className={className}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      onClick={handleClick}
      role="img"
      aria-label="A friendly 3D character waving. Move your pointer to make her look at you."
      style={{ cursor: 'pointer', touchAction: 'manipulation' }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 1.05, 3.9], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight
          position={[2.5, 4, 3]}
          intensity={1.5}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-3, 2, -2]} intensity={0.45} color="#ffd9ec" />
        <Suspense fallback={null}>
          <Character mood={mood} />
          <ContactShadows position={[0, -0.66, 0]} opacity={0.3} scale={3} blur={2.6} far={1.4} />
          <Environment preset="sunset" />
        </Suspense>
      </Canvas>
    </div>
  );
}
