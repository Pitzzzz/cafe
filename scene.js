/*
 * Cinematic 3D scene (Three.js r128). Self-contained: exposes Popolo.Film.
 * The scene never touches the DOM scroll. animations.js tweens Film.state
 * with ScrollTrigger and the render loop damps and turns that state into a camera.
 *
 * Camera is polar around a focus point: position = focus + (sin a * r, h, cos a * r).
 * Layout on the x axis: bean field at x=0, espresso cup at x=14, second bean field at x=28.
 */
(function () {
  const S = (window.Popolo = window.Popolo || {});
  const T = window.THREE;
  const CUP_X = 14;
  const state = { fx: 0, fy: 0, fz: 0, a: 0, r: 13, h: 1.6, pour: 0, steam: 0 };

  function supported() {
    if (!T) return false;
    if (window.innerWidth < 900) return false; // simplified mobile experience: photo fallback
    if (document.documentElement.classList.contains('reduce')) return false;
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }

  /* Procedural textures for organic coffee bean pores & stoneware porcelain glaze */
  function makeCanvas(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    return new T.CanvasTexture(c);
  }

  function makeBeanTextures() {
    const bump = makeCanvas(256, (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2400; i++) {
        const x = Math.random() * s, y = Math.random() * s, r = 0.6 + Math.random() * 2.2;
        const v = 96 + Math.floor(Math.random() * 64);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(105,105,105,0.28)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 90; i++) {
        const y = Math.random() * s;
        ctx.beginPath(); ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.33, y + (Math.random() - 0.5) * 14, s * 0.66, y + (Math.random() - 0.5) * 14, s, y);
        ctx.stroke();
      }
    });
    const rough = makeCanvas(256, (ctx, s) => {
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        const v = 70 + Math.floor(Math.random() * 95);
        ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
        ctx.beginPath(); ctx.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 3.5, 0, Math.PI * 2); ctx.fill();
      }
    });
    [bump, rough].forEach((tx) => { tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(2, 2); });
    return { bump, rough };
  }

  function makePorcelainTextures() {
    const albedo = makeCanvas(512, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#fcfbf7');
      grad.addColorStop(0.82, '#f7f5ef');
      grad.addColorStop(1, '#ebe6da');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = Math.random() > 0.4 ? 'rgba(130,98,68,0.06)' : 'rgba(255,252,244,0.18)';
        ctx.beginPath(); ctx.arc(Math.random() * s, Math.random() * s, 0.5 + Math.random() * 1.4, 0, Math.PI * 2); ctx.fill();
      }
    });
    albedo.encoding = T.sRGBEncoding;
    const rough = makeCanvas(256, (ctx, s) => {
      ctx.fillStyle = '#2c2c2c';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(65,65,65,0.25)';
      for (let y = 0; y < s; y += 4) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
      }
    });
    albedo.wrapS = rough.wrapS = T.RepeatWrapping;
    return { albedo, rough };
  }

  function init(stage, canvas) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputEncoding = T.sRGBEncoding;

    const scene = new T.Scene();
    const BG = 0x152019;
    scene.background = new T.Color(BG);
    scene.fog = new T.FogExp2(BG, 0.036);
    const camera = new T.PerspectiveCamera(31, 1, 0.1, 120);

    /* --- Studio environment reflections baked with PMREM --- */
    const envScene = new T.Scene();
    envScene.add(new T.Mesh(new T.SphereGeometry(40, 32, 16), new T.MeshBasicMaterial({ color: 0x24362b, side: T.BackSide })));
    [
      [-11, 12, 9, 0xffd29c, 26, 9],
      [13, 7, -9, 0xe2f0e6, 10, 12],
      [0, 17, 2, 0xfff8ee, 14, 11],
      [-6, 2, -12, 0xd88b5a, 7, 8],
    ].forEach(([x, y, z, c, i, s]) => {
      const m = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i / 4), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
    });
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(envScene, 0.025).texture;
    pmrem.dispose();

    /* --- Lights: warm key + soft forest hemisphere + amber rim --- */
    const key = new T.DirectionalLight(0xffd6a2, 2.35);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.02;
    scene.add(key, key.target);
    scene.add(new T.HemisphereLight(0xd7e8db, 0x182b20, 0.56));
    const rim = new T.PointLight(0x98cfa9, 1.5, 32);
    const warmRim = new T.PointLight(0xe69f66, 1.15, 22);
    scene.add(rim, warmRim);

    /* --- Ground --- */
    const ground = new T.Mesh(
      new T.PlaneGeometry(160, 60),
      new T.MeshStandardMaterial({ color: 0x17241c, roughness: 0.88, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2; ground.position.set(14, -1.7, -4); ground.receiveShadow = true;
    scene.add(ground);

    /* --- Coffee beans: sculpted flat-bellied ovoid with S-curve cleft & vertex AO --- */
    const bg = new T.SphereGeometry(0.5, 36, 26);
    bg.scale(1.0, 0.56, 0.72);
    const pos = bg.attributes.position;
    const vColors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ax = Math.min(1, Math.abs(x) / 0.48);
      // Flatten the bottom belly slightly like a real roasted coffee bean
      if (y < 0) {
        y *= 0.62;
      } else {
        // S-shaped central fissure + subtle raised crease lips
        const curveZ = 0.042 * Math.sin(x * 4.4);
        const dz = z - curveZ;
        const endFade = Math.max(0, 1 - Math.pow(ax, 2.2));
        const topMask = Math.min(1, y / 0.12);
        const cleft = Math.exp(-(dz * dz) / 0.0038) * topMask * endFade;
        const lip = Math.exp(-Math.pow(Math.abs(dz) - 0.075, 2) / 0.003) * topMask * endFade;
        y = y - 0.135 * cleft + 0.018 * lip;
        // Organic micro-undulation
        y += Math.sin(x * 11 + z * 9) * 0.004 * (1 - cleft);
      }
      pos.setXYZ(i, x, y, z);

      // Subtle vertex shading: deeper warm brown inside the cleft, bright roast dome
      const curveZ = 0.042 * Math.sin(x * 4.4);
      const dz = z - curveZ;
      const inCrease = y > 0 ? Math.exp(-(dz * dz) / 0.005) * Math.max(0, 1 - ax * ax) : 0;
      const shade = 1.0 - inCrease * 0.52;
      vColors[i * 3] = shade;
      vColors[i * 3 + 1] = shade * (1.0 - inCrease * 0.08);
      vColors[i * 3 + 2] = shade * (1.0 - inCrease * 0.14);
    }
    bg.setAttribute('color', new T.BufferAttribute(vColors, 3));
    bg.computeVertexNormals();

    const beanTex = makeBeanTextures();
    const N = 320;
    const beans = new T.InstancedMesh(bg, new T.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      roughnessMap: beanTex.rough,
      bumpMap: beanTex.bump,
      bumpScale: 0.014,
      metalness: 0.02,
      clearcoat: 0.3,
      clearcoatRoughness: 0.44,
    }), N);
    beans.castShadow = beans.receiveShadow = true;

    const tints = [0x3d2313, 0x2e1a0e, 0x4c2d19, 0x372010, 0x5c3923];
    const col = new T.Color(), data = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < N; i++) {
      let x, y, z, tries = 0;
      do {
        if (i < 115) { x = rnd(-3.4, 3.4); y = rnd(-1.1, 2.7); z = rnd(-3.5, 3.3); }
        else if (i < 180) { x = 28 + rnd(-3.4, 3.4); y = rnd(-1.1, 2.7); z = rnd(-3.5, 3.3); }
        else { x = rnd(-8, 36); y = rnd(-1.05, 4.8); z = rnd(-13, 3.8); }
        tries++;
      } while (Math.hypot(x - CUP_X, y - 0.75, z) < 4.6 && tries < 24);
      const hero = i < 180;
      data.push({
        x, y, z,
        s: hero ? rnd(0.34, 0.74) : rnd(0.24, 0.48),
        rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28),
        vy: rnd(-0.26, 0.26), ph: rnd(0, 6.28), amp: rnd(0.09, 0.42), sp: rnd(0.28, 0.78),
      });
      beans.setColorAt(i, col.setHex(tints[i % tints.length]).offsetHSL(0, rnd(-0.04, 0.05), rnd(-0.04, 0.04)));
    }
    if (beans.instanceColor) beans.instanceColor.needsUpdate = true;
    scene.add(beans);
    const dummy = new T.Object3D();

    /* --- Hand-thrown porcelain cup + sculpted saucer + seamless ear handle --- */
    const V = (r, y) => new T.Vector2(r, y);
    const outer = new T.SplineCurve([V(0.56, 0.04), V(0.68, 0.25), V(0.95, 0.78), V(1.13, 1.48)]).getPoints(26);
    const inner = new T.SplineCurve([V(1.08, 1.50), V(0.95, 0.90), V(0.70, 0.40), V(0.50, 0.22)]).getPoints(20);
    // Subtle wheel-thrown micro-ribbing along the outer wall
    outer.forEach((pt, idx) => {
      if (idx > 2 && idx < outer.length - 1) pt.x += Math.sin(idx * 1.9) * 0.004;
    });
    const profile = [V(0, 0.01), V(0.48, 0.01), V(0.54, 0.0), V(0.56, 0.03), ...outer, V(1.18, 1.56), V(1.12, 1.58), ...inner, V(0, 0.21)];

    const porcTex = makePorcelainTextures();
    const ceramic = new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: porcTex.albedo,
      roughness: 0.22,
      roughnessMap: porcTex.rough,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      side: T.DoubleSide,
    });

    const cup = new T.Group();
    const body = new T.Mesh(new T.LatheGeometry(profile, 84), ceramic);
    const saucerProfile = [
      V(0, -0.075), V(1.05, -0.075), V(1.18, -0.065), V(1.92, -0.015),
      V(2.18, 0.11), V(2.13, 0.145), V(1.88, 0.045), V(0.95, 0.01),
      V(0.66, 0.015), V(0.60, -0.01), V(0, -0.01),
    ];
    const saucer = new T.Mesh(new T.LatheGeometry(saucerProfile, 84), ceramic);

    // Organic espresso ear handle joined cleanly inside upper & lower cup walls
    const handleCurve = new T.CatmullRomCurve3([
      new T.Vector3(1.00, 1.27, 0),
      new T.Vector3(1.25, 1.30, 0),
      new T.Vector3(1.56, 1.08, 0),
      new T.Vector3(1.53, 0.70, 0),
      new T.Vector3(1.18, 0.43, 0),
      new T.Vector3(0.69, 0.40, 0),
    ]);
    const handle = new T.Mesh(new T.TubeGeometry(handleCurve, 48, 0.072, 20, false), ceramic);
    [body, saucer, handle].forEach((m) => { m.castShadow = m.receiveShadow = true; cup.add(m); });

    /* --- Coffee liquid, procedural tiger-striped crema shader, pour stream & ripples --- */
    const coffeeMat = new T.MeshPhysicalMaterial({
      color: 0x261108, roughness: 0.06, metalness: 0.02, clearcoat: 1, clearcoatRoughness: 0.04,
    });
    const liquid = new T.Mesh(new T.CylinderGeometry(1, 1, 0.025, 64), coffeeMat);

    const cremaUniforms = {
      uTime: { value: 0 },
      uFill: { value: 0 },
      uPouring: { value: 0 },
    };
    const cremaMat = new T.ShaderMaterial({
      uniforms: cremaUniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFill;
        uniform float uPouring;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float ang = atan(p.y, p.x);
          float swirl = ang + r * 3.2 - uTime * (0.28 + uPouring * 0.85);
          vec2 sp = vec2(cos(swirl), sin(swirl)) * r * 2.6;

          float n1 = fbm(sp + vec2(uTime * 0.08));
          float n2 = fbm(p * 11.0 - vec2(uTime * 0.12));
          float tiger = smoothstep(0.28, 0.72, n1 + sin(r * 10.0 - uTime * 1.4) * 0.08 * uPouring);

          vec3 darkEspresso = vec3(0.14, 0.06, 0.03);
          vec3 hazelnut = vec3(0.58, 0.34, 0.14);
          vec3 goldenCrema = vec3(0.84, 0.57, 0.28);

          vec3 col = mix(darkEspresso, hazelnut, smoothstep(0.18, 0.65, tiger));
          col = mix(col, goldenCrema, smoothstep(0.52, 0.92, tiger * 0.8 + n2 * 0.35));

          // Micro-bubble speckle & lighter rim meniscus
          float foam = smoothstep(0.62, 0.9, n2) * 0.16;
          float rim = smoothstep(0.82, 0.98, r) * 0.25;
          col += vec3(0.22, 0.14, 0.06) * (foam + rim);

          // Animated soft pour ripples across the crema
          float rippleWave = sin(r * 26.0 - uTime * 7.5) * 0.5 + 0.5;
          float rippleMask = smoothstep(0.85, 0.05, r) * uPouring;
          col = mix(col, vec3(0.95, 0.80, 0.58), rippleWave * rippleMask * 0.28);

          float alpha = smoothstep(1.0, 0.94, r) * (0.45 + 0.55 * uFill);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const crema = new T.Mesh(new T.PlaneGeometry(2, 2, 1, 1), cremaMat);
    crema.rotation.x = -Math.PI / 2;

    // Glossy espresso stream with slight organic taper
    const streamGeo = new T.CylinderGeometry(0.054, 0.026, 1, 20, 12, false);
    const streamMat = new T.MeshPhysicalMaterial({
      color: 0x3b1b0a,
      emissive: 0x45200b,
      emissiveIntensity: 0.32,
      roughness: 0.05,
      metalness: 0.02,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    });
    const stream = new T.Mesh(streamGeo, streamMat);
    const streamGlow = new T.Mesh(
      new T.CylinderGeometry(0.015, 0.008, 1, 10),
      new T.MeshBasicMaterial({ color: 0xe3b178, transparent: true, opacity: 0.55 })
    );

    // Subtle soft ripple rings around impact point
    const rippleTex = makeCanvas(128, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.25, s / 2, s / 2, s * 0.5);
      g.addColorStop(0, 'rgba(245,214,172,0)');
      g.addColorStop(0.55, 'rgba(245,214,172,0.55)');
      g.addColorStop(0.82, 'rgba(245,214,172,0.2)');
      g.addColorStop(1, 'rgba(245,214,172,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    });
    const ripples = [0, 1, 2].map(() => {
      const m = new T.Mesh(
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({ map: rippleTex, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })
      );
      m.rotation.x = -Math.PI / 2;
      return m;
    });

    cup.add(liquid, crema, stream, streamGlow, ...ripples);
    cup.position.set(CUP_X, 0.2, 0);
    scene.add(cup);

    const DN = 26;
    const drops = new T.InstancedMesh(new T.SphereGeometry(0.028, 10, 8), streamMat, DN);
    const dropData = Array.from({ length: DN }, () => ({ x: rnd(-0.08, 0.08), y: rnd(1.5, 4.5), z: rnd(-0.08, 0.08), v: rnd(1.4, 2.5) }));
    cup.add(drops);

    const shCanvas = document.createElement('canvas'); shCanvas.width = shCanvas.height = 128;
    const shx = shCanvas.getContext('2d');
    const shg = shx.createRadialGradient(64, 64, 6, 64, 64, 64);
    shg.addColorStop(0, 'rgba(0,0,0,0.58)'); shg.addColorStop(0.65, 'rgba(0,0,0,0.18)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    shx.fillStyle = shg; shx.fillRect(0, 0, 128, 128);
    const cupShadow = new T.Mesh(new T.CircleGeometry(2.2, 48), new T.MeshBasicMaterial({ map: new T.CanvasTexture(shCanvas), transparent: true, depthWrite: false }));
    cupShadow.rotation.x = -Math.PI / 2;
    cupShadow.position.set(CUP_X, -1.68, 0);
    scene.add(cupShadow);

    /* --- Wispy procedural steam shader --- */
    const SN = 96, sp = new Float32Array(SN * 3), life = new Float32Array(SN), origin = new Float32Array(SN * 2), sizes = new Float32Array(SN), seeds = new Float32Array(SN);
    const resetSteam = (i) => { origin[i * 2] = rnd(-0.3, 0.3); origin[i * 2 + 1] = rnd(-0.3, 0.3); life[i] = Math.random(); };
    for (let i = 0; i < SN; i++) { sizes[i] = rnd(44, 96); seeds[i] = rnd(0, 6.28); resetSteam(i); }
    const sg = new T.BufferGeometry();
    sg.setAttribute('position', new T.BufferAttribute(sp, 3));
    sg.setAttribute('aLife', new T.BufferAttribute(life, 1));
    sg.setAttribute('aSize', new T.BufferAttribute(sizes, 1));
    sg.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
    const steamMat = new T.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true,
      vertexShader: `
        attribute float aLife;
        attribute float aSize;
        attribute float aSeed;
        varying float vLife;
        varying float vSeed;
        void main() {
          vLife = aLife;
          vSeed = aSeed;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float grow = 0.75 + aLife * 0.85;
          gl_PointSize = clamp(aSize * grow * (6.0 / -mv.z), 1.0, 190.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uTime;
        varying float vLife;
        varying float vSeed;
        void main() {
          if (uOpacity < 0.01) discard;
          vec2 p = gl_PointCoord - vec2(0.5);
          float ang = vSeed + vLife * 1.4;
          mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
          vec2 q = rot * p;
          float wisp = 0.72 + 0.28 * sin(q.x * 8.5 + uTime * 0.9 + vSeed) * cos(q.y * 7.5 - vLife * 3.0);
          float d = length(p * vec2(1.0, 0.88));
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.04, d) * wisp * sin(vLife * 3.14159) * uOpacity;
          gl_FragColor = vec4(vec3(0.98, 0.95, 0.90) * a, a);
        }
      `,
    });
    cup.add(new T.Points(sg, steamMat));

    /* --- Floating golden aroma / dust motes in studio backlight --- */
    const MN = 65, mp = new Float32Array(MN * 3), mPhase = new Float32Array(MN), mOrigin = new Float32Array(MN * 3);
    for (let i = 0; i < MN; i++) {
      mOrigin[i * 3] = rnd(-6, 33);
      mOrigin[i * 3 + 1] = rnd(-1.1, 3.8);
      mOrigin[i * 3 + 2] = rnd(-5, 4.5);
      mPhase[i] = rnd(0, 6.28);
    }
    const mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.BufferAttribute(mp, 3));
    mg.setAttribute('aPhase', new T.BufferAttribute(mPhase, 1));
    const moteMat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: `
        attribute float aPhase;
        varying float vAlpha;
        uniform float uTime;
        void main() {
          vAlpha = 0.25 + 0.35 * (0.5 + 0.5 * sin(uTime * 1.2 + aPhase));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(18.0 / -mv.z, 1.5, 5.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.0, d) * vAlpha;
          gl_FragColor = vec4(vec3(1.0, 0.87, 0.66) * a, a);
        }
      `,
    });
    scene.add(new T.Points(mg, moteMat));

    /* --- Smooth damped polar camera & pointer parallax --- */
    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    const cur = { ...state };
    window.addEventListener('pointermove', (e) => {
      mouse.x = e.clientX / innerWidth - 0.5;
      mouse.y = e.clientY / innerHeight - 0.5;
    }, { passive: true });

    function resize() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    /* --- Render loop (paused while off-screen) --- */
    let visible = true, last = performance.now() / 1000, t = 0, prevA = cur.a, orbitSmooth = 0;
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(stage);
    const clampv = (v) => Math.min(1, Math.max(0, v));

    function frame() {
      requestAnimationFrame(frame);
      if (!visible) return;
      const now = performance.now() / 1000, dt = Math.min(0.05, Math.max(0.001, now - last));
      last = now; t += dt;

      // Frame-rate independent damping on polar camera coordinates (prevents orbital chord-cutting)
      const camDamp = 1 - Math.exp(-9.5 * dt);
      const mouseDamp = 1 - Math.exp(-5.5 * dt);
      mouse.sx += (mouse.x - mouse.sx) * mouseDamp;
      mouse.sy += (mouse.y - mouse.sy) * mouseDamp;

      cur.fx += (state.fx - cur.fx) * camDamp;
      cur.fy += (state.fy - cur.fy) * camDamp;
      cur.fz += (state.fz - cur.fz) * camDamp;
      cur.a += (state.a - cur.a) * camDamp;
      cur.r += (state.r - cur.r) * camDamp;
      cur.h += (state.h - cur.h) * camDamp;
      cur.pour += (state.pour - cur.pour) * camDamp;
      cur.steam += (state.steam - cur.steam) * camDamp;

      camera.position.set(
        cur.fx + Math.sin(cur.a) * cur.r + mouse.sx * 0.65,
        cur.fy + cur.h - mouse.sy * 0.35,
        cur.fz + Math.cos(cur.a) * cur.r
      );
      camera.lookAt(cur.fx, cur.fy + 0.14, cur.fz);

      key.position.set(cur.fx + 5, 9, 6);
      key.target.position.set(cur.fx, 0, 0);
      key.intensity = 2.3 + Math.sin(t * 0.6) * 0.08 + clampv(cur.pour) * 0.45;
      rim.position.set(cur.fx - 6, 4.2, -6.5);
      warmRim.position.set(cur.fx + 3.5, 2.5, -5.5);
      scene.fog.density = 0.015 + clampv(cur.r / 16) * 0.028;

      const rawOrbit = Math.min(1.0, Math.abs(cur.a - prevA) / dt);
      prevA = cur.a;
      orbitSmooth += (rawOrbit - orbitSmooth) * (1 - Math.exp(-5 * dt));
      const calm = clampv((cur.r - 2.8) / 6);

      // Beans float, gently tumble, and settle during macro close-ups
      for (let i = 0; i < N; i++) {
        const d = data[i];
        const bob = Math.sin(t * d.sp + d.ph) * d.amp + Math.sin(t * d.sp * 0.45 + d.ph * 2) * d.amp * 0.35;
        const drift = (0.22 + calm * 0.9) * d.amp;
        const ox = Math.cos(t * 0.16 * d.sp + d.ph) * drift;
        const oz = Math.sin(t * 0.12 * d.sp + d.ph) * drift;
        const near = Math.max(0, 1 - Math.hypot(d.x - CUP_X, d.z) / 9);
        dummy.position.set(d.x + ox, d.y + bob * (0.26 + calm * 0.72) + near * cur.steam * 0.38, d.z + oz);
        dummy.rotation.set(
          d.rx + Math.sin(t * 0.32 * d.sp + d.ph) * (0.42 + orbitSmooth * 0.12),
          d.ry + Math.sin(t * 0.21 + d.ph) * 0.65 + t * d.vy * (0.07 + calm * 0.11),
          d.rz + Math.cos(t * 0.26 * d.sp + d.ph) * 0.5
        );
        dummy.scale.setScalar(d.s * (1 + Math.sin(t * 0.65 + d.ph) * 0.02));
        dummy.updateMatrix();
        beans.setMatrixAt(i, dummy.matrix);
      }
      beans.instanceMatrix.needsUpdate = true;

      // Floating motes
      moteMat.uniforms.uTime.value = t;
      for (let i = 0; i < MN; i++) {
        const p = mPhase[i];
        mp[i * 3] = mOrigin[i * 3] + Math.sin(t * 0.22 + p) * 0.35;
        mp[i * 3 + 1] = mOrigin[i * 3 + 1] + Math.cos(t * 0.18 + p * 1.3) * 0.28;
        mp[i * 3 + 2] = mOrigin[i * 3 + 2] + Math.sin(t * 0.15 + p * 0.7) * 0.3;
      }
      mg.attributes.position.needsUpdate = true;

      // Cup sways softly in sync with camera orbit
      const lift = Math.sin(t * 0.68) * 0.065 + Math.sin(t * 0.31) * 0.028;
      cup.position.y = 0.2 + lift;
      cup.rotation.y = Math.sin(t * 0.26) * 0.36 + cur.a * 0.08;
      cup.rotation.z = Math.sin(t * 0.42) * 0.025;
      cupShadow.scale.setScalar(1 + lift * 1.5);
      cupShadow.material.opacity = 0.44 - lift * 1.3;

      // Pour: tapered espresso stream, swirling tiger-striped crema, ripples
      const fill = clampv(cur.pour);
      const surf = 0.23 + fill * 1.03 + Math.sin(fill * Math.PI * 3) * (1 - fill) * 0.035;
      const lr = 0.51 + 0.68 * fill - 0.16 * fill * fill;
      const pouring = fill > 0.01 && fill < 0.96;

      liquid.visible = crema.visible = fill > 0.004;
      liquid.position.y = surf;
      liquid.scale.set(lr, 1, lr);
      crema.position.y = surf + 0.016;
      crema.scale.setScalar(lr);
      cremaUniforms.uTime.value = t;
      cremaUniforms.uFill.value = fill;
      cremaUniforms.uPouring.value = pouring ? 1 : 0;

      const top = 4.75 - fill * 0.35;
      const pulse = 1 + Math.sin(t * 8.5) * 0.06;
      const wobX = Math.sin(t * 6.0) * 0.018;
      const wobZ = Math.cos(t * 4.9) * 0.015;
      stream.visible = streamGlow.visible = pouring;
      stream.scale.set(pulse, Math.max(0.05, top - surf), pulse);
      stream.position.set(wobX, (top + surf) / 2, wobZ);
      streamGlow.scale.copy(stream.scale);
      streamGlow.position.copy(stream.position);

      ripples.forEach((m, i) => {
        const ph = (t * 0.38 + i / 3) % 1;
        m.visible = pouring;
        m.position.set(wobX * 0.3, surf + 0.026, wobZ * 0.3);
        m.scale.setScalar((0.35 + ph * 1.35) * lr);
        m.material.opacity = (1 - ph) * 0.45 * Math.min(1, fill * 4);
      });

      drops.visible = pouring;
      if (pouring) {
        for (let i = 0; i < DN; i++) {
          const d = dropData[i];
          d.y -= d.v * dt * 1.5;
          if (d.y < surf) { d.y = top; d.x = rnd(-0.09, 0.09); d.z = rnd(-0.09, 0.09); }
          dummy.position.set(d.x + wobX, d.y, d.z + wobZ);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.65 + (d.y / top) * 0.55);
          dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix);
        }
        drops.instanceMatrix.needsUpdate = true;
      }

      // Steam curls upward smoothly once cup is filled
      steamMat.uniforms.uOpacity.value = clampv(cur.steam) * 0.72;
      steamMat.uniforms.uTime.value = t;
      for (let i = 0; i < SN; i++) {
        life[i] += dt * (0.15 + (i % 5) * 0.014);
        if (life[i] > 1) { life[i] -= 1; origin[i * 2] = rnd(-0.3, 0.3); origin[i * 2 + 1] = rnd(-0.3, 0.3); }
        const rise = life[i];
        sp[i * 3] = origin[i * 2] + Math.sin(t * 0.8 + i) * rise * 0.58;
        sp[i * 3 + 1] = 1.54 + rise * 2.95;
        sp[i * 3 + 2] = origin[i * 2 + 1] + Math.cos(t * 0.58 + i * 0.7) * rise * 0.52;
      }
      sg.attributes.position.needsUpdate = true;
      sg.attributes.aLife.needsUpdate = true;

      renderer.render(scene, camera);
    }
    frame();
  }

  S.Film = { supported, init, state };
})();
