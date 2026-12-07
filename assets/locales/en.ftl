### The interface of the Astrolabe Maker.
### Messages with only attributes are used on elements with other content, such as icon buttons and labels
### containing inputs. .title provides the tooltip, which is also the accessible name of an element with no text of
### its own; .aria-label provides an accessible name that differs from it.

-app-name = Astrolabe Maker

app-title = { -app-name }

## Menus

menu-file = File
menu-file-open = Open…
menu-file-save = Save
# Variables:
#   $message (String) - why the settings file cannot be used
menu-file-open-error = The settings file cannot be used: { $message }
menu-file-export = Export…
menu-file-print-all = Print all
menu-file-print-current = Print current view
menu-presets = Predefined Astrolabes
menu-help = Help
menu-help-about = About
menu-help-program-help = Program Help
menu-help-resources = Astrolabe Resources
menu-help-assembly = Assembly Instructions
menu-model =
    .title = Show a 3D model that you can rotate, move and zoom
# The theme button shows the current theme; each click goes on to the next.
menu-theme-auto =
    .title = Automatic theme
menu-theme-light =
    .title = Light theme
menu-theme-dark =
    .title = Dark theme
menu-language =
    .title = Language
# The other languages are listed by their own names
menu-language-auto = Browser language

## Toolbar

toolbar-export-button =
    .title = Export
toolbar-print-all-button =
    .title = Print all
toolbar-print-current-button =
    .title = Print current view
toolbar-zoom-out-button =
    .title = Zoom out
toolbar-zoom-select =
    .aria-label = Zoom level
# Variables:
#   $zoom (Number) - the zoom factor of the pages, 1 for their actual size, written as a percentage
toolbar-zoom-level = { $zoom }
toolbar-zoom-in-button =
    .title = Zoom in
toolbar-zoom-to-fit-button =
    .title = Zoom to fit
toolbar-reset-rotation-button =
    .title = Reset rotation
toolbar-full-screen-button =
    .title = Full screen

## Tabs: each has a panel heading and an icon button

tab-astrolabe = Astrolabe
tab-astrolabe-button =
    .title = Astrolabe options
    .aria-label = { tab-astrolabe }
tab-front = Mater (front)
tab-front-button =
    .title = Mater (front) options
    .aria-label = { tab-front }
tab-back = Mater (back)
tab-back-button =
    .title = Mater (back) options
    .aria-label = { tab-back }
tab-plates = Plates
tab-plates-button =
    .title = Plates options
    .aria-label = { tab-plates }
tab-rete = Rete
tab-rete-button =
    .title = Rete options
    .aria-label = { tab-rete }
tab-rulers = Rulers
tab-rulers-button =
    .title = Rulers options
    .aria-label = { tab-rulers }
tab-variations = Astrolabe Variations
tab-variations-button =
    .title = Astrolabe Variations
    .aria-label = { tab-variations }
tab-quadrants = Quadrants
tab-quadrants-button =
    .title = Quadrants options
    .aria-label = { tab-quadrants }

## Location

location-name = Location
location-name-tooltip =
    .title = Name of location (optional)
location-coordinates = Coordinates
location-coordinates-tooltip =
    .title = Location Coordinates (DDMMSSH DDDMMSSH)
# Variables:
#   $coordinates (String) - example coordinates, such as 453025N 1204013W, formatted for the coordinates field
location-error = Enter coordinates as DDMMSSH DDDMMSSH, for example { $coordinates } ({ 45 }°{ 30 }′{ 25 }″N, { 120 }°{ 40 }′{ 13 }″W).
# Joins a place's name, region and country in the suggested place names, as in “Springfield, Illinois, United States”
place-separator = {", "}
# The coordinates field writes a coordinate as its degrees, minutes and seconds followed by its hemisphere: north,
# south, east or west, as in 453025N 1204013W.
# Variables:
#   $degrees (String) - the degrees, minutes and seconds, such as 453025
location-north = { $degrees }N
location-south = { $degrees }S
location-east = { $degrees }E
location-west = { $degrees }W

## Signature

signature-heading = Signature
signature-button =
    .title = { signature-heading }
