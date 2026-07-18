# Custom Pulse Glow Gradient Design

## Goal

Let users choose the two colors used when ordinary music-driven grid columns rise and glow, while keeping impact colors and every other visual system independent.

## Approved behavior

- Add two color controls to the visualizer settings panel:
  - `律动发光起始色`
  - `律动发光结束色`
- Default to the existing blue-violet direction:
  - start: `#4f7dff`
  - end: `#9b5cff`
- Apply the selected gradient to ordinary local music pulses only:
  - translucent column surface emissive light;
  - inner glass pulse light;
  - bounded top glow points above strongly rising columns.
- All ordinary pulse columns use the configured gradient. Remove the current orange/pink random pulse pairs from this path.
- Do not change column height, neighborhood motion, pulse timing, pulse intensity, Bloom contribution, or GPU instance counts.
- Do not affect grid themes, impact center/edge colors, impact waves, fireworks, treble particles, sky, fog, camera, or playback.
- Persist both colors through the existing browser settings flow and restore the blue-violet defaults with `恢复默认值`.

## Architecture

Add `pulseColorStart` and `pulseColorEnd` to `AppSettings`, defaults, and settings normalization. Reuse the existing validated six-digit hex-color boundary used by impact colors.

Replace the fixed `pulseHue` palette selector with two GPU instanced RGB attributes, one for each configured pulse color. Populate them when terrain resources are created or when settings change; no React state or per-frame object allocations are added.

The outer glass shader and inner glass shader interpolate between the two attributes along column height. The bounded top-glow mesh interpolates the same two configured colors on the CPU using the reusable `THREE.Color` objects already owned by `ParticleDirector`.

## Data flow

1. User changes either color input.
2. Existing settings state persists the normalized value.
3. `ParticleDirector.updateSettings` detects a pulse-color change and refreshes the two typed color buffers.
4. Surface, inner-glass, and top-glow rendering consume the same start/end colors.
5. Ordinary music features continue to control glow strength; colors do not alter height or timing.

## Performance and lifecycle

- Use fixed typed arrays allocated with the current grid density.
- Update the buffers only when colors change or terrain is rebuilt.
- Do not allocate per column in the animation loop.
- Reuse existing materials and draw calls.
- Rebuild and dispose through the existing terrain lifecycle.

## Testing

- Settings tests cover defaults, valid normalization, invalid fallback, persistence, and reset behavior.
- Pure color tests cover configured gradient endpoints and interpolation.
- Renderer contract tests prove pulse colors use settings-backed GPU RGB attributes with zero per-frame allocations.
- Panel tests verify both controls, labels, and values.
- Run the complete tests, production build, distribution build, HTTP checks, and live WebGL browser smoke test.

## Scope boundary

Do not change pulse motion, impact behavior, theme colors, lighting intensity, Bloom strength, particle behavior, grid geometry, performance adaptation, camera, player, or unrelated controls.
