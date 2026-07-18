# Instance-Colored Impact Emissive Design

## Goal

Remove the remaining white/cyan appearance from expanding bass-impact waves by making impact Emissive use each affected column's already-selected dark-amethyst instance color.

## Root Cause

The CPU correctly changes affected column instance colors to the dark-amethyst impact palette. The shell shader then ignores that color for its impact Emissive contribution and instead evaluates `mix(topColor, accentColor, fieldWave)`. The reactor themes contain near-white accent stops such as `0xf8fbff` and `0xf2fdff`; multiplying those values by impact glow and passing them into Bloom creates the white expansion visible in the supplied screenshot.

## Approved Fix

Replace only the impact Emissive color source:

```glsl
mix(topColor, accentColor, fieldWave) * vImpactGlow * impactEmissive
```

becomes:

```glsl
vColor * vImpactGlow * impactEmissive
```

`vColor` is Three.js's existing per-instance color varying. It already contains the dark-amethyst color selected for each affected column, so the diffuse column and its Emissive glow remain the same hue without allocating another GPU attribute.

## Locked Behavior

Do not change:

- Bloom strength or threshold;
- impact Emissive multiplier;
- point-light intensity;
- impact timing, trigger threshold or cooldown;
- ellipse count, shape, position, range or speed;
- per-column lift or height variation;
- glass transparency, Fresnel, general top glow or non-impact materials;
- settings, playback controls or themes.

## Verification

- Add a render-contract assertion that impact Emissive uses instance color and not theme highlight color.
- Keep all palette, timing, geometry, performance and settings tests green.
- Audit the production diff to ensure the only visual expression changed is the impact Emissive color source.
- Run the full test suite, browser build and live browser smoke test.
