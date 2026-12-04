Beckwith Park reflection cubemap

The six 256 × 256 sRGB PNGs preserve the pixel rows and face order produced by
the existing GrassCube capture and recovered DOF64 filter. The capture includes
the original static arena, daylight, and scenery. The reflective field and
gameplay objects were excluded from the capture.

Face order: +X, -X, +Y, -Y, +Z, -Z in the viewer's Y-up coordinates. The pixels
were read directly from the cube render target and stored without flipping rows.
The existing ?liveGrassCapture option renders the reference capture in game.
