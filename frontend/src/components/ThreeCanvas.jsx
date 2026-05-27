import { useEffect, useRef } from "react";
import * as THREE from "three";
import { gsap } from "gsap";

const EMOTION_COLORS = {
  neutral: { primary: "#00bcd4", secondary: "#3b82f6" },
  sadness: { primary: "#4f46e5", secondary: "#1e3a8a" },
  anxiety: { primary: "#0d9488", secondary: "#059669" },
  stress: { primary: "#7c3aed", secondary: "#d97706" },
  happiness: { primary: "#db2777", secondary: "#f59e0b" },
  anger: { primary: "#dc2626", secondary: "#7f1d1d" },
  fear: { primary: "#7e22ce", secondary: "#2e1065" },
  exhaustion: { primary: "#6b7280", secondary: "#374151" },
  loneliness: { primary: "#06b6d4", secondary: "#0891b2" },
  crisis: { primary: "#ef4444", secondary: "#7f1d1d" },
};

function ThreeCanvas({ mode, state, emotion }) {
  const containerRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  // Refs for dynamic parameter animating with GSAP
  const paramsRef = useRef({
    morphSpeed: 1.2,
    morphAmplitude: 0.15,
    morphFrequency: 3.5,
    orbScale: 1.0,
    starSpeed: 0.15,
  });

  useEffect(() => {
    if (!containerRef.current) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    // 1. Scene setup
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#060914", 0.08);

    // 2. Camera setup
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
    camera.position.z = 5;

    // 3. Renderer setup
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    containerRef.current.appendChild(renderer.domElement);

    // 4. Create Morphing Particle Orb
    const orbParticleCount = 1800;
    const orbGeometry = new THREE.BufferGeometry();
    const orbPositions = new Float32Array(orbParticleCount * 3);
    const orbOriginalPositions = new Float32Array(orbParticleCount * 3);

    const radius = 1.3;
    for (let i = 0; i < orbParticleCount; i++) {
      // Uniform distribution on sphere surface
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);

      orbPositions[i * 3] = x;
      orbPositions[i * 3 + 1] = y;
      orbPositions[i * 3 + 2] = z;

      orbOriginalPositions[i * 3] = x;
      orbOriginalPositions[i * 3 + 1] = y;
      orbOriginalPositions[i * 3 + 2] = z;
    }

    orbGeometry.setAttribute("position", new THREE.BufferAttribute(orbPositions, 3));

    // Create custom circle particle texture
    const canvasTexture = document.createElement("canvas");
    canvasTexture.width = 16;
    canvasTexture.height = 16;
    const ctx = canvasTexture.getContext("2d");
    const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.3, "rgba(255, 255, 255, 0.8)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 16);
    const texture = new THREE.CanvasTexture(canvasTexture);

    const activeColors = EMOTION_COLORS[emotion] || EMOTION_COLORS.neutral;
    const orbMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(activeColors.primary),
      size: 0.05,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: texture,
    });

    const orbPoints = new THREE.Points(orbGeometry, orbMaterial);
    scene.add(orbPoints);

    // 5. Create Starfield Particle Galaxy
    const starCount = 800;
    const starGeometry = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 20;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 15 - 5;
    }

    starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(activeColors.secondary),
      size: 0.03,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: texture,
    });

    const starPoints = new THREE.Points(starGeometry, starMaterial);
    scene.add(starPoints);

    // 6. Handle Position and Layout Animations based on Mode
    // voice mode = center, chat mode = translated top-right
    const updateLayout = (targetMode, immediate = false) => {
      const duration = immediate ? 0 : 1.5;
      const targetPos = targetMode === "voice" ? { x: 0, y: 0, z: 0 } : { x: 2.3, y: 1.4, z: -1.2 };
      const targetScale = targetMode === "voice" ? 1.0 : 0.55;

      gsap.to(orbPoints.position, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: duration,
        ease: "power3.inOut",
      });

      gsap.to(paramsRef.current, {
        orbScale: targetScale,
        duration: duration,
        ease: "power3.inOut",
      });
    };

    updateLayout(mode, true);

    // 7. Track Cursor Moves
    const handleMouseMove = (e) => {
      mouseRef.current.targetX = (e.clientX / window.innerWidth - 0.5) * 0.6;
      mouseRef.current.targetY = -(e.clientY / window.innerHeight - 0.5) * 0.6;
    };
    window.addEventListener("mousemove", handleMouseMove);

    // 8. Handle Window Resizes
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    // 9. Animation frame loop
    const clock = new THREE.Clock();

    const animate = () => {
      const requestID = requestAnimationFrame(animate);

      const elapsed = clock.getElapsedTime();

      // Mouse easing for parallax effect
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.05;

      camera.position.x = mouseRef.current.x;
      camera.position.y = mouseRef.current.y;
      camera.lookAt(0, 0, 0);

      // Rotate starfield slowly
      starPoints.rotation.y = elapsed * paramsRef.current.starSpeed * 0.1;
      starPoints.rotation.z = elapsed * paramsRef.current.starSpeed * 0.05;

      // Morphing particle sphere vertices
      const posAttr = orbGeometry.attributes.position;
      const speed = paramsRef.current.morphSpeed;
      const amp = paramsRef.current.morphAmplitude;
      const freq = paramsRef.current.morphFrequency;

      for (let i = 0; i < orbParticleCount; i++) {
        // Original spherical points
        const ox = orbOriginalPositions[i * 3];
        const oy = orbOriginalPositions[i * 3 + 1];
        const oz = orbOriginalPositions[i * 3 + 2];

        // Normalize vector
        const len = Math.sqrt(ox * ox + oy * oy + oz * oz);
        const nx = ox / len;
        const ny = oy / len;
        const nz = oz / len;

        // Perturb based on space-time coordinate noise
        const displacement =
          Math.sin(nx * freq + elapsed * speed) *
          Math.cos(ny * freq + elapsed * speed) *
          Math.sin(nz * freq + elapsed * speed * 1.5) *
          amp;

        const dynamicRadius = (radius + displacement) * paramsRef.current.orbScale;

        posAttr.setXYZ(i, nx * dynamicRadius, ny * dynamicRadius, nz * dynamicRadius);
      }
      posAttr.needsUpdate = true;

      // Rotate Orb
      orbPoints.rotation.y = elapsed * 0.15;

      renderer.render(scene, camera);
      return requestID;
    };

    const animID = animate();

    // Store references for cleanup and dynamic props updates
    containerRef.current.renderer = renderer;
    containerRef.current.camera = camera;
    containerRef.current.scene = scene;
    containerRef.current.orbPoints = orbPoints;
    containerRef.current.orbMaterial = orbMaterial;
    containerRef.current.starPoints = starPoints;
    containerRef.current.starMaterial = starMaterial;
    containerRef.current.updateLayout = updateLayout;

    const currentContainer = containerRef.current;

    return () => {
      cancelAnimationFrame(animID);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("resize", handleResize);

      if (currentContainer && renderer.domElement) {
        try {
          currentContainer.removeChild(renderer.domElement);
        } catch (e) {
          console.warn(e);
        }
      }
      orbGeometry.dispose();
      orbMaterial.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update layout when Mode changes
  useEffect(() => {
    if (containerRef.current && containerRef.current.updateLayout) {
      containerRef.current.updateLayout(mode);
    }
  }, [mode]);

  // Update parameters and colors dynamically when State or Emotion changes
  useEffect(() => {
    if (!containerRef.current) return;

    const { orbMaterial, starMaterial } = containerRef.current;
    const colors = EMOTION_COLORS[emotion] || EMOTION_COLORS.neutral;

    // 1. Interpolate Colors
    gsap.to(orbMaterial.color, {
      r: new THREE.Color(colors.primary).r,
      g: new THREE.Color(colors.primary).g,
      b: new THREE.Color(colors.primary).b,
      duration: 1.2,
      ease: "power2.out",
    });

    gsap.to(starMaterial.color, {
      r: new THREE.Color(colors.secondary).r,
      g: new THREE.Color(colors.secondary).g,
      b: new THREE.Color(colors.secondary).b,
      duration: 1.2,
      ease: "power2.out",
    });

    // 2. Interpolate Morphing Parameters based on state
    // States: 'listening', 'thinking', 'speaking', 'idle'
    let targetSpeed = 1.2;
    let targetAmp = 0.15;
    let targetFreq = 3.5;
    let targetStarSpeed = 0.15;

    if (state === "listening") {
      targetSpeed = 2.8;
      targetAmp = 0.28;
      targetFreq = 5.0;
      targetStarSpeed = 0.4;
    } else if (state === "thinking") {
      targetSpeed = 0.5;
      targetAmp = 0.12;
      targetFreq = 2.0;
      targetStarSpeed = 0.08;
    } else if (state === "speaking") {
      targetSpeed = 2.2;
      targetAmp = 0.32;
      targetFreq = 4.2;
      targetStarSpeed = 0.25;
    } else {
      // idle/neutral
      targetSpeed = 1.0;
      targetAmp = 0.14;
      targetFreq = 3.2;
      targetStarSpeed = 0.12;
    }

    // Apply smooth animations to parameters
    gsap.to(paramsRef.current, {
      morphSpeed: targetSpeed,
      morphAmplitude: targetAmp,
      morphFrequency: targetFreq,
      starSpeed: targetStarSpeed,
      duration: 1.0,
      ease: "power1.out",
    });
  }, [state, emotion]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-screen h-screen -z-10 pointer-events-none bg-[#060914]"
      style={{ overflow: "hidden" }}
    />
  );
}

export default ThreeCanvas;