signature-name = Name
signature-name-tooltip =
    .title = Name on astrolabe (optional)
signature-template = Template
signature-template-tooltip =
    .title = Wording of the signature, with {"{name}"}, {"{day}"}, {"{month}"} and {"{year}"} for the name and date
signature-stretch = Stretch to fill
signature-stretch-tooltip =
    .title = Stretch the Arabic words of each line to fill its space under the shadow squares
signature-calendar = Calendar
signature-calendar-tooltip =
    .title = Calendar used for the signature date
signature-calendar-gregorian = Gregorian
signature-calendar-hijri = Hijri
signature-hijri-adjustment = Hijri date adjustment
signature-hijri-adjustment-tooltip =
    .title = Days to add to the signature's Umm al-Qura date when local months begin on different days
signature-fonts-text =
    .title = Use the text font
signature-font = Font
signature-font-tooltip =
    .title = Font for the signature

## Inscriptions

inscriptions-heading = Inscriptions
inscriptions-button =
    .title = { inscriptions-heading }
inscriptions = Language
inscriptions-tooltip =
    .title = Language of the astrolabe's inscriptions
inscriptions-en = English
inscriptions-ar = Arabic
inscriptions-scale-numerals = Numbers on scales
inscriptions-scale-numerals-tooltip =
    .title = Numeral style used on the scales
inscriptions-scale-numerals-european = European
inscriptions-scale-numerals-arabic = Arabic-Indic
inscriptions-scale-numerals-abjad = Abjad
inscriptions-scale-numerals-abjad-single-letters = Abjad (single letters)
inscriptions-text-numerals = Numbers in text
inscriptions-text-numerals-tooltip =
    .title = Numeral style used in text, such as the plate's latitude
inscriptions-text-numerals-european = European
inscriptions-text-numerals-arabic = Arabic-Indic
inscriptions-text-numerals-abjad = Abjad
inscriptions-abjad-variant = Abjad variant
inscriptions-abjad-variant-tooltip =
    .title = Letter values of the abjad numerals, as in the East or in al-Andalus and the Maghrib
inscriptions-abjad-variant-mashriqi = Mashriqi
    .title = أبجد هوز حطي كلمن سعفص قرشت ثخذ ضظغ
inscriptions-abjad-variant-maghribi = Maghribi
    .title = أبجد هوز حطي كلمن صعفض قرست ثخذ ظغش
inscriptions-font = Font
inscriptions-font-tooltip =
    .title = Font for inscription text
inscriptions-font-file = Add a file…
inscriptions-font-error = The font cannot be used: { $message }
inscriptions-number-font = Number font
inscriptions-number-font-tooltip =
    .title = Font for inscription numbers
inscriptions-fallback-font =
    .title = Fallback font
inscriptions-fallback-font-add =
    .title = Add a fallback font
inscriptions-fallback-font-remove =
    .title = Remove the fallback font
inscriptions-font-features =
    .title = Font features
inscriptions-single-line-fonts = Single-line fonts
inscriptions-single-line-fonts-tooltip =
    .title = Use single-line versions of fonts where available, so the laser engraves text as lines

## Options for the parts of the instrument

parts-heading = Parts
parts-button =
    .title = { parts-heading }
parts-use-default =
    .title = Use the default value
parts-pin-diameter = Pin diameter (mm)
parts-material-thickness = Material thickness (mm)
parts-clearance = Clearance (mm)
parts-clearance-tooltip =
    .title = How much wider an opening is than the part that fits into it
parts-sheet-width = Sheet width (mm)
parts-sheet-width-tooltip =
    .title = The parts are packed within this width when exported to one file

## Options for all pages

pages-heading = Pages
pages-button =
    .title = { pages-heading }
pages-paper-size = Paper size
pages-paper-size-a4 = A4
pages-paper-size-letter = US Letter
pages-throne = Show throne
pages-registration-marks = Registration marks
pages-fill-shapes = Fill shapes
pages-fill-shapes-tooltip =
    .title = Fill the solid metal of each part

## The screen

screen-heading = Screen
screen-button =
    .title = { screen-heading }
