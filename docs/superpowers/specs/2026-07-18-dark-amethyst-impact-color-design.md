# Dark Amethyst Impact Color Design

## Goal

Change only the bass-impact color treatment from pale blue/white-biased light to the approved C direction: dark amethyst energy. The strike beam, impact core, local impact light and expanding grid cells must remain visibly blue-purple even at their brightest.

## Scope

- Replace the four impact palettes with restrained dark-violet combinations.
- Remove the white mix from the strike-beam shader core and use a saturated amethyst core color instead.
- Keep the existing palette rotation so consecutive impacts still have subtle variation.
- Keep all values finite and avoid near-white channel combinations.

## Locked Behavior

The following must not change:

- impact trigger threshold or cooldown;
- impact position selection;
- ellipse count, axis ratio, rotation, offsets or timing;
- wave speed, duration, range or per-column height variation;
- point-light intensity, Bloom strength or global exposure;
- grid materials outside the impact-specific color contribution;
- music playback, controls, settings, themes and persistence.

## Color Direction

All impact colors stay inside a dark amethyst family:

- deep indigo-violet for the strike origin;
- saturated amethyst for the expanding cells;
- dark blue-purple for the local light;
- no white beam core and no near-white ring color.

Brightness is preserved through the existing light and Bloom pipeline. Perceived glare is reduced only by lowering the RGB white component of the selected colors, not by changing animation or lighting strength.

## Verification

- Pure palette tests assert that every impact color is purple/blue dominant and not near white.
- A render-contract test exposes and validates the beam core color and confirms its white-mix factor is zero.
- Existing bass-impact geometry and timing tests remain unchanged and must pass.
- Full test, browser build and final browser smoke checks must pass.
