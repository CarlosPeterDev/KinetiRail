/** Radial blur toward the vanishing point plus vignette; strength follows speed. */
export const SpeedBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    strength: { value: 0 },
    flash: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float strength;
    uniform float flash;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - vec2(0.5, 0.56);
      float d = length(dir);
      float amount = strength * smoothstep(0.18, 0.75, d);
      vec4 color = vec4(0.0);
      for (int i = 0; i < 6; i++) {
        color += texture2D(tDiffuse, vUv - dir * amount * float(i) / 6.0);
      }
      color /= 6.0;
      color.rgb *= 1.0 - smoothstep(0.45, 0.95, d) * 0.45;
      color.rgb = mix(color.rgb, vec3(0.9, 0.1, 0.2), flash * smoothstep(0.1, 0.8, d));
      gl_FragColor = color;
    }`,
};
