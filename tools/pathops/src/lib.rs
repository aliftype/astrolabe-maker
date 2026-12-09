use std::collections::HashMap;

use kurbo::{
    BezPath, Cap, CubicBez, Join, Line, ParamCurve, ParamCurveNearest, PathEl, PathSeg, Point, QuadBez, Rect, Shape,
    Stroke, StrokeOpts, Vec2,
};
use linesweeper::topology::{BinaryWindingNumber, Topology};
use linesweeper::FillRule;
use wasm_bindgen::prelude::*;

/// Default tolerance for treating a point on a line as lying on a region's edge.
const ON_EDGE: f64 = 0.01;

/// Maximum deviation between a curve and its chords.
const FLATNESS: f64 = 0.001;

/// Band height for indexing edges. Smaller bands reduce the number of segments to test per point.
const BAND: f64 = 5.0;

/// Limit segment length to reduce the number of candidate edges per segment.
const PIECE: f64 = 20.0;

/// Discard degenerate contours that linesweeper can return.
const MIN_AREA: f64 = 1e-6;

fn fill_rule(is_even_odd: bool) -> FillRule {
    if is_even_odd {
        FillRule::EvenOdd
    } else {
        FillRule::NonZero
    }
}

/// Close each subpath as SVG does for fills.
fn closed_paths(data: &str) -> Result<BezPath, JsError> {
    let mut result = BezPath::new();
    for el in BezPath::from_svg(data)? {
        let is_open = !matches!(result.elements().last(), None | Some(PathEl::ClosePath));
        if is_open && matches!(el, PathEl::MoveTo(_)) {
            result.close_path();
        }
        result.push(el);
    }
    if !matches!(result.elements().last(), None | Some(PathEl::ClosePath)) {
        result.close_path();
    }
    Ok(result)
}

/// Apply `is_kept` to each region's membership in the two fills. Close open subpaths before filling. Wind outer
/// contours clockwise and holes anticlockwise so either fill rule gives the same result.
fn operate(
    a: &str,
    a_is_even_odd: bool,
    b: &str,
    b_is_even_odd: bool,
    is_kept: impl Fn(bool, bool) -> bool,
) -> Result<String, JsError> {
    let (a, b) = (closed_paths(a)?, closed_paths(b)?);
    // Match the tolerance used by linesweeper's binary_op.
    let bbox = a.bounding_box().union(b.bounding_box());
    let size = [bbox.min_x(), bbox.min_y(), bbox.max_x(), bbox.max_y()]
        .iter()
        .fold(0.0_f64, |size, value| size.max(value.abs()));
    let eps = (size * f64::EPSILON * 64.0).max(1e-6);
    let topology = Topology::<BinaryWindingNumber>::from_paths_binary(&a, &b, eps)
        .map_err(|_| JsError::new("a path is not closed"))?;
    let (rule_a, rule_b) = (fill_rule(a_is_even_odd), fill_rule(b_is_even_odd));
    let contours =
        topology.contours(|winding| is_kept(rule_a.is_inside(winding.shape_a), rule_b.is_inside(winding.shape_b)));
    let paths = contours.contours().filter(|contour| contour.path.area().abs() > MIN_AREA);
    Ok(paths.map(|contour| contour.path.to_svg()).collect::<Vec<_>>().join(" "))
}

/// Union of two SVG paths with independent fill rules.
#[wasm_bindgen]
pub fn unite(a: &str, a_is_even_odd: bool, b: &str, b_is_even_odd: bool) -> Result<String, JsError> {
    operate(a, a_is_even_odd, b, b_is_even_odd, |is_in_a, is_in_b| is_in_a || is_in_b)
}

/// Intersection of two SVG paths with independent fill rules.
#[wasm_bindgen]
pub fn intersect(a: &str, a_is_even_odd: bool, b: &str, b_is_even_odd: bool) -> Result<String, JsError> {
    operate(a, a_is_even_odd, b, b_is_even_odd, |is_in_a, is_in_b| is_in_a && is_in_b)
}

/// Subtract the second SVG path from the first, respecting each fill rule.
#[wasm_bindgen]
pub fn subtract(a: &str, a_is_even_odd: bool, b: &str, b_is_even_odd: bool) -> Result<String, JsError> {
    operate(a, a_is_even_odd, b, b_is_even_odd, |is_in_a, is_in_b| is_in_a && !is_in_b)
}

