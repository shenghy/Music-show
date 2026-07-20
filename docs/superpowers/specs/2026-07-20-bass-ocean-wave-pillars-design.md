# Bass Ocean-Wave Pillars Design

## Goal

Turn the existing low-frequency expanding ripple from a mostly luminous effect into a visible ocean-wave motion carried by the grid pillars.

## Approved motion

Each expanding impact wave has four spatial phases:

1. A leading swell raises approaching pillars to about 20% of the main crest.
2. The main crest raises pillars quickly and visibly, targeting about 1.8 times the current crest contribution while preserving the existing maximum-height protection.
3. The trailing region releases pillars naturally instead of snapping them to rest.
4. A secondary rebound raises the falling pillars once more to about 35% of the main crest, then decays.

Stable per-cell noise varies the height by roughly 15% to 30%, so pillars at the same radius do not form a mechanically uniform ring.

## Music mapping

- Bass strength controls swell, crest, and rebound height.
- The existing beat-derived impact duration continues to control radial expansion speed.
- The existing height-memory release timing continues to control the physical fall, so columns preserve motion continuity when a wave passes.
- The wave band receives a higher motion-selection floor than the surrounding grid, making the pillar wave readable without turning the whole disc into one solid wall.

## Isolation

- Reuse the existing GPU impact texture and fixed wave pool; do not add draw calls or per-frame React state.
- Keep the existing impact light and color calculations unchanged.
- Do not change meteor/firework behavior, normal music activity, impact triggering, user settings, or the 40-unit remembered-height ceiling.
- Keep CPU sampling and GLSL formulas aligned for deterministic tests and sparse overlay consumers.

## Verification

- Pure-function tests cover leading swell, dominant main crest, trailing rebound, decay, bass scaling, randomness bounds, and invalid inputs.
- Shader contract tests assert the same four-phase terms and the wave-band motion-selection floor.
- Existing impact, height-memory, crystal-cube, full test, build, HTTP, and browser smoke checks remain green.
