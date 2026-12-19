"use client";

import { useRef, useState, useEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Photo } from '@/lib/types';
import { Grid3x3, Circle, Sparkles, Waves, Dna, Cylinder, Settings } from 'lucide-react';

const seededRandom = (seed: number) => {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
};

const getHashCode = (str: string): number => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = (hash << 5) - hash + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash);
};

// 1. Precise Global Cache to persist textures across re-renders
class GlobalTextureCache {
    private static cache = new Map<string, THREE.Texture>();

    static get(id: string) { return this.cache.get(id); }
    static set(id: string, tex: THREE.Texture) { this.cache.set(id, tex); }
    static clear() {
        this.cache.forEach(tex => tex.dispose());
        this.cache.clear();
    }
}

// 2. High-Performance Buffered Loader with Auto-Fallback
// Uses ImageBitmap for speed, falls back to standard loader for compatibility
class TextureLoaderSystem {
    private static activeLoads = 0;
    private static maxConcurrency = 4;
    private static queue: (() => void)[] = [];

    static async load(id: string, url: string, gl: THREE.WebGLRenderer): Promise<THREE.Texture> {
        return new Promise((resolve, reject) => {
            const loadTask = async () => {
                try {
                    let tex: THREE.Texture | null = null;
                    const maxAnisotropy = gl.capabilities.getMaxAnisotropy();

                    // Timeout to prevent hanging
                    const timeoutPromise = new Promise<never>((_, r) =>
                        setTimeout(() => r(new Error('Timeout')), 8000)
                    );

                    const attemptLoad = async () => {
                        // 1. Try FAST PATH: ImageBitmap (Chrome/Edge/Android)
                        if (typeof createImageBitmap !== 'undefined') {
                            try {
                                const response = await fetch(url);
                                const blob = await response.blob();
                                const imageBitmap = await createImageBitmap(blob, {
                                    premultiplyAlpha: 'none',
                                    colorSpaceConversion: 'none',
                                    imageOrientation: 'flipY' // Fix for inverted textures
                                });
                                const texture = new THREE.CanvasTexture(imageBitmap);
                                texture.flipY = false; // Already flipped by bitmap
                                return texture;
                            } catch (bitmapErr) {
                                console.warn(`[TextureLoader] Bitmap failed for ${id}, falling back...`, bitmapErr);
                                // Fallthrough to standard loader
                            }
                        }

                        // 2. Fallback: Standard TextureLoader (Safari/iOS Friendly)
                        console.log(`[TextureLoader] Using standard loader for ${id}`);
                        const loader = new THREE.TextureLoader();
                        return await loader.loadAsync(url);
                    };

                    // Race load against timeout
                    tex = (await Promise.race([attemptLoad(), timeoutPromise])) as THREE.Texture;

                    if (tex) {
                        tex.anisotropy = Math.min(maxAnisotropy, 4);
                        tex.minFilter = THREE.LinearMipmapLinearFilter;
                        tex.magFilter = THREE.LinearFilter;
                        tex.generateMipmaps = true;
                        tex.colorSpace = THREE.SRGBColorSpace;
                        tex.needsUpdate = true;
                        resolve(tex);
                    } else {
                        reject(new Error("Failed to create texture"));
                    }

                } catch (err) {
                    console.warn(`[TextureLoader] Failed ${id}:`, err);
                    reject(err);
                } finally {
                    this.activeLoads--;
                    this.processQueue();
                }
            };

            this.queue.push(loadTask);
            this.processQueue();
        });
    }

    private static processQueue() {
        if (this.queue.length === 0) return;
        if (this.activeLoads >= this.maxConcurrency) return;

        const task = this.queue.shift();
        if (task) {
            this.activeLoads++;
            task();
        }
    }
}

