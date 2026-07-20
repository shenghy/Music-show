# Remove Firework Outer Light Design

## Goal

Keep the approved crystal-cube firework while removing the large-area light layer around it.

## Visual boundary

- Keep each cube's faceted color, restrained self-emission, rotation, upward spray, and fade-out.
- Remove the full-screen/sky impact-light overlay.
- Remove the firework-driven star and sky brightening response.
- Do not change music triggering, impact rings, terrain pillars, particle counts, trajectories, or bloom settings used by the rest of the scene.

## Implementation

Disable the impact-sky presentation path at its integration boundary. The inactive helper shader may remain available for compatibility, but the mesh is not added to the scene, no sky event is started, and no per-frame sky-light update runs. This keeps the change isolated and prevents the outer light from returning through either the overlay or the linked star response.

## Verification

- A render-contract test reports the impact sky layer as disabled with zero strength and no star response.
- Crystal-cube shader and particle tests continue to pass unchanged.
- Full tests, production build, HTTP checks, and browser console smoke checks pass.
