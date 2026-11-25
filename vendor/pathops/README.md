# pathops

Operations on paths in SVG path data, for WebAssembly:

- The union, the intersection and the difference of two sets of closed paths, each set with its own fill rule. These are the operations of [linesweeper](https://github.com/jneem/linesweeper).
- The pieces of lines that are inside a region, outside it, or along its edge. The lines are cut where they cross the edge of the region, with the curve functions of [kurbo](https://github.com/linebender/kurbo).
- Lines with each stretch once: a piece of a line that runs along a line before it is left out, with the same cuts.
- The outline of the stroke of lines, from kurbo.
- The dashes that a dash pattern draws along lines, from kurbo.
- Paths with each curve as straight pieces, from kurbo.

This folder is built from `tools/pathops` with `npm run update-pathops`, which needs Rust, its `wasm32-unknown-unknown` target, wasm-pack and wasm-opt.

## Licences

`tools/pathops` is under the GPL, like the rest of the app. The WebAssembly module also contains these crates:

- `arrayvec`, `cfg-if`, `kurbo`, `linesweeper`, `polycool`, `rustc-hash`, `serde`, `serde_core`, `smallvec`, `wasm-bindgen` and `wasm-bindgen-shared`, under the MIT License or the Apache License 2.0. They are used here under the Apache License 2.0, in `LICENSE-APACHE`.
- `unicode-ident`, under the MIT License or the Apache License 2.0, and the Unicode License v3 for its data, in `LICENSE-UNICODE`.
