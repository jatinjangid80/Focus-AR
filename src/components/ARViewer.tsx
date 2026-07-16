import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Wireframe, Stars, OrbitControls, ContactShadows, Text } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function DataNode() {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.5;
      meshRef.current.rotation.x += delta * 0.2;
    }
  });

  return (
    <Float
      speed={2} // Animation speed, defaults to 1
      rotationIntensity={0.5} // XYZ rotation intensity, defaults to 1
      floatIntensity={1} // Up/down float intensity, works like a multiplier with floatingRange,defaults to 1
      floatingRange={[-0.2, 0.2]} // Range of y-axis values the object will float within, defaults to [-0.1,0.1]
    >
      <mesh ref={meshRef} scale={1.5}>
        <octahedronGeometry args={[1, 0]} />
        <meshPhysicalMaterial 
          color="#E8A87C" 
          wireframe
          transparent
          opacity={0.8}
          emissive="#E8A87C"
          emissiveIntensity={0.5}
          roughness={0.1}
          metalness={0.8}
        />
        
        {/* Inner solid geometry */}
        <mesh scale={0.8}>
          <octahedronGeometry args={[1, 0]} />
          <meshPhysicalMaterial
            color="#fff"
            transparent
            opacity={0.1}
            roughness={0.1}
            metalness={1}
            clearcoat={1}
          />
        </mesh>
      </mesh>
    </Float>
  );
}

export function ARViewer({ landmarkName }: { landmarkName?: string }) {
  return (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <Canvas camera={{ position: [0, 0, 5], fov: 45 }}>
        <ambientLight intensity={0.5} />
        <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={1} />
        <pointLight position={[-10, -10, -10]} intensity={0.5} />
        
        <DataNode />

        {landmarkName && (
          <Float
            speed={2}
            rotationIntensity={0.2}
            floatIntensity={0.5}
            floatingRange={[-0.1, 0.1]}
          >
            <Text
              position={[0, -2.5, 0]}
              fontSize={0.25}
              color="#ffffff"
              font="https://fonts.gstatic.com/s/inter/v12/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMw2boKoduKmMEVuLyfAZ9hjp-Ek-_EeA.woff"
              anchorX="center"
              anchorY="middle"
              outlineWidth={0.02}
              outlineColor="#E8A87C"
            >
              {landmarkName.toUpperCase()}
            </Text>
          </Float>
        )}
        
        <ContactShadows 
          position={[0, -2, 0]} 
          opacity={0.4} 
          scale={10} 
          blur={2.5} 
          far={4}
          color="#E8A87C"
        />
        
        {/* Optional: we can enable orbit controls but keep it auto-rotate for AR feel if pointer events are needed. 
            Since it's pointer-events-none on the div, users can't interact, so it looks like it's placed in physical space */}
      </Canvas>
    </div>
  );
}
