use icu_properties::{props::BidiClass, CodePointMapData};
use unicode_bidi::{utf16::BidiInfo, Level};
use wasm_bindgen::prelude::*;

/// Return each bidirectional run's UTF-16 start and end offsets and embedding level in visual order. Omit the base
/// level to infer it from the first strong character.
#[wasm_bindgen(js_name = bidiRuns)]
pub fn bidi_runs(text: &str, base_level: Option<u8>) -> Vec<u32> {
    let text: Vec<u16> = text.encode_utf16().collect();
    let map = CodePointMapData::<BidiClass>::new();
    let info = BidiInfo::new_with_data_source(&map, &text, base_level.and_then(|it| Level::new(it).ok()));
    let mut runs = Vec::new();
    for para in &info.paragraphs {
        let (levels, visual) = info.visual_runs(para, para.range.clone());
        for run in visual {
            runs.extend([run.start as u32, run.end as u32, levels[run.start].number() as u32]);
        }
    }
    runs
}