/// Band containing this y coordinate.
fn band_of(y: f64) -> i64 {
    (y / BAND).floor() as i64
}

/// Approximate the boundary or lines with segments. Count points within the tolerance as lying on the edge. Index
/// segments by horizontal band.
struct Edge {
    tolerance: f64,
    cut_at_clearance: bool,
    bands: HashMap<i64, Vec<Line>>,
}

impl Edge {
    /// Build a boundary from closed paths.
    fn new(region: &BezPath, clearance: Option<f64>) -> Self {
        let mut edge = Self {
            tolerance: clearance.unwrap_or(ON_EDGE),
            cut_at_clearance: clearance.is_some_and(|width| width > 0.0),
            bands: HashMap::new(),
        };
        edge.add(region);
        edge
    }

    /// Adds paths to the edge.
    fn add(&mut self, paths: &BezPath) {
        let (tolerance, bands) = (self.tolerance, &mut self.bands);
        let (mut start, mut last) = (Point::ZERO, Point::ZERO);
        kurbo::flatten(paths.iter(), FLATNESS, |el| {
            let end = match el {
                PathEl::MoveTo(point) => {
                    (start, last) = (point, point);
                    return;
                }
                PathEl::LineTo(point) => point,
                _ => start,
            };
            let piece = Line::new(last, end);
            last = end;
            if piece.p0 != piece.p1 {
                let (top, bottom) = (piece.p0.y.min(piece.p1.y), piece.p0.y.max(piece.p1.y));
                for band in band_of(top - tolerance)..=band_of(bottom + tolerance) {
                    bands.entry(band).or_default().push(piece);
                }
            }
        });
    }

    /// A segment can appear once per band that intersects the query box.
    fn near(&self, bbox: Rect) -> impl Iterator<Item = Line> + '_ {
        let bands = (band_of(bbox.y0)..=band_of(bbox.y1)).filter_map(|band| self.bands.get(&band));
        bands.flatten().copied().filter(move |piece| {
            let own = Rect::from_points(piece.p0, piece.p1);
            own.x0 <= bbox.x1 && own.x1 >= bbox.x0 && own.y0 <= bbox.y1 && own.y1 >= bbox.y0
        })
    }

    fn has(&self, point: Point) -> bool {
        let (pieces, tolerance_squared) = (self.bands.get(&band_of(point.y)), self.tolerance * self.tolerance);
        pieces
            .is_some_and(|pieces| pieces.iter().any(|piece| piece.nearest(point, 0.0).distance_sq < tolerance_squared))
    }

    /// Test containment with the nonzero winding rule.
    fn surrounds(&self, point: Point) -> bool {
        let mut winding = 0;
        for Line { p0, p1 } in self.bands.get(&band_of(point.y)).into_iter().flatten() {
            // The piece crosses the horizontal ray from the point to the right.
            let crosses = (p0.y <= point.y) != (p1.y <= point.y);
            if crosses && p0.x + (point.y - p0.y) / (p1.y - p0.y) * (p1.x - p0.x) > point.x {
                winding += if p1.y > p0.y { 1 } else { -1 };
            }
        }
        winding != 0
    }
}

/// Splits a curve at the sides of an edge's clearance strip and at the disks around its endpoints.
fn clearance_cuts(curve: PathSeg, edge: Line, radius: f64, mut cut: impl FnMut(f64)) {
    let direction = (edge.p1 - edge.p0).normalize();
    let normal = Vec2::new(-direction.y, direction.x) * radius;
    for side in [edge + normal, edge - normal] {
        for hit in curve.intersect_line(side) {
            cut(hit.segment_t.clamp(0.0, 1.0));
        }
    }
    // The chord approximates this piece of the engraving to within FLATNESS.
    let delta = curve.end() - curve.start();
    let length = delta.hypot();
    if length == 0.0 {
        return;
    }
    let unit = delta / length;
    for end in [edge.p0, edge.p1] {
        let to_end = end - curve.start();
        let distance = unit.cross(to_end).abs();
        if distance < radius {
            let along = unit.dot(to_end);
            let half = ((radius - distance) * (radius + distance)).sqrt();
            for t in [(along - half) / length, (along + half) / length] {
                if (0.0..=1.0).contains(&t) {
                    cut(t);
                }
            }
        }
    }
}

