from pathlib import Path
import difflib
out=Path(__file__).resolve().parent
patch=''
def read(file):
 global fn,a,b
 fn='src/player/'+file
 a=b=Path(fn).read_text()
def sub(x,y):
 global b
 assert b.count(x)==1,x
 b=b.replace(x,y)
def finish():
 global patch
 (out/Path(fn).name).write_text(b)
 patch+=''.join(difflib.unified_diff(a.splitlines(True),b.splitlines(True),'a/'+fn,'b/'+fn))
read('bike-model.js')
sub('sbox(0.132, 0.17, 0.058, 3.4, 0.35)', 'sbox(0.132, 0.17, 0.058, 3.4)')
sub('[1.08, 0.022, 0.003, 0.003]];', '[1.08, 0.022, 0.003, 0.003], [1.095, 0, 0, 0]];')
sub('const FP_HIDE = [B.head, B.torso, B.upperL, B.upperR];','const FP_HIDE = [B.head, B.torso]; // keep elbow blends at full scale')
sub("    add(P, helm, 'head', COL.white, null, { rough: 1.3 });","    // add() bakes the bind transform. Sample hv() in head-local space first.")
sub("    rbox(P, 'head', V(0, 0.205","    add(P, helm, 'head', COL.white, null, { rough: 1.3 });\n    rbox(P, 'head', V(0, 0.205")
sub('''    // Match the finger contact cylinder. Keep the end flares clear of the fingers.
    const a = onBar(i, -0.06), b = onBar(i, 0.065);
    add(RB, new THREE.CapsuleGeometry(0.0165, a.distanceTo(b) - 0.033, 4, 20), 'steer', COL.leather, between(a, b), { rough: 0.95, uv: [2, 4] });''','''    // Straight leather sleeve, dark lock ring and a flat bar-end plug outside the pinky.
    tube(RB, 'steer', onBar(i, -0.060), onBar(i, 0.060), 0.0165, COL.leather, 24, 0.0165, { rough: 1.18, uv: [2, 4] });
    for (const t of [-0.062, 0.062]) {
      add(RB, new THREE.CylinderGeometry(0.0168, 0.0168, 0.004, 24), 'steer', COL.graphite,
        between(onBar(i, t - 0.002), onBar(i, t + 0.002)), { rough: 1.2 });
    }
    add(RB, new THREE.CylinderGeometry(0.014, 0.0155, 0.002, 24), 'steer', COL.black,
      between(onBar(i, 0.064), onBar(i, 0.066)), { rough: 1.2 });''')
sub('const ca = Math.cos(a), sa = Math.sin(a);\n          const x = hw','''// The forearm's +X points toward hand −X. Advance by half a turn
          // to join corresponding points while keeping the dorsal relief on −Z.
          const ca = -Math.cos(a), sa = -Math.sin(a);
          const x = hw''')
sub('''        c: (a) => { const sa = Math.sin(a); if (sa > 0) return t > 0.78 && t < 1.02 ? 0xbd8a73 : COL.skin; return 0xcf9d86; },''','''        c: (a) => {
          if (t <= 0) return COL.skin;
          if (Math.sin(a) > 0) return 0xcc9b83;
          const x = -hw * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / 2.7) * mirror;
          if (t > 0.7) return FING.some(F => Math.abs(F.x - x) < 0.007) ? 0xc38c75 : 0xb6806c;
          return t > 0.3 && Math.abs(x) < 0.026 ? 0xc9987e : COL.skin;
        },''')
