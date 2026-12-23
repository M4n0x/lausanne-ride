// Study helpers for frozen rider poses in the real game (pasted as the first view's eval).
window.p = __game.ctx.player; window.c = __game.ctx.camera;
if (!p.model.__orig) {
  p.model.__orig = p.model.update;
  p.model.update = (s, dt) => { if (window.freeze) return; p.model.__orig(window.poseOv ? { ...s, ...window.poseOv } : s, dt); };
}
window.hold = (st, n = 120) => {
  window.freeze = false; window.poseOv = { stopTimer: 0, pedalling: false, braking: false, pushing: false, steer: 0, lean: 0, pitch: 0, slope: 0, ...st };
  for (let k = 0; k < n; k++) p.model.__orig({ ...p.renderState, ...window.poseOv, pedalPhase: (st.pedalPhase ?? 1) }, 1 / 60);
  window.freeze = true;
};
window.see = (b, x, y, z, f = 20, tx = 0, ty = 0.03, tz = 0) => {
  p.model.setFirstPerson(false);
  const obj = p.model.object3D; obj.updateWorldMatrix(true, true);
  const bone = obj.getObjectByName(b);
  const target = bone.position.clone().add({ x: tx, y: ty, z: tz });
  const toWorld = (v) => bone.parent.localToWorld(v).toArray();
  __game.setCamera(...toWorld(target.clone().add({ x, y, z })), ...toWorld(target));
  c.fov = f; c.updateProjectionMatrix();
};
