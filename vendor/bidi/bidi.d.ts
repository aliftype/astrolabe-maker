/* tslint:disable */
/* eslint-disable */

/**
 * Returns the runs of one level in visual order, each as its start, end and level, in UTF-16 code units.
 * The base level is 0 or 1, or undefined for the first strong character.
 */
export function bidiRuns(text: string, base_level?: number | null): Uint32Array;

/**
 * Returns logical script runs as start, end and ISO 15924 tag, with offsets in UTF-16 code units.
 * The tag packs its four ASCII bytes into a big-endian u32. Common-only text uses Zyyy.
 * Common and Inherited characters follow their surrounding script; paired punctuation follows its opener.
 */
export function scriptRuns(text: string): Uint32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly bidiRuns: (a: number, b: number, c: number) => [number, number];
    readonly scriptRuns: (a: number, b: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
