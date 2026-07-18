# User-Configured Impact Gradient Design

## Goal

Let users choose the two colors used by bass-impact expansion while preserving the current impact animation, music response, glass rendering, and performance characteristics.

## User experience

Add two native color controls to the existing sound-terrain console:

- **Impact center color** controls the color at the start of an impact.
- **Impact edge color** controls the color reached as the wave expands outward.

The defaults remain the approved dark blue-purple gradient:

- Center: `#24105e`
- Edge: `#6329b8`

The controls update the visualization immediately. The selected pair is persisted with the existing browser settings and restored on the next visit. “Restore defaults” restores both colors with every other setting.

## Rendering behavior

Each impact stores the configured color pair when it is triggered. Its visible color is a continuous interpolation from the center color to the edge color using the existing wave expansion progress. The interpolated color feeds the dedicated `impactTint` path, so the shell surface, inner glass light, and impact emissive remain synchronized.

Already-running impacts keep the pair captured at trigger time. Changing the controls affects subsequent impacts, avoiding a visible color jump in a wave already crossing the grid.

## Settings and validation

Extend `AppSettings` with `impactColorStart` and `impactColorEnd`, stored as canonical lowercase `#rrggbb` strings. Settings normalization accepts only six-digit hexadecimal colors. Missing, malformed, or legacy values fall back independently to their defaults.

## Architecture

- `types.ts` defines the two settings fields.
- `defaultSettings.ts` owns the approved default pair.
- `visualizerSettings.ts` normalizes persisted values.
- `InsightPanel.tsx` renders the two native color inputs through the existing settings update callback.
- `bassImpact.ts` provides a pure hexadecimal interpolation helper.
- `ParticleDirector.ts` captures the configured pair per impact slot and interpolates it using wave progress before writing `impactTint`.

No new meshes, lights, draw calls, animation-frame React state, or per-frame object allocations are introduced.

## Testing

- Settings tests cover defaults, valid persistence, independent invalid-value fallback, and legacy settings migration.
- Pure-function tests cover exact endpoints, midpoint interpolation, clamping, and invalid progress.
- Particle-director contract tests confirm custom colors feed the existing dedicated impact-tint path.
- Complete tests, production build, HTTP checks, and a browser WebGL smoke test remain required.

## Scope boundary

Do not change impact trigger frequency, number of waves, ellipse shape, radius, duration, column height, Bloom intensity, firework behavior, theme colors, or unrelated controls.
