# Local Treble Thunderstorm Flash Design

## Goal

Add a short, local thunderstorm-like flash to pillars that have already been selected by an accepted treble event. The effect must make high-frequency highlights feel alive and music-linked without changing the current pillar height motion, meteor impacts, bass waves, global exposure, or user-selected highlight color.

## Visual contract

Each accepted treble event continues to select two to four separated pillars through the existing treble gate. Only those selected pillars receive the lightning flash:

- per-pillar timing offset: 10-35 ms, derived from the existing motion seed;
- primary flash: from the timing offset through 55 ms later, strongest;
- secondary flash: 90-145 ms after the timing offset, 60%-85% of the primary intensity;
- optional third flash: 180-235 ms after the timing offset when event energy is at least 0.84, with 32%-48% of the primary intensity;
- body afterglow: the existing latched highlight remains and fades with pillar height until the pillar reaches rest.

The top region is the brightest part. During the short flash it may mix in a small cool-white core, while the pillar body continues to use the user-selected `trebleHighlightColor`. The white contribution is restricted to the top and does not alter global exposure.

## Trigger and timing

Reuse the current treble event contract:

- engage energy: 0.52;
- release energy: 0.32;
- event cooldown: 0.45 seconds;
- selected pillar count: two, three, or four according to event energy.

Do not derive visible flicker directly from every FFT frame. A discrete accepted event starts one authored flash sequence. This prevents uncontrolled strobing while retaining strong musical linkage.

The optional third flash is enabled only when treble energy is at least 0.84. Its intensity remains below the secondary flash, so the sequence reads as `strike -> echo -> distant echo` rather than three equal blinks. Including the maximum timing offset, the complete sequence ends by 270 ms.

## GPU data flow

The current per-cell treble signal already stores event start time and event energy. Share that same two-component signal with the rendered outer and inner pillar geometries. The render shaders reconstruct event age from `terrainTime - startTime` and calculate the flash envelope locally.

The envelope is combined with the current latched high-frequency appearance:

1. FFT treble crosses the existing event gate.
2. The CPU selector writes start time and energy only to the selected two to four cells.
3. The GPU height-state path continues to drive height and latch the highlight exactly as it does now.
4. The outer and inner render shaders calculate primary, secondary, and optional tertiary flash intensity from event age.
5. Flash intensity strengthens the top core and ends by 270 ms.
6. When the flash sequence ends, the existing height-linked body afterglow continues until rest.

No React frame state, additional render target, additional draw call, or per-frame full-grid CPU update is introduced.

## Appearance and exposure protection

- Only the selected pillars flash; ordinary music-driven pillars keep their current appearance.
- The body retains the user-selected high-frequency color.
- A cool-white mixture of at most 16% is allowed only in the top 20% during an active flash.
- Multiple selected pillars receive deterministic timing and intensity differences from their existing motion seed.
- Highlight radiance is proportionally compressed to preserve hue and enforce the existing 1.20 hard cap.
- Meteor impact tint and heat are composed after the treble flash, as they are today.
- When a meteor and treble flash overlap, the treble flash contribution is multiplied by 0.65 so the combined result does not overexpose.
- Disabling sky sparks does not disable the pillar lightning flash; this is a pillar-highlight behavior rather than a sky-particle behavior.

## Resource lifetime

The shared treble signal attribute is created when terrain geometry is rebuilt, attached to the height-state, outer, and inner geometries, and released with those geometries. Event retirement clears the corresponding signal exactly once. Rebuild and disposal paths must not retain stale attributes or arrays.

## Acceptance tests

1. An event below 0.52 cannot start a lightning sequence.
2. The primary flash follows the 10-35 ms per-pillar offset and remains the strongest pulse.
3. The secondary flash occurs 90-145 ms after that offset and remains between 60% and 85% of the primary flash.
4. Events below 0.84 have no third flash.
5. Events at or above 0.84 have a third flash 180-235 ms after the offset, between 32% and 48% of the primary flash.
6. Per-pillar timing offsets stay between 10 and 35 ms and are deterministic for a given seed.
7. Non-selected pillars always receive zero lightning intensity.
8. The flash ends by 270 ms while the current latched body afterglow can remain until the pillar reaches rest.
9. Top radiance remains below its hard cap and hue compression never turns the whole pillar white.
10. Meteor composition occurs after the treble flash and remains bounded when both effects overlap.
11. The implementation adds no draw call, render target, React frame update, or per-frame full-grid CPU loop.
12. Existing treble ignition, GPU height memory, meteor explosion, bass wave, settings, full test, and production build checks remain green.
