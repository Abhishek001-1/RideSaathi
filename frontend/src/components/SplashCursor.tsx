import { useEffect, useRef } from "react";

/* WebGL2 Navier–Stokes fluid that follows the mouse, behind the page (see SPLASH_CURSOR_EFFECT.md).
   A trimmed port of Pavel Dobryakov's WebGL-Fluid-Simulation (MIT).
   Here: transparent canvas over the app background, mouse only. */

const CONFIG = {
  SIM_RESOLUTION: 128,
  DYE_RESOLUTION: 1024,
  DENSITY_DISSIPATION: 3.5,
  VELOCITY_DISSIPATION: 2,
  PRESSURE: 0.1,
  PRESSURE_ITERATIONS: 20,
  CURL: 3,
  SPLAT_RADIUS: 0.2,
  SPLAT_FORCE: 6000,
};

const VERT = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv, vL, vR, vT, vB;
uniform vec2 texelSize;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const HEAD = `precision highp float; precision highp sampler2D; varying vec2 vUv, vL, vR, vT, vB;\n`;
const NEIGHBOURS = (t: string, c: string) =>
  `float L = texture2D(${t}, vL).${c[0]}; float R = texture2D(${t}, vR).${c[0]};
   float T = texture2D(${t}, vT).${c[1]}; float B = texture2D(${t}, vB).${c[1]};`;

