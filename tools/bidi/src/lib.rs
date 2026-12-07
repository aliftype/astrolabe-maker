use icu_properties::{
    props::{BidiClass, BidiMirroringGlyph, BidiPairedBracketType, Script},
    script::ScriptWithExtensions,
    CodePointMapData, PropertyNamesShort,
};
use unicode_bidi::{utf16::BidiInfo, Level};
use wasm_bindgen::prelude::*;

/// Return each bidirectional run's UTF-16 start and end offsets and embedding level in visual order. Omit the base
/// level to infer it from the first strong character.
#[wasm_bindgen(js_name = bidiRuns)]
pub fn bidi_runs(text: &str, base_level: Option<u8>) -> Vec<u32> {
    let text: Vec<u16> = text.encode_utf16().collect();
    let map = CodePointMapData::<BidiClass>::new();
    let info =
        BidiInfo::new_with_data_source(&map, &text, base_level.and_then(|it| Level::new(it).ok()));
    let mut runs = Vec::new();
    for para in &info.paragraphs {
        let (levels, visual) = info.visual_runs(para, para.range.clone());
        for run in visual {
            runs.extend([
                run.start as u32,
                run.end as u32,
                levels[run.start].number() as u32,
            ]);
        }
    }
    runs
}

fn is_specific(script: Script) -> bool {
    script != Script::Common && script != Script::Inherited
}

fn bracket_pair(ch: char) -> Option<(bool, char)> {
    // Raqim includes these quotation pairs in addition to Unicode's BidiBrackets data.
    match ch {
        '«' => return Some((true, '»')),
        '»' => return Some((false, '«')),
        '‘' => return Some((true, '’')),
        '’' => return Some((false, '‘')),
        '“' => return Some((true, '”')),
        '”' => return Some((false, '“')),
        '‹' => return Some((true, '›')),
        '›' => return Some((false, '‹')),
        _ => {}
    }
    let pair = CodePointMapData::<BidiMirroringGlyph>::new().get(ch);
    let mirror = pair.mirroring_glyph?;
    match pair.paired_bracket_type {
        BidiPairedBracketType::Open => Some((true, mirror)),
        BidiPairedBracketType::Close => Some((false, mirror)),
        _ => None,
    }
}

/// Return script runs in logical order with UTF-16 start and end offsets. Pack each four-byte ISO 15924 tag into a
/// big-endian u32. Common and Inherited characters follow the surrounding script. Paired punctuation follows its
/// opener. Use Zyyy for text consisting entirely of Common characters.
#[wasm_bindgen(js_name = scriptRuns)]
pub fn script_runs(text: &str) -> Vec<u32> {
    // Adapted from Raqim's src/engine/unicode.ts scriptRuns:
    // https://github.com/aliftype/raqim/blob/main/src/engine/unicode.ts
    let scripts = ScriptWithExtensions::new();
    let bidi = CodePointMapData::<BidiClass>::new();
    let names = PropertyNamesShort::<Script>::new();
    let mut resolved = vec![Script::Common; text.encode_utf16().count()];
    let mut open: Vec<(usize, char)> = Vec::new();
    let mut pending_common = Vec::new();
    let mut running_script = Script::Common;
    let mut run_start = 0;
    let mut offset = 0;
    let mut runs = Vec::new();
    let mut append_run = |start: usize, end: usize, script: Script| {
        let tag = names
            .get_locale_script(script)
            .map(|name| name.into_raw())
            .unwrap_or(*b"Zzzz");
        runs.extend([start as u32, end as u32, u32::from_be_bytes(tag)]);
    };

    for ch in text.chars() {
        let next = offset + ch.len_utf16();
        let assign_to = match bracket_pair(ch) {
            Some((false, mirror)) => {
                while open.last().is_some_and(|(_, ch)| *ch != mirror) {
                    open.pop();
                }
                let opener_script = open
                    .pop()
                    .map(|(at, _)| resolved[at])
                    .unwrap_or(Script::Common);
                if is_specific(opener_script) {
                    opener_script
                } else {
                    running_script
                }
            }
            Some((true, _)) => {
                open.push((offset, ch));
                running_script
            }
            None => {
                let script = scripts.get_script_val(ch);
                if is_specific(script) {
                    script
                } else {
                    running_script
                }
            }
        };
        if is_specific(assign_to) {
            if !is_specific(running_script) {
                running_script = assign_to;
                for at in pending_common.drain(..) {
                    resolved[at] = assign_to;
                }
            } else if assign_to != running_script {
                append_run(run_start, offset, running_script);
                run_start = offset;
                running_script = assign_to;
                pending_common.clear();
            }
        } else {
            pending_common.push(offset);
        }
        resolved[offset..next].fill(assign_to);
        offset = next;

        // Raqim receives one paragraph at a time. This API also accepts text containing paragraph separators.
        if bidi.get(ch) == BidiClass::ParagraphSeparator {
            append_run(run_start, offset, running_script);
            run_start = offset;
            running_script = Script::Common;
            pending_common.clear();
            open.clear();
        }
    }
    if run_start < offset {
        append_run(run_start, offset, running_script);
    }
    runs
}

#[cfg(test)]
mod tests {
    use super::*;

