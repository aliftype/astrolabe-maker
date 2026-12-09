/* tslint:disable */
/* eslint-disable */

/**
 * Returns the SVG path data of the dashes that a dash pattern draws along lines, from an offset into the pattern.
 */
export function dashes(lines: string, pattern: Float64Array | number[], offset: number): string;

/**
 * Returns the SVG path data of paths with each curve as straight pieces, which stay within a distance of the curve.
 */
export function flatten(paths: string, tolerance: number): string;

/**
 * Returns the SVG path data of the intersection of two sets of paths, each filled by its own rule.
 */
export function intersect(a: string, a_is_even_odd: boolean, b: string, b_is_even_odd: boolean): string;

/**
 * Returns the SVG path data of the pieces of lines that are in the wanted places: inside a region, outside it, or
 * along its edge. The region is a set of closed paths, filled by the nonzero rule. A point on a line counts as being on
 * the edge when it is within the tolerance. An explicit tolerance clips at that distance from the edge. By default,
 * ON_EDGE accounts for rounding at geometric intersections. The optional minimum length applies only to
 * fragments of cut subpaths; by default, every nonzero fragment is kept.
 */
export function linesIn(lines: string, region: string, inside: boolean, outside: boolean, on_edge: boolean, tolerance?: number | null, minimum_length?: number | null): string;

/**
 * Returns the SVG path data of lines with each stretch there once: a piece of a line that runs along a line before
 * it, or along one of the lines drawn before them all, is left out.
 */
export function linesOnce(lines: string, before: string): string;

/**
 * Returns SVG path data with subpaths ordered to reduce travel between them. The first subpath starts nearest
 * the origin, and each subsequent subpath starts nearest the previous endpoint. Open subpaths may be reversed.
 * Closed subpaths follow the closed subpaths within their bounding boxes, so holes are cut before outer outlines.
 */
export function order(paths: string): string;

/**
 * Returns the SVG path data of the outline of the stroke of lines: a stroke of a width with butt ends, and with
 * pointed joins up to a miter limit.
 */
export function strokeOutline(lines: string, width: number, miter_limit: number): string;

/**
 * Returns the SVG path data of the first set of paths without the second set, each filled by its own rule.
 */
export function subtract(a: string, a_is_even_odd: boolean, b: string, b_is_even_odd: boolean): string;

/**
 * Returns the SVG path data of the union of two sets of paths, each filled by its own rule.
 */
export function unite(a: string, a_is_even_odd: boolean, b: string, b_is_even_odd: boolean): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly dashes: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly flatten: (a: number, b: number, c: number) => [number, number, number, number];
    readonly intersect: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly linesIn: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
    readonly linesOnce: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly order: (a: number, b: number) => [number, number, number, number];
    readonly strokeOutline: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly subtract: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly unite: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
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
