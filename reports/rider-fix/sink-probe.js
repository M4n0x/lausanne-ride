// Ground probe: model wheel bottoms vs the rendered surface under each contact (raycast, player excluded).
(() => {
  const g = __game, p = g.ctx.player, THREE = g.ctx.THREE, scene = g.ctx.scene;
  const rc = new THREE.Raycaster(); const out = [];
  const obj = p.model.object3D; obj.updateWorldMatrix(true, true);
  const wheels = ['wheelF', 'wheelR'].map((n) => obj.getObjectByName(n));
  const meshes = []; scene.traverse((o) => { if (o.isMesh && o.visible && !o.isSkinnedMesh && !o.isInstancedMesh) { let q = o, inP = false; while (q) { if (q === p.object3D) inP = true; q = q.parent; } if (!inP) meshes.push(o); } });
  for (const w of wheels) {
    const c = w.getWorldPosition(new THREE.Vector3());
    rc.set(new THREE.Vector3(c.x, c.y + 2, c.z), new THREE.Vector3(0, -1, 0)); rc.far = 6;
    const hit = rc.intersectObjects(meshes, false)[0];
    out.push({ wheel: w.name, centreY: +(c.y).toFixed(3), tyreBottom: +(c.y - 0.35).toFixed(3), surface: hit ? +hit.point.y.toFixed(3) : null, mesh: hit?.object?.name || hit?.object?.parent?.name, sink: hit ? +((hit.point.y - (c.y - 0.35)) * 100).toFixed(1) + ' cm' : null });
  }
  out.push({ stateY: +p.state.y.toFixed(3), renderY: +p.renderState.y.toFixed(3), hf: +g.ctx.heightfield.getHeight(p.state.x, p.state.z).toFixed(3), visOff: p.state.yVisOffset, pitch: p.state.pitch });
  console.warn('SINK ' + JSON.stringify(out));
})();
