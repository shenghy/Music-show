# Black And Tech Green Grid Themes Design

## Goal

Add manual “黑色” and “科技绿” options that recolor only the glass column grid while preserving the current scene environment and effects.

## Approved behavior

- Add two buttons to the existing two-column theme selector, producing three rows total.
- “黑色” uses graphite black, charcoal, silver gray, and restrained cool highlights so column silhouettes remain readable.
- “科技绿” uses black-green, emerald, neon green, and mint highlights without excessive glare.
- The selected option controls column base color, four-stop surface gradient, and inner glass/core flow color.
- Background, fog, ambient/stage lighting, Bloom baseline, sparks, fireworks, impact colors, camera, animation, and audio response continue to use the existing scene-theme logic.
- Semantic automatic mode continues to choose only violet, abyss, or magma. It never automatically selects black or tech green.
- Manual black and tech-green choices persist through the existing settings storage and normalize safely.

## Architecture

Keep `ReactorTheme` as the three existing full-scene themes. Introduce `GridTheme`, containing those three plus `black` and `techGreen`, and allow `ReactorThemeSelection` to select any grid theme or `auto`.

Add `GRID_THEMES` for grid-only base/core/gradient values. `resolveReactorTheme` continues to determine the environment theme; when a grid-only option is selected, it falls back to the existing semantic mapping. A new `resolveGridTheme` determines the column palette independently.

`ParticleDirector` tracks scene and grid themes separately. Scene resources are updated from `REACTOR_THEMES`; terrain instance colors, terrain material gradient uniforms, and inner material core color are updated from `GRID_THEMES`.

## Testing

- Pure tests cover both authored palettes and scene/grid resolution boundaries.
- Settings tests cover persistence and invalid-value fallback.
- UI tests or source contracts cover both labels/options.
- Existing visual tests ensure automatic semantic mapping and the original three themes remain unchanged.
- Run complete tests, production build, distribution build, HTTP checks, and a live WebGL browser smoke test.

## Scope boundary

Do not modify animation timing, grid geometry, impact behavior, impact colors, background, fog, lights, Bloom, particles, camera, playback, or unrelated controls.