function PhotoMesh({ photo, position, rotation, onClick, index, layoutMode, isPaused }: { photo: Photo, position: [number, number, number], rotation: [number, number, number], onClick: (p: Photo) => void, index: number, layoutMode: string, isPaused: boolean }) {
    const groupRef = useRef<THREE.Group>(null);
    const [texture, setTexture] = useState<THREE.Texture | null>(() => GlobalTextureCache.get(photo.id) || null);
    const [isLoading, setIsLoading] = useState(!GlobalTextureCache.get(photo.id));
    const [hasError, setHasError] = useState(false);
    const [hovered, setHovered] = useState(false);
    const { gl, camera } = useThree();

    // Deterministic drift parameters for particles
    const seed = useMemo(() => getHashCode(photo.id), [photo.id]);
    const driftSpeed = useMemo(() => seededRandom(seed) * 0.2 + 0.1, [seed]);
    const driftOffset = useMemo(() => seededRandom(seed + 1) * Math.PI * 2, [seed]);

    useEffect(() => {
        if (texture) return;

        let isCancelled = false;
        const url = URL.createObjectURL(photo.thumbnail);

        // Defer to prevent calling state updates synchronously in effect body
        Promise.resolve().then(() => {
            if (isCancelled) return;
            setIsLoading(true);
            setHasError(false);
        });

        TextureLoaderSystem.load(photo.id, url, gl)
            .then(tex => {
                if (isCancelled) {
                    tex.dispose();
                    URL.revokeObjectURL(url);
                    return;
                }
                GlobalTextureCache.set(photo.id, tex);
                setTexture(tex);
                setIsLoading(false);
                URL.revokeObjectURL(url);
            })
            .catch(err => {
                console.error(`Failed to load texture ${photo.id}:`, err);
                URL.revokeObjectURL(url);
                setIsLoading(false);
                setHasError(true);
            });

        return () => {
            isCancelled = true;
            // No disposal here; persistent cache handles it
        };
    }, [photo.id, photo.thumbnail, texture, gl]);

    useFrame((state) => {
        if (isPaused) return; // Completely freeze animations when uploading to save battery/resources
        if (groupRef.current) {
            if (layoutMode === 'particles') {
                // Float up and down
                groupRef.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * driftSpeed + driftOffset) * 2;
                // Gentle rotation
                groupRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.5 + driftOffset) * 0.1;
                // Look at camera for particles to make them engaging
                groupRef.current.lookAt(camera.position);
            } else if (layoutMode === 'snowfall') {
                const isMobile = window.innerWidth < 768;
                const bounds = isMobile ? 120 : 180;
                
                // Fall continuously
                groupRef.current.position.y -= driftSpeed * 0.6;
                
                // Wrap around when falling out of bounds
                const globalY = position[1] + groupRef.current.position.y;
                if (globalY < -bounds / 2) {
                    groupRef.current.position.y = (bounds / 2) - position[1];
                }
                
                // Gentle horizontal sway
                groupRef.current.position.x = position[0] + Math.sin(state.clock.elapsedTime * driftSpeed + driftOffset) * 2;
                // Gentle rotation
                groupRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.5 + driftOffset) * 0.1;
                // Face camera
                groupRef.current.lookAt(camera.position);
            } else if (layoutMode === 'wave') {
                const isMobile = window.innerWidth < 768;
                const [x, startY, z] = position;
                const { y, tilt } = waveAt(x, z, state.clock.elapsedTime, isMobile);
                // startY is the row's height plus the wave at time zero.
                groupRef.current.position.set(x, startY - waveAt(x, z, 0, isMobile).y + y, z);
                groupRef.current.rotation.set(0, 0, tilt); // Each card leans with the slope under it.
            } else {
                // Standard subtle float for other modes
                // Reset rotation caused by lookAt to ensure flat alignment with group
                groupRef.current.rotation.set(rotation[0], rotation[1], rotation[2]);

                // Add standard subtle float
                groupRef.current.position.x = position[0]; 
                groupRef.current.position.y = position[1] + Math.sin(state.clock.elapsedTime + position[0]) * 0.1; 
                groupRef.current.position.z = position[2];
            }
        }
    });

    // Calculate aspect ratio for plane geometry
    const aspect = photo.width / photo.height;
    const smallWave = layoutMode === 'wave' && window.innerWidth < 768;
    const height = layoutMode === 'snowfall' ? 12.0 : smallWave ? 3.6 : 6.0; // Massively increased for Snowfall
    const width = height * aspect;

    return (
        <group ref={groupRef} position={position} rotation={rotation}>
            {/* PROGRESSIVE HYDRA LOADING: Show glass placeholder until texture is ready */}
            {isLoading && (
                <mesh>
                    <planeGeometry args={[width, height]} />
                    <meshPhysicalMaterial
                        transparent
                        opacity={0.3}
                        roughness={0.1}
                        transmission={0.8}
                        thickness={1}
                        color="#ffffff"
                    />
                </mesh>
            )}

            {/* ERROR STATE: Red tint if loading fails */}
            {hasError && (
                <mesh>
                    <planeGeometry args={[width, height]} />
                    <meshBasicMaterial color="#ff0000" opacity={0.5} transparent side={THREE.DoubleSide} />
                </mesh>
            )}

            {/* Main Photo Mesh - opaque to fix massive overdraw/lag on mobile */}
            {texture && !hasError && (
                <mesh
                    onClick={(e) => { e.stopPropagation(); onClick(photo); }}
                    onPointerOver={() => { document.body.style.cursor = 'pointer'; setHovered(true); }}
                    onPointerOut={() => { document.body.style.cursor = 'default'; setHovered(false); }}
                >
                    <planeGeometry args={[width, height]} />
                    <meshBasicMaterial
                        map={texture}
                        transparent={false}
                        side={THREE.DoubleSide}
                        toneMapped={false}
                    />
                </mesh>
            )}
        </group>
    );
}