sub('[-0.06, 0.0262, 0.0175, 0.0175], [0, 0.0275, 0.0158, 0.0172]','[-0.085, 0.026, 0.0185, 0.0188], [0.035, 0.0275, 0.016, 0.0175]')
sub('''      rings.push({
        m: restM[B[ha]].clone().multiply(new THREE.Matrix4().makeBasis(XF.clone().negate(), T2, Zr.clone().negate()).setPosition(c)), v: t * 0.09, r: 1.12,
        w: t < 0.0 ? [[B[ha], 0.5], [B['fore' + S], 0.5]] : t < 0.1 ? [[B[ha], 0.8], [B['fore' + S], 0.2]] : [[B[ha], 1]],''','''      const palm = restM[B[ha]].clone().multiply(new THREE.Matrix4().makeBasis(XF.clone().negate(), T2, Zr.clone().negate()).setPosition(c));
      const fore = 'fore' + S;
      const mix = sstep(-0.23, 0.2, t);
      rings.push({
        m: mix === 1 ? palm : slerpFrame(frameAt(fore, 0, FA_LEN + t * 0.08, 0), palm, mix),
        v: t * 0.08, r: 1.12,
        w: [[B[ha], mix], [B[fore], 1 - mix]],''')
sub('[0.24, 0.026, 0.02]', '[0.236, 0.0268, 0.0205]')
sub('''        const isCap = capK !== undefined, rad = isCap ? rEnd * capK : r * prof(s);''','''        // Bury the open starter ring inside the palm in both morphs.
        const isCap = capK !== undefined, rad = isCap ? rEnd * capK : r * prof(s) * (k === 0 ? 0.32 : 1);''')
sub('const x = hw * Math.sign(ca)', 'if (!hw) return [0, 0]; // close the palm between the finger roots\n          const x = hw * Math.sign(ca)')
sub('jointS[side ? 2 : 2]','jointS[2]')
sub('const gap = 0.0015','const gap = 0.0002')
sub('relaxed 1.5 mm gap','nominal 0.2 mm gap')
sub('''const tb = [V(-0.019, 0.066, 0.003), V(-0.036, 0.035, 0.016),''','''const tb = [V(-0.016, 0.058, -0.012), V(-0.032, 0.032, 0.009),''')
sub('''const to = [V(-0.019, 0.066, 0.003), V(-0.04, 0.038, 0.012),''','''const to = [V(-0.016, 0.058, -0.012), V(-0.038, 0.035, 0.009),''')
i=b.index("    'vec3 irradiance = dotNL");j=b.index('  const withRough',i)
b=b[:i]+'''    // Wrapping the shared irradiance also feeds grazing GGX and sheen at dotNL = 0.
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
    `float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.4 ) / 1.4 );
    vec3 skinWrap = vec3( 0.24, 0.085, 0.04 ) * ( wrapNL - dotNL ) * directLight.color;
    reflectedLight.directDiffuse += ( irradiance + skinWrap ) * diffuseBRDF`);
'''+b[j:]
sub('roughness: 0.58, metalness: 0, sheen: 0.12','roughness: 0.64, metalness: 0, sheen: 0.04')
sub('specularIntensity: 0.6','specularIntensity: 0.38')
sub('t.repeat.set(3, 3);','t.repeat.set(1.5, 1.5);')
sub('255 * 2 / l','127 + 128 * 2 / l')
finish()
read('camera-rig.js')
sub("const fp = { pos: new THREE.Vector3(), ok: false","const fp = { height: 0, ok: false")
sub('''    if (snap || !fp.ok) { fp.pos.copy(tmp); fp.ok = true; }
    else fp.pos.lerp(tmp, 1 - Math.exp(-25 * dt)); // damp pedalling bob a little
    FP.pos.copy(fp.pos);''','''    // Damp only the rider's bob. Filtering world translation puts the eye
    // behind the shoulders as speed increases and exposes the near-clipped arms.
    const baseY = fin(state.y), height = tmp.y - baseY;
    fp.height = snap || !fp.ok ? height : fp.height + (height - fp.height) * (1 - Math.exp(-25 * dt));
    fp.ok = true;
    FP.pos.set(tmp.x, baseY + fp.height, tmp.z);''')
finish()
(out/'proposed.patch').write_text(patch)
