# Beckwith Park Lightweight

## Play online

**[Launch the GitHub Pages version](https://malikahed.github.io/Rocket-league-clone/)**

Playable web port of the locally extracted Beckwith Park map, with the original extracted Fennec and ball visuals, RocketSim physics, free play, controller/keyboard controls, garage paint, and Seer/Necto/Nexto offline matches.

## Run

Install Node.js 22 or newer, then run:

```sh
npm start
```

Open http://127.0.0.1:4188/. No npm install, build step, account, CDN, or internet connection is needed to play. Keep the terminal running. `PORT` and `HOST` can override the default loopback address.

WASD drives, left mouse jumps, right mouse boosts, Shift powerslides, and Space toggles ball camera; use the in-game controls panel for the complete bindings and controller mapping. Escape pauses. Play → Free Play starts training; Play → Offline Play starts an exhibition.

## Aerial Playground

Open **Play → Aerial Playground** to practice stationary aerial control with RL Playground's default Fennec at Beckwith Park. **Aerial Practice** lets you rotate freely. In **Rhythm Challenge**, match the approaching car's orientation on the beat to score points and build a combo.

Use W/S for pitch, A/D for yaw, Shift with A/D for air roll, Q/E for directional roll, and R to reset the pose. Open **Camera & Controls** during play to adjust the camera, controller bindings, deadzone and sensitivity. The trainer saves its settings on this device.

The [Playground Fennec asset notice](web/licenses/Playground-Fennec-attribution.txt) credits the model and its license.

## Graphics and performance

Open **Settings** in the top-right corner during the menu or a match. Quality, render scale, scheduling, FPS limit, and the FPS overlay save on this device. **Maximum FPS**, **Balanced**, and **Best detail** apply presets. Set FPS cap to **0** with **Uncapped** scheduling to remove the application limit; the browser, GPU and display still determine achieved performance. Matches pause while the settings dialog is open.

Beckwith Park loads assets and physics concurrently and uses a precomputed reflection cubemap. The Low preset uses the map’s baked lighting and disables the dynamic shadow map.

## Lightweight package

- One compact texture set: most textures are capped at 256 pixels, with selected pitch, net, and flag textures up to 512. Lookup tables retain their dimensions. WebP encoding preserves transparent RGB used by shader masks.
- Duplicate quality tiers and obsolete model exports are omitted. The quality selector still controls geometry and shader complexity; higher presets cannot restore omitted high-resolution textures.
- Binary geometry, physics, models, and JSON use lossless gzip. The server sends the correct Content-Encoding and MIME type; browsers decode automatically. It also supports clients without gzip.
- Low is the default preset, at the inherited 60% render scale. Uncapped rendering is the default; display-paced mode remains available to reduce GPU use. Physics retains its fixed 120 Hz simulation.
- Bot models load when an offline match is requested. All three models remain included for offline operation.

The `web` directory contains editable application modules. Binary assets and compressed vendor files are indexed in `packed/index.json` and stored in 18 `.pack` files. The server streams only the requested byte range; it does not load or unpack the complete archive into memory. Run `node unpack.mjs` to materialize every asset for editing. Some vendor source and data use `.gz` to avoid duplicate compressed/uncompressed copies. The server exposes their original URL. For a normal local checkout, this package uses the included server. The repository's GitHub Pages workflow creates a static deployment by expanding the packed assets and materializing the server's compressed/optimized fallback URLs before publishing `web/`; simply uploading the unprocessed `web` directory would not work.

Use `?keyboardOnly` in the URL to ignore a connected controller, for example when another game is using it.

## Troubleshooting

- **The page is blank or models return 404:** start with `npm start` from the complete repository. Opening `web/index.html` directly or serving only `web/` skips the packed-resource and fallback handling. Keep `packed/index.json` and all referenced `.pack` files together.
- **The default port is busy:** on macOS/Linux use `PORT=4189 npm start`; in PowerShell set `$env:PORT = '4189'` before `npm start`. Then open `http://127.0.0.1:4189/`. The default `HOST` is loopback; change it only when you intend to expose the server beyond this machine.
- **A controller changes keyboard testing:** add `?keyboardOnly` to the game URL and reload.
- **An edited packed asset is not visible:** `storage.mjs` prefers a materialized file in `web/` over the packed copy. Check whether an older unpacked file is shadowing the asset you expected to load; back up edits before removing an override.
- **A direct edit under `docs/` disappears:** that directory is the generated Pages snapshot. Make application edits under `web/`; the workflow replaces `docs/` from prepared source files.

## Verify

```sh
npm test
```

Tests check module/worker dependencies, every packaged HTTP resource against its decoded bytes, WebAssembly MIME types and the gameplay physics hash, uncompressed HTTP fallback, and basic server boundary handling. See `VALIDATION.md` for browser checks and size measurements.

## Source and attribution

This is an optimization of the existing Beckwith viewer, not the separate car-soccer arena project. Original map, car, ball, and texture assets were extracted locally from Rocket League. Their rights remain with their owners. This package does not apply a new blanket license to those assets.

Recovered shader JavaScript and editable application JavaScript are included. The native physics dependency is shipped as a verified WebAssembly binary with build metadata; the original Psyonix engine source and a reproducible native C++ build are not included. RocketSim is an independent simulation, not Rocket League's original engine. Existing rendering reconstruction limitations remain, including some net/scenery artifacts and differences from Unreal lighting.

Existing third-party licenses and bot notices are preserved in `web/licenses`, `web/physics/THIRD-PARTY-NOTICES.txt`, `web/vendor`, and `web/assets/bot`.

## License

Original contributions by Malik Abuallatta are licensed under the
[MIT License](LICENSE). Third-party code, adaptations, dependencies, and assets
retain their existing licenses and notices. This license does not grant new
rights to third-party material.

Rocket League assets retain their owners’ rights. Bot models, their adapted
code, and shader adaptations retain the terms in `web/assets/bot/`,
`web/licenses/`, and the corresponding notices in `docs/`.