screen-zoom-correction = Zoom correction factor (%)
screen-zoom-correction-tooltip =
    .title = Adjust the factor until the on-screen ruler matches a real ruler. This makes 100% zoom show pages at their actual size

## OpenType features

feature-stylistic-set = Stylistic Set { $number }
feature-character-variant = Character Variant { $number }
feature-aalt = Access All Alternates
feature-afrc = Alternative Fractions
feature-case = Case-Sensitive Forms
feature-cpct = Centered CJK Punctuation
feature-cpsp = Capital Spacing
feature-c2pc = Petite Capitals From Capitals
feature-c2sc = Small Capitals From Capitals
feature-dlig = Discretionary Ligatures
feature-dtls = Dotless Forms
feature-expt = Expert Forms
feature-falt = Final Glyph on Line Alternates
feature-flac = Flattened accent forms
feature-fwid = Full Widths
feature-halt = Alternate Half Widths
feature-hist = Historical Forms
feature-hkna = Horizontal Kana Alternates
feature-hlig = Historical Ligatures
feature-hngl = Hangul
feature-hojo = Hojo Kanji Forms
feature-hwid = Half Widths
feature-ital = Italics
feature-jalt = Justification Alternates
feature-jp78 = JIS78 Forms
feature-jp83 = JIS83 Forms
feature-jp90 = JIS90 Forms
feature-jp04 = JIS2004 Forms
feature-lfbd = Left Bounds
feature-lnum = Lining Figures
feature-mgrk = Mathematical Greek
feature-nalt = Alternate Annotation Forms
feature-nlck = NLC Kanji Forms
feature-onum = Oldstyle Figures
feature-opbd = Optical Bounds
feature-ordn = Ordinals
feature-ornm = Ornaments
feature-palt = Proportional Alternate Widths
feature-pcap = Petite Capitals
feature-pkna = Proportional Kana
feature-pnum = Proportional Figures
feature-pwid = Proportional Widths
feature-qwid = Quarter Widths
feature-rand = Randomize
feature-rtbd = Right Bounds
feature-ruby = Ruby Notation Forms
feature-salt = Stylistic Alternates
feature-sinf = Scientific Inferiors
feature-size = Optical size
feature-smcp = Small Capitals
feature-smpl = Simplified Forms
feature-ssty = Math script style alternates
feature-subs = Subscript
feature-sups = Superscript
feature-swsh = Swash
feature-titl = Titling
feature-tnam = Traditional Name Forms
feature-tnum = Tabular Figures
feature-trad = Traditional Forms
feature-twid = Third Widths
feature-unic = Unicase
feature-valt = Alternate Vertical Metrics
feature-vert = Vertical Writing
feature-vhal = Alternate Vertical Half Metrics
feature-vkna = Vertical Kana Alternates
feature-vpal = Proportional Alternate Vertical Metrics
feature-vrt2 = Vertical Alternates and Rotation
feature-vrtr = Vertical Alternates for Rotation
feature-zero = Slashed Zero

## Pages

# Variables:
#   $message (String) - why the page could not be drawn
page-error = This page could not be drawn: { $message }
no-pages = No pages selected
# Variables:
#   $file (String) - the page's file name, such as AstrolabeMater.svg
#   $message (String) - why the page could not be drawn
save-error = { $file } could not be drawn: { $message }

## Astrolabe tab

astrolabe-exploded = Exploded view
astrolabe-exploded-tooltip =
    .title = Separate the parts into layers

## Front tab

front-limb-shape = Limb shape
front-limb-shape-tooltip =
    .title = Select the astrolabe's shape
front-limb-shape-classic = Classic
front-limb-shape-octagonal = Octagonal
front-throne-drawing = Throne shape
front-throne-drawing-tooltip =
    .title = Select a custom drawing of the throne
front-throne-drawing-template = Auto
front-throne-drawing-file = Add a file…
front-throne-drawing-download =
    .title = Download the throne template
front-throne-drawing-delete =
    .title = Delete the selected file
# Variables:
#   $message (String) - why the drawing cannot be used
front-throne-drawing-error = The drawing cannot be used: { $message }
front-hour-scale = Limb hour scale
front-hour-scale-tooltip =
    .title = Select hour markings
