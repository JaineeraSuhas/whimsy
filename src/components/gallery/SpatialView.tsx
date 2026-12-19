"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { seeded } from "@/lib/layout/random";
import { spatialLayout, type SpatialLayout, type Transform } from "@/lib/layout/spatial";
import type { Photo } from "@/lib/types";

export const MAX_3D_PHOTOS = 300;

function useTexture(photo: Photo) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let active = true;
    let made: THREE.Texture | null = null;
    // WebGL ignores flipY for ImageBitmaps, so flip while decoding.
    createImageBitmap(photo.thumbnail, { imageOrientation: "flipY" })
      .then((bitmap) => {
        if (!active) return bitmap.close();
        made = new THREE.Texture(bitmap);
        made.flipY = false;
        made.colorSpace = THREE.SRGBColorSpace;
        made.needsUpdate = true;
        setTexture(made);
        invalidate();
      })
      .catch((e) => console.warn("Could not load", photo.name, e));
    return () => {
      active = false;
      (made?.image as ImageBitmap | undefined)?.close();
      made?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a photo's thumbnail never changes
  }, [photo.id]);
  return texture;
}

interface CardProps {
  photo: Photo;
  transform: Transform;
  index: number;
  mode: SpatialLayout;
  height: number;
  animate: boolean;
  onOpen: (id: string) => void;
}

function Card({ photo, transform, index, mode, height, animate, onOpen }: CardProps) {
  const card = useRef<THREE.Group>(null);
  const texture = useTexture(photo);
  const [x, y, z] = transform.position;

  useFrame(({ clock, camera }, delta) => {
    const group = card.current;
    if (!group) return;
    if (mode === "particles" || mode === "snowfall") group.lookAt(camera.position);
    if (!animate) return;
    const t = clock.elapsedTime;
    if (mode === "snowfall") {
      group.position.y -= delta * (3 + seeded(index) * 5);
      if (group.position.y < -height / 2) group.position.y += height;
      group.position.x = x + Math.sin(t * 0.3 + index) * 1.5;
    } else {
      group.position.y = y + Math.sin(t * 0.6 + index) * (mode === "particles" ? 1.2 : 0.15);
    }
  });

  const aspect = Math.min(2, Math.max(0.5, photo.width / photo.height));
  const open = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta < 6) onOpen(photo.id); // Ignore the click that ends an orbit drag.
  };

  // Two one-sided planes, back to back, so a photo never appears mirrored from behind.
  return (
    <group
      ref={card}
      position={[x, y, z]}
      rotation={[0, transform.rotationY, 0]}
      onClick={open}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      {[0, Math.PI].map((turn) => (
        <mesh key={turn} rotation={[0, turn, 0]}>
          <planeGeometry args={[5 * aspect, 5]} />
          {/* The key recompiles the material when the texture arrives. */}
          <meshBasicMaterial key={texture ? "photo" : "empty"} map={texture} color={texture ? "#fff" : "#222"} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// three.js needs WebGL 2 and throws without it, which would take the whole page down.
function hasWebGL() {
  const context = document.createElement("canvas").getContext("webgl2");
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(context);
}

interface Props {
  photos: Photo[];
  mode: SpatialLayout;
  paused: boolean;
  onOpen: (id: string) => void;
}

export default function SpatialView({ photos, mode, paused, onOpen }: Props) {
  const shown = useMemo(() => photos.slice(0, MAX_3D_PHOTOS), [photos]);
  const [environment] = useState(() => ({
    webgl: hasWebGL(),
    compact: window.innerWidth < 768,
    animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));
  const transforms = useMemo(() => spatialLayout(mode, shown.length, environment.compact), [mode, shown.length, environment]);

  const extent = Math.max(10, ...transforms.map((t) => Math.hypot(t.position[0], t.position[2])));
  const height = Math.max(36, ...transforms.map((t) => Math.abs(t.position[1]) * 2));
  const distance = Math.min(110, extent * 1.4 + (environment.compact ? 30 : 18));

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  if (!environment.webgl) {
    return (
      <p role="alert" className="flex h-full items-center justify-center p-8 text-center text-white/70">
        3D layouts need WebGL, which this browser has turned off or does not support. The Canvas layout still works.
      </p>
    );
  }

  return (
    <Canvas
      camera={{ position: [0, mode === "wave" ? distance * 0.4 : 0, distance], fov: 60, far: 1000 }}
      dpr={[1, 1.5]}
      frameloop={paused ? "never" : "always"}
    >
      <OrbitControls
        enableDamping
        enabled={mode !== "snowfall"}
        autoRotate={environment.animate && mode !== "snowfall"}
        autoRotateSpeed={0.5}
      />
      {shown.map((photo, i) => (
        <Card key={photo.id} photo={photo} index={i} transform={transforms[i]} mode={mode} height={height} animate={environment.animate} onOpen={onOpen} />
      ))}
    </Canvas>
  );
}
