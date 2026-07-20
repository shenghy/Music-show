# Remove Semantic Scene Settings Design

## Goal

Remove the obsolete semantic-scene product feature from the UI and runtime while preserving local music loading, playback metadata, audio analysis, all current pillar/impact effects, visual presets, and five manual color themes.

## Product result

The reactor console no longer displays:

- online semantic recognition;
- semantic scene fallback;
- semantic automatic theme;
- semantic confidence, source, or generated summary.

The remaining theme choices are `violet`, `abyss`, `magma`, `black`, and `techGreen`. The default is `violet`.

Track title, artist, duration, playlist state, local file restoration, and playback controls remain unchanged. The existing Now Playing area is the single source of track information; the reactor console does not duplicate it.

## Settings and migration

Remove `onlineSearch` and `defaultTheme` from `AppSettings`. Change `ReactorThemeSelection` from `auto | GridTheme` to `GridTheme`.

Keep the current browser settings storage key. During normalization:

- a stored manual theme remains unchanged;
- legacy `reactorTheme: "auto"` becomes `violet`;
- legacy `onlineSearch` and `defaultTheme` properties are ignored;
- every unrelated visual parameter is normalized and preserved as it is today.

Visual preset documents no longer extract, compare, or re-apply semantic fields. Legacy preset objects may contain extra semantic properties; normalization ignores them without invalidating the preset.

## Runtime simplification

`App` no longer creates or updates `SongInsight`, calls semantic resolution, or invokes the Electron search bridge. `VisualizerStage` passes audio features and elapsed time to `ParticleDirector` without an insight or semantic-theme argument.

`ParticleDirector` resolves both environment and grid themes directly from the selected manual theme. For `black` and `techGreen`, retain the existing violet environment fallback while applying the selected grid palette. No theme changes are triggered by track changes.

Remove the Electron `insight:searchSong` handler and preload `searchSong` API. Remove the product runtime modules and tests whose only purpose is semantic classification, online insight resolution, or render-insight rewriting.

Legacy visual utilities that still use the general `VisualTheme` type but are unrelated to the active semantic runtime are outside this change unless TypeScript proves they are dead and removable without affecting another feature.

## UI cleanup

`InsightPanel` becomes a pure visual-control panel:

- remove semantic icons and the semantic readout card;
- remove the online-search toggle;
- remove the semantic fallback details section;
- remove the `auto` palette button;
- retain presets, all current sliders/toggles/colors, five manual theme buttons, and reset.

Delete CSS selectors that are used only by the removed semantic controls. Do not redesign unrelated spacing or controls.

## Error and compatibility behavior

Semantic network failures disappear because no semantic network request is made. Invalid or legacy semantic settings cannot block startup; they normalize to the manual violet default. Electron and static-web routes expose the same remaining settings contract.

## Acceptance tests

1. `AppSettings` has no `onlineSearch` or `defaultTheme` fields.
2. `ReactorThemeSelection` accepts exactly the five manual grid themes.
3. Default settings use `reactorTheme: "violet"`.
4. Legacy `reactorTheme: "auto"` normalizes to `violet` while unrelated valid settings remain unchanged.
5. Legacy `onlineSearch` and `defaultTheme` values are absent from normalized settings.
6. Visual presets contain no semantic fields and legacy extra properties do not invalidate loading.
7. The control panel renders no semantic recognition, fallback, automatic-theme, confidence, source, or summary UI.
8. The panel still renders all five manual theme buttons and all current non-semantic controls.
9. `App`, `VisualizerStage`, and `ParticleDirector` have no runtime semantic-insight dependency.
10. Electron exposes no semantic search handler or preload API.
11. Manual black and tech-green selections retain the violet environment with their respective grid palettes.
12. Track loading, playback controls, browser settings persistence, presets, audio visualization tests, full test suite, production build, and live webpage smoke checks pass.
