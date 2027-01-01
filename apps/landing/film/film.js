/* Eldia landing: one card, one sky, one continuous shot.
   Every frame is a pure function of t. The page reads `window.FILM_VARIANT` before this file:
   "front" (the film and the base stills) or "rules" (the same frame with the card's rules printed
   on its face, for the landing's cursor spotlight). */
const VARIANT = window.FILM_VARIANT || "front";
const M = Motion.film({ fps: 30, duration: 5, width: 1920, height: 1080, clock: "smooth" });

const INK = "#18161B";
const SKY_INK = "#8ccaf7";
const WHITE = "rgba(255,255,255,0.92)";
const CW = 2048, CH = 1292;               // card face texture, 85.6 x 54 mm
const W3 = 3.4, H3 = 2.145, R3 = 0.17;     // card in world units

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function mark(ctx, x, y, s) {                 // eldia-mark.svg, drawn at size s
  const u = s / 64;
  ctx.fillStyle = INK; roundRect(ctx, x, y, s, s, 18 * u); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#fff";
  for (const [bx, by, bw, bh] of [[21, 17, 7, 30], [21, 17, 22, 7], [21, 28.5, 17, 7], [21, 40, 22, 7]]) {
    roundRect(ctx, x + bx * u, y + by * u, bw * u, bh * u, 2 * u); ctx.fill();
  }
}

