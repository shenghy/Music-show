# Impact Crest Color Band Design

## Goal

Keep the existing bass-impact height animation unchanged while limiting impact color to the moving elliptical wave crest.

## Approved behavior

- Impact strikes, elliptical expansion, column lift, irregular height variation, and descent remain unchanged.
- Impact color appears only in a narrow band around each active wave crest.
- The color band is approximately two to four columns wide in the radial direction, independent of grid density.
- Columns ahead of the crest keep their normal theme color.
- Columns behind the crest immediately return to their normal theme color, even when their impact height has not fully settled.
- Ordinary music-driven column motion never creates or retains impact color.
- Existing user-selected impact gradient colors continue to drive the moving crest.

## Architecture

Keep `sampleBassGridWave` as the sole height/lift sampler. Add a separate pure color-crest sampler that uses the same ellipse distance, progress, radius, secondary delay, and music strength, but a fixed narrow radial band. `ParticleDirector` uses the height sampler only for `bassImpactLift`, and the color sampler only for `impactGlow`, primary/secondary tint selection, and impact color buffers.

Remove the retained displacement-based color state introduced by the previous color-trail feature. The GPU tint buffer is cleared whenever no current crest color reaches a column, so normal music height and post-crest impact descent cannot keep the tint alive.

## Performance

Reuse one caller-provided color sample object and the existing typed GPU buffers. Do not allocate per column or per frame and do not add meshes, materials, draw calls, or React state updates.

## Testing

- Pure tests prove the color band is two to four columns wide and follows the moving crest.
- Tests prove the existing lift sample is unchanged outside the narrower color band.
- Render-contract tests prove color lifetime is `currentCrestOnly` with no retained tint.
- Run the complete test suite, production build, distribution build, and live WebGL smoke test.

## Scope boundary

Do not change trigger frequency, wave count, ellipse shape, expansion speed, radius, impact lift, descent damping, height randomness, configured colors, Bloom settings, fireworks, camera, normal music motion, or unrelated controls.