    fn assert_runs(text: &str, expected: &[(&str, &str)]) {
        let utf16: Vec<_> = text.encode_utf16().collect();
        let runs = script_runs(text);
        let (ranges, remainder) = runs.as_chunks::<3>();
        assert!(remainder.is_empty());
        let actual: Vec<_> = ranges
            .iter()
            .map(|run| {
                (
                    String::from_utf16(&utf16[run[0] as usize..run[1] as usize]).unwrap(),
                    String::from_utf8(run[2].to_be_bytes().to_vec()).unwrap(),
                )
            })
            .collect();
        let expected: Vec<_> = expected
            .iter()
            .map(|(text, script)| (text.to_string(), script.to_string()))
            .collect();
        assert_eq!(actual, expected);
    }

    #[test]
    fn separates_scripts_with_the_same_direction() {
        assert_runs("ירושלים القدس", &[("ירושלים ", "Hebr"), ("القدس", "Arab")]);
        assert_runs("القدس ירושלים", &[("القدس ", "Arab"), ("ירושלים", "Hebr")]);
        assert_runs("Delhi दिल्ली", &[("Delhi ", "Latn"), ("दिल्ली", "Deva")]);
    }

    #[test]
    fn uses_primary_script_and_resolves_common_characters_like_raqim() {
        assert_runs("aーあ", &[("aー", "Latn"), ("あ", "Hira")]);
        assert_runs("カータカナ", &[("カータカナ", "Kana")]);
        assert_runs("ܐـܒ", &[("ܐـܒ", "Syrc")]);
        assert_runs("ー", &[("ー", "Zyyy")]);
        assert_runs("ـ", &[("ـ", "Zyyy")]);
    }

    #[test]
    fn distinguishes_inherited_marks_from_script_specific_marks() {
        assert_runs("a\u{64e}β", &[("a\u{64e}", "Latn"), ("β", "Grek")]);
        assert_runs(
            "a\u{5b0}β",
            &[("a", "Latn"), ("\u{5b0}", "Hebr"), ("β", "Grek")],
        );
        assert_runs("◌\u{5b0}β", &[("◌\u{5b0}", "Hebr"), ("β", "Grek")]);
        assert_runs("a\u{e0100}β", &[("a\u{e0100}", "Latn"), ("β", "Grek")]);
    }

    #[test]
    fn keeps_paired_brackets_in_the_enclosing_script() {
        assert_runs(
            "a (β) z",
            &[("a (", "Latn"), ("β", "Grek"), (") z", "Latn")],
        );
        assert_runs(
            "a 〈β〉 z",
            &[("a 〈", "Latn"), ("β", "Grek"), ("〉 z", "Latn")],
        );
        assert_runs("〈القدس〉", &[("〈القدس〉", "Arab")]);
        assert_runs(
            "a (β [क]) z",
            &[
                ("a (", "Latn"),
                ("β [", "Grek"),
                ("क", "Deva"),
                ("]", "Grek"),
                (") z", "Latn"),
            ],
        );
    }

    #[test]
    fn handles_raqims_four_quotation_pairs() {
        for (open, close) in [('«', '»'), ('‘', '’'), ('“', '”'), ('‹', '›')] {
            let text = format!("a {open}β{close} z");
            assert_runs(
                &text,
                &[
                    (&format!("a {open}"), "Latn"),
                    ("β", "Grek"),
                    (&format!("{close} z"), "Latn"),
                ],
            );
        }
    }

    #[test]
    fn pops_mismatched_openers_like_raqim() {
        assert_runs(
            "a (β]γ) z",
            &[("a (", "Latn"), ("β]γ) ", "Grek"), ("z", "Latn")],
        );
        assert_runs(")Hello", &[(")Hello", "Latn")]);
        assert_runs("(]", &[("(]", "Zyyy")]);
    }

    #[test]
    fn resolves_leading_common_text_when_the_first_script_is_known() {
        assert_runs("ー(β)カ", &[("ー(β)", "Grek"), ("カ", "Kana")]);
        assert_runs("ـ(א)ܐ", &[("ـ(א)", "Hebr"), ("ܐ", "Syrc")]);
    }

    #[test]
    fn resets_context_between_paragraphs() {
        assert_runs("a (\nβ)", &[("a (\n", "Latn"), ("β)", "Grek")]);
        assert_runs("א\n123", &[("א\n", "Hebr"), ("123", "Zyyy")]);
        assert_runs("a\nーあ", &[("a\n", "Latn"), ("ーあ", "Hira")]);
        assert_runs("א\n\u{301}a", &[("א\n", "Hebr"), ("\u{301}a", "Latn")]);
    }

    #[test]
    fn uses_utf16_offsets_and_keeps_surrogate_pairs_whole() {
        assert_eq!(
            script_runs("𐓐a"),
            [
                0,
                2,
                u32::from_be_bytes(*b"Osge"),
                2,
                3,
                u32::from_be_bytes(*b"Latn")
            ]
        );
    }

    #[test]
    fn handles_common_only_and_empty_text() {
        assert_runs("123 (😀)", &[("123 (😀)", "Zyyy")]);
        assert_runs("\u{64e}", &[("\u{64e}", "Zyyy")]);
        assert!(script_runs("").is_empty());
    }
}