/** Height and tilt of the travelling wave at a point, `time` seconds in. */
function waveAt(x: number, z: number, time: number, isMobile: boolean) {
    const k = isMobile ? 0.3 : 0.17; // about two crests across the screen
    const amplitude = isMobile ? 2.5 : 8;
    const phase = x * k + z * 0.2 - time * 0.45; // a slow swell: about 14 seconds from crest to crest
    return { y: Math.sin(phase) * amplitude, tilt: Math.atan(Math.cos(phase) * amplitude * k) * 0.6 };
}

// Helper to get positions based on layout
function getLayoutPositions(photos: Photo[], layout: 'globe' | 'snowfall' | 'sphere' | 'particles' | 'wave' | 'helix' | 'cylinder') {
    const isMobile = typeof window !== 'undefined' ? window.innerWidth < 768 : false;

    // Using global seededRandom helper for consistent particle positions per photo

    return photos.map((photo, index) => {
        let pos: [number, number, number] = [0, 0, 0];
        let rot: [number, number, number] = [0, 0, 0];

        if (layout === 'snowfall') {
            const spreadX = isMobile ? 60 : 100;
            const spreadY = isMobile ? 120 : 180;
            const spreadZ = isMobile ? 40 : 60;
            
            const rX = seededRandom(index * 13.5) - 0.5;
            const rY = seededRandom(index * 27.2) - 0.5;
            const rZ = seededRandom(index * 41.9) - 0.5;
            
            pos = [rX * spreadX, rY * spreadY, rZ * spreadZ - 10];
            rot = [0, 0, 0];
        }
        else if (layout === 'sphere') {
            // Fibonacci Sphere
            const phi = Math.acos(-1 + (2 * index) / Math.max(1, photos.length - 1));
            const theta = Math.sqrt(photos.length * Math.PI) * phi;
            // Grows with the library, so a few photos stay in view; large libraries reach the original size.
            const r = Math.min(isMobile ? 32 : 50, Math.max(isMobile ? 9 : 14, Math.sqrt(photos.length) * (isMobile ? 3 : 4.5)));

            pos = [
                r * Math.cos(theta) * Math.sin(phi),
                r * Math.cos(phi),
                r * Math.sin(theta) * Math.sin(phi)
            ];
            // Rotate to face center (0,0,0)
            const lookAt = new THREE.Vector3(...pos).normalize();
            const rotMatrix = new THREE.Matrix4().lookAt(
                new THREE.Vector3(...pos),
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(0, 1, 0)
            );
            const euler = new THREE.Euler().setFromRotationMatrix(rotMatrix);
            rot = [euler.x, euler.y, euler.z];
        }
        else if (layout === 'particles') {
            // Random Cloud / Particles
            const rX = seededRandom(index * 13.5) - 0.5;
            const rY = seededRandom(index * 27.2) - 0.5;
            const rZ = seededRandom(index * 41.9) - 0.5;

            const spread = isMobile ? 60 : 90;

            pos = [rX * spread, rY * spread, rZ * spread];
            rot = [0, 0, 0];
        }
        else if (layout === 'wave') {
            if (isMobile) {
                // A tall screen: separate rippling rows, at most seven, one above the other.
                const cols = Math.min(photos.length, Math.max(5, Math.ceil(photos.length / 7)));
                const rows = Math.ceil(photos.length / cols);
                const row = Math.floor(index / cols);
                const x = ((index % cols) - (cols - 1) / 2) * 4.6;
                const z = -row * 2; // shifts each row's wave a little
                pos = [x, ((rows - 1) / 2 - row) * 6 + waveAt(x, z, 0, true).y, z];
            } else {
                // A wide ribbon, far longer than it is deep, so the crests are visible from the front.
                const cols = Math.min(photos.length, Math.max(8, Math.ceil(Math.sqrt(photos.length * 6))));
                const x = ((index % cols) - (cols - 1) / 2) * 9;
                const z = -Math.floor(index / cols) * 9;
                pos = [x, waveAt(x, z, 0, false).y, z];
            }
            rot = [0, 0, 0];
        }
        else if (layout === 'helix') {
            const angle = index * (isMobile ? 1.5 : 1.2);
            const y = index * (isMobile ? 1.6 : 2.2) - (photos.length * 1.0);
            const r = isMobile ? 20 : 30;
            pos = [r * Math.cos(angle), y, r * Math.sin(angle)];
            rot = [0, -angle + Math.PI / 2, 0];
        }
        else if (layout === 'cylinder') {
            const rows = Math.ceil(photos.length / (isMobile ? 4 : 6));
            const photosPerRow = Math.ceil(photos.length / rows);
            const row = Math.floor(index / photosPerRow);
            const col = index % photosPerRow;
            const angle = (col / photosPerRow) * Math.PI * 2;
            const r = isMobile ? 24 : 35;
            const y = row * 8 - (rows * 4);
            pos = [r * Math.cos(angle), y, r * Math.sin(angle)];
            rot = [0, -angle + Math.PI / 2 + Math.PI, 0];
        }

        return { photo, position: pos, rotation: rot, index };
    });
}

