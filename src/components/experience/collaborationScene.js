import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  SRGBColorSpace,
  AmbientLight,
  HemisphereLight,
  DirectionalLight,
  PlaneGeometry,
  ShadowMaterial,
  Mesh,
  PCFShadowMap,
  ACESFilmicToneMapping,
} from "three";
import {
  createCollaborationGeometry,
  disposeSceneObjects,
} from "./collaborationGeometry";
import { createDemandLoop } from "./demandLoop";

export function mountCollaborationScene(host, { onReady, onFailure }) {
  const scene = new Scene();
  let renderer;
  let disposed = false;
  let visible = false;
  let frameCount = 0;
  let loop;
  let lastSize = "";
  let resizeObserver;
  let intersectionObserver;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const target = { x: -0.02, y: -0.1 };
  let intro = 0.94;
  const camera = new PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.set(5.2, 6.8, 6.8);
  camera.lookAt(0, 0.25, 0);
  const sculpture = createCollaborationGeometry();
  sculpture.rotation.set(-0.04, -0.18, 0);
  sculpture.scale.setScalar(intro);
  scene.add(sculpture);
  scene.add(new AmbientLight("#ffffff", 0.65));
  scene.add(new HemisphereLight("#ffffff", "#b7b795", 1.0));
  const key = new DirectionalLight("#fffaf0", 2.7);
  key.position.set(-3, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(
    host.clientWidth < 600 ? 512 : 1024,
    host.clientWidth < 600 ? 512 : 1024,
  );
  Object.assign(key.shadow.camera, {
    left: -4.5,
    right: 4.5,
    top: 4.5,
    bottom: -4.5,
    near: 0.5,
    far: 18,
  });
  key.shadow.normalBias = 0.035;
  key.shadow.bias = -0.0002;
  key.shadow.radius = 3;
  scene.add(key);
  const fill = new DirectionalLight("#e0ead8", 0.8);
  fill.position.set(4, 3, -4);
  scene.add(fill);
  const ground = new Mesh(
    new PlaneGeometry(30, 30),
    new ShadowMaterial({ opacity: 0.11 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.43;
  ground.receiveShadow = true;
  scene.add(ground);

  function allowed() {
    return !disposed && visible && !document.hidden;
  }
  function pointer(event) {
    if (!finePointer.matches || event.pointerType === "touch") return;
    const bounds = host.getBoundingClientRect();
    target.y =
      -0.1 + ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.2;
    target.x =
      -0.02 + ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.1;
    loop.invalidate();
  }
  function leave() {
    target.x = -0.02;
    target.y = -0.1;
    loop.invalidate();
  }
  function visibility() {
    if (document.hidden) loop.stop();
    else loop.invalidate();
  }
  function contextLost(event) {
    event.preventDefault();
    loop.stop();
    onFailure();
  }
  function resize() {
    if (disposed || !host.clientWidth || !host.clientHeight) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      width < 600 ? 1.25 : 1.5,
    );
    const size = `${width}:${height}:${dpr}`;
    if (lastSize === size) return;
    lastSize = size;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    loop.invalidate();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    loop?.stop();
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    document.removeEventListener("visibilitychange", visibility);
    host.removeEventListener("pointermove", pointer);
    host.removeEventListener("pointerleave", leave);
    renderer?.domElement.removeEventListener("webglcontextlost", contextLost);
    key.shadow.map?.dispose();
    disposeSceneObjects(scene);
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
    delete host.dataset.frames;
  }
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "low-power",
      failIfMajorPerformanceCaveat: true,
    });
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);
    loop = createDemandLoop({
      allowed,
      step(delta) {
        const blend = 1 - Math.exp(-10 * delta);
        sculpture.rotation.x += (target.x - sculpture.rotation.x) * blend;
        sculpture.rotation.y += (target.y - sculpture.rotation.y) * blend;
        intro += (1 - intro) * blend;
        sculpture.scale.setScalar(intro);
        return (
          Math.abs(target.x - sculpture.rotation.x) +
            Math.abs(target.y - sculpture.rotation.y) +
            Math.abs(1 - intro) >
          0.0004
        );
      },
      render() {
        try {
          renderer.render(scene, camera);
          host.dataset.frames = String(++frameCount);
          if (frameCount === 1) onReady();
        } catch {
          loop.stop();
          onFailure();
          return false;
        }
      },
    });
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) loop.invalidate();
        else loop.stop();
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(host);
    host.addEventListener("pointermove", pointer, { passive: true });
    host.addEventListener("pointerleave", leave, { passive: true });
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    document.addEventListener("visibilitychange", visibility);
    resize();
    return dispose;
  } catch {
    dispose();
    throw new Error("Collaboration visual unavailable; retain static artwork.");
  }
}
