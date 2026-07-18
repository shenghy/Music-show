# Dedicated Impact Tint Design

## Goal

Make every column crossed by a bass-impact wave visibly change to the wave's dark blue-purple palette, while preserving the existing wave timing, geometry, height response, Bloom settings, and music coupling.

## Root cause

The current impact emissive reads `vColor`, but `vColor` is the normal blue theme color only partially blended toward the impact palette. The shell then adds cyan core light, iridescence, Fresnel, and top glow. The inner glass pass does not read impact state at all, so its cyan light remains dominant. The result is a brighter blue column instead of a clearly purple column.

## Design

- Add one dynamic three-component `impactTint` instanced GPU attribute shared by the shell and inner terrain meshes.
- Keep `instanceColor` as the normal theme color. Do not blend impact colors into it on the CPU.
- Select the strongest primary or secondary wave color for each affected column and write that exact palette color to `impactTint`.
- Shape `impactGlow` into a bounded visibility mix. At ordinary wave strength the mix must already be high enough to make the tint recognizable, while the band edges remain smooth.
- Apply the shell tint after Three.js applies the normal instance color. This gives the impact palette final authority over the visible column surface instead of letting the theme multiply it away.
- Use the same tint in the inner glass shader so cyan core light cannot overwrite the impact color.
- Use `impactTint` for impact emissive. Retain the current emissive strength and Bloom settings so the change is chromatic, not brighter.
- When `impactGlow` returns to zero, both passes naturally return to their normal theme appearance.

## Performance and lifecycle

The new attribute adds three floats per column and reuses the existing per-frame impact loop and `impactGlow` mask. It adds no meshes, lights, React state, allocations, or draw calls. The attribute lives on the shared terrain geometry and is disposed with that geometry.

## Testing

- Pure-function tests verify exact palette selection and bounded visibility shaping.
- Render-contract tests verify a dedicated three-component tint, shell application after base color, and inner-pass participation.
- Existing bass-impact, terrain, theme, full test, and production build checks must remain green.

## Scope boundary

Do not change impact frequency, number of waves, ellipse shape, radius, duration, height, firework behavior, theme selection, Bloom intensity, or unrelated UI.
