
const TW = { waiting: 0xF59E0B, working: 0x3B82F6, delayed: 0xEF4444, ready: 0x10B981, empty: 0x334155 };

function createTwin(THREE, OrbitControls) {
  const host = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1526);
  scene.fog = new THREE.Fog(0x0a1526, 58, 125);

  /* 정비소 셸 전체를 한 그룹에 담아 GLB로 통째 교체할 수 있게 한다 */
  const shopRoot = new THREE.Group();
  scene.add(shopRoot);
  let collectShop = true;
  function rootParent() { return collectShop ? shopRoot : scene; }

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 320);
  camera.position.set(13.5, 11.5, 21);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.minDistance = 5;
  controls.maxDistance = 68;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.target.set(0, 1.2, 2.2);

  /* ---------------- 텍스처 (캔버스 절차 생성) ---------------- */
  function canvasTex(w, h, draw, rx, ry) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx || 1, ry || 1);
    t.anisotropy = 4;
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function concreteTex(base, dirt, joints) {
    return canvasTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 5200; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 2.4 + 0.4;
        const v = Math.random();
        ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,' + (Math.random() * 0.05) + ')' : 'rgba(0,0,0,' + (Math.random() * dirt) + ')';
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      }
      for (let i = 0; i < 14; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 30 + Math.random() * 90;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(20,22,24,' + (0.10 + Math.random() * 0.14) + ')');
        g.addColorStop(1, 'rgba(20,22,24,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      }
      if (joints) {
        ctx.strokeStyle = 'rgba(35,38,40,0.55)'; ctx.lineWidth = 3;
        ctx.strokeRect(0, 0, w, h);
      }
    }, 1, 1);
  }
  const hazardTex = canvasTex(128, 32, function (ctx, w, h) {
    ctx.fillStyle = '#f2c200'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15171a';
    for (let x = -h; x < w + h; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 16, h); ctx.lineTo(x + 16 + h, 0); ctx.lineTo(x + h, 0); ctx.closePath(); ctx.fill();
    }
  }, 1, 1);
  const ribTex = canvasTex(256, 256, function (ctx, w, h) {
    ctx.fillStyle = '#eef1f4'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, '#dfe4ea'); g.addColorStop(0.45, '#f7f9fb'); g.addColorStop(1, '#d6dce3');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 16, h);
    }
  }, 6, 4);
  const sidingTex = canvasTex(256, 256, function (ctx, w, h) {
    ctx.fillStyle = '#cbbc9f'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 10) {
      const g = ctx.createLinearGradient(x, 0, x + 10, 0);
      g.addColorStop(0, '#b4a487'); g.addColorStop(0.5, '#ddd0b4'); g.addColorStop(1, '#b0a083');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 10, h);
    }
  }, 8, 2);
  const shutterTex = canvasTex(128, 128, function (ctx, w, h) {
    ctx.fillStyle = '#cfd3d6'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      const g = ctx.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0, '#9aa0a4'); g.addColorStop(0.4, '#e6e9eb'); g.addColorStop(1, '#878d92');
      ctx.fillStyle = g; ctx.fillRect(0, y, w, 15);
    }
  }, 3, 1);

  function plateTex(text, color, size) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = color; ctx.font = '800 ' + (size || 84) + 'px system-ui, "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 68);
    const t = new THREE.CanvasTexture(c);
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ---------------- 재질 ---------------- */
  const MAT = {
    floor: new THREE.MeshStandardMaterial({ map: concreteTex('#8d908e', 0.42, true), roughness: 0.9, metalness: 0.02 }),
    apron: new THREE.MeshStandardMaterial({ map: concreteTex('#9a9c98', 0.32, true), roughness: 0.95, metalness: 0.0 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x163a70, roughness: 0.82, metalness: 0.05 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.9, metalness: 0.02 }),
    maroon: new THREE.MeshStandardMaterial({ color: 0x5c262b, roughness: 0.62, metalness: 0.35 }),
    maroon2: new THREE.MeshStandardMaterial({ color: 0x4a1f24, roughness: 0.6, metalness: 0.4 }),
    roof: new THREE.MeshStandardMaterial({ map: ribTex, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide }),
    siding: new THREE.MeshStandardMaterial({ map: sidingTex, roughness: 0.75, metalness: 0.12 }),
    shutter: new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.7, metalness: 0.3 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd2212a, roughness: 0.45, metalness: 0.42 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.5, metalness: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8d97a3, roughness: 0.45, metalness: 0.7 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x2a323c, roughness: 0.55, metalness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.7, metalness: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9b7448, roughness: 0.8, metalness: 0.05 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x6f5230, roughness: 0.85, metalness: 0.03 }),
    hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.7, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0d1926, roughness: 0.12, metalness: 0.85 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.95, metalness: 0.02 }),
    light: new THREE.MeshBasicMaterial({ color: 0xfff6dc }),
    sky: new THREE.MeshBasicMaterial({ color: 0xfff4c9 }),
    gray: new THREE.MeshStandardMaterial({ color: 0x6d7681, roughness: 0.8, metalness: 0.2 }),
    green: new THREE.MeshStandardMaterial({ color: 0x2f7d4f, roughness: 0.7, metalness: 0.1 })
  };

  /* ---------------- 헬퍼 ---------------- */
  function box(w, h, d, m, x, y, z, parent, cast, recv) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    if (cast) mesh.castShadow = true;
    if (recv) mesh.receiveShadow = true;
    (parent || rootParent()).add(mesh);
    return mesh;
  }
  function cyl(rt, rb, h, seg, m, x, y, z, parent, cast) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), m);
    mesh.position.set(x, y, z);
    if (cast) mesh.castShadow = true;
    (parent || rootParent()).add(mesh);
    return mesh;
  }
  function wedge(w, h, l, m, x, y, z, parent, flip) {
    const s = new THREE.Shape();
    s.moveTo(-l / 2, 0); s.lineTo(l / 2, 0); s.lineTo(-l / 2, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    if (flip) g.rotateY(Math.PI);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    (parent || rootParent()).add(mesh);
    return mesh;
  }

  /* ---------------- 바닥 ---------------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), MAT.floor);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; shopRoot.add(floor);
  MAT.floor.map.repeat.set(5.4, 3.2);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(80, 54), MAT.apron);
  apron.rotation.x = -Math.PI / 2; apron.position.set(0, -0.04, 16); apron.receiveShadow = true; shopRoot.add(apron);
  MAT.apron.map.repeat.set(10, 7);

  /* 건물 앞 콘크리트 턱/배수로 */
  box(30.6, 0.12, 0.5, MAT.gray, 0, 0.02, 9.2, shopRoot, false, true);

  /* ---------------- 벽체 ---------------- */
  const BLUE_H = 2.7, H = 6.4;
  box(30.3, BLUE_H, 0.3, MAT.blue, 0, BLUE_H / 2, -9.15, shopRoot, false, true);
  box(30.3, H - BLUE_H, 0.3, MAT.white, 0, (H + BLUE_H) / 2, -9.15, shopRoot, false, true);
  [-15.15, 15.15].forEach(function (x) {
    box(0.3, BLUE_H, 18.3, MAT.blue, x, BLUE_H / 2, 0, shopRoot, false, true);
    box(0.3, H - BLUE_H, 18.3, MAT.white, x, (H + BLUE_H) / 2, 0, shopRoot, false, true);
  });

  // 외부 마감 스킨: 좌우/후면도 베이지 골함석으로
  const extSkin = MAT.siding.clone();
  box(0.14, H, 18.5, extSkin, -15.33, H / 2, 0, shopRoot, false, false);
  box(0.14, H, 18.5, extSkin, 15.33, H / 2, 0, shopRoot, false, false);
  box(30.9, H, 0.14, extSkin, 0, H / 2, -9.33, shopRoot, false, false);
  box(31.4, 0.7, 0.7, MAT.gray, 0, H + 0.3, -9.35, shopRoot, false, false);

  /* 전면: 셔터 개구부 3개 + 기둥 */
  const OPEN = [{ a: -3.7, b: 0.1 }, { a: 1.7, b: 5.5 }, { a: 7.3, b: 11.1 }]; /* BAY2 · 얼라인 · BAY4 앞 (스케치) */
  const OPEN_H = 4.85;
  const piers = [[-15.15, -3.7], [0.1, 1.7], [5.5, 7.3], [11.1, 15.15]];
  // 전면 파사드: 높은 카메라에서 반투명(고스트) 처리해 내부가 보이도록
  const FACADE = {
    siding: MAT.siding.clone(),
    shutter: MAT.shutter.clone(),
    para: MAT.gray.clone(),
    cap: new THREE.MeshStandardMaterial({ color: 0x7d858c, roughness: 0.6, metalness: 0.4 }),
    haz: MAT.hazard.clone(),
    sign: new THREE.MeshStandardMaterial({ map: null, roughness: 0.6, metalness: 0.05 }),
    rail: MAT.darkSteel.clone()
  };
  const facadeMats = [FACADE.siding, FACADE.shutter, FACADE.para, FACADE.cap, FACADE.haz, FACADE.sign, FACADE.rail];
  facadeMats.forEach(function (m) { m.transparent = false; m.opacity = 1; });

  piers.forEach(function (p) {
    const w = p[1] - p[0];
    box(w, OPEN_H, 0.34, FACADE.siding, (p[0] + p[1]) / 2, OPEN_H / 2, 9.15, shopRoot, true, true);
  });
  box(30.6, H - OPEN_H, 0.42, FACADE.siding, 0, (H + OPEN_H) / 2, 9.16, shopRoot, true, true);
  box(31.2, 0.55, 0.6, FACADE.para, 0, H + 0.28, 9.2, shopRoot, true, false);
  box(31.2, 0.1, 0.7, FACADE.cap, 0, H + 0.58, 9.22, shopRoot, false, false);

  OPEN.forEach(function (o) {
    const w = o.b - o.a, cx = (o.a + o.b) / 2;
    box(w, 0.85, 0.5, FACADE.shutter, cx, OPEN_H - 0.42, 9.0, shopRoot, true, false);
    box(0.14, OPEN_H, 0.2, FACADE.rail, o.a - 0.05, OPEN_H / 2, 9.0, shopRoot, false, false);
    box(0.14, OPEN_H, 0.2, FACADE.rail, o.b + 0.05, OPEN_H / 2, 9.0, shopRoot, false, false);
  });
  piers.forEach(function (p) {
    const cx = (p[0] + p[1]) / 2, w = Math.min(p[1] - p[0], 1.2);
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, 0.02), FACADE.haz);
    t.position.set(cx, 0.55, 8.96); shopRoot.add(t);
  });

  /* 외부 사인보드: GONGIM AUTO */
  const signCv = document.createElement('canvas'); signCv.width = 1024; signCv.height = 192;
  (function () {
    const c = signCv.getContext('2d');
    c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, 1024, 192);
    c.fillStyle = '#0f2f5c'; c.font = '800 96px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('GONGIM AUTO', 512, 100);
    c.fillStyle = '#c8a25a'; c.fillRect(0, 172, 1024, 12);
  })();
  const signTex = new THREE.CanvasTexture(signCv); if ('colorSpace' in signTex) signTex.colorSpace = THREE.SRGBColorSpace;
  const exitCv = document.createElement('canvas'); exitCv.width = 256; exitCv.height = 96;
  (function () {
    const c = exitCv.getContext('2d');
    c.fillStyle = '#0f7a3d'; c.fillRect(0, 0, 256, 96);
    c.fillStyle = '#f0fff6'; c.font = '800 64px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('EXIT', 128, 52);
  })();
  const exitTex = new THREE.CanvasTexture(exitCv); if ('colorSpace' in exitTex) exitTex.colorSpace = THREE.SRGBColorSpace;
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, transparent: true, opacity: 1 });
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), exitMat);
  exitSign.position.set(14.96, 2.55, 5.5); exitSign.rotation.y = -Math.PI / 2; shopRoot.add(exitSign); /* 오른쪽 쪽문 위 */
  facadeMats.push(exitMat);

  FACADE.sign.map = signTex; FACADE.sign.needsUpdate = true;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.0), FACADE.sign);
  sign.position.set(-9.0, 5.5, 9.4); shopRoot.add(sign);

  /* ---------------- 지붕 · 철골 천장 ---------------- */
  const roofGroup = new THREE.Group(); shopRoot.add(roofGroup);
  const CEIL = {
    roof: MAT.roof.clone(),
    sky: MAT.sky.clone(),
    raft: MAT.maroon.clone(),
    ridge: MAT.maroon2.clone()
  };
  const ceilMats = [CEIL.roof, CEIL.sky, CEIL.raft, CEIL.ridge];
  ceilMats.forEach(function (m) { m.transparent = false; m.opacity = 1; });

  const roofPanel = new THREE.Mesh(new THREE.PlaneGeometry(30.4, 18.4), CEIL.roof);
  roofPanel.rotation.x = Math.PI / 2; roofPanel.position.set(0, H, 0); roofGroup.add(roofPanel);

  [-9.2, -1.8, 3.6, 9.2].forEach(function (x) {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), CEIL.sky);
    sky.rotation.x = Math.PI / 2; sky.position.set(x, H - 0.02, -3.6); roofGroup.add(sky);
  });
  [-5.4, 0.9, 6.4].forEach(function (x) {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), CEIL.sky);
    sky.rotation.x = Math.PI / 2; sky.position.set(x, H - 0.02, 4.2); roofGroup.add(sky);
  });

  for (let z = -8.5; z <= 8.5; z += 3.0) {
    box(30.5, 0.3, 0.2, CEIL.raft, 0, H - 0.5, z, roofGroup, true, false);
  }
  [-12.8, -6.4, 0, 6.4, 12.8].forEach(function (x) {
    box(0.2, 0.45, 18.4, CEIL.ridge, x, H - 0.42, 0, roofGroup, true, false);
  });
  for (let x = -13.3; x <= 13.3; x += 3.8) {
    box(0.08, 0.1, 18.2, CEIL.ridge, x, H - 0.2, 0, roofGroup, false, false);
  }
  [-8.6, -2.6, 3.4, 8.4].forEach(function (z) {
    [-14.85, 14.85].forEach(function (x) {
      box(0.3, H - 0.5, 0.3, MAT.maroon, x, (H - 0.5) / 2, z, shopRoot, true, false);
    });
  });

  const glowCv = document.createElement('canvas'); glowCv.width = 128; glowCv.height = 128;
  (function () { const c = glowCv.getContext('2d'); const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,250,225,0.95)'); g.addColorStop(0.35, 'rgba(255,246,210,0.35)'); g.addColorStop(1, 'rgba(255,246,210,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); })();
  const glowTex = new THREE.CanvasTexture(glowCv);
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  [[-7.2, -4.6], [-1.8, -4.6], [3.6, -3.2], [9.2, -4.6], [-4.5, 4], [1.5, 4], [7.5, 4]].forEach(function (p) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.1, 18), MAT.light);
    d.position.set(p[0], H - 0.75, p[1]); shopRoot.add(d);
    const s = new THREE.Sprite(glowMat); s.position.set(p[0], H - 0.85, p[1]); s.scale.set(2.6, 2.6, 1); shopRoot.add(s);
  });

  /* ---------------- 조명 ---------------- */
  const hemi = new THREE.HemisphereLight(0xdbeaff, 0x3a3f46, 1.75); scene.add(hemi);
  scene.add(new THREE.AmbientLight(0xffffff, 0.28));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.5);
  sun.position.set(11, 20, 16); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -22;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  sun.target.position.set(0, 0, 0); scene.add(sun.target); scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9ec7ff, 0.95); fill.position.set(-12, 12, -10); scene.add(fill);

  /* ---------------- 1층 사무실 (앞면 왼쪽 구석, 2026-12-07 스케치) ----------------
     x -15.15 ~ -10.2, z -0.4 ~ 9.0. 작업장 쪽 문 1개, 바깥(앞면) 문 1개. */
  (function office() {
    const OH = 3.0, x0 = -15.0, x1 = -10.2, z0 = -0.4, z1 = 9.0;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // 작업장 쪽 벽(z0): 문 개구부 dA ~ dB
    const dA = x1 - 2.1, dB = x1 - 1.1, dC = (dA + dB) / 2;
    box(dA - x0, OH, 0.18, MAT.white, (x0 + dA) / 2, OH / 2, z0, shopRoot, true, true);
    box(x1 - dB, OH, 0.18, MAT.white, (dB + x1) / 2, OH / 2, z0, shopRoot, true, true);
    box(1.0, OH - 2.1, 0.18, MAT.white, dC, 2.1 + (OH - 2.1) / 2, z0, shopRoot, false, false);
    box(0.92, 2.05, 0.06, MAT.woodDark, dC, 1.03, z0 - 0.08, shopRoot, false, false);
    box(0.06, 0.12, 0.2, MAT.steel, dC + 0.35, 1.05, z0 - 0.14, shopRoot, false, false);
    // 작업장 쪽 벽(x1): 아래 파란 띠 + 위 흰 벽 + 유리창 2개
    box(0.18, 1.0, z1 - z0, MAT.blue, x1, 0.5, cz, shopRoot, true, true);
    box(0.18, OH - 1.0, z1 - z0, MAT.white, x1, 1.0 + (OH - 1.0) / 2, cz, shopRoot, true, true);
    [1.6, 5.4].forEach(function (z) {
      box(0.08, 1.0, 2.2, MAT.glass, x1 + 0.06, 1.75, z, shopRoot, false, false);
      box(0.1, 0.06, 2.3, MAT.white, x1 + 0.1, 1.23, z, shopRoot, false, false);
    });
    // 천장 판 + 지붕에서 보이는 표지
    box(x1 - x0 + 0.2, 0.12, z1 - z0 + 0.1, MAT.white, cx, OH + 0.06, cz, shopRoot, true, true);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: plateTex('OFFICE · 사무실', '#e8eefb'), transparent: true, depthWrite: false }));
    lab.rotation.x = -Math.PI / 2; lab.position.set(cx, OH + 0.13, cz); shopRoot.add(lab);
    // 바깥 문(앞면, 사무실 오른쪽 끝 가까이)
    box(0.95, 2.1, 0.06, MAT.white, x1 - 1.25, 1.05, 9.38, shopRoot, false, false);
    box(0.06, 0.12, 0.16, MAT.steel, x1 - 0.9, 1.05, 9.44, shopRoot, false, false);
    // 사무실 안 책상·의자·시계
    box(1.8, 0.75, 0.8, MAT.woodDark, -13.6, 0.38, 3.2, shopRoot, true, true);
    box(1.9, 0.05, 0.9, MAT.wood, -13.6, 0.78, 3.2, shopRoot, false, false);
    box(0.5, 0.45, 0.5, MAT.darkSteel, -13.6, 0.25, 4.1, shopRoot, true, false);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 24), MAT.white);
    clock.rotation.x = Math.PI / 2; clock.position.set(-13.2, 2.3, z0 - 0.12); shopRoot.add(clock);
  })();

  /* 오른쪽 벽 쪽문 (z 4.6 ~ 6.5) */
  box(0.08, 2.15, 1.0, MAT.white, 14.98, 1.08, 5.5, shopRoot, false, false);
  box(0.06, 0.12, 0.2, MAT.steel, 14.9, 1.08, 5.1, shopRoot, false, false);

  /* ---------------- 집기 · 선반 · 소품 ---------------- */
  function shelf(x, z, w, rotY) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY || 0; shopRoot.add(g);
    [-w / 2, w / 2].forEach(function (sx) { box(0.06, 2.2, 0.55, MAT.steel, sx, 1.1, 0, g, true, false); });
    [0.25, 0.8, 1.35, 1.9].forEach(function (y) { box(w, 0.05, 0.55, MAT.steel, 0, y, 0, g, false, true); });
    const cols = [0.2, 0.45, 0.7, 0.95, 0.4, 0.65, 0.3, 0.8];
    for (let s = 0; s < 4; s++) {
      let px = -w / 2 + 0.14;
      while (px < w / 2 - 0.12) {
        const cw = 0.16 + Math.random() * 0.1, ch = 0.18 + Math.random() * 0.16;
        const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(cols[(s * 3 + Math.floor(px * 7)) % cols.length] % 1 * 0.35 + 0.03, 0.55, 0.45), roughness: 0.6 });
        box(cw, ch, 0.22, m, px + cw / 2, [0.25, 0.8, 1.35, 1.9][s] + 0.03 + ch / 2, 0.02, g, false, false);
        px += cw + 0.03;
      }
    }
  }
  shelf(-12.6, -8.55, 2.4, 0); shelf(-8.4, -8.55, 2.2, 0); shelf(-4.4, -8.55, 2.4, 0);
  shelf(7.4, -8.55, 2.4, 0); shelf(11.0, -8.55, 2.0, 0);
  shelf(14.6, 1.0, 2.6, Math.PI / 2);

  (function tires() {
    for (let i = 0; i < 6; i++) {
      const t = cyl(0.34, 0.34, 0.24, 18, MAT.tire, 4.0, 0.12 + i * 0.25, -8.1, shopRoot, true);
      t.rotation.z = 0.02 * i;
    }
    for (let i = 0; i < 4; i++) {
      cyl(0.34, 0.34, 0.24, 18, MAT.tire, 4.9, 0.12 + i * 0.25, -8.2, shopRoot, true);
    }
  })();

  (function tireChanger() {
    box(0.9, 0.7, 0.9, MAT.gray, 6.0, 0.35, -7.9, shopRoot, true, false);
    box(0.14, 1.0, 0.14, MAT.darkSteel, 6.0, 1.2, -7.9, shopRoot, true, false);
    box(1.1, 0.1, 0.5, MAT.darkSteel, 6.0, 0.74, -7.55, shopRoot, false, false);
  })();

  [[13.4, -5.2, 0x1b1d1f], [13.4, -6.0, 0x1b1d1f], [14.2, -6.4, 0x2f7d4f], [12.7, -6.9, 0x8b1d1d]].forEach(function (d) {
    cyl(0.33, 0.33, 0.92, 14, new THREE.MeshStandardMaterial({ color: d[2], roughness: 0.6, metalness: 0.4 }), d[0], 0.46, d[1], shopRoot, true);
  });
  box(0.9, 1.5, 0.7, MAT.darkSteel, 14.3, 0.75, -4.6, shopRoot, true, false);
  // 뒷벽 대형 환풍기 (사진 속 디테일)
  box(1.5, 1.2, 0.12, MAT.darkSteel, 9.4, 4.4, -8.94, shopRoot, false, false);
  [-0.35, 0, 0.35].forEach(function (o) { box(0.06, 1.0, 0.08, MAT.gray, 9.4 + o, 4.4, -8.86, shopRoot, false, false); });
  box(1.5, 0.06, 0.08, MAT.gray, 9.4, 4.4, -8.86, shopRoot, false, false);

  function cart(x, z) {
    box(0.7, 0.9, 0.5, new THREE.MeshStandardMaterial({ color: 0xa3242a, roughness: 0.5, metalness: 0.35 }), x, 0.45, z, shopRoot, true, false);
    box(0.74, 0.05, 0.54, MAT.darkSteel, x, 0.92, z, shopRoot, false, false);
  }
  cart(-9.6, -1.4); cart(6.3, -1.2); cart(12.4, -1.6);

  box(3.2, 0.9, 0.7, MAT.woodDark, 0.9, 0.45, -8.6, shopRoot, true, true);
  box(3.3, 0.08, 0.78, MAT.wood, 0.9, 0.94, -8.6, shopRoot, false, false);

  (function hoses() {
    const m = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.9 });
    [[[-9.0, 0.03, -0.2], [-6.6, 0.03, 0.6], [-4.2, 0.03, -0.3], [-4.0, 0.03, -1.6]], [[6.6, 0.03, -0.2], [8.8, 0.03, 0.8], [11.6, 0.03, -0.3]]].forEach(function (pts) {
      const curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }));
      const g = new THREE.TubeGeometry(curve, 42, 0.035, 6, false);
      shopRoot.add(new THREE.Mesh(g, m));
    });
  })();

  function hazardStrip(x, z, w, rot) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.36), MAT.hazard);
    p.rotation.x = -Math.PI / 2; p.rotation.z = rot || 0; p.position.set(x, 0.012, z);
    shopRoot.add(p);
  }
  hazardStrip(-7.2, -1.05, 4.4); hazardStrip(-1.8, -1.05, 4.4); hazardStrip(9.2, -1.05, 4.4);
  hazardStrip(3.6, 1.25, 3.0);

  /* ---------------- 야외 소품 ---------------- */
  box(1.9, 0.45, 0.5, MAT.woodDark, -17.4, 0.38, 10.6, shopRoot, true, true);
  box(1.9, 0.5, 0.12, MAT.woodDark, -17.4, 0.75, 10.35, shopRoot, true, false);
  cyl(0.28, 0.24, 0.8, 14, MAT.gray, 15.8, 0.4, 10.4, shopRoot, true);
  [[-24, 26], [-15, 30], [16, 29], [26, 24]].forEach(function (p) {
    cyl(0.22, 0.3, 3.4, 8, MAT.woodDark, p[0], 1.7, p[1], shopRoot, false);
    const c = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), MAT.green);
    c.position.set(p[0], 4.6, p[1]); c.scale.set(1, 0.85, 1); shopRoot.add(c);
  });

  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 4.6), new THREE.MeshBasicMaterial({ color: 0xd8d8cf, transparent: true, opacity: 0.55 }));
    l.rotation.x = -Math.PI / 2; l.position.set(16.4 + i * 2.7, 0.01, 13.5); shopRoot.add(l);
  }

  /* ---------------- 슬롯(베이) 생성 ---------------- */
  collectShop = false;
  const bays = [];
  const pickables = [];

  function floorLabel(text, x, z, y, color, w) {
    const tex = plateTex(text, color || '#c9d6e5');
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w || 2.4, (w || 2.4) / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y || 0.018, z);
    scene.add(m); return m;
  }

  function buildBay(i) {
    const S = SLOTS[i];
    const g = new THREE.Group();
    g.position.set(S.pos[0], 0, S.pos[1]);
    scene.add(g);

    const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.4), new THREE.MeshStandardMaterial({ color: 0x6f7372, roughness: 0.95 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.004; pad.receiveShadow = true; g.add(pad);

    const ring = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.28, 64),
      new THREE.MeshBasicMaterial({ color: TW.empty, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.022; g.add(ring);

    const selRing = new THREE.Mesh(new THREE.RingGeometry(2.42, 2.56, 64),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    selRing.rotation.x = -Math.PI / 2; selRing.position.y = 0.026; g.add(selRing);

    let liftGroup = null, rideHeight = 0, labelY = 4.0;

    if (S.lift === '2post') {
      [-1.8, 1.8].forEach(function (sx) {
        box(0.34, 3.55, 0.44, MAT.red, sx, 1.78, 0, g, true, false);
        box(0.72, 0.09, 0.72, MAT.darkSteel, sx, 0.05, 0, g, false, false);
        box(0.4, 0.28, 0.5, MAT.red, sx, 3.45, 0, g, true, false);
      });
      box(3.95, 0.2, 0.28, MAT.red, 0, 3.42, 0, g, true, false);
      box(3.3, 0.1, 0.1, MAT.darkSteel, 0, 3.62, 0, g, false, false);
      liftGroup = new THREE.Group(); g.add(liftGroup);
      [-1.42, 1.42].forEach(function (sx) {
        box(0.3, 0.42, 0.5, MAT.darkSteel, sx, 0.28, 0, liftGroup, true, false);
      });
      [-1.42, 1.42].forEach(function (sx) {
        [-1.0, 1.0].forEach(function (sz) {
          box(0.16, 0.13, 1.9, MAT.yellow, sx, 0.22, sz * 0.62, liftGroup, true, false);
        });
      });
      labelY = 4.15;
    } else if (S.lift === 'platform') {
      liftGroup = new THREE.Group(); g.add(liftGroup);
      [-0.86, 0.86].forEach(function (sx) {
        box(0.64, 0.3, 4.9, MAT.black, sx, 0.15, 0, liftGroup, true, true);
        box(0.7, 0.05, 4.9, MAT.darkSteel, sx, 0.31, 0, liftGroup, false, true);
      });
      [-2.1, 2.1].forEach(function (sz) { box(2.5, 0.16, 0.3, MAT.black, 0, 0.14, sz, liftGroup, true, false); });
      [-0.86, 0.86].forEach(function (sx) {
        wedge(0.66, 0.34, 1.45, MAT.yellow, sx, 0.0, 3.18, liftGroup, false);
      });
      [-0.86, 0.86].forEach(function (sx) { box(0.1, 0.14, 1.2, MAT.darkSteel, sx, 0.07, 3.1, liftGroup, false, false); });
      rideHeight = 0.32; labelY = 4.15;
    } else {
      const lineMat = new THREE.MeshBasicMaterial({ color: 0xe8e2c0, transparent: true, opacity: 0.5 });
      [[0, 2.9], [0, -2.9]].forEach(function (p) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.12), lineMat);
        l.rotation.x = -Math.PI / 2; l.position.set(p[0], 0.012, p[1]); g.add(l);
      });
      [-1.5, 1.5].forEach(function (sx) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 5.9), lineMat);
        l.rotation.x = -Math.PI / 2; l.position.set(sx, 0.012, 0); g.add(l);
      });
      const coneM = new THREE.MeshStandardMaterial({ color: 0xd9531e, roughness: 0.7 });
      [[-1.5, 2.9], [1.5, 2.9]].forEach(function (p) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 12), coneM);
        c.position.set(p[0], 0.25, p[1]); c.castShadow = true; g.add(c);
      });
      labelY = 2.9;
    }

    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 200;
    const tex = new THREE.CanvasTexture(cv);
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    spr.scale.set(2.15, 0.67, 1); spr.position.set(0, labelY, 0); spr.renderOrder = 5;
    g.add(spr);

    const pick = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    pick.rotation.x = -Math.PI / 2; pick.position.y = 0.05; pick.userData.slot = i; g.add(pick);
    pickables.push(pick);

    bays.push({ group: g, ring: ring, selRing: selRing, lift: liftGroup, label: spr, labelCanvas: cv, labelTex: tex, labelY: labelY, liftY: 0, liftTarget: 0, rideHeight: rideHeight, car: null, carType: null, pick: pick });
  }
  SLOTS.forEach(function (s, i) { buildBay(i); });

  floorLabel('BAY 1', -7.2, -1.75, 0.02, '#e8eefb', 1.9);
  floorLabel('BAY 2', -1.8, -1.75, 0.02, '#e8eefb', 1.9);
  floorLabel('BAY 3 · 얼라인', 3.6, 1.9, 0.02, '#e8eefb', 2.6);
  floorLabel('BAY 4', 9.2, -1.75, 0.02, '#e8eefb', 1.9);
  floorLabel('WAIT 1', -6.2, 16.4, 0.02, '#f0e6b8', 2.2);
  floorLabel('WAIT 2', -0.4, 16.4, 0.02, '#f0e6b8', 2.2);

  /* ---------------- 차량 모델 (프로시저럴 3종) ---------------- */
  const CARS = {
    sedan: {
      w: 1.82, wheelR: 0.33, axle: 1.42, headY: 0.74, tailY: 0.80, cabin: [-0.9, 0.86, 1.0, 1.33],
      profile: [[-2.27, 0.30], [-2.31, 0.58], [-2.22, 0.84], [-1.92, 0.92], [-1.30, 0.97], [-0.78, 1.40], [0.42, 1.43], [0.86, 1.36], [1.32, 0.94], [2.02, 0.86], [2.28, 0.60], [2.24, 0.30]]
    },
    suv: {
      w: 1.96, wheelR: 0.37, axle: 1.5, headY: 0.92, tailY: 0.95, cabin: [-1.62, 0.98, 1.12, 1.70],
      profile: [[-2.33, 0.36], [-2.37, 0.62], [-2.32, 1.42], [-2.12, 1.72], [-1.60, 1.77], [-0.50, 1.81], [0.72, 1.77], [1.10, 1.56], [1.30, 1.22], [2.18, 1.04], [2.33, 0.72], [2.29, 0.36]]
    },
    large: {
      w: 2.06, wheelR: 0.40, axle: 1.75, headY: 1.05, tailY: 1.05, cabin: [-2.45, 1.15, 1.32, 2.06],
      profile: [[-2.72, 0.40], [-2.76, 0.72], [-2.76, 2.02], [-2.60, 2.30], [0.92, 2.32], [1.28, 2.24], [1.58, 1.62], [2.48, 1.40], [2.70, 0.88], [2.66, 0.40]]
    }
  };

  const SAMPLE_COLORS = {
    'CTR4821': 0xeef1f5, 'PKD2290': 0x9aa6b3, 'RVA7315': 0x2f4a6b,
    'TFG5108': 0xc0121b, 'BLX6642': 0x53606f,
  };
  function carColor(plate) {
    if (SAMPLE_COLORS[plate] != null) return SAMPLE_COLORS[plate];
    const pal = [0xd9dee6, 0x9fa8b3, 0x33404f, 0x1e2733, 0xe9edf2, 0x5f6f82, 0x27435f, 0xb9c2cc];
    let h = 0; for (let i = 0; i < plate.length; i++) h = (h * 31 + plate.charCodeAt(i)) % 9973;
    return pal[h % pal.length];
  }

  function buildCarProcedural(type, color) {
    const spec = CARS[type] || CARS.sedan;
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    spec.profile.forEach(function (p, i) { if (i === 0) shape.moveTo(p[0], p[1]); else shape.lineTo(p[0], p[1]); });
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: spec.w, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 1, steps: 1 });
    geo.translate(0, 0, -spec.w / 2);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    geo.translate(-(bb.max.x + bb.min.x) / 2, 0, 0);
    const bodyMat = new THREE.MeshStandardMaterial({ color: color, metalness: 0.55, roughness: 0.32 });
    const body = new THREE.Mesh(geo, bodyMat);
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    const c = spec.cabin;
    const gw = (c[1] - c[0]) * 0.99, gh = c[3] - c[2];
    const glass = new THREE.Mesh(new THREE.BoxGeometry(gw, gh * 0.92, spec.w * 0.86), MAT.glass);
    glass.position.set((c[0] + c[1]) / 2, (c[2] + c[3]) / 2 + 0.02, 0);
    g.add(glass);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(gw * 0.99, 0.07, spec.w * 0.9), bodyMat);
    roofCap.position.set((c[0] + c[1]) / 2, c[3] - 0.005, 0);
    g.add(roofCap);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, gh * 0.95, spec.w * 0.89), bodyMat);
    pillar.position.set((c[0] + c[1]) / 2 + gw * 0.06, (c[2] + c[3]) / 2, 0);
    g.add(pillar);
    [-(spec.w / 2 + 0.07), (spec.w / 2 + 0.07)].forEach(function (mz) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.15), bodyMat);
      mir.position.set(c[1] - 0.18, c[2] + 0.06, mz);
      g.add(mir);
    });

    const wg = new THREE.CylinderGeometry(spec.wheelR, spec.wheelR, 0.25, 20);
    wg.rotateX(Math.PI / 2);
    const hg = new THREE.CylinderGeometry(spec.wheelR * 0.52, spec.wheelR * 0.52, 0.27, 14);
    hg.rotateX(Math.PI / 2);
    [-spec.axle, spec.axle].forEach(function (ax) {
      [-(spec.w / 2 - 0.1), (spec.w / 2 - 0.1)].forEach(function (az) {
        const w = new THREE.Mesh(wg, MAT.tire); w.position.set(ax, spec.wheelR, az); w.castShadow = true; g.add(w);
        const hub = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0xa8b1bb, metalness: 0.8, roughness: 0.35 }));
        hub.position.set(ax, spec.wheelR, az); g.add(hub);
      });
    });

    const hlM = new THREE.MeshStandardMaterial({ color: 0xfff8e0, emissive: 0xfff2c0, emissiveIntensity: 0.9, roughness: 0.3 });
    const tlM = new THREE.MeshStandardMaterial({ color: 0xd11a1a, emissive: 0x8f0d0d, emissiveIntensity: 0.7, roughness: 0.35 });
    [-(spec.w / 2 - 0.3), (spec.w / 2 - 0.3)].forEach(function (z) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.34), hlM);
      f.position.set(bb.max.x - 0.02, spec.headY, z); g.add(f);
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.3), tlM);
      r.position.set(bb.min.x + 0.02, spec.tailY, z); g.add(r);
    });
    return g;
  }

  /* GLB 클론은 원본과 지오메트리·재질을 공유하므로 dispose하면 원본까지 망가진다.
     절차 모델만 dispose하고 GLB 클론은 그룹에서 떼기만 한다. */
  function removeCar(b) {
    if (!b.car) return;
    const isGlb = !!(b.car.userData && b.car.userData.glb);
    b.group.remove(b.car);
    if (!isGlb) disposeTree(b.car);
    b.car = null; b.carType = null;
  }
  function setCar(b, i, v) {
    if (!v) { removeCar(b); return; }
    if (b.car && b.carType === v.type && b.car.userData.plate === v.plate) return;
    if (b.car) removeCar(b);
    const car = buildCar(v.type, carColor(v.plate));
    car.userData.plate = v.plate;
    /* GLB는 fitObject에서 이미 긴 축을 X로 맞추고 baseRotY에 보정각을 저장한다.
       setCar가 rotation.y를 통째로 덮으면 그 보정이 날아가 차가 옆으로 선다.
       절차 모델은 baseRotY가 없어 기존 동작과 동일하다. */
    car.rotation.y = (car.userData.baseRotY || 0) + (SLOTS[i].face > 0 ? -Math.PI / 2 : Math.PI / 2);
    car.position.y = b.rideHeight;
    b.group.add(car);
    b.car = car; b.carType = v.type;
  }
  function disposeTree(root) {
    root.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); }); else o.material.dispose(); }
    });
  }

  /* ---------------- 라벨 그리기 ---------------- */
  function paintLabel(b, i, v, statusKey) {
    const cv = b.labelCanvas, ctx = cv.getContext('2d');
    const W = cv.width, Hh = cv.height;
    ctx.clearRect(0, 0, W, Hh);
    const color = statusKey ? ('#' + ('000000' + TW[statusKey].toString(16)).slice(-6)) : '#4b5b70';
    const r = 26;
    ctx.beginPath();
    ctx.moveTo(10 + r, 10); ctx.lineTo(W - 10 - r, 10); ctx.quadraticCurveTo(W - 10, 10, W - 10, 10 + r);
    ctx.lineTo(W - 10, Hh - 10 - r); ctx.quadraticCurveTo(W - 10, Hh - 10, W - 10 - r, Hh - 10);
    ctx.lineTo(10 + r, Hh - 10); ctx.quadraticCurveTo(10, Hh - 10, 10, Hh - 10 - r);
    ctx.lineTo(10, 10 + r); ctx.quadraticCurveTo(10, 10, 10 + r, 10); ctx.closePath();
    ctx.fillStyle = 'rgba(6,12,22,0.80)'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = color; ctx.stroke();

    if (v) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(56, 62, 15, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#f1f6fd'; ctx.font = '700 52px system-ui, "Noto Sans KR", sans-serif'; ctx.textBaseline = 'middle';
      ctx.fillText(v.plate, 88, 64);
      ctx.fillStyle = color; ctx.font = '700 38px system-ui, "Noto Sans KR", sans-serif';
      ctx.fillText(SLOTS[i].id + ' · ' + STAGES[v.stage], 28, 146);
      ctx.fillStyle = '#93a7c0'; ctx.font = '600 32px system-ui, "Noto Sans KR", sans-serif';
      ctx.fillText(TYPE_LABEL[v.type], W - 128, 146);
    } else {
      ctx.fillStyle = '#6b7f99'; ctx.font = '700 46px system-ui, "Noto Sans KR", sans-serif'; ctx.textBaseline = 'middle';
      ctx.fillText(SLOTS[i].id, 28, 66);
      ctx.fillStyle = '#4d6076'; ctx.font = '600 34px system-ui, "Noto Sans KR", sans-serif';
      ctx.fillText('비어 있음', 28, 146);
    }
    b.labelTex.needsUpdate = true;
  }

  /* ---------------- sync ---------------- */
  function sync(s) {
    const priv = s.mode === 'customer';
    s.slots.forEach(function (rec, i) {
      const b = bays[i];
      const v = rec.vehicle;
      const key = v ? (v.delayed ? 'delayed' : v.stage >= 5 ? 'ready' : v.stage <= 1 ? 'waiting' : 'working') : null;
      const col = key ? TW[key] : TW.empty;
      const hideForPrivacy = priv && (!v || s.customer !== i);

      b.ring.material.color.setHex(col);
      b.ring.material.opacity = v ? (hideForPrivacy ? 0.1 : 0.6) : 0.1;
      b.selRing.material.opacity = (s.selected === i) ? 0.85 : 0;

      setCar(b, i, v);
      if (b.car) {
        b.car.visible = !hideForPrivacy;
        b.car.position.y = b.rideHeight + (b.lift ? b.liftY : 0) + 0.3 * Math.min(1, (b.lift ? b.liftY : 0) / 0.5);
      }
      if (hideForPrivacy && v) paintLocked(b, i);
      else paintLabel(b, i, v, key);

      const working = v && v.stage >= 2 && v.stage <= 4;
      b.liftTarget = (SLOTS[i].lift === '2post') ? (working ? 1.35 : 0)
                   : (SLOTS[i].lift === 'platform') ? (working ? 0.85 : 0) : 0;
    });
  }
  function paintLocked(b, i) {
    const cv = b.labelCanvas, ctx = cv.getContext('2d'), W = cv.width, Hh = cv.height;
    ctx.clearRect(0, 0, W, Hh);
    ctx.fillStyle = 'rgba(6,12,22,0.72)'; ctx.fillRect(8, 8, W - 16, Hh - 16);
    ctx.strokeStyle = '#3d4d63'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, W - 16, Hh - 16);
    ctx.fillStyle = '#5b6f88'; ctx.font = '700 44px system-ui, "Noto Sans KR", sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText(SLOTS[i].id, 30, 62);
    ctx.fillStyle = '#43536a'; ctx.font = '600 34px system-ui, "Noto Sans KR", sans-serif';
    ctx.fillText('다른 고객 차량 · 비공개', 30, 140);
    b.labelTex.needsUpdate = true;
  }

  /* ---------------- 카메라 프리셋 ---------------- */
  const FOCUS = [
    { pos: [-5.6, 3.3, 3.8], tgt: [-7.2, 1.2, -4.6] },
    { pos: [-1.8, 3.1, 4.2], tgt: [-1.8, 1.2, -4.6] },
    { pos: [7.1, 3.4, 4.8], tgt: [3.6, 0.9, -3.2] },
    { pos: [12.0, 3.2, 3.6], tgt: [9.2, 1.2, -4.6] },
    { pos: [-2.9, 2.8, 19.6], tgt: [-6.2, 1.0, 13.4] },
    { pos: [2.9, 2.8, 19.6], tgt: [-0.4, 1.0, 13.4] }
  ];
  const CAMS = {
    overview: { pos: [15.5, 18.0, 29.0], tgt: [0, 0.4, 1.8] },
    top: { pos: [0.5, 36.0, 21.0], tgt: [0, 0, 2.2] },
    ext: { pos: [20.5, 4.9, 28.5], tgt: [-1.2, 1.7, 0.5] },
    mini: { pos: [11.5, 7.6, 18.5], tgt: [0, 1.1, 3.2] }
  };
  let tween = null;
  function flyTo(pos, tgt, dur) {
    tween = { start: performance.now(), dur: dur || 950, p0: camera.position.clone(), p1: new THREE.Vector3(pos[0], pos[1], pos[2]), t0: controls.target.clone(), t1: new THREE.Vector3(tgt[0], tgt[1], tgt[2]) };
    controls.enabled = false;
  }
  function setView(name) {
    if (name && name.indexOf('bay') === 0) { const i = Number(name.slice(3)); focus(i); return; }
    const c = CAMS[name]; if (!c) return;
    flyTo(c.pos, c.tgt);
  }
  function focus(i) {
    const c = FOCUS[i]; if (!c) return;
    flyTo(c.pos, c.tgt);
  }

  /* ---------------- 인터랙션 ---------------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downX = 0, downY = 0, downT = 0;
  function pickAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(pickables, false);
    return hits.length ? hits[0].object.userData.slot : -1;
  }
  renderer.domElement.addEventListener('pointerdown', function (e) { downX = e.clientX; downY = e.clientY; downT = performance.now(); });
  renderer.domElement.addEventListener('pointerup', function (e) {
    const moved = Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY);
    if (moved > 7 || performance.now() - downT > 650) return;
    const i = pickAt(e.clientX, e.clientY);
    if (i >= 0 && window.App && window.App.onTwinPick) window.App.onTwinPick(i);
  });
  renderer.domElement.addEventListener('pointermove', function (e) {
    if (e.buttons) return;
    renderer.domElement.style.cursor = pickAt(e.clientX, e.clientY) >= 0 ? 'pointer' : 'grab';
  });

  /* ---------------- 리사이즈 ---------------- */
  function resize() {
    const w = host.clientWidth || 800, h = host.clientHeight || 500;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(host);
  window.addEventListener('resize', resize);

  /* ---------------- 렌더 루프 ---------------- */
  const clock = new THREE.Clock();
  let time = 0;
  function tick() {
    requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.12);
    time += dt;

    bays.forEach(function (b) {
      if (!b.lift) return;
      b.liftY += (b.liftTarget - b.liftY) * Math.min(1, dt * 3.0);
      if (Math.abs(b.liftTarget - b.liftY) < 0.002) b.liftY = b.liftTarget;
      b.lift.position.y = b.liftY;
      if (b.car) {
        b.car.position.y = b.rideHeight + b.liftY + 0.3 * Math.min(1, b.liftY / 0.5);
        if (b.liftTarget > 0.1) b.car.position.y += Math.sin(time * 1.6) * 0.006;
      }
    });

    bays.forEach(function (b) {
      if (b.ring.material.opacity > 0.3) {
        const delayed = b.ring.material.color.getHex() === TW.delayed;
        b.ring.material.opacity = delayed ? 0.42 + 0.34 * Math.abs(Math.sin(time * 3.2)) : 0.6;
      }
      if (b.selRing.material.opacity > 0.05) {
        b.selRing.rotation.z = time * 0.5;
        b.selRing.material.opacity = 0.6 + 0.3 * Math.abs(Math.sin(time * 2.2));
      }
    });

    if (tween) {
      let e = Math.min(1, (performance.now() - tween.start) / tween.dur);
      e = e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      camera.position.y += Math.sin(Math.PI * e) * 1.6;
      controls.target.lerpVectors(tween.t0, tween.t1, e);
      camera.lookAt(controls.target);
      if (e >= 1) { tween = null; controls.enabled = true; }
    }

    const highCam = camera.position.y > 21;
    bays.forEach(function (b) { b.label.visible = !highCam; b.selRing.visible = !highCam; });
    const fade = Math.max(0, Math.min(1, (10.4 - camera.position.y) / 2.2));
    ceilMats.forEach(function (m) {
      m.opacity = fade;
      m.transparent = fade < 0.995;
      m.depthWrite = fade > 0.6;
    });
    roofGroup.visible = fade > 0.02;
    const fOp = camera.position.y > 10.4 ? 0.09 : 1;
    facadeMats.forEach(function (m) { m.opacity = fOp; m.transparent = fOp < 0.995; m.depthWrite = fOp > 0.6; });
    if (exitMat) exitMat.opacity = fOp < 0.5 ? 0 : 1;

    controls.update();
    renderer.render(scene, camera);
  }
  tick();

  /* ---------------- GLB 자산 레지스트리 ---------------- */
  const GLB = {
    shop: { obj: null, url: '', source: '', name: '', loaded: false, rot: 0, scale: 1 },
    sedan: { obj: null, url: '', source: '', name: '', loaded: false, rot: 0, scale: 1 },
    suv: { obj: null, url: '', source: '', name: '', loaded: false, rot: 0, scale: 1 },
    large: { obj: null, url: '', source: '', name: '', loaded: false, rot: 0, scale: 1 }
  };
  let loaderRef = null, loaderPromise = null;
  async function getLoader() {
    if (loaderRef) return loaderRef;
    if (!loaderPromise) {
      loaderPromise = import('three/addons/loaders/GLTFLoader.js').then(function (mod) {
        loaderRef = new mod.GLTFLoader();
        return loaderRef;
      });
    }
    return loaderPromise;
  }
  const TARGET_LEN = { sedan: 4.55, suv: 4.75, large: 5.45, shop: 26 };
  const TARGET_W = { sedan: 1.85, suv: 2.0, large: 2.15 };

  function fitObject(root, kind) {
    root.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(root);
    let size = bb.getSize(new THREE.Vector3());
    /* 자동차는 긴 축을 X로 맞춘다 */
    if (kind !== 'shop' && size.z > size.x * 1.15) {
      root.rotation.y += Math.PI / 2;
      root.updateMatrixWorld(true);
      bb = new THREE.Box3().setFromObject(root);
      size = bb.getSize(new THREE.Vector3());
    }
    const longest = Math.max(size.x, size.z);
    const s = (TARGET_LEN[kind] || 5) / (longest || 1) * (GLB[kind].scale || 1);
    root.scale.setScalar(s);
    root.updateMatrixWorld(true);
    bb = new THREE.Box3().setFromObject(root);
    const center = bb.getCenter(new THREE.Vector3());
    if (kind === 'shop') {
      root.position.x += -center.x;
      root.position.z += 2 - center.z;
      root.position.y += -bb.min.y;
    } else {
      root.position.x += -center.x;
      root.position.z += -center.z;
      root.position.y += -bb.min.y;
    }
    root.rotation.y += (GLB[kind].rot || 0) * Math.PI / 180;
    root.userData.baseRotY = root.rotation.y;
    /* 회전은 루트 원점 기준이라 중심이 (0,?,2)인 정비소 셸은 회전 후 위치가 틀어진다.
       회전 뒤 다시 측정해 중심을 원위치로 돌린다. (차량은 중심이 원점이라 영향 없음) */
    root.updateMatrixWorld(true);
    const bb2 = new THREE.Box3().setFromObject(root);
    const c2 = bb2.getCenter(new THREE.Vector3());
    root.position.x += -c2.x;
    root.position.z += (kind === 'shop' ? 2 : 0) - c2.z;
    root.position.y += -bb2.min.y;
    root.updateMatrixWorld(true);
    return { size: new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()) };
  }

  async function loadGLB(kind, url, opts) {
    if (!(kind in GLB)) throw new Error('알 수 없는 자산: ' + kind);
    const o = opts || {};
    const loader = await getLoader();
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!root) throw new Error('GLB에 scene이 없습니다');
    root.traverse(function (n) {
      if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; if (n.frustumCulled === undefined) n.frustumCulled = true; }
    });
    GLB[kind].rot = Number((window.App && window.App.glbRotation && window.App.glbRotation(kind)) || 0) || 0;
    const fit = fitObject(root, kind);
    GLB[kind].obj = root; GLB[kind].url = url; GLB[kind].source = o.source || 'url';
    GLB[kind].name = o.name || ''; GLB[kind].loaded = true;
    if (kind === 'shop') {
      if (GLB.shop.prev) { scene.remove(GLB.shop.prev); disposeTree(GLB.shop.prev); }
      GLB.shop.prev = root;
      scene.add(root);
      shopRoot.visible = false;
    } else {
      /* 다음 sync에서 새 모델로 교체되도록 캐시 비움 */
      bays.forEach(function (b) { if (b.car && b.carType === kind) removeCar(b); });
      sync(lastSync || { slots: [] });
    }
    return { info: Math.round(fit.size.x * 10) / 10 + '×' + Math.round(fit.size.y * 10) / 10 + '×' + Math.round(fit.size.z * 10) / 10 + 'm' };
  }

  function cloneGLB(kind) {
    const a = GLB[kind];
    if (!a || !a.loaded || !a.obj) return null;
    const c = a.obj.clone(true);
    c.traverse(function (n) { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    return c;
  }

  function buildCar(type, color) {
    const g = cloneGLB(type);
    if (g) {
      g.userData.glb = true;
      g.traverse(function (n) {
        if (n.isMesh && n.material) {
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          mats.forEach(function (m) { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; });
        }
      });
      return g;
    }
    return buildCarProcedural(type, color);
  }

  function clearGLB(kind) {
    const kinds = kind === 'all' ? ['shop', 'sedan', 'suv', 'large'] : [kind];
    kinds.forEach(function (k) {
      const a = GLB[k]; if (!a) return;
      if (k === 'shop' && a.prev) { scene.remove(a.prev); disposeTree(a.prev); a.prev = null; shopRoot.visible = true; }
      a.obj = null; a.loaded = false; a.url = ''; a.name = ''; a.source = '';
      bays.forEach(function (b) { if (b.car && b.carType === k) removeCar(b); });
    });
    if (lastSync) sync(lastSync);
  }

  function setRotation(kind, deg) {
    if (!GLB[kind]) return;
    const a = GLB[kind];
    /* baseRotY에는 이전 사용자 회전각이 이미 포함돼 있다. 새 각을 더하기 전에 빼야 이중 계산이 안 된다. */
    const oldRot = a.rot || 0;
    a.rot = Number(deg) || 0;
    if (!a.loaded || !a.obj) return;
    const base = (a.obj.userData.baseRotY || 0) - oldRot * Math.PI / 180;
    a.obj.rotation.y = base + a.rot * Math.PI / 180;
    a.obj.userData.baseRotY = a.obj.rotation.y;
    a.obj.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(a.obj);
    const c = bb.getCenter(new THREE.Vector3());
    a.obj.position.x -= c.x;
    a.obj.position.z -= c.z;
    a.obj.position.y -= bb.min.y;
    if (kind === 'shop') a.obj.position.z += 2;
    /* 이미 배치된 차량은 클론이라 원본 회전 변경이 안 먹힌다. 떼어내고 다시 sync하면 새 회전으로 다시 생긴다. */
    if (kind !== 'shop') {
      bays.forEach(function (b) { if (b.car && b.carType === kind) removeCar(b); });
      if (lastSync) sync(lastSync);
    }
  }

  function assetStatus() {
    const out = {};
    Object.keys(GLB).forEach(function (k) {
      out[k] = { loaded: GLB[k].loaded, url: GLB[k].url, source: GLB[k].source, name: GLB[k].name, rot: GLB[k].rot };
    });
    return out;
  }

  let lastSync = null;
  function syncPublic(s) { lastSync = s; sync(s); }
  return { sync: syncPublic, focus: focus, setView: setView, camera: camera, scene: scene,
    resize: resize, loadGLB: loadGLB, clearGLB: clearGLB, assetStatus: assetStatus, setRotation: setRotation,
    setShopVisible: function (v) { shopRoot.visible = !!v; } };
}