front-hour-scale-none = None
front-hour-scale-roman = Roman
front-hour-scale-digits = Digits
front-hour-scale-alphabet = Alphabet
front-degree-scale = Limb degree scale
front-degree-scale-none = None
front-degree-scale-0-90 = { 0 }-{ 90 }
front-degree-scale-0-360 = { 0 }-{ 360 }
front-limb-numbering = Limb numbering
front-limb-numbering-5 = Every { 5 }°
front-limb-numbering-10 = Every { 10 }°
front-womb = Womb
front-womb-tooltip =
    .title = What to draw inside the mater
front-womb-blank = Blank
front-womb-nauticum = Nauticum
front-womb-horizon-plate = Horizons plate

## Back tab

back-top-left = Top left
back-top-left-blank = Blank
back-top-left-unequal-hours = Unequal hours
back-top-left-sine-scale = Sine scale
back-top-left-both = Both
back-sine-options = Sine Options
back-cosine = Show cosine
back-scale-100 = { 100 } scale instead of { 60 }
back-grid-per-degree = Draw grid per degree
back-radials = Show radials
back-arcs = Show arcs
back-obliquity-arc = Show obliquity arc
back-top-right = Top right
back-top-right-blank = Blank
back-top-right-unequal-hours = Unequal hours
back-top-right-arcs-of-the-signs-equal = Arcs of the signs (equal)
back-top-right-arcs-of-the-signs-projected = Arcs of the signs (projected)
back-unequal-hour-numbers = Unequal hour numbers
back-unequal-hour-numbers-quadrants = In each quadrant
back-unequal-hour-numbers-lines = On the hour lines
back-bottom-left = Bottom left
back-bottom-left-blank = Blank
back-bottom-left-7-shadow-square = { 7 } shadow square
back-bottom-left-10-shadow-square = { 10 } shadow square
back-bottom-left-12-shadow-square = { 12 } shadow square
back-bottom-left-horizontal-shadow-scale = Horizontal shadow scale
back-bottom-right = Bottom right
back-bottom-right-blank = Blank
back-bottom-right-7-shadow-square = { 7 } shadow square
back-bottom-right-10-shadow-square = { 10 } shadow square
back-bottom-right-12-shadow-square = { 12 } shadow square
back-bottom-right-horizontal-shadow-scale = Horizontal shadow scale
back-shadow-square-numbers = Shadow square numbers
labels-detailed = Detailed
labels-simple = Simple
back-horizontal-shadow-unit = Number the horizontal shadow scale in
back-horizontal-shadow-unit-tooltip =
    .title = Choose gnomon lengths or sixths of a gnomon for the horizontal shadow scale, as in al-Khwārizmī's scale
back-horizontal-shadow-unit-gnomon = Gnomon lengths
back-horizontal-shadow-unit-sixth = Sixths of the gnomon
back-scale-layout = Scale layout
back-scale-layout-cells = Cells
back-scale-layout-ticks = Tick marks
back-altitude-numbering = Number the altitude scale every
back-altitude-numbering-tooltip =
    .title = Set the interval between numbers on the altitude scale
back-altitude-numbering-5 = { 5 }°
back-altitude-numbering-10 = { 10 }°
back-altitude-quadrants = Number the altitude scale in
back-altitude-quadrants-tooltip =
    .title = Choose which quadrants have altitude numbers
back-altitude-quadrants-upper = Upper quadrants
back-altitude-quadrants-all = All quadrants
back-arabic-months = Arabic month names
back-arabic-months-tooltip =
    .title = Choose the month names used on the calendar ring with Arabic inscriptions
back-arabic-months-syriac = Syriac
back-arabic-months-european = European
back-zodiac-and-calendar = Show zodiac and calendar rings
back-zodiac-symbols = Use zodiac symbols
back-lunar-mansions = Show lunar mansions
back-cotangent-scale = Show cotangent scale
back-cotangent-layout = Cotangent scale
back-cotangent-layout-cells = Cells ({ 30 } and { 45 })
back-cotangent-layout-ticks = Tick marks ({ 21 } and { 32 })
back-concentric-calendar = Use concentric calendar
back-equation-of-time = Show equation of time