function porcelain(ctx) {
  const g = ctx.createLinearGradient(0, 0, CW, CH);
  g.addColorStop(0, "#2b2d2b"); g.addColorStop(0.46, "#17181a"); g.addColorStop(1, "#0b0c0d");
  ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {             // CardArtwork's contours, in sky ink on porcelain
    ctx.strokeStyle = `rgba(255,255,255,${(0.15 - i * 0.008).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(-64, -90, (78 + i * 34) * 3.2, 0, Math.PI * 2); ctx.stroke();
  }
  const h = ctx.createRadialGradient(CW * 0.78, CH * 0.08, 0, CW * 0.78, CH * 0.08, CW * 0.45);
  h.addColorStop(0, "rgba(255,255,255,0.12)"); h.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = h; ctx.fillRect(0, 0, CW, CH);
}

function chip(ctx) {
  const x = CW * 0.07, y = CH * 0.13, w = CW * 0.125, h = CH * 0.19;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#f3ead2"); g.addColorStop(0.45, "#cdbd92"); g.addColorStop(1, "#ecdfbd");
  ctx.fillStyle = g; roundRect(ctx, x, y, w, h, w * 0.18); ctx.fill();
  ctx.strokeStyle = "rgba(60,48,20,0.35)"; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h / 3); ctx.lineTo(x + w, y + h / 3);
  ctx.moveTo(x, y + (2 * h) / 3); ctx.lineTo(x + w, y + (2 * h) / 3);
  ctx.stroke();
}

function text(ctx, s, x, y, size, weight, color, spacing = 0) {
  ctx.font = `${weight} ${size}px Inter`; ctx.fillStyle = color; ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(s, x, y); ctx.letterSpacing = "0px";
}

function rules(ctx, x, y, size, gap) {
  text(ctx, "Up to 10.00 USDC a week", x, y, size, 560, WHITE, -size * 0.02);
  text(ctx, "Only at Green Cross Pharmacy", x, y + gap, size, 560, SKY_INK, -size * 0.02);
}

function face(mode) {
  const c = document.createElement("canvas"); c.width = CW; c.height = CH;
  const ctx = c.getContext("2d"); ctx.textBaseline = "alphabetic";
  porcelain(ctx);
  if (mode === "back") {
    const s = ctx.createLinearGradient(0, CH * 0.1, 0, CH * 0.27);
    s.addColorStop(0, "#050506"); s.addColorStop(1, "#0d0e10");
    ctx.fillStyle = s; ctx.fillRect(0, CH * 0.1, CW, CH * 0.17);
    rules(ctx, CW * 0.07, CH * 0.5, 104, 150);
    mark(ctx, CW * 0.07, CH * 0.78, 96);
    text(ctx, "Eldia", CW * 0.07 + 124, CH * 0.78 + 70, 64, 600, WHITE, -1.5);
    return c;
  }
  chip(ctx);
  mark(ctx, CW * 0.8, CH * 0.11, 96);
  text(ctx, "Eldia", CW * 0.8 + 120, CH * 0.11 + 70, 66, 600, WHITE, -1.5);
  if (mode === "rules") rules(ctx, CW * 0.07, CH * 0.47, 92, 128);
  else text(ctx, "•••• •••• •••• ••••", CW * 0.07, CH * 0.5, 86, 500, "rgba(255,255,255,0.6)", 14);
  text(ctx, "CARDHOLDER", CW * 0.07, CH * 0.82, 30, 600, "rgba(255,255,255,0.4)", 5);
  text(ctx, "MUM", CW * 0.07, CH * 0.82 + 62, 48, 560, WHITE, 3);
  text(ctx, "EXPIRES", CW * 0.36, CH * 0.82, 30, 600, "rgba(255,255,255,0.4)", 5);
  text(ctx, "12/28", CW * 0.36, CH * 0.82 + 62, 48, 560, WHITE, 1);
  return c;
}

const SKY_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SKY_FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uT, uDive, uAspect;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 r = mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<6;i++){ v += a*noise(p); p = r*p; a *= 0.5; } return v; }
vec3 skyCol(float h){ return mix(vec3(0.905,0.955,0.988), vec3(0.50,0.73,0.92), pow(clamp(h,0.0,1.0),0.85)); }
void main(){
  vec2 uv = vUv;
  float x = (uv.x-0.5)*uAspect;
  vec2 sunP = vec2(-0.55*uAspect*0.5, 0.86);
  float sun = exp(-6.0*length(vec2(x,uv.y)-sunP));

  // A: above the cloud sea. The horizon climbs as the camera sinks into it.
  float hy = mix(0.34, 1.6, smoothstep(0.02, 0.5, uDive));
  vec3 A = skyCol((uv.y-hy)/(1.05-hy+0.001)) + vec3(1.0,0.96,0.88)*sun*0.18;
  if (uv.y < hy) {
    float d = hy - uv.y;
    float depth = 0.32/(d+0.035);
    vec2 q = vec2(x*depth, depth*1.2 + uT*0.05 + uDive*2.2);
    float n = fbm(q*1.15);
    float lit = n - fbm(q*1.15 + vec2(0.06,0.10));
    float puff = smoothstep(0.32, 0.72, n);
    vec3 shade = vec3(0.74,0.84,0.94), top = vec3(0.995,0.995,1.0);
    vec3 cl = mix(shade, top, clamp(puff*0.85 + lit*3.0 + 0.15, 0.0, 1.0));
    cl += vec3(1.0,0.95,0.86)*clamp(lit*2.0,0.0,1.0)*0.08;
    float far = smoothstep(0.0, 0.09, d);
    A = mix(vec3(0.93,0.965,0.99), cl, far);
  }
  // C: below, a high-key haze with thin wisps low in the frame.
  vec3 C = mix(vec3(0.972,0.98,0.99), vec3(0.86,0.925,0.975), smoothstep(0.1, 1.0, uv.y));
  float w = fbm(vec2(x*1.1 + uT*0.02, uv.y*5.0 - uT*0.01));
  C = mix(C, vec3(1.0), smoothstep(0.55, 0.8, w)*0.55*(1.0-smoothstep(0.15,0.7,uv.y)));
  C = mix(C, vec3(0.80,0.89,0.965), 0.18*smoothstep(0.6,1.0,uv.y)*fbm(vec2(x*0.7, uv.y*2.0+3.0)));

  vec3 col = mix(A, C, smoothstep(0.46, 0.6, uDive));
  // B: the bank. It rushes up past the lens and covers the change of world.
  float cov = smoothstep(0.22, 0.47, uDive) * (1.0 - smoothstep(0.55, 0.82, uDive));
  vec2 qb = vec2(x*0.9, uv.y*0.9 - uDive*4.0);
  float nb = fbm(qb*0.95);
  float mb = smoothstep(0.62, 0.38, nb - cov*0.95 + 0.42);
  float litb = nb - fbm(qb*0.95 + vec2(0.05,0.09));
  vec3 cb = mix(vec3(0.80,0.88,0.96), vec3(1.0), clamp(0.6 + litb*3.5 + cov*0.3, 0.0, 1.0));
  col = mix(col, cb, mb*cov*1.25 > 1.0 ? 1.0 : mb*min(1.0, cov*1.25));
  col += (hash(uv*vec2(1920.0,1080.0) + fract(uT*7.0)*31.0) - 0.5) * 0.012;
  gl_FragColor = vec4(col, 1.0);
}`;

let sky = null;
const hero = M.hero3d("#gl", {
  envMap: "assets/sky-env.png", envIntensity: 0.42, toneMapping: "neutral", exposure: 1.0,
  key: { position: [-6, 7, 6], intensity: 2.0 }, rim: { position: [6, 2, -5], intensity: 2.5 },
  camera: { fov: 30, position: [0, 0, 11], target: [0, 0, 0] },
  build: async (THREE, scene, camera) => {
    await document.fonts.load("560 92px Inter");
    await document.fonts.load("600 66px Inter");
    // the sky: a plane that travels with the camera, behind everything
    const dist = 60, hgt = 2 * dist * Math.tan((30 * Math.PI) / 360);
    sky = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, depthWrite: false, depthTest: false,
      uniforms: { uT: { value: 0 }, uDive: { value: 0 }, uAspect: { value: 1920 / 1080 } },
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(hgt * (1920 / 1080) * 1.02, hgt * 1.02), sky);
    plane.position.z = -dist; plane.renderOrder = -1; plane.frustumCulled = false;
    camera.add(plane); scene.add(camera);

    const shape = new THREE.Shape();
    const x0 = -W3 / 2, y0 = -H3 / 2;
    shape.moveTo(x0 + R3, y0); shape.lineTo(x0 + W3 - R3, y0); shape.quadraticCurveTo(x0 + W3, y0, x0 + W3, y0 + R3);
    shape.lineTo(x0 + W3, y0 + H3 - R3); shape.quadraticCurveTo(x0 + W3, y0 + H3, x0 + W3 - R3, y0 + H3);
    shape.lineTo(x0 + R3, y0 + H3); shape.quadraticCurveTo(x0, y0 + H3, x0, y0 + H3 - R3);
    shape.lineTo(x0, y0 + R3); shape.quadraticCurveTo(x0, y0, x0 + R3, y0);
    const depth = 0.028;
    const body = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 24 });
    body.translate(0, 0, -depth / 2);
    const edge = new THREE.MeshPhysicalMaterial({ color: "#1c1d20", roughness: 0.3, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 });
    const card = new THREE.Mesh(body, edge);

    const faceGeo = () => {
      const g = new THREE.ShapeGeometry(shape, 24);
      const p = g.attributes.position, uvA = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uvA.setXY(i, (p.getX(i) + W3 / 2) / W3, (p.getY(i) + H3 / 2) / H3);
      return g;
    };
    const mat = (canvas) => {
      const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
    };
    const front = new THREE.Mesh(faceGeo(), mat(face(VARIANT === "rules" ? "rules" : "front")));
    front.position.z = depth / 2 + 0.0075;
    const back = new THREE.Mesh(faceGeo(), mat(face("back")));
    back.rotation.y = Math.PI; back.position.z = -(depth / 2 + 0.0075);
    card.add(front, back);
    card.scale.setScalar(0.83);

    // tilt (x) > spin (y) > roll (z) > card: roll is in the card's own plane, so the three never fight
    const tilt = new THREE.Group(), spin = new THREE.Group(), roll = new THREE.Group();
    tilt.add(spin); spin.add(roll); roll.add(card);
    return { tilt, spin, roll };
  },
  state: (t, o, { key }) => {
    const TAU = Math.PI * 2;
    const dive = key(t, [[0, 0], [0.5, 0.02, "gentleIn"], [2.0, 0.5, "softInOut"], [3.2, 0.82, "softInOut"], [5, 1, "softLand"]]);
    if (sky) { sky.uniforms.uT.value = t; sky.uniforms.uDive.value = dive; }
    // The card's face fills the lens, then the frame settles on the page's dark ground (#0F1011),
    // where the next section starts. A pure function of t, like everything else here.
    const fade = document.getElementById("fade");
    if (fade) fade.style.opacity = String(key(t, [[4.5, 0], [4.93, 1, "softInOut"]]));
    return {
      camera: { position: key(t, [[0, [0, 0, 11]], [5, [0, 0, 10.6], "softInOut"]]), target: [0, 0, 0], fov: 30 },
      objects: {
        tilt: {
          position: key(t, [[0, [0.05, 0.72, -1.4]], [0.4, [0.05, 0.69, -1.4]], [1.9, [0.05, 0.05, 2.2], "softInOut"], [2.9, [0.05, 0, 2.6], "cruise"], [3.9, [0.1, 0, 5.2], "softInOut"], [4.7, [0.55, -0.2, 9.75], "gentleIn"], [5, [0.6, -0.22, 9.95], "glide"]]),
          rotation: key(t, [[0, [0.04, 0, 0]], [1.9, [-0.02, 0, 0], "softInOut"], [2.9, [-0.04, 0, 0]], [3.9, [-0.02, 0, 0], "softInOut"], [5, [0, 0, 0], "glide"]]),
        },
        spin: { rotation: key(t, [[0, [0, -0.34, 0]], [0.45, [0, -0.3, 0], "gentleIn"], [1.9, [0, Math.PI - 0.06, 0], "softInOut"], [2.9, [0, Math.PI + 0.06, 0], "cruise"], [3.9, [0, TAU - 0.05, 0], "softInOut"], [5, [0, TAU, 0], "glide"]]) },
        roll: { rotation: key(t, [[0, [0, 0, Math.PI / 2 - 0.1]], [0.45, [0, 0, Math.PI / 2 - 0.12]], [1.9, [0, 0, 0.02], "softInOut"], [2.9, [0, 0, -0.01], "cruise"], [3.9, [0, 0, 0.08], "softInOut"], [5, [0, 0, 0], "glide"]]) },
      },
      keyPosition: key(t, [[0, [-6, 7, 6]], [5, [-3, 6, 8], "cruise"]]),
      sweep: key(t, [[1.2, 0], [2.2, 1, "softInOut"]]),
    };
  },
});

window.__ready = Motion.loaded();
