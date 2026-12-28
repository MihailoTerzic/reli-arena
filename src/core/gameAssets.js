// Ucitavanje .glb modela i priprema delova za instanciranje (sanduci, čunjevi, drveće, džip)
import { loadModel, stripNonMesh, bakeParts, tuneMaterials } from './assets.js';

// visine pojedinacnih drveca iz paketa (Circle003 je goli stub - posebno se pravi kao "dead")
const PACK_TREE_HEIGHT = { Circle: 6, Circle001: 7.5, Circle002: 8, Circle004: 5.5, Circle005: 8, Circle006: 6.5, Circle007: 6.5 };

export async function loadGameAssets() {
  const [jeepScene, boxScene, coneScene, treeScene, giantScene, packScene] = await Promise.all([
    loadModel('jurassic_park_jeep_wrangler_low-poly.glb'),
    loadModel('box_low_poly.glb'),
    loadModel('traffic_cone_low_poly.glb'),
    loadModel('low_poly_tree.glb'),
    loadModel('giant_low_poly_tree.glb'),
    loadModel('low_poly_tree_pack.glb'),
  ]);
  [boxScene, coneScene, treeScene, giantScene, packScene].forEach(stripNonMesh);

  const assets = { crate: bakeParts(boxScene, 1.1), cone: bakeParts(coneScene, 0.9), trees: [] };
  tuneMaterials(assets.crate.parts); tuneMaterials(assets.cone.parts);
  assets.trees.push(bakeParts(treeScene, 6.5, { dropLowerThan: 0.22 }));
  assets.trees.push(bakeParts(giantScene, 11));

  const packTrees = [];
  packScene.updateMatrixWorld(true);
  packScene.traverse((o) => { if (/^Circle(\d+)?$/.test(o.name)) packTrees.push(o); });
  packTrees.forEach((n) => {
    if (PACK_TREE_HEIGHT[n.name]) assets.trees.push(bakeParts(packScene, PACK_TREE_HEIGHT[n.name], { node: n }));
  });
  const deadNode = packTrees.find((n) => n.name === 'Circle003');
  if (deadNode) { assets.dead = bakeParts(packScene, 5.5, { node: deadNode }); tuneMaterials(assets.dead.parts); }
  assets.trees.forEach((t) => tuneMaterials(t.parts));

  return { jeepScene, assets };
}
