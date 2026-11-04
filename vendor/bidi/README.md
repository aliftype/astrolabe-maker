# bidi

The [Unicode Bidirectional Algorithm](https://www.unicode.org/reports/tr9/) for WebAssembly: [unicode-bidi](https://github.com/servo/unicode-bidi) with the Unicode data of [ICU4X](https://github.com/unicode-org/icu4x).

This folder is built from `tools/bidi` with `npm run update-bidi`, which needs Rust, its `wasm32-unknown-unknown` target, wasm-pack and wasm-opt. To move to a new Unicode version, update `tools/bidi/Cargo.lock` with `cargo update` and rebuild.

## Licences

`tools/bidi` is under the GPL, like the rest of the app. The WebAssembly module also contains these crates:

- `icu_collections`, `icu_locale_core`, `icu_properties`, `icu_properties_data`, `icu_provider`, `litemap`, `potential_utf`, `tinystr`, `writeable`, `yoke`, `zerofrom`, `zerotrie` and `zerovec`, under the Unicode License v3, in `LICENSE-UNICODE`.
- `cfg-if`, `once_cell`, `stable_deref_trait`, `unicode-bidi`, `utf8_iter`, `utf_types`, `wasm-bindgen` and `wasm-bindgen-shared`, under the MIT License or the Apache License 2.0. They are used here under the Apache License 2.0, in `LICENSE-APACHE`.
- `unicode-ident`, under the MIT License or the Apache License 2.0, and the Unicode License v3 for its data.