const FRAG = {
  clear: `uniform sampler2D uTexture; uniform float value;
    void main () { gl_FragColor = value * texture2D(uTexture, vUv); }`,
  display: `uniform sampler2D uTexture;
    void main () { vec3 c = clamp(texture2D(uTexture, vUv).rgb, 0.0, 1.0); gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); }`,
  splat: `uniform sampler2D uTarget; uniform float aspectRatio, radius; uniform vec3 color; uniform vec2 point;
    void main () {
      vec2 p = vUv - point; p.x *= aspectRatio;
      gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + exp(-dot(p, p) / radius) * color, 1.0);
    }`,
  advection: `uniform sampler2D uVelocity, uSource; uniform vec2 texelSize; uniform float dt, dissipation;
    void main () {
      vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
      gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt);
    }`,
  divergence: `uniform sampler2D uVelocity;
    void main () {
      ${NEIGHBOURS("uVelocity", "xy")}
      vec2 C = texture2D(uVelocity, vUv).xy;
      if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x;
      if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
      gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,
  curl: `uniform sampler2D uVelocity;
    void main () { ${NEIGHBOURS("uVelocity", "yx")} gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0); }`,
  vorticity: `uniform sampler2D uVelocity, uCurl; uniform float curl, dt;
    void main () {
      ${NEIGHBOURS("uCurl", "xx")}
      float C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001; force *= curl * C; force.y *= -1.0;
      vec2 vel = texture2D(uVelocity, vUv).xy + force * dt;
      gl_FragColor = vec4(clamp(vel, -1000.0, 1000.0), 0.0, 1.0);
    }`,
  pressure: `uniform sampler2D uPressure, uDivergence;
    void main () {
      ${NEIGHBOURS("uPressure", "xx")}
      gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
    }`,
  gradientSubtract: `uniform sampler2D uPressure, uVelocity;
    void main () {
      ${NEIGHBOURS("uPressure", "xx")}
      gl_FragColor = vec4(texture2D(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0);
    }`,
};

type FBO = { fbo: WebGLFramebuffer; w: number; h: number; attach: (id: number) => number };
type DoubleFBO = { read: FBO; write: FBO; swap: () => void };

/** Cyan → electric blue → violet → magenta, cycling over time. */
function color(t: number) {
  const h = 0.5 + 0.18 * (1 + Math.sin(t * 0.6)); // hue 0.5–0.86
  const i = Math.floor(h * 6), f = h * 6 - i, q = 1 - f;
  const [r, g, b] = [[1, f, 0], [q, 1, 0], [0, 1, f], [0, q, 1], [f, 0, 1], [1, 0, q]][i % 6];
  return [r * 0.15, g * 0.15, b * 0.15];
}

export default function SplashCursor() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // It only follows a mouse. On phones it would draw nothing yet run the simulation every
    // frame for the whole ride, costing battery and CPU next to speech recognition.
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, depth: false, stencil: false, antialias: false });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) return; // no float render targets: skip the effect

    // ---- programs ----
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("SplashCursor shader:", gl.getShaderInfoLog(s));
      return s;
    };
    const vert = compile(gl.VERTEX_SHADER, VERT);
    const program = (frag: string) => {
      const p = gl.createProgram()!;
      gl.attachShader(p, vert);
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, HEAD + frag));
      gl.bindAttribLocation(p, 0, "aPosition");
      gl.linkProgram(p);
      const u: Record<string, WebGLUniformLocation> = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(p, i)!.name;
        u[name] = gl.getUniformLocation(p, name)!;
      }
      return () => (gl.useProgram(p), u);
    };
    const P = Object.fromEntries(Object.entries(FRAG).map(([k, v]) => [k, program(v)])) as Record<keyof typeof FRAG, () => Record<string, WebGLUniformLocation>>;

    // ---- full-screen quad ----
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    const blit = (target: FBO | null) => {
      gl.viewport(0, 0, target ? target.w : gl.drawingBufferWidth, target ? target.h : gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    };

    // ---- framebuffers ----
    const createFBO = (w: number, h: number, internal: number, format: number): FBO => {
      gl.activeTexture(gl.TEXTURE0);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.HALF_FLOAT, null);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { fbo, w, h, attach: (id) => (gl.activeTexture(gl.TEXTURE0 + id), gl.bindTexture(gl.TEXTURE_2D, tex), id) };
    };
    const createDouble = (w: number, h: number, internal: number, format: number): DoubleFBO => {
      const d = { read: createFBO(w, h, internal, format), write: createFBO(w, h, internal, format), swap: () => ([d.read, d.write] = [d.write, d.read]) };
      return d;
    };
    const resolution = (res: number) => {
      const aspect = Math.max(gl.drawingBufferWidth / gl.drawingBufferHeight, gl.drawingBufferHeight / gl.drawingBufferWidth);
      const [min, max] = [Math.round(res), Math.round(res * aspect)];
      return gl.drawingBufferWidth > gl.drawingBufferHeight ? [max, min] : [min, max];
    };

    let dye: DoubleFBO, velocity: DoubleFBO, pressure: DoubleFBO, divergence: FBO, curl: FBO;
    const init = () => {
      const [sw, sh] = resolution(CONFIG.SIM_RESOLUTION);
      const [dw, dh] = resolution(CONFIG.DYE_RESOLUTION);
      dye = createDouble(dw, dh, gl.RGBA16F, gl.RGBA);
      velocity = createDouble(sw, sh, gl.RG16F, gl.RG);
      pressure = createDouble(sw, sh, gl.R16F, gl.RED);
      divergence = createFBO(sw, sh, gl.R16F, gl.RED);
      curl = createFBO(sw, sh, gl.R16F, gl.RED);
    };
    const resize = (force = false) => {
      const w = Math.floor(canvas.clientWidth * devicePixelRatio), h = Math.floor(canvas.clientHeight * devicePixelRatio);
      if (!force && canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      init();
    };

    // ---- simulation ----
    const splat = (x: number, y: number, dx: number, dy: number, c: number[]) => {
      const aspect = canvas.width / canvas.height;
      const u = P.splat();
      gl.uniform1f(u.aspectRatio, aspect);
      gl.uniform2f(u.point, x, y);
      gl.uniform1f(u.radius, (CONFIG.SPLAT_RADIUS / 100) * (aspect > 1 ? aspect : 1));
      gl.uniform1i(u.uTarget, velocity.read.attach(0));
      gl.uniform3f(u.color, dx, dy, 0);
      blit(velocity.write);
      velocity.swap();
      gl.uniform1i(u.uTarget, dye.read.attach(0));
      gl.uniform3f(u.color, c[0], c[1], c[2]);
      blit(dye.write);
      dye.swap();
    };

    const step = (dt: number) => {
      const sx = 1 / velocity.read.w, sy = 1 / velocity.read.h;
      let u = P.curl();
      gl.uniform2f(u.texelSize, sx, sy);
      gl.uniform1i(u.uVelocity, velocity.read.attach(0));
      blit(curl);

      u = P.vorticity();
      gl.uniform2f(u.texelSize, sx, sy);
      gl.uniform1i(u.uVelocity, velocity.read.attach(0));
      gl.uniform1i(u.uCurl, curl.attach(1));
      gl.uniform1f(u.curl, CONFIG.CURL);
      gl.uniform1f(u.dt, dt);
      blit(velocity.write);
      velocity.swap();

      u = P.divergence();
      gl.uniform2f(u.texelSize, sx, sy);
      gl.uniform1i(u.uVelocity, velocity.read.attach(0));
      blit(divergence);

      u = P.clear();
      gl.uniform1i(u.uTexture, pressure.read.attach(0));
      gl.uniform1f(u.value, CONFIG.PRESSURE);
      blit(pressure.write);
      pressure.swap();

      u = P.pressure();
      gl.uniform2f(u.texelSize, sx, sy);
      gl.uniform1i(u.uDivergence, divergence.attach(0));
      for (let i = 0; i < CONFIG.PRESSURE_ITERATIONS; i++) {
        gl.uniform1i(u.uPressure, pressure.read.attach(1));
        blit(pressure.write);
        pressure.swap();
      }

      u = P.gradientSubtract();
      gl.uniform2f(u.texelSize, sx, sy);
      gl.uniform1i(u.uPressure, pressure.read.attach(0));
      gl.uniform1i(u.uVelocity, velocity.read.attach(1));
      blit(velocity.write);
      velocity.swap();

      u = P.advection();
      gl.uniform2f(u.texelSize, sx, sy);
      gl.uniform1f(u.dt, dt);
      const v = velocity.read.attach(0);
      gl.uniform1i(u.uVelocity, v);
      gl.uniform1i(u.uSource, v);
      gl.uniform1f(u.dissipation, CONFIG.VELOCITY_DISSIPATION);
      blit(velocity.write);
      velocity.swap();

      gl.uniform1i(u.uVelocity, velocity.read.attach(0));
      gl.uniform1i(u.uSource, dye.read.attach(1));
      gl.uniform1f(u.dissipation, CONFIG.DENSITY_DISSIPATION);
      blit(dye.write);
      dye.swap();
    };

    // ---- input ----
    let prev: [number, number] | null = null;
    let elapsed = 0;
    const move = (clientX: number, clientY: number) => {
      const x = clientX / innerWidth, y = 1 - clientY / innerHeight;
      if (prev) {
        const aspect = canvas.width / canvas.height;
        const dx = (x - prev[0]) * (aspect < 1 ? aspect : 1);
        const dy = (y - prev[1]) / (aspect > 1 ? aspect : 1);
        if (dx || dy) splat(x, y, dx * CONFIG.SPLAT_FORCE, dy * CONFIG.SPLAT_FORCE, color(elapsed));
      }
      prev = [x, y];
    };
    const onMouse = (e: MouseEvent) => move(e.clientX, e.clientY);

    // ---- loop (paused while the tab is hidden) ----
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 60);
      last = now;
      elapsed += dt;
      resize();
      step(dt);
      const u = P.display();
      gl.uniform1i(u.uTexture, dye.read.attach(0));
      blit(null);
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
    };

    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    resize(true);
    raf = requestAnimationFrame(frame);
    addEventListener("mousemove", onMouse, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("mousemove", onMouse);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ position: "fixed", inset: 0, zIndex: -1, width: "100%", height: "100%", pointerEvents: "none" }}
    />
  );
}