/// Group segments by subpath and track which subpaths close.
fn subpaths(path: &BezPath) -> Vec<(Vec<PathSeg>, bool)> {
    let mut result: Vec<(Vec<PathSeg>, bool)> = Vec::new();
    let (mut start, mut last) = (Point::ZERO, Point::ZERO);
    for el in path.iter() {
        let segment = match el {
            PathEl::MoveTo(point) => {
                (start, last) = (point, point);
                result.push((Vec::new(), false));
                continue;
            }
            PathEl::LineTo(p1) => PathSeg::Line(Line::new(last, p1)),
            PathEl::QuadTo(p1, p2) => PathSeg::Quad(QuadBez::new(last, p1, p2)),
            PathEl::CurveTo(p1, p2, p3) => PathSeg::Cubic(CubicBez::new(last, p1, p2, p3)),
            PathEl::ClosePath => PathSeg::Line(Line::new(last, start)),
        };
        let Some((segments, is_closed)) = result.last_mut() else {
            continue;
        };
        // Skip the closing segment if the endpoint already matches the start.
        if el != PathEl::ClosePath || last != start {
            segments.push(segment);
        }
        last = segment.end();
        if el == PathEl::ClosePath {
            *is_closed = true;
            // Without a move, the next subpath starts at the closing point.
            result.push((Vec::new(), false));
        }
    }
    result
}

/// Subdivide evenly so each chord is at most PIECE long and deviates from the curve by at most FLATNESS.
fn steps_of(segment: PathSeg) -> usize {
    let CubicBez { p0, p1, p2, p3 } = segment.to_cubic();
    // The second differences of the control points limit the distance between a chord and the curve.
    let bend = ((p0 - p1) + (p2 - p1)).hypot().max(((p1 - p2) + (p3 - p2)).hypot());
    let length = (p1 - p0).hypot() + (p2 - p1).hypot() + (p3 - p2).hypot();
    (0.75 * bend / FLATNESS).sqrt().max(length / PIECE).ceil().max(1.0) as usize
}

/// Extend the last stretch if it is contiguous. Otherwise start a new one.
fn keep(stretches: &mut Vec<BezPath>, continues: bool, piece: PathSeg) {
    if !continues {
        stretches.push(BezPath::from_vec(vec![PathEl::MoveTo(piece.start())]));
    }
    let stretch = stretches.last_mut().unwrap();
    match piece {
        PathSeg::Line(line) => stretch.line_to(line.p1),
        PathSeg::Quad(quad) => stretch.quad_to(quad.p1, quad.p2),
        PathSeg::Cubic(cubic) => stretch.curve_to(cubic.p1, cubic.p2, cubic.p3),
    }
}

