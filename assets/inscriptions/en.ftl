### The English inscriptions of the astrolabes.
### Each list is one message with an attribute per item. The code defines the item keys and their order.

## Names

signs =
    .aries = Aries
    .taurus = Taurus
    .gemini = Gemini
    .cancer = Cancer
    .leo = Leo
    .virgo = Virgo
    .libra = Libra
    .scorpio = Scorpio
    .sagittarius = Sagittarius
    .capricorn = Capricorn
    .aquarius = Aquarius
    .pisces = Pisces
# Variables:
#   $names (String) - the names selected for the months of Arabic inscriptions: syriac or european
months =
    .january = January
    .february = February
    .march = March
    .april = April
    .may = May
    .june = June
    .july = July
    .august = August
    .september = September
    .october = October
    .november = November
    .december = December
# The lunar mansions by the transliterations of their Arabic names, in their medieval Latin forms.
lunar-mansions =
    .sharatan = Alnath
    .butayn = Allothaim
    .thurayya = Achaomazon
    .dabaran = Aldebaram
    .haqa = Alchatay
    .hana = Alhanna
    .dhira = Aldimiach
    .nathra = Alnaza
    .tarf = Archaam
    .jabha = Algelioche
    .zubra = Azobra
    .sarfa = Alzarpha
    .awwa = Alhaire
    .simak = Achureth
    .ghafr = Agrapha
    .zubana = Azubene
    .iklil = Alchil
    .qalb = Alchas
    .shawla = Allatha
    .naaim = Abnahaya
    .balda = Abeda
    .sad-dhabih = Sadahacha
    .sad-bula = Zabadola
    .sad-suud = Sadabath
    .sad-akhbiya = Sadalbracha
    .fargh-muqaddam = Alpharg
    .fargh-muakhkhar = Alcharya
    .batn-hut = Albotham
# The stars of the retes. The northern rete abbreviates Aldebaran and Betelgeuse to Aldeb and Betelg.
stars =
    .achernar = Achernar
    .aldeb = Aldeb
    .aldebaran = Aldebaran
    .alioth = Alioth
    .aliphard = Aliphard
    .alpha-centaurus = Alpha Centaurus
    .alpheca = Alpheca
    .altair = Altair
    .arcturus = Arcturus
    .bellatrix = Bellatrix
    .betelg = Betelg
    .betelgeuse = Betelgeuse
    .canopus = Canopus
    .capella = Capella
    .deneb = Deneb
    .hamal = Hamal
    .markab = Markab
    .procyon = Procyon
    .regulus = Regulus
    .rigel = Rigel
    .rosalhague = Rosalhague
    .sirius = Sirius
    .spica = Spica
    .vega = Vega
# The stars' short names, written where their names are crowded: Mitchell's Aldeb and Betelg.
short-stars =
    .achernar = Achernar
    .aldeb = Aldeb
    .aldebaran = Aldeb
    .alioth = Alioth
    .aliphard = Aliphard
    .alpha-centaurus = Alpha Centaurus
    .alpheca = Alpheca
    .altair = Altair
    .arcturus = Arcturus
    .bellatrix = Bellatrix
    .betelg = Betelg
    .betelgeuse = Betelg
    .canopus = Canopus
    .capella = Capella
    .deneb = Deneb
    .hamal = Hamal
    .markab = Markab
    .procyon = Procyon
    .regulus = Regulus
    .rigel = Rigel
    .rosalhague = Rosalhague
    .sirius = Sirius
    .spica = Spica
    .vega = Vega

## Words

# The directions of the nauticum, in Latin.
directions =
    .north = SEPTENTRIO
    .south = MERIDIES
    .west = OCCIDENS
    .east = ORIENS
# The halves of the declination scales.
declinations =
    .north = Northern declination
    .south = Southern declination
shadows =
    .recta = Umbra Recta
    .versa = Umbra Versa
# The cities of the qibla lines in the arcs of the signs, shortened to fit at the ends of the lines.
qibla-cities =
    .constantinople = Const
    .isfahan = Isfah
    .cairo = Cairo
    .baghdad = Bagh

## The plate

# Labels placed around the plate's numbers. English labels show the place, latitude with S for the southern
# hemisphere, longitude with E or W, and time correction in minutes and seconds.
# Variables:
#   $city (String) - the place of the plate
#   $count (Number) - the number of minutes or seconds that the word counts
plate =
    .city = { $city }
    .latitude = Latitude
    .longest-day = Longest day
    .longitude = Longitude
    .south = S
    .east = E
    .west = W
    .time-correction = Time correction
    .minutes = Minutes
    .seconds = Seconds
    .minute-letter = m
    .second-letter = s
    .meridian = Meridian line
    .horizon-east = East
    .horizon-west = West
# The labels of the plate of horizons for every latitude: its title, in two rows, and the names of the horizon and the
# equator on its diameter.
horizons-plate =
    .title-start = Plate of horizons for
    .title-end = all latitudes
    .horizon = Horizon
    .equator = Equator

## The signature

# The default wording of the signature, and the words of its placeholders, which templates write in braces: {name}.
# Variables:
#   $name, $day, $month, $year (String) - the placeholders, in braces
signature =
    .template = Made by { $name } in { $year }
    .name = name
    .day = day
    .month = month
    .year = year