## Plates tab

plates-mode = Plates
plates-mode-tooltip =
    .title = Draw one plate, or a set of plates for a range of latitudes or for places
plates-mode-one = One plate
plates-mode-set = Set of plates
plates-set-by = By
plates-set-by-tooltip =
    .title = Draw a plate side for each latitude in a range or each place in a list
plates-set-by-latitudes = Latitudes
plates-set-by-places = Places
plates-latitude-from = From
plates-latitude-from-tooltip =
    .title = The first latitude, in degrees
plates-latitude-to = To
plates-latitude-to-tooltip =
    .title = The last latitude, in degrees
plates-latitude-step = Every
plates-latitude-step-tooltip =
    .title = The number of degrees between one latitude and the next
plates-places-add =
    .title = Add a place
plates-places-remove =
    .title = Remove the place
plates-altitude-interval = Altitude degree interval
plates-altitude-interval-tooltip =
    .title = Set the altitude angle interval
plates-altitude-interval-1 = { 1 }
plates-altitude-interval-2 = { 2 }
plates-altitude-interval-3 = { 3 }
plates-altitude-interval-5 = { 5 }
plates-altitude-interval-6 = { 6 }
plates-altitude-interval-10 = { 10 }
plates-labels = Plate labels
plates-almucantar-numbers = Almucantar numbers
plates-almucantar-numbers-both-sides = Both sides of the meridian
plates-almucantar-numbers-meridian = On the meridian
plates-azimuth-lines = Show azimuth lines
plates-unequal-hours = Show unequal hours
plates-twilight-line = Show twilight line
plates-all-twilight-lines = Show all three twilight lines
plates-houses-of-heaven = Show houses of heaven
plates-city = Show city
plates-longitude = Show longitude
plates-time-correction = Show time correction
plates-horizon-plate = Add a horizons plate
plates-horizon-style = Horizons plate
plates-horizon-style-half = Half-horizons ({ 32 }°–{ 89 }°)
plates-horizon-style-full = Full horizons ({ 10 }°–{ 70 }°)

## Rete tab

rete-style = Rete style
rete-style-tooltip =
    .title = Select the type of rete
rete-style-traditional-simple = Traditional (simple)
rete-style-traditional-ornate = Traditional (ornate)
rete-style-modern = Modern
rete-drawing-file = Add a file…
rete-drawing-download =
    .title = Download the rete template
rete-drawing-delete =
    .title = Delete the selected file
# Variables:
#   $message (String) - why the drawing cannot be used
rete-drawing-error = The drawing cannot be used: { $message }
rete-ecliptic-scale = Ecliptic scale
rete-ecliptic-scale-3 = { 3 }° steps, labels every { 6 }°
rete-ecliptic-scale-1 = { 1 }° steps, labels every { 10 }°
rete-sign-symbols = Use zodiac symbols
rete-sign-symbols-tooltip =
    .title = Mark the signs on the ecliptic ring with their symbols, rather than their names
rete-curved-star-names = Curved star names
rete-curved-star-names-tooltip =
    .title = Write the star names along circles round the centre of the ecliptic

## Rulers tab

rulers-rule = Rule
rulers-add-rule = Add a rule
rulers-rule-shape = Rule shape
rulers-rule-shape-tooltip =
    .title = Select a single rule, from the centre to the limb, or a double rule, across the face
rulers-rule-shape-double = Double
rulers-rule-shape-single = Single
rulers-rule-drawing-file = Add a file…
rulers-rule-drawing-download =
    .title = Download the rule template
rulers-rule-drawing-delete =
    .title = Delete the selected file
# Variables:
#   $message (String) - why the drawing cannot be used
rulers-rule-drawing-error = The drawing cannot be used: { $message }
rulers-alidade = Alidade
rulers-alidade-drawing = Alidade shape
rulers-alidade-drawing-tooltip =
    .title = Select a custom drawing of the alidade