/// Split the subpath wherever it crosses, touches or leaves the boundary. Keep the requested portions inside,
/// outside or on the boundary. Preserve connected segments and uncut curves.
///
/// Apply the minimum length only to fragments of cut paths. Keep intact short paths such as dots unless they have
/// zero length.
fn stretches_in(
    segments: Vec<PathSeg>,
    is_closed: bool,
    edge: &Edge,
    inside: bool,
    outside: bool,
    on_edge: bool,
    minimum_length: f64,
) -> Vec<BezPath> {
    let start = segments.first().map(|segment| PathEl::MoveTo(segment.start()));
    // Extend the last stretch until a segment is discarded.
    let mut stretches: Vec<BezPath> = Vec::new();
    let (mut is_open, mut is_whole) = (false, true);
    for segment in segments {
        // Cut parameters from 0 at the start to 1 at the end.
        let mut cuts = vec![0.0, 1.0];
        let steps = steps_of(segment);
        for step in 0..steps {
            let (from, to) = (step as f64 / steps as f64, (step + 1) as f64 / steps as f64);
            if edge.cut_at_clearance {
                let curve = segment.subsegment(from..to);
                for piece in edge.near(curve.bounding_box().inflate(edge.tolerance, edge.tolerance)) {
                    clearance_cuts(curve, piece, edge.tolerance, |t| cuts.push(from + t * (to - from)));
                }
                continue;
            }
            let chord = Line::new(segment.eval(from), segment.eval(to));
            for piece in edge.near(Rect::from_points(chord.p0, chord.p1).inflate(edge.tolerance, edge.tolerance)) {
                let crossings = PathSeg::Line(chord).intersect_line(piece);
                cuts.extend(crossings.iter().map(|crossing| from + crossing.segment_t.clamp(0.0, 1.0) * (to - from)));
                // A segment can meet or leave the boundary at an endpoint without crossing it.
                for point in [piece.p0, piece.p1] {
                    let nearest = chord.nearest(point, 0.0);
                    if nearest.distance_sq < edge.tolerance * edge.tolerance {
                        cuts.push(from + nearest.t * (to - from));
                    }
                }
            }
        }
        cuts.sort_by(f64::total_cmp);
        // Keep the original segment when the cuts coincide with both endpoints.
        let part = |from: f64, to: f64| {
            if from < 1e-9 && to > 1.0 - 1e-9 {
                segment
            } else {
                segment.subsegment(from..to)
            }
        };
        // First cut in the pending stretch.
        let mut kept_from = None;
        for cut in cuts.windows(2) {
            if cut[1] - cut[0] < 1e-9 {
                continue;
            }
            let middle = segment.eval((cut[0] + cut[1]) / 2.0);
            let is_kept = if edge.has(middle) {
                on_edge
            } else if edge.surrounds(middle) {
                inside
            } else {
                outside
            };
            if is_kept {
                kept_from.get_or_insert(cut[0]);
            } else {
                if let Some(from) = kept_from.take() {
                    keep(&mut stretches, is_open, part(from, cut[0]));
                }
                (is_open, is_whole) = (false, false);
            }
        }
        if let Some(from) = kept_from {
            keep(&mut stretches, is_open, part(from, 1.0));
            is_open = true;
        }
    }
    if is_closed && is_whole && !stretches.is_empty() {
        stretches[0].close_path();
    } else if is_closed && is_open && stretches.len() > 1 && stretches[0].elements().first() == start.as_ref() {
        // Join the final and initial stretches of a closed subpath.
        let first = stretches.remove(0);
        stretches.last_mut().unwrap().extend(first.iter().skip(1));
    }
    let shortest = if is_whole { 0.0 } else { minimum_length };
    stretches.retain(|stretch| stretch.perimeter(FLATNESS) > shortest);
    stretches
}

/// Clip SVG lines to the inside, outside or boundary of a region using the nonzero fill rule. An explicit tolerance
/// sets the distance from the edge. The default ON_EDGE absorbs rounding errors at intersections.
///
/// The minimum length applies only to cut fragments. By default, keep every nonzero fragment.
#[wasm_bindgen(js_name = linesIn)]
pub fn lines_in(
    lines: &str,
    region: &str,
    inside: bool,
    outside: bool,
    on_edge: bool,
    tolerance: Option<f64>,
    minimum_length: Option<f64>,
) -> Result<String, JsError> {
    let edge = Edge::new(&BezPath::from_svg(region)?, tolerance);
    let lines = BezPath::from_svg(lines)?;
    let mut result = BezPath::new();
    for (segments, is_closed) in subpaths(&lines) {
        result.extend(
            stretches_in(segments, is_closed, &edge, inside, outside, on_edge, minimum_length.unwrap_or(0.0))
                .into_iter()
                .flatten(),
        );
    }
    Ok(result.to_svg())
}

/// Keep each stretch of line once. Skip segments that overlap earlier lines or the paths already drawn.
#[wasm_bindgen(js_name = linesOnce)]
pub fn lines_once(lines: &str, before: &str) -> Result<String, JsError> {
    let lines = BezPath::from_svg(lines)?;
    let (mut drawn, mut result) = (Edge::new(&BezPath::from_svg(before)?, None), BezPath::new());
    for (segments, is_closed) in subpaths(&lines) {
        for stretch in stretches_in(segments, is_closed, &drawn, true, true, false, 0.0) {
            drawn.add(&stretch);
            result.extend(stretch);
        }
    }
    Ok(result.to_svg())
}