function SpiralScene({ photos, layoutMode, isPaused, onOpen }: { photos: Photo[], layoutMode: 'globe' | 'snowfall' | 'sphere' | 'particles' | 'wave' | 'helix' | 'cylinder', isPaused: boolean, onOpen: (photo: Photo) => void }) {
    const { camera, viewport } = useThree();
    // Smooth layout transitions could be added here with spring, but direct switch for now
    const layoutItems = useMemo(() => getLayoutPositions(photos, layoutMode), [photos, layoutMode]);

    return (
        <>
            <OrbitControls enableDamping dampingFactor={0.05} autoRotate={!isPaused && layoutMode !== 'snowfall' && layoutMode !== 'wave'} autoRotateSpeed={0.5} enabled={!isPaused && layoutMode !== 'snowfall'} />

            <group>
                {layoutItems.map((item) => (
                    <PhotoMesh
                        key={item.photo.id}
                        {...item}
                        layoutMode={layoutMode}
                        onClick={onOpen}
                        isPaused={isPaused}
                    />
                ))}
            </group>

        </>
    );
}

interface SpiralCanvasProps {
    photos: Photo[];
    layoutMode: 'snowfall' | 'sphere' | 'particles' | 'wave' | 'helix' | 'cylinder';
    isPaused?: boolean;
    onOpen: (photo: Photo) => void;
}

export default function SpiralCanvas({ photos, layoutMode, isPaused = false, onOpen }: SpiralCanvasProps) {
    // three.js throws without WebGL 2, which would take the whole page down.
    const [webgl] = useState(() => typeof document !== 'undefined' && Boolean(document.createElement('canvas').getContext('webgl2')));

    if (photos.length === 0) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-4">
                <div className="p-8 rounded-2xl glass border border-white/5 bg-black/20">
                    <p className="text-xl font-medium text-white mb-2">Your Spiral is Empty</p>
                    <p className="text-sm">Upload photos to begin your journey</p>
                </div>
            </div>
        );
    }

    if (!webgl) {
        return (
            <p role="alert" className="w-full h-full flex items-center justify-center text-center text-neutral-400">
                3D layouts need WebGL, which this browser has turned off or does not support.
            </p>
        );
    }

    return (
        <div className="w-full h-full relative">
            <Canvas 
                camera={{ position: [0, 0, 40], fov: 60 }} 
                gl={{ alpha: true, antialias: false, powerPreference: "high-performance" }}
                dpr={[1, 1.5]}
            >
                <ambientLight intensity={1.5} />
                <pointLight position={[10, 10, 10]} intensity={1.5} />
                <pointLight position={[-10, -10, -10]} intensity={0.5} />
                <SpiralScene photos={photos} layoutMode={layoutMode} isPaused={isPaused} onOpen={onOpen} />
            </Canvas>
        </div>
    );
}
