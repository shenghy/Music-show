# Impact Color Trail Design

## Goal

Make bass-impact color remain visible on every displaced column until that column returns to its normal resting height, creating a broad colored expansion trail instead of a thin transient ring.

## Approved behavior

- The moving impact ring still determines which columns are struck and lifted.
- When a column receives an impact tint, it remembers that tint after the ring moves onward.
- A column remains tinted for as long as its impact-driven height has not returned to rest.
- The tint fades with the column's return progress, becoming softer near the resting height.
- The normal theme color is restored only after the column has fully settled.
- A newer or stronger overlapping impact replaces the retained tint for that column.

## Data flow

Add retained per-column state for impact tint color and tint strength. The existing wave sampler writes new tint samples into that state. The retained state decays using the same frame delta and the column's remaining impact lift, rather than being cleared at the start of every frame.

The GPU-facing `impactTint` and `impactGlow` buffers are populated from this retained state. The existing shell surface, inner glass, and emissive shaders therefore remain synchronized without adding another material pass.

## Return-to-rest rule

The visible tint strength follows the larger of:

- the current wave impact glow; and
- a bounded value derived from the column's remaining impact displacement.

While displacement is clearly above rest, color remains strong. During the final part of the descent, color eases smoothly toward zero. Once displacement and retained strength are both below a small epsilon, the retained color is cleared.

## Performance and lifecycle

Use fixed typed arrays allocated with the terrain grid. Do not allocate objects per column or per frame. Clear the retained arrays when terrain density changes, ripples are disabled, the visualizer is disposed, or impact state is reset.

## Testing

- Pure-function tests cover strong retention, smooth fade near rest, zero at rest, invalid values, and bounded outputs.
- State tests cover tint persistence after the moving ring passes and replacement by a newer stronger tint.
- Render-contract tests confirm the existing `impactTint` path consumes retained state.
- Complete tests, production build, WebGL smoke test, and running preview verification remain required.

## Scope boundary

Do not change trigger frequency, wave count, ellipse geometry, expansion speed, radius, impact height, user-selected colors, Bloom intensity, firework behavior, camera, or unrelated controls.