/// Outline the stroke with butt caps and miter joins up to the given limit.
#[wasm_bindgen(js_name = strokeOutline)]
pub fn stroke_outline(lines: &str, width: f64, miter_limit: f64) -> Result<String, JsError> {
    let style = Stroke::new(width).with_caps(Cap::Butt).with_join(Join::Miter).with_miter_limit(miter_limit);
    Ok(kurbo::stroke(BezPath::from_svg(lines)?, &style, &StrokeOpts::default(), FLATNESS).to_svg())
}

/// Apply the dash pattern and offset to the SVG paths.
#[wasm_bindgen]
pub fn dashes(lines: &str, pattern: &[f64], offset: f64) -> Result<String, JsError> {
    let lines = BezPath::from_svg(lines)?;
    let mut result = BezPath::new();
    // Tiny dash lengths can produce excessive output or stop advancing at floating-point precision.
    for (index, element) in kurbo::dash(lines.iter(), offset, pattern).enumerate() {
        if index == 100_000 {
            return Err(JsError::new(
                "The dash pattern produces too many path segments",
            ));
        }
        result.push(element);
    }
    Ok(result.to_svg())
}

/// Approximate each curve with straight segments within the given tolerance.
#[wasm_bindgen]
pub fn flatten(paths: &str, tolerance: f64) -> Result<String, JsError> {
    let mut result = BezPath::new();
    kurbo::flatten(BezPath::from_svg(paths)?, tolerance, |el| result.push(el));
    Ok(result.to_svg())
}

/// Start at the subpath nearest the origin, then choose the nearest available endpoint. Reverse open subpaths as
/// needed. Cut closed paths inside a bounding box before its enclosing outline.
#[wasm_bindgen]
pub fn order(paths: &str) -> Result<String, JsError> {
    let subpaths: Vec<BezPath> =
        BezPath::from_svg(paths)?.subpaths().map(|elements| BezPath::from_vec(elements.to_vec())).collect();
    // The bounding box of each closed subpath.
    let boxes: Vec<Option<Rect>> = subpaths
        .iter()
        .map(|subpath| (subpath.elements().last() == Some(&PathEl::ClosePath)).then(|| subpath.bounding_box()))
        .collect();
    // Returns whether a closed subpath is inside the bounding box of another closed subpath.
    let is_inside = |inner: usize, outer: usize| match (boxes[inner], boxes[outer]) {
        (Some(a), Some(b)) => a.x0 > b.x0 && a.y0 > b.y0 && a.x1 < b.x1 && a.y1 < b.y1,
        _ => false,
    };
    let count = subpaths.len();
    // Number of unprocessed closed subpaths within each bounding box.
    let mut remaining_inner: Vec<usize> =
        (0..count).map(|outer| (0..count).filter(|&inner| is_inside(inner, outer)).count()).collect();
    let mut is_done = vec![false; count];
    let (mut at, mut result) = (Point::ZERO, BezPath::new());
    for _ in 0..count {
        // Squared distance, index and orientation of the nearest eligible subpath.
        let mut nearest: Option<(f64, usize, bool)> = None;
        for (i, subpath) in subpaths.iter().enumerate().filter(|&(i, _)| !is_done[i] && remaining_inner[i] == 0) {
            let elements = subpath.elements();
            // ClosePath ends at the start of the subpath without an explicit endpoint.
            let ends = [(elements[0].end_point(), false), (elements.last().and_then(PathEl::end_point), true)];
            for (end, is_reversed) in ends {
                let Some(end) = end else { continue };
                let distance = at.distance_squared(end);
                if nearest.is_none_or(|(nearest, ..)| distance < nearest) {
                    nearest = Some((distance, i, is_reversed));
                }
            }
        }
        let (_, i, is_reversed) = nearest.unwrap();
        is_done[i] = true;
        for outer in 0..count {
            if is_inside(i, outer) {
                remaining_inner[outer] -= 1;
            }
        }
        let subpath = if is_reversed { subpaths[i].reverse_subpaths() } else { subpaths[i].clone() };
        let elements = subpath.elements();
        // A closed subpath ends at its start.
        at = elements.last().and_then(PathEl::end_point).or(elements[0].end_point()).unwrap();
        result.extend(subpath);
    }
    Ok(result.to_svg())
}
