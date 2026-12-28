/* 3D-сцена поздравления. Нужен three.js r159 (window.THREE).
   window.Scene3D(canvas, {calm, onBoom}) -> {open(), hop(), salute(n)}; бросает ошибку, если WebGL недоступен. */
window.Scene3D = function (canvas, { calm = false, onBoom = () => {} } = {}) {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.fog = new T.Fog(0x2a6478, 34, 250);
  const cam = new T.PerspectiveCamera(38, 1, .5, 600);

  /* ---------- Случайность и шум ---------- */
  let seed = 7;
  const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed - 1) / 2147483646 * (b - a); };
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* ---------- Помощники ---------- */
  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .85, ...o });
  const mesh = (g, m, x = 0, y = 0, z = 0, parent = scene) => {
    const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  };
  const paint = (w, h, fn, repeat) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = T.RepeatWrapping; t.repeat.x = repeat; }
    return t;
  };
  const glowTex = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const glow = (color, size, x, y, z, parent = scene, opacity = 1) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false }));
    s.scale.setScalar(size); s.position.set(x, y, z); parent.add(s); return s;
  };
  const HORN = new Path2D('M0 14V3C0-10-16-11-16 0C-16 7-7 7-7 1M0 3C0-10 16-11 16 0C16 7 7 7 7 1M-5 14H5');
  const horn = (c, x, y, s, color, flip = 1, w = 4) => { c.save(); c.translate(x, y); c.scale(s, s * flip); c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(HORN); c.restore(); };
  const felt = (c, w, h, base) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 60; i++) { c.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.10)' : 'rgba(110,75,40,.07)'; c.fillRect(rnd(0, w), rnd(0, h), rnd(2, 9), rnd(1, 2)); }
  };

  /* ---------- Небо: градиент, звёзды, луна, сияние ---------- */
  const skyU = { t: { value: 0 }, moon: { value: V(.2, .3, -1).normalize() } };
  const sky = new T.Mesh(new T.SphereGeometry(400, 48, 32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float t;uniform vec3 moon;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      vec3 curtain(float u,float y,float base,float s){
        float e=base+.045*sin(u*2.6+t*.10+s)+.05*(n(vec2(u*2.2+s,t*.05))-.5);
        float k=y-e,rays=.35+.65*n(vec2(u*26.+s*7.+n(vec2(u*5.,t*.12))*3.,t*.22));
        float a=smoothstep(-.012,.02,k)*exp(-max(k,0.)*(9.-3.*rays))*rays*smoothstep(.15,.6,n(vec2(u*1.3-t*.03,s)));
        return mix(vec3(.16,.95,.62),vec3(.52,.28,.80),smoothstep(.0,.20,k))*a;}
      void main(){vec3 r=normalize(d);float y=r.y,u=atan(r.x,-r.z);
        vec3 c=mix(vec3(.93,.62,.50),vec3(.22,.50,.56),smoothstep(-.02,.10,y));
        c=mix(c,vec3(.035,.20,.28),smoothstep(.05,.26,y));c=mix(c,vec3(.012,.065,.115),smoothstep(.2,.6,y));
        vec2 g=vec2(u,y)*85.;vec2 id=floor(g);float q=h(id);
        vec2 o=fract(g)-.5-(vec2(h(id+3.),h(id+9.))-.5)*.7;
        c+=step(.86,q)*smoothstep(.11*(q-.4),0.,length(o))*(.6+.4*sin(t*2.+q*90.))*smoothstep(.1,.3,y);
        c+=curtain(u,y,.17,0.)*.50+curtain(u,y,.27,4.3)*.28;
        float m=acos(clamp(dot(r,moon),-1.,1.));
        float disc=smoothstep(.036,.034,m);
        vec3 mc=vec3(1.,.96,.86)*(.90+.12*n((r.xy)*70.)-.10*smoothstep(.45,.75,n(r.xy*38.+4.)));
        c=mix(c,mc,disc);c+=vec3(.95,.85,.65)*(exp(-m*17.)*.42+exp(-m*4.5)*.13)*(1.-disc);
        gl_FragColor=vec4(c,1.);}`
  }));
  scene.add(sky);

  /* ---------- Свет ---------- */
  scene.add(new T.HemisphereLight(0x7fb4d6, 0x2c4a66, .85));
  const moonL = new T.DirectionalLight(0xc4dcff, 1.45);
  moonL.position.set(-11, 15, 13); moonL.castShadow = true;
  moonL.shadow.mapSize.set(2048, 2048); moonL.shadow.radius = 5; moonL.shadow.bias = -.0006; moonL.shadow.normalBias = .04;
  Object.assign(moonL.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  scene.add(moonL);
  const rim = new T.DirectionalLight(0xffd2ae, .9); rim.position.set(12, 8, -16); scene.add(rim);
  const warm = new T.PointLight(0xffa550, 14, 18, 1.6); warm.position.set(.3, 2.5, 7); scene.add(warm);
  const flash = new T.PointLight(0xffffff, 0, 90, 1.2); flash.position.set(0, 14, 2); scene.add(flash);

  /* ---------- Снег на земле и горы ---------- */
  const ground = (x, z) => {
    const d = Math.hypot(x, z - 2);
    return (noise(x * .11 + 5, z * .11) - .45) * 2.4 * smooth(6, 20, d) + (noise(x * .5, z * .5) - .5) * .16 * smooth(3.4, 7, d) - smooth(8, 26, z) * 1.2;
  };
  const snowM = mat(0xeaf4fb, { roughness: .72 });
  {
    const g = new T.PlaneGeometry(200, 120, 220, 150); g.rotateX(-Math.PI / 2); g.translate(0, 0, -25);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
    g.computeVertexNormals(); mesh(g, snowM).castShadow = false;
  }
  {
    const ridge = (x, z) => { let a = 1, f = .034, s = 0; for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(noise(x * f + 31, z * f + 17) * 2 - 1); s += n * n * a; a *= .48; f *= 2.05; } return s; };
    const rock = new T.Color(0x35596e), snow = new T.Color(0xf3f8ff), c = new T.Color();
    for (const [z0, depth, amp, w, base] of [[-62, 34, 11, 300, -3], [-112, 44, 25, 420, -4]]) {
      const g = new T.PlaneGeometry(w, depth, 230, 34); g.rotateX(-Math.PI / 2); g.translate(0, 0, z0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + rnd(-.3, .3), z = p.getZ(i), e = Math.sin(Math.PI * Math.min(1, Math.max(0, (z - z0 + depth / 2) / depth)));
        p.setX(i, x); p.setY(i, base + ridge(x, z) * amp * e * (.62 + .38 * smooth(4, 40, Math.abs(x + 4))));
      }
      const q = g.toNonIndexed(); q.computeVertexNormals();
      const n = q.attributes.normal, y = q.attributes.position, col = new Float32Array(y.count * 3);
      for (let i = 0; i < y.count; i += 3) {
        const h = (y.getY(i) + y.getY(i + 1) + y.getY(i + 2)) / 3;
        c.copy(rock).lerp(snow, smooth(.36, .60, n.getY(i) + (h / amp - .5) * .22 + (hash(i, 3) - .5) * .12));
        for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
      }
      q.setAttribute('color', new T.BufferAttribute(col, 3));
      const m = mesh(q, mat(0xffffff, { vertexColors: true, roughness: .95 })); m.castShadow = m.receiveShadow = false;
    }
  }

  /* ---------- Ели ---------- */
  const TIERS = [[1.25, 1.35, .55], [1.06, 1.25, 1.25], [.86, 1.12, 1.95], [.64, 1.0, 2.6], [.42, .92, 3.2]];
  const tier = (r, h, snow) => {
    const n = 22, g = new T.ConeGeometry(r, h, n, 3), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)), k = Math.round((a / Math.PI + 1) * n / 2) % 2, low = .5 - p.getY(i) / h;
      const s = 1 + (k ? .13 : -.13) * low; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s);
      p.setY(i, p.getY(i) - (k ? .16 : 0) * low * r + .10 * low * low);
    }
    if (snow) { g.scale(.80, .62, .80); g.translate(0, h * .235, 0); }
    g.computeVertexNormals(); return g;
  };
  const needle = mat(0x1d5f58, { roughness: .95, flatShading: true }), bark = mat(0x5a3b2c), cap = mat(0xf4faff, { roughness: .7, flatShading: true });
  const forest = (list, shadow) => {
    const o = new T.Object3D();
    const put = (g, m, y) => {
      const im = new T.InstancedMesh(g, m, list.length); im.castShadow = shadow; im.receiveShadow = shadow; im.frustumCulled = false;
      list.forEach(([x, z, s, a], i) => { o.position.set(x, ground(x, z) + y * s - .08, z); o.rotation.y = a; o.scale.set(s, s, s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      scene.add(im);
    };
    for (const [r, h, y] of TIERS) { put(tier(r, h), needle, y + h / 2); put(tier(r, h, 1), cap, y + h / 2); }
    put(new T.CylinderGeometry(.13, .18, .8, 8), bark, .35);
  };
  const far = [];
  for (let i = 0; i < 700 && far.length < 150; i++) {
    const z = rnd(-44, -6), x = rnd(-46, 46);
    if (Math.abs(x) < 5.5 + (z + 10) * -.03 && z > -16) continue;
    if (noise(x * .13, z * .13 + 9) < .42) continue;
    if (far.some(f => Math.hypot(f[0] - x, f[1] - z) < 1.7)) continue;
    far.push([x, z, rnd(.75, 1.5), rnd(0, 6)]);
  }
  forest(far, false);

  /* ---------- Огоньки (общий слой мерцающих точек) ---------- */
  const COL = [0xffc04d, 0xff5a4a, 0x55e0d2, 0xffedc4].map(c => new T.Color(c));
  const bulbs = [];
  const bulb = (v, i, s = 1) => bulbs.push([v, COL[i % 4], s, rnd(0, 6)]);

  /* ---------- Юрта ---------- */
  const yurt = new T.Group(); scene.add(yurt);
  const RED = '#b3222b', CREAM = '#fff0d2', TEAL = '#177a80', GOLD = '#f2bd5b';
  const wallT = paint(1024, 512, (c, w, h) => {
    felt(c, w, h, '#f1e3cb');
    for (let x = 0; x < w; x += 64) { const g = c.createLinearGradient(x, 0, x + 64, 0); g.addColorStop(0, 'rgba(90,55,25,.20)'); g.addColorStop(.3, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(90,55,25,.05)'); c.fillStyle = g; c.fillRect(x, 0, 64, h); }
    c.fillStyle = RED; c.fillRect(0, 0, w, 132); c.fillStyle = GOLD; c.fillRect(0, 124, w, 9); c.fillRect(0, 6, w, 7);
    for (let i = 0; i < 8; i++) { horn(c, 64 + i * 128, 66, 2.5, CREAM); horn(c, i * 128, 74, 1.5, GOLD, -1); }
    c.fillStyle = '#8d5a35'; for (const y of [236, 246, 352, 362]) c.fillRect(0, y, w, 4);
    c.fillStyle = TEAL; c.fillRect(0, 442, w, 70); c.fillStyle = GOLD; c.fillRect(0, 436, w, 6);
    for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? CREAM : GOLD; c.beginPath(); c.moveTo(i * 64, 504); c.lineTo(i * 64 + 32, 452); c.lineTo(i * 64 + 64, 504); c.fill(); }
  }, 3);
  mesh(new T.CylinderGeometry(3.12, 3.2, 2.05, 96, 1, true), mat(0xffffff, { map: wallT, roughness: .95 }), 0, 1.02, 0, yurt);
  const PROF = new T.CatmullRomCurve3([[3.42, 1.93], [3.3, 2.1], [2.78, 2.68], [2.02, 3.28], [1.3, 3.66], [.86, 3.82]].map(([x, y]) => V(x, y, 0)));
  const roofT = paint(1024, 1024, (c, w, h) => {
    felt(c, w, h, '#f7ecd9');
    for (let i = 0; i < 4; i++) {
      const x = 128 + i * 256;
      c.fillStyle = i % 2 ? TEAL : RED; c.beginPath(); c.moveTo(x - 104, h - 96); c.bezierCurveTo(x - 90, h - 420, x - 22, h - 520, x, h - 800); c.bezierCurveTo(x + 22, h - 520, x + 90, h - 420, x + 104, h - 96); c.fill();
      c.lineWidth = 9; c.strokeStyle = GOLD; c.stroke();
      horn(c, x, h - 235, 3.6, CREAM); horn(c, x, h - 385, 2.3, GOLD);
      c.fillStyle = '#9a6a3f'; c.fillRect(x + 125, 0, 6, h);
    }
    c.fillStyle = RED; c.fillRect(0, h - 78, w, 78); c.fillStyle = GOLD; c.fillRect(0, h - 86, w, 9);
    for (let i = 0; i < 32; i++) { c.fillStyle = CREAM; c.beginPath(); c.moveTo(i * 32 + 4, h - 10); c.lineTo(i * 32 + 16, h - 62); c.lineTo(i * 32 + 28, h - 10); c.fill(); }
  }, 3);
  roofT.flipY = true;
  const roofG = (edge, lift) => { // поверхность по профилю купола; edge(a) = докуда доходит снизу
    const nu = 128, nv = 24, pos = [], uv = [], idx = [], p = V(), t = V();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu * Math.PI * 2, lo = edge(a), s = lo + (1 - lo) * j / nv, L = lift * Math.pow(Math.sin(Math.PI * Math.min(1, .04 + j / nv * .96)), .45);
      PROF.getPoint(s, p); PROF.getTangent(s, t); const r = p.x + t.y * L, y = p.y - t.x * L;
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(i / nu, s);
      if (j < nv && i < nu) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  mesh(roofG(() => 0, 0), mat(0xffffff, { map: roofT, roughness: .95, side: T.DoubleSide }), 0, 0, 0, yurt);
  mesh(roofG(a => .66 + .10 * Math.sin(a * 5 + 1) + .07 * Math.sin(a * 11 + 2) + .05 * Math.sin(a * 3), .13), mat(0xf6fbff, { roughness: .65, side: T.DoubleSide }), 0, 0, 0, yurt);
  { // шаңырақ
    const wood = mat(0xb5312e, { roughness: .5 }), ring = mesh(new T.TorusGeometry(.86, .1, 12, 48), wood, 0, 3.86, 0, yurt); ring.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) for (const o of [-.12, .12]) { const b = mesh(new T.TorusGeometry(.84, .035, 8, 24, Math.PI), wood, 0, 3.86, 0, yurt); b.scale.y = .55; b.rotation.y = i * Math.PI / 2; b.translateZ(o); }
    const c = mesh(new T.CircleGeometry(.82, 32), new T.MeshBasicMaterial({ color: 0xffb04f }), 0, 3.84, 0, yurt); c.rotation.x = -Math.PI / 2; c.castShadow = false;
    glow(0xffa347, 4.2, 0, 4.15, 0, yurt, .55);
  }
  // дверь
  const door = new T.Group(); door.position.set(0, 0, 3.12); yurt.add(door);
  const frameM = mat(0x7b3f22, { roughness: .6 }), doorW = .62, doorH = 1.82;
  for (const s of [-1, 1]) mesh(new T.BoxGeometry(.16, 2.06, .4), frameM, s * (doorW + .08), 1.03, .06, door);
  mesh(new T.BoxGeometry(1.72, .2, .5), frameM, 0, 2.0, .08, door); mesh(new T.BoxGeometry(1.5, .1, .55), frameM, 0, .05, .1, door);
  const insideT = paint(256, 384, (c, w, h) => {
    const g = c.createRadialGradient(128, 150, 10, 128, 170, 250); g.addColorStop(0, '#fff0b8'); g.addColorStop(.45, '#ffb44e'); g.addColorStop(1, '#b4501f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(140,60,20,.35)'; c.lineWidth = 5; for (let i = -6; i < 12; i++) { c.beginPath(); c.moveTo(i * 36, 0); c.lineTo(i * 36 + 150, 210); c.moveTo(i * 36 + 150, 0); c.lineTo(i * 36, 210); c.stroke(); }
    c.fillStyle = RED; c.fillRect(38, 70, 180, 130); c.strokeStyle = GOLD; c.lineWidth = 7; c.strokeRect(46, 78, 164, 114); horn(c, 128, 134, 3.4, CREAM, 1, 4.5);
    c.fillStyle = '#7d2a1c'; c.fillRect(0, 300, w, 84); c.fillStyle = '#fff1d6'; c.beginPath(); c.ellipse(128, 304, 92, 20, 0, 0, 7); c.fill();
    for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#e79a38' : '#f3b654'; c.beginPath(); c.arc(80 + i * 12, 292 - (i % 3) * 7, 11, 0, 7); c.fill(); }
  });
  const inside = mesh(new T.PlaneGeometry(doorW * 2, doorH), new T.MeshBasicMaterial({ map: insideT, color: 0xffffff }), 0, .1 + doorH / 2, .1, door); inside.castShadow = false;
  const leafT = paint(256, 768, (c, w, h) => {
    c.fillStyle = '#12717a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(0,30,40,.13)'; c.fillRect(rnd(0, w), 0, rnd(1, 4), h); }
    for (const [y, k] of [[28, 330], [396, 344]]) { c.fillStyle = '#0c5963'; c.fillRect(28, y, w - 56, k); c.strokeStyle = GOLD; c.lineWidth = 9; c.strokeRect(28, y, w - 56, k); horn(c, 128, y + k * .33, 4.2, GOLD); horn(c, 128, y + k * .68, 4.2, '#ff8f6b', -1); }
  });
  const leaves = [-1, 1].map(s => {
    const p = new T.Group(); p.position.set(s * doorW, .1 + doorH / 2, .2); door.add(p);
    mesh(new T.BoxGeometry(doorW, doorH, .07), mat(0xffffff, { map: leafT, roughness: .55 }), -s * doorW / 2, 0, 0, p);
    mesh(new T.SphereGeometry(.05, 16, 12), mat(0xffc65c, { metalness: .7, roughness: .3 }), -s * (doorW - .09), 0, .07, p); return p;
  });
  const doorGlow = glow(0xff9c3c, 6, 0, 1.2, 3.75, scene, 0);
  // гирлянда по краю купола
  for (let k = 0; k < 12; k++) {
    const a0 = k / 12 * Math.PI * 2, pts = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6, a = a0 + f * Math.PI / 6, r = 3.5; const v = V(Math.sin(a) * r, 2.12 - Math.sin(f * Math.PI) * .3, Math.cos(a) * r); pts.push(v); if (i < 6) bulb(v, k * 6 + i); }
    const w = mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, .014, 4), mat(0x2b2a2a), 0, 0, 0, yurt); w.castShadow = false;
  }

  /* ---------- Главная ёлка и подарки ---------- */
  const TX = -3.55, TZ = 3.7, TS = 1.12;
  forest([[TX, TZ, TS, .4]], true);
  {
    const y0 = ground(TX, TZ);
    for (let i = 0; i < 46; i++) { // спираль огоньков
      const f = i / 45, a = f * 24, y = .8 + f * 2.95, r = (1.24 - f * 1.02); bulb(V(TX + Math.sin(a) * r * TS, y0 + y * TS, TZ + Math.cos(a) * r * TS), i, .95);
    }
    const ballM = [0xd8302f, 0xffc04d, 0x1fa3a3].map(c => mat(c, { metalness: .45, roughness: .22 }));
    for (let i = 0; i < 30; i++) { const f = (i + .5) / 30, a = i * 2.4, r = 1.2 - f * .95; mesh(new T.SphereGeometry(.095, 20, 14), ballM[i % 3], TX + Math.sin(a) * r * TS, y0 + (.62 + f * 2.9) * TS, TZ + Math.cos(a) * r * TS); }
    const sh = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .15 : .36, a = i * Math.PI / 5; sh[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
    const g = new T.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 });
    mesh(g, mat(0xffd25e, { emissive: 0xffa21f, emissiveIntensity: .9, roughness: .35 }), TX, y0 + 4.32 * TS, TZ);
    glow(0xffc766, 2.6, TX, y0 + 4.32 * TS, TZ + .2, scene, .6);
    const box = (x, z, w, h, c, r, a) => {
      const b = new T.Group(); b.position.set(x, ground(x, z), z); b.rotation.y = a; scene.add(b); const rm = mat(r, { roughness: .4 });
      mesh(new T.BoxGeometry(w, h, w), mat(c, { roughness: .6 }), 0, h / 2, 0, b); mesh(new T.BoxGeometry(w * 1.07, h * .2, w * 1.07), mat(c, { roughness: .6 }), 0, h * .95, 0, b);
      mesh(new T.BoxGeometry(w * .17, h * 1.03, w * 1.09), rm, 0, h * .54, 0, b); mesh(new T.BoxGeometry(w * 1.09, h * 1.03, w * .17), rm, 0, h * .54, 0, b);
      for (const s of [-1, 1]) { const t = mesh(new T.TorusGeometry(w * .17, w * .045, 10, 20), rm, s * w * .16, h * 1.2, 0, b); t.scale.y = .75; t.rotation.z = s * .5; }
    };
    box(-2.62, 5.0, .62, .55, 0xc92a30, 0xffe2a6, .3); box(-3.55, 5.35, .5, .42, 0x157f86, 0xffc75c, -.4); box(-2.05, 4.35, .42, .62, 0xf0b647, 0xb3222b, .7);
  }

  /* ---------- Фонарь справа ---------- */
  {
    const x = 3.75, z = 3.1, y = ground(x, z), post = mat(0x6a412b);
    mesh(new T.CylinderGeometry(.07, .1, 2.5, 10), post, x, y + 1.25, z); const arm = mesh(new T.CylinderGeometry(.045, .045, .75, 8), post, x - .3, y + 2.4, z); arm.rotation.z = Math.PI / 2;
    mesh(new T.CylinderGeometry(.15, .13, .34, 6), new T.MeshBasicMaterial({ color: 0xffd58a }), x - .6, y + 2.02, z).castShadow = false;
    mesh(new T.ConeGeometry(.25, .2, 6), mat(0x2f2a2a), x - .6, y + 2.29, z); mesh(new T.CylinderGeometry(.16, .16, .05, 6), mat(0x2f2a2a), x - .6, y + 1.83, z);
    mesh(new T.SphereGeometry(.2, 16, 10), cap, x, y + 2.52, z).scale.y = .55; glow(0xffa84a, 2.6, x - .6, y + 2.02, z + .1, scene, .75);
  }

  /* ---------- Барашек ---------- */
  const sheep = new T.Group(), body = new T.Group(); sheep.add(body); scene.add(sheep); sheep.visible = false;
  const woolM = mat(0xfff6e6, { roughness: .95 }), face = mat(0x6b4636, { roughness: .7 }), dark = mat(0x33211b, { roughness: .5 }), redM = mat(0xc9252c, { roughness: .8 });
  const ball = (m, r, x, y, z, sx = 1, sy = 1, sz = 1, p = body) => { const o = mesh(new T.SphereGeometry(r, 28, 20), m, x, y, z, p); o.scale.set(sx, sy, sz); return o; };
  const puffs = (n, rx, ry, rz, cx, cy, cz, s, keep, parent) => {
    const list = [], o = new T.Object3D();
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r); if (!keep || keep(d)) list.push(d); }
    const im = new T.InstancedMesh(new T.SphereGeometry(1, 14, 10), woolM, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((d, i) => { o.position.set(cx + d.x * rx, cy + d.y * ry, cz + d.z * rz); o.scale.setScalar(s * (.85 + .35 * hash(i, 5))); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); parent.add(im);
  };
  for (const s of [-1, 1]) { mesh(new T.CylinderGeometry(.105, .095, .42, 14), face, s * .22, .24, 0, body); ball(dark, .13, s * .22, .08, .05, 1, .65, 1.3); }
  ball(woolM, .52, 0, .82, 0, 1.08, 1, .95); puffs(110, .56, .53, .5, 0, .82, 0, .135, null, body);
  const head = new T.Group(); head.position.set(0, 1.5, .12); body.add(head);
  ball(face, .37, 0, 0, 0, .98, 1.04, .95, head); ball(mat(0x9a6c57), .235, 0, -.14, .25, 1.12, .8, .75, head);
  ball(dark, .07, 0, -.05, .44, 1.35, .75, .6, head);
  { const m = mesh(new T.TorusGeometry(.1, .016, 8, 20, Math.PI * .8), dark, 0, -.115, .425, head); m.rotation.z = Math.PI * 1.1; m.rotation.x = .25; m.castShadow = false; }
  const eyes = [-1, 1].map(s => {
    const e = new T.Group(); e.position.set(s * .15, .1, .295); e.rotation.y = s * .25; head.add(e);
    ball(mat(0xffffff, { roughness: .25 }), .098, 0, 0, 0, 1, 1.15, .6, e); ball(mat(0x1a0f0c, { roughness: .12 }), .064, -s * .012, -.005, .035, 1, 1.15, .6, e);
    const h = ball(new T.MeshBasicMaterial({ color: 0xffffff }), .021, -.018, .038, .076, 1, 1, .6, e); h.castShadow = false; return e;
  });
  for (const s of [-1, 1]) {
    ball(mat(0xe07a6a, { transparent: true, opacity: .55 }), .07, s * .25, -.07, .265, 1, .7, .35, head).castShadow = false;
    const e = ball(face, .16, s * .43, -.02, -.02, 1.35, .55, .5, head); e.rotation.z = -s * .45; const i = ball(mat(0xd99383), .11, s * .445, -.03, .035, 1.3, .45, .4, head); i.rotation.z = -s * .45;
    const pts = []; for (let k = 0; k <= 26; k++) { const f = k / 26, a = -1.9 + f * 5.2, r = .19 * (1 - f * .55); pts.push(V(s * (.4 + Math.cos(a) * r * .75 + f * .1), .2 + Math.sin(-a) * r, -.06 + f * .16)); }
    const c = new T.CatmullRomCurve3(pts), hm = mat(0xdcb27a, { roughness: .55 });
    for (let k = 0; k < 30; k++) ball(hm, .062 * (1 - k / 30 * .72), ...c.getPoint(k / 29).toArray(), 1, 1, 1, head);
  }
  puffs(60, .33, .2, .3, 0, .27, -.03, .1, d => d.y > -.4, head);
  { // красная шапка
    const hat = new T.Group(); hat.position.set(.02, .4, -.03); hat.rotation.z = -.16; hat.rotation.x = -.1; head.add(hat);
    const pts = [[0, 0], [.02, .2], [.1, .38], [.25, .48], [.4, .42]].map(([x, y]) => V(x, y, 0)), c = new T.CatmullRomCurve3(pts), n = 26;
    for (let k = 0; k <= n; k++) { const f = k / n; ball(redM, .31 * Math.pow(1 - f, .75) + .04, ...c.getPoint(f).toArray(), 1, .8, 1, hat); }
    const im = new T.InstancedMesh(new T.SphereGeometry(.085, 14, 10), mat(0xffffff, { roughness: 1 }), 20), o = new T.Object3D(); im.castShadow = true;
    for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; o.position.set(Math.cos(a) * .31, 0, Math.sin(a) * .31); o.updateMatrix(); im.setMatrixAt(k, o.matrix); } hat.add(im);
    ball(mat(0xffffff, { roughness: 1 }), .1, .43, .37, 0, 1, 1, 1, hat);
  }
  { const s = mesh(new T.TorusGeometry(.32, .1, 14, 36), redM, 0, 1.2, .06, body); s.rotation.x = Math.PI / 2 + .1; s.scale.z = .85; const t = mesh(new T.BoxGeometry(.17, .5, .06), redM, .33, .98, .42, body); t.rotation.z = .2; t.rotation.x = -.15; mesh(new T.BoxGeometry(.175, .07, .065), mat(0xffdf9e), .37, .81, .455, body).rotation.z = .2; }
  { // чаша с бауырсаками
    const bowl = new T.Group(); bowl.position.set(0, .68, .72); body.add(bowl);
    mesh(new T.LatheGeometry([[0, 0], [.16, 0], [.3, .08], [.38, .22], [.4, .27], [.36, .27], [.33, .2], [0, .12]].map(([x, y]) => new T.Vector2(x, y)), 40), mat(0x93502a, { roughness: .45, side: T.DoubleSide }), 0, 0, 0, bowl);
    const b = mesh(new T.TorusGeometry(.372, .022, 8, 40), mat(0xffcf76, { metalness: .4, roughness: .35 }), 0, .2, 0, bowl); b.rotation.x = Math.PI / 2;
    const bm = [mat(0xe59a35, { roughness: .5, emissive: 0x6b3200, emissiveIntensity: .7 }), mat(0xf0b14c, { roughness: .5, emissive: 0x6b3200, emissiveIntensity: .7 }), mat(0xd5842a, { roughness: .5, emissive: 0x6b3200, emissiveIntensity: .7 })];
    [[0, .27, 0], [.2, .27, .05], [-.2, .27, .04], [.08, .27, .21], [-.1, .27, .2], [.1, .27, -.18], [-.12, .27, -.17], [.09, .4, .06], [-.1, .4, .05], [0, .41, -.1], [0, .51, .02]].forEach(([x, y, z], i) => ball(bm[i % 3], .115, x, y, z, 1.08, .92, 1, bowl).rotation.y = i);
    for (const s of [-1, 1]) {
      const c = new T.CatmullRomCurve3([V(s * .5, .98, .12), V(s * .56, .84, .4), V(s * .38, .82, .72)]); mesh(new T.TubeGeometry(c, 14, .105, 12), woolM, 0, 0, 0, body); ball(face, .115, s * .37, .82, .74);
    }
  }
  const SC = 1.22; sheep.scale.setScalar(SC);

  /* ---------- Следы на дорожке ---------- */
  for (let i = 0; i < 9; i++) { const z = 4.4 + i * .95, x = Math.sin(i * .5) * .35 + (i % 2 ? .16 : -.16), f = mesh(new T.CircleGeometry(.13, 16), new T.MeshBasicMaterial({ color: 0x86a9c4, transparent: true, opacity: .45, depthWrite: false }), x, ground(x, z) + .02, z); f.rotation.x = -Math.PI / 2; f.scale.y = 1.5; f.castShadow = false; }

  /* ---------- Точечные эффекты ---------- */
  const px = { value: 1 }, time = { value: 0 };
  const points = (n, attrs, vs, fs, blend = T.AdditiveBlending) => {
    const g = new T.BufferGeometry(); for (const k in attrs) g.setAttribute(k, new T.BufferAttribute(attrs[k][0], attrs[k][1]));
    const p = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: blend, uniforms: { px, t: time }, vertexShader: 'uniform float px,t;varying vec4 c;' + vs, fragmentShader: 'varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;' + fs + '}' }));
    p.frustumCulled = false; scene.add(p); return p;
  };
  { // лампочки
    const n = bulbs.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 2);
    bulbs.forEach(([v, c, s, f], i) => { v.toArray(P, i * 3); c.toArray(C, i * 3); S.set([s, f], i * 2); });
    points(n, { position: [P, 3], k: [C, 3], s: [S, 2] },
      'attribute vec3 k;attribute vec2 s;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_Position.z-=.004*gl_Position.w;gl_PointSize=.62*s.x*px/-m.z;c=vec4(k,.62+.38*sin(t*2.2+s.y));}',
      'float g=exp(-r*r*9.)*.8+smoothstep(.26,.16,r);gl_FragColor=vec4(mix(c.rgb,vec3(1.),smoothstep(.2,.0,r)*.7)*g*c.a*(1.-r),1.);');
  }
  { // снегопад
    const n = 620, P = new Float32Array(n * 3), S = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { P.set([rnd(-14, 14), rnd(0, 18), rnd(-14, 20)], i * 3); S.set([rnd(.05, .13), rnd(0, 6.3)], i * 2); }
    points(n, { position: [P, 3], s: [S, 2] },
      'attribute vec2 s;void main(){vec3 p=position;p.y=mod(p.y-t*(.55+s.x*6.),18.)-1.;p.x+=sin(t*.6+s.y)*.5;p.z+=cos(t*.5+s.y)*.4;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(s.x*px/-m.z*1.5,px*.016);c=vec4(1.,1.,1.,(.85*smoothstep(1.5,5.,-m.z))*mix(1.,.18,smoothstep(.0,.35,gl_Position.y/gl_Position.w)));}',
      'gl_FragColor=vec4(c.rgb,c.a*(1.-r*r));', T.NormalBlending);
  }
  { // дым
    const n = 22, P = new Float32Array(n * 3), S = new Float32Array(n * 2); for (let i = 0; i < n; i++) S.set([i / n, rnd(0, 6)], i * 2);
    points(n, { position: [P, 3], s: [S, 2] },
      'attribute vec2 s;void main(){float f=fract(t*.075+s.x);vec3 p=vec3(f*f*2.6+sin(s.y+f*5.)*.18*f,4.1+f*4.6,sin(s.y)*.2*f);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=(.55+f*2.3)*px/-m.z;c=vec4(mix(vec3(1.,.80,.62),vec3(.68,.82,.90),smoothstep(0.,.3,f)),smoothstep(0.,.1,f)*pow(1.-f,1.4)*.17);}',
      'gl_FragColor=vec4(c.rgb,c.a*pow(1.-r,1.2));', T.NormalBlending);
  }
  // салют: каждая искра = 6 точек следа, всё считается в шейдере
  const NS = 1600, TR = 6, FP = new Float32Array(NS * TR * 3), FV = new Float32Array(NS * TR * 3), FC = new Float32Array(NS * TR * 3), FT = new Float32Array(NS * TR * 3).fill(-99);
  const fire = points(NS * TR, { position: [FP, 3], v: [FV, 3], k: [FC, 3], a: [FT, 3] },
    'attribute vec3 v,k,a;void main(){float g=t-a.x-a.z*.05;float L=a.y;vec3 p=position+v*(1.-exp(-1.9*g))/1.9-vec3(0.,.9*g*g,0.);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float f=g<0.||g>L?0.:pow(1.-g/L,1.3)*(1.-a.z*.15)*(.75+.25*sin(t*40.+a.x*99.+v.x*50.));gl_PointSize=f>0.?(.9-a.z*.09)*px/-m.z:0.;c=vec4(k,f);}',
    'gl_FragColor=vec4((c.rgb+vec3(.7)*smoothstep(.3,0.,r))*exp(-r*r*5.)*c.a*1.5,1.);');
  let head0 = 0; const rockets = [], ray = V();
  const emit = (p, v, c, t0, life) => { for (let j = 0; j < TR; j++) { const i = (head0 * TR + j) * 3; p.toArray(FP, i); v.toArray(FV, i); c.toArray(FC, i); FT[i] = t0; FT[i + 1] = life; FT[i + 2] = j; } head0 = (head0 + 1) % NS; };
  const flush = () => { for (const k of ['position', 'v', 'k', 'a']) fire.geometry.attributes[k].needsUpdate = true; };
  const at = (nx, ny, dist) => { ray.set(nx, ny, .5).unproject(cam).sub(cam.position).normalize(); return cam.position.clone().addScaledVector(ray, dist); };
  const FCOL = [0xffb43c, 0xff4d45, 0x3fe6cf, 0xffe9b5, 0xff7fb0].map(c => new T.Color(c));
  const burst = r => {
    const n = 110, sp = r.size, c2 = FCOL[Math.floor(Math.random() * 5)];
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996, k = sp * (i % 4 ? 1 : .55) * (.93 + Math.random() * .14); emit(r.to, V(Math.cos(a) * q * k, y * k, Math.sin(a) * q * k), i % 4 ? r.c : c2, time.value + Math.random() * .04, 1.5 + Math.random() * .7); }
    flash.color.copy(r.c); flash.intensity = 110; onBoom();
  };
  const salute = n => {
    if (calm) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) setTimeout(() => {
      const wide = W > H, s = Math.random() < .5 ? -1 : 1, x = s * (wide ? .42 + Math.random() * .42 : .2 + Math.random() * .55), y = wide ? .1 + Math.random() * .6 : -.08 + Math.random() * .24, D = dist + 26;
      const half = Math.tan(cam.fov * Math.PI / 360) * D, to = at(x, y, D), from = at(x * .8, -.35, D);
      rockets.push({ from, to, t: time.value, d: .85, c: FCOL[Math.floor(Math.random() * 5)], size: half * Math.min(1, cam.aspect) * (.85 + Math.random() * .5) * (wide ? .55 : 1) });
    }, i * 430 + Math.random() * 160);
  };

  /* ---------- Камера ---------- */
  let W = 1, H = 1, dist = 24, yaw = 0, yawTo = 0, drag = null;
  const size = () => {
    W = innerWidth; H = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality)); renderer.setSize(W, H, false);
    cam.aspect = W / H; const t = Math.tan(cam.fov * Math.PI / 360);
    dist = Math.max(4.75 / (t * cam.aspect) + 3.2, 7.9 / t + 3);
    cam.setViewOffset(W, H, 0, -H * (cam.aspect < 1 ? .225 : .215), W, H); cam.updateProjectionMatrix();
    px.value = H * renderer.getPixelRatio() / (2 * t);
    skyU.moon.value.copy(cam.aspect < 1 ? V(.115, .088, -1) : V(.43, .25, -1)).normalize();
  };
  let quality = 2;
  addEventListener('resize', () => size()); size();
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, yawTo]; });
  addEventListener('pointermove', e => { if (drag) yawTo = Math.max(-.6, Math.min(.6, drag[1] - (e.clientX - drag[0]) / W * 1.1)); });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { drag = null; yawTo = 0; });

  /* ---------- Кадр ---------- */
  let opened = -1, hopAt = -9, last = performance.now(), acc = 0, cnt = 0, tuned = 0;
  const ease = x => x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3), io = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const A = V(0, .12, 3.5), B = V(2.05, 0, 6.1);
  const frame = now => {
    const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now; const t = time.value += dt; skyU.t.value = t;
    if (tuned < 2 && t > 1.5 && raw < .5) { acc += raw; if (++cnt === 45) { if (acc / 45 > .034) { quality = tuned ? 1 : 1.3; if (tuned) renderer.shadowMap.autoUpdate = false; size(); tuned++; } else tuned = 9; acc = cnt = 0; } }
    const o = opened < 0 ? -1 : t - opened, d = io(o / 1.1), z = io((o - .1) / 3.2);
    leaves[0].rotation.y = -d * 1.95; leaves[1].rotation.y = d * 1.95;
    doorGlow.material.opacity = d * .34; warm.intensity = 16 + d * 34 + Math.sin(t * 7) * .6 * d;
    flash.intensity *= Math.exp(-3.2 * dt);
    if (o > .7) {
      sheep.visible = true; const w = io((o - .8) / 2.3), walking = w > 0 && w < 1, st = Math.abs(Math.sin(w * Math.PI * 6));
      sheep.position.lerpVectors(A, B, w); sheep.position.x += Math.sin(w * Math.PI) * -.25; sheep.position.y = ground(sheep.position.x, sheep.position.z) + (walking ? st * .2 : 0);
      sheep.rotation.y = walking ? .75 * Math.sin(w * Math.PI) : -.2 + Math.sin(t * .7) * .07;
      const j = t - hopAt, up = j < .62 ? Math.sin(j / .62 * Math.PI) : 0, br = Math.sin(t * 2.4) * .012;
      body.position.y = up * .75; body.rotation.z = walking ? Math.sin(w * Math.PI * 6) * .09 : Math.sin(t * 1.2) * .02; body.scale.set(1 - br - up * .05, 1 + br + up * .09, 1 - br - up * .05);
      head.rotation.z = Math.sin(t * .9) * .07; head.rotation.x = -.05 + Math.sin(t * 1.3) * .03;
      const b = (t + .4) % 3.6; for (const e of eyes) e.scale.y = b < .14 ? .12 : 1;
    }
    for (let i = rockets.length; i--;) { const r = rockets[i], f = (t - r.t) / r.d; if (f >= 1) { burst(r); rockets.splice(i, 1); flush(); } else { emit(r.from.clone().lerp(r.to, ease(f)), V((Math.random() - .5) * .8, -1, 0), FCOL[3], t, .45); flush(); } }
    yaw += (yawTo - yaw) * Math.min(1, dt * 5);
    const sway = calm ? 0 : Math.sin(t * .22) * .055, D = dist * (calm ? 1 : 1.32 - .32 * z), a = yaw + sway;
    cam.position.set(Math.sin(a) * D, 4.7 + (calm ? 0 : (1 - z) * 1.6), Math.cos(a) * D); cam.lookAt(0, 2.1, 0);
    sky.position.copy(cam.position); renderer.render(scene, cam); requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return { open() { opened = time.value; }, hop() { hopAt = time.value; }, salute };
};
