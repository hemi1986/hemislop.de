// Schmiere: Maus/Finger verschmieren das Highlight-Video zu grünem Schleim.
// Ein Feedback-Puffer (R = Menge, GB = Geschwindigkeit) wird jeden Frame advektiert, abgeschwächt
// und sackt nach unten. Ohne Eingabe wandert ein „Geister-Finger“, damit es auch am Handy lebt.
// Wird nur geladen, wenn WebGL da ist und keine reduzierte Bewegung gewünscht ist.
import {
  WebGLRenderer, Scene, OrthographicCamera, PlaneGeometry, Mesh, ShaderMaterial, WebGLRenderTarget,
  HalfFloatType, LinearFilter, VideoTexture, SRGBColorSpace, Vector2, Color,
} from 'three';

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const TRAIL = /* glsl */ `
  uniform sampler2D uPrev; uniform vec2 uRes; uniform vec2 uMouse; uniform vec2 uVel; uniform float uActive; uniform float uBrush;
  varying vec2 vUv;
  void main() {
    vec4 adv = texture2D(uPrev, vUv - (texture2D(uPrev, vUv).gb * 2. - 1.) * .004);
    float amt = adv.r * .982;
    vec2 v = (adv.gb * 2. - 1.) * .97;
    vec2 q = (vUv - uMouse / uRes) * vec2(uRes.x / uRes.y, 1.);
    float splat = exp(-dot(q, q) / uBrush) * uActive;
    amt = clamp(amt + splat * .35, 0., 1.);
    v = clamp(v + uVel * splat * 6., -1., 1.);
    v.y -= .0025 * amt;
    gl_FragColor = vec4(amt, v * .5 + .5, 1.);
  }
`;
const SHOW = /* glsl */ `
  uniform sampler2D uTrail; uniform sampler2D uVideo; uniform vec2 uRes; uniform vec2 uVideoSize;
  varying vec2 vUv;
  vec2 cover(vec2 uv) {
    float ca = uRes.x / uRes.y, va = uVideoSize.x / uVideoSize.y;
    vec2 s = ca > va ? vec2(1., va / ca) : vec2(ca / va, 1.);
    return (uv - .5) * s + .5;
  }
  void main() {
    vec4 t = texture2D(uTrail, vUv);
    float amt = t.r; vec2 vel = t.gb * 2. - 1.;
    vec2 e = 2. / uRes;
    vec2 grad = vec2(texture2D(uTrail, vUv + vec2(e.x, 0.)).r - amt, texture2D(uTrail, vUv + vec2(0., e.y)).r - amt);
    vec3 col = texture2D(uVideo, cover(vUv - vel * .05 * amt - grad * .6)).rgb;
    vec3 n = normalize(vec3(-grad * 22., 1.));
    vec3 L = normalize(vec3(-.45, .65, .7));
    float spec = pow(clamp(dot(reflect(-L, n), vec3(0., 0., 1.)), 0., 1.), 40.);
    float k = smoothstep(.05, .6, amt);
    vec3 slime = mix(vec3(.08, .4, .03), vec3(.62, 1., .2), dot(col, vec3(.33)) * 1.2);
    gl_FragColor = vec4(mix(col, slime, k * .75) + spec * k * .9, 1.);
  }
`;

export function mountSmear(host: HTMLElement, video: HTMLVideoElement, eventEl: HTMLElement) {
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ antialias: false, powerPreference: 'low-power' }); } catch { return () => {}; }
  const canvas = renderer.domElement;
  canvas.className = 'smear-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(dpr);

  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new PlaneGeometry(2, 2);
  const res = new Vector2(), mouse = new Vector2(-1e4, -1e4), vel = new Vector2();
  const rtOpts = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false };
  let a = new WebGLRenderTarget(256, 256, rtOpts), b = new WebGLRenderTarget(256, 256, rtOpts);
  const trailMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: TRAIL, uniforms: {
    uPrev: { value: null }, uRes: { value: res }, uMouse: { value: mouse }, uVel: { value: vel }, uActive: { value: 0 }, uBrush: { value: .0035 },
  } });
  const tex = new VideoTexture(video); tex.colorSpace = SRGBColorSpace;
  const showMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: SHOW, uniforms: {
    uTrail: { value: null }, uVideo: { value: tex }, uRes: { value: res }, uVideoSize: { value: new Vector2(16, 9) },
  } });
  const trailScene = new Scene(); trailScene.add(new Mesh(quad, trailMat));
  const scene = new Scene(); scene.add(new Mesh(quad, showMat));
  for (const rt of [a, b]) { renderer.setRenderTarget(rt); renderer.setClearColor(new Color(0, .5, .5), 1); renderer.clear(); }
  renderer.setRenderTarget(null);

  const resize = () => {
    const r = host.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
    res.set(r.width * dpr, r.height * dpr);
    trailMat.uniforms.uBrush.value = r.width < 700 ? .006 : .0035;
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  const target = new Vector2(-1e4, -1e4);
  let lastInput = -1e9, active = 0;
  const at = (x: number, y: number) => {
    const r = host.getBoundingClientRect();
    if (y > r.bottom) return;
    target.set((x - r.left) * dpr, (r.bottom - y) * dpr);
    lastInput = performance.now();
  };
  const onPointer = (e: PointerEvent) => at(e.clientX, e.clientY);
  const onTouch = (e: TouchEvent) => at(e.touches[0].clientX, e.touches[0].clientY);
  eventEl.addEventListener('pointermove', onPointer, { passive: true });
  eventEl.addEventListener('pointerdown', onPointer, { passive: true });
  eventEl.addEventListener('touchmove', onTouch, { passive: true });

  let visible = true;
  const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting)); io.observe(host);

  let raf = 0, shown = false;
  const t0 = performance.now(), prev = new Vector2();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden || video.readyState < 2) return;
    const t = (now - t0) / 1000;
    if (now - lastInput > 2500) target.set(res.x * (.55 + .3 * Math.sin(t * .5)), res.y * (.5 + .25 * Math.sin(t * .8)));
    active += (1 - active) * .06;
    prev.copy(mouse);
    if (mouse.x < -9e3) mouse.copy(target); else mouse.lerp(target, .18);
    vel.set((mouse.x - prev.x) / res.x, (mouse.y - prev.y) / res.y).clampScalar(-.05, .05);
    trailMat.uniforms.uActive.value = active;
    trailMat.uniforms.uPrev.value = a.texture;
    renderer.setRenderTarget(b); renderer.render(trailScene, cam); renderer.setRenderTarget(null);
    [a, b] = [b, a];
    showMat.uniforms.uTrail.value = a.texture;
    if (video.videoWidth) showMat.uniforms.uVideoSize.value.set(video.videoWidth, video.videoHeight);
    renderer.render(scene, cam);
    if (!shown) { host.appendChild(canvas); shown = true; }
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
    eventEl.removeEventListener('pointermove', onPointer); eventEl.removeEventListener('pointerdown', onPointer); eventEl.removeEventListener('touchmove', onTouch);
    a.dispose(); b.dispose(); tex.dispose(); trailMat.dispose(); showMat.dispose(); quad.dispose(); renderer.dispose(); canvas.remove();
  };
}
