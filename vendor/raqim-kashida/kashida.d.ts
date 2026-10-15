/* tslint:disable */
/* eslint-disable */

/**
 * An opaque handle over a compiled pattern set.
 */
export class CompiledPatternSet {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
}

/**
 * The built-in pattern set of that name, or `undefined` if there is none.
 * `builtinPatternSetNames` lists the names.
 */
export function builtinPatternSet(name: string): CompiledPatternSet | undefined;

/**
 * The names of the built-in pattern sets.
 */
export function builtinPatternSetNames(): string[];

/**
 * Compiles `.pat` pattern text into an opaque handle.
 */
export function compilePatternText(text: string): CompiledPatternSet;

/**
 * Returns `[cleaned: string, { index, priority }[]]`.
 */
export function findKashidaPoints(word: string, set: CompiledPatternSet, remove_existing_kashida: boolean): any;

/**
 * Whether `name` refers to a built-in pattern set, without compiling it.
 */
export function isBuiltinPatternSet(name: string): boolean;

/**
 * Returns joined run boundaries as UTF-16 code unit offsets.
 */
export function segmentJoinedRuns(text: string): Uint32Array;

/**
 * The version of the library.
 */
export function version(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_compiledpatternset_free: (a: number, b: number) => void;
    readonly builtinPatternSet: (a: number, b: number) => number;
    readonly builtinPatternSetNames: () => [number, number];
    readonly compilePatternText: (a: number, b: number) => [number, number, number];
    readonly findKashidaPoints: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly isBuiltinPatternSet: (a: number, b: number) => number;
    readonly segmentJoinedRuns: (a: number, b: number) => [number, number];
    readonly version: () => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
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