rulers-alidade-drawing-straight = Straight
rulers-alidade-drawing-counterchanged = Counterchanged
rulers-alidade-drawing-file = Add a file…
rulers-alidade-drawing-download =
    .title = Download the alidade template
rulers-alidade-drawing-delete =
    .title = Delete the selected file
# Variables:
#   $message (String) - why the drawing cannot be used
rulers-alidade-drawing-error = The drawing cannot be used: { $message }
rulers-left-sight-hole-diameter = Left sight hole diameter (mm)
rulers-same-sight-holes =
    .title = Same as the right
rulers-right-sight-hole-diameter = Right sight hole diameter (mm)

## Astrolabe Variations tab

variations-caption = Variations on the basic astrolabe
variations-universal = Universal Astrolabe

## Quadrants tab

quadrants-caption = Choose which quadrants to include
quadrants-basic-horary = Unequal hours horary quadrant (BASIC)
quadrants-advanced-horary = Unequal hours horary quadrant (ADVANCED)
quadrants-advanced-horary-tooltip =
    .title = Include an advanced unequal hours horary quadrant
quadrants-equal-hours = Equal hours horary quadrant (front and back)
# Tooltip for the advanced and equal hours quadrants outside their latitude limits
quadrants-limits-tooltip =
    .title = This quadrant is limited to latitudes between { 25 } North and { 65 } North
quadrants-sine = Sine quadrant
quadrants-color-sine = Sine quadrant (COLOR)
quadrants-vernier-sine = Sine quadrant with vernier scale

## Predefined astrolabes

preset-default = Default Astrolabe
preset-simplified-english = Simplified Astrolabe (English)
preset-basic-class-english = Astrolabe for Basic Class (English)
preset-advanced-class-english = Astrolabe for Advanced Class (English)
preset-modern-english = Modern Astrolabe (English)
preset-simplified-arabic = Simplified Astrolabe (Arabic)
preset-basic-class-arabic = Astrolabe for Basic Class (Arabic)
preset-advanced-class-arabic = Astrolabe for Advanced Class (Arabic)
preset-modern-arabic = Modern Astrolabe (Arabic)

## Dialogs: About, Program Help, Astrolabe Resources and Export

dialog-title = The { -app-name }
# Variables:
#   $version (String) - the version of the program, such as 1.0.0
dialog-version = Version { $version }
dialog-project-page = Project page:
dialog-ok = OK
dialog-cancel = Cancel
export-title = Export
export-laser = For laser cutting
export-laser-tooltip =
    .title = Export files suitable for a laser cutter
export-dxf = As DXF files
export-dxf-tooltip =
    .title = Export laser cutting files in DXF format, with curves approximated by straight segments
export-one-file = All pages in one file
export-one-file-tooltip =
    .title = Export one file with the parts of all the pages packed together
export-button = Export
about-dialog =
    .aria-label = About
# “The Astrolabe” is the title of Morrison's book.
about-dedication = Dedicated to the memory of James E. Morrison, author of The Astrolabe
about-license = The { -app-name } is free software; you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation; either version { 3 } of the License, or (at your option) any later version.
about-warranty = The { -app-name } is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.
# Followed by GeoNames, the source of the place names, and its licence
about-place-names = Place names:
# The licence of the place names: Creative Commons Attribution 4.0 International
about-place-names-license = CC BY { 4.0 }
# Variables:
#   $from (Number) - the first year of the copyright
#   $to (Number) - the last year of the copyright
about-copyright-mitchell = Copyright(c) { $from } - { $to } Timothy J. Mitchell
# Variables:
#   $year (Number) - the year of the copyright
about-copyright-hosny = Copyright(c) { $year } Khaled Hosny
help-dialog =
    .aria-label = Help
# Variables:
#   $coordinates (String) - example coordinates, such as 454545N 1232323E, formatted for the coordinates field
help-text = This program generates SVG files for printing or other use. Enter a city name in ‘{ location-name }’ and select a suggestion to fill in its coordinates, or type your location in degrees, minutes and seconds (for example, { $coordinates }).
resources-dialog =
    .aria-label = Resources
resources-useful-links = Useful Links:
resources-project-page = Project Page:
resources-astrolabe-project = The Astrolabe Project website:
