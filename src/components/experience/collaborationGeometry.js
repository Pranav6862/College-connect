import {
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  IcosahedronGeometry,
  TubeGeometry,
  QuadraticBezierCurve3,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Abstract collaboration sculpture only. These shapes are not student records,
// project statistics or recommendation results. No models/textures are loaded.
export function createCollaborationGeometry() {
  const group = new Group();
  const material = (color, roughness = 0.55) =>
    new MeshStandardMaterial({ color, roughness, metalness: 0.025 });
  const paper = material("#fbfcf2", 0.7);
  const green = material("#376548");
  const sage = material("#adc397");
  const soft = material("#dbe5c9", 0.75);
  const ink = material("#668354");
  const line = material("#a2b88a", 0.8);
  function mesh(
    geometry,
    surface,
    position,
    rotation = [0, 0, 0],
    parent = group,
  ) {
    const object = new Mesh(geometry, surface);
    object.position.set(...position);
    object.rotation.set(...rotation);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  const box = (w, h, d, radius = 0.07) =>
    new RoundedBoxGeometry(w, h, d, 2, radius);
  mesh(box(3.25, 0.2, 3.1, 0.09), sage, [0, -0.22, 0], [0, -0.12, 0]);
  const sheets = new Group();
  sheets.rotation.y = -0.2;
  group.add(sheets);
  mesh(box(2.15, 0.1, 2.65), soft, [-0.17, -0.01, 0.1], [0, -0.08, 0], sheets);
  mesh(box(2.15, 0.11, 2.65), paper, [0, 0.13, 0], [0, 0.025, 0], sheets);
  mesh(box(0.57, 0.07, 0.58), green, [-0.57, 0.23, -0.72], [0, 0, 0], sheets);
  // Small ivory nodes in the project tile suggest people working together.
  for (const x of [-0.69, -0.45])
    mesh(
      new SphereGeometry(0.075, 12, 8),
      paper,
      [x, 0.32, -0.73],
      [0, 0, 0],
      sheets,
    );
  for (const [width, x, z] of [
    [0.78, 0.24, -0.85],
    [0.6, 0.15, -0.59],
    [1.42, 0, -0.05],
    [1.1, -0.16, 0.24],
  ]) {
    mesh(
      box(width, 0.035, 0.085, 0.025),
      z < -0.5 ? ink : soft,
      [x, 0.215, z],
      [0, 0, 0],
      sheets,
    );
  }
  for (const x of [-0.57, 0, 0.57])
    mesh(box(0.42, 0.04, 0.23, 0.04), sage, [x, 0.22, 0.81], [0, 0, 0], sheets);
  const nodes = [
    {
      at: [-2, 0.8, 0.55],
      end: [-1.2, -0.04, 0.1],
      color: green,
      radius: 0.26,
    },
    {
      at: [1.8, 1.1, -1.28],
      end: [0.8, -0.04, -0.9],
      color: sage,
      radius: 0.24,
    },
    {
      at: [1.95, 0.5, 1.65],
      end: [0.9, -0.04, 0.9],
      color: green,
      radius: 0.2,
    },
  ];
  for (const { at, end, color, radius } of nodes) {
    mesh(new SphereGeometry(radius, 24, 16), color, at);
    const curve = new QuadraticBezierCurve3(
      new Vector3(...at),
      new Vector3(at[0] * 0.7, at[1] - 0.5, at[2] * 0.6),
      new Vector3(...end),
    );
    const connection = mesh(
      new TubeGeometry(curve, 18, 0.016, 5, false),
      line,
      [0, 0, 0],
    );
    connection.castShadow = false;
  }
  mesh(
    new TorusGeometry(0.29, 0.085, 10, 32),
    green,
    [-1.9, 1.35, -1.3],
    [0.7, 0.4, -0.2],
  );
  mesh(
    new IcosahedronGeometry(0.27, 0),
    sage,
    [0.8, 1.6, 0.9],
    [0.3, -0.2, 0.2],
  );
  mesh(box(0.47, 0.47, 0.47), paper, [-1.55, 0.45, 1.7], [0.2, 0.3, 0.12]);
  return group;
}

export function disposeSceneObjects(scene) {
  const geometries = new Set();
  const materials = new Set();
  scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material)
      (Array.isArray(object.material)
        ? object.material
        : [object.material]
      ).forEach((surface) => materials.add(surface));
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((surface) => surface.dispose());
  scene.clear();
}
