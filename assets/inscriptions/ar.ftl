### The Arabic inscriptions of the astrolabes: every message of en.ftl, translated.

## Names

# The signs.
signs =
    .aries = الحمل
    .taurus = الثور
    .gemini = الجوزاء
    .cancer = السرطان
    .leo = الأسد
    .virgo = السنبلة
    .libra = الميزان
    .scorpio = العقرب
    .sagittarius = القوس
    .capricorn = الجدي
    .aquarius = الدلو
    .pisces = الحوت
# The months by the names selected for them: the Syriac names, which the calendars of Eastern instruments use, or the
# names taken from the European languages. Both are spelled as in CLDR, for ar-SY and for ar.
months =
    .january =
        { $names ->
           *[syriac] كانون الثاني
            [european] يناير
        }
    .february =
        { $names ->
           *[syriac] شباط
            [european] فبراير
        }
    .march =
        { $names ->
           *[syriac] آذار
            [european] مارس
        }
    .april =
        { $names ->
           *[syriac] نيسان
            [european] أبريل
        }
    .may =
        { $names ->
           *[syriac] أيار
            [european] مايو
        }
    .june =
        { $names ->
           *[syriac] حزيران
            [european] يونيو
        }
    .july =
        { $names ->
           *[syriac] تموز
            [european] يوليو
        }
    .august =
        { $names ->
           *[syriac] آب
            [european] أغسطس
        }
    .september =
        { $names ->
           *[syriac] أيلول
            [european] سبتمبر
        }
    .october =
        { $names ->
           *[syriac] تشرين الأول
            [european] أكتوبر
        }
    .november =
        { $names ->
           *[syriac] تشرين الثاني
            [european] نوفمبر
        }
    .december =
        { $names ->
           *[syriac] كانون الأول
            [european] ديسمبر
        }
# The lunar mansions, in al-Bīrūnī's order in al-Tafhīm, §164: with الفرغ المقدم and الفرغ المؤخر for the 26th and 27th,
# which he also gives, بطن الحوت for the 28th, and العواء without its final hamza.
lunar-mansions =
    .sharatan = الشرطان
    .butayn = البطين
    .thurayya = الثريا
    .dabaran = الدبران
    .haqa = الهقعة
    .hana = الهنعة
    .dhira = الذراع
    .nathra = النثرة
    .tarf = الطرف
    .jabha = الجبهة
    .zubra = الزبرة
    .sarfa = الصرفة
    .awwa = العوا
    .simak = السماك
    .ghafr = الغفر
    .zubana = الزبانى
    .iklil = الإكليل
    .qalb = القلب
    .shawla = الشولة
    .naaim = النعائم
    .balda = البلدة
    .sad-dhabih = سعد الذابح
    .sad-bula = سعد بلع
    .sad-suud = سعد السعود
    .sad-akhbiya = سعد الأخبية
    .fargh-muqaddam = الفرغ المقدم
    .fargh-muakhkhar = الفرغ المؤخر
    .batn-hut = بطن الحوت
# The stars, as Wikidata and the Arabic Wikipedia write them.
stars =
    .achernar = السلبار
    .aldeb = الدبران
    .aldebaran = الدبران
    .alioth = الإلية
    .aliphard = الفرد
    .alpha-centaurus = رجل قنطورس
    .alpheca = نير الفكة
    .altair = النسر الطائر
    .arcturus = السماك الرامح
    .bellatrix = المرزم
    .betelg = منكب الجوزاء
    .betelgeuse = منكب الجوزاء
    .canopus = سهيل
    .capella = العيوق
    .deneb = ذنب الدجاجة
    .hamal = الناطح
    .markab = منكب الفرس
    .procyon = الشعرى الشامية
    .regulus = قلب الأسد
    .rigel = رجل الجبار
    .rosalhague = رأس الحواء
    .sirius = الشعرى اليمانية
    .spica = السماك الأعزل
    .vega = النسر الواقع
# The stars' short names, written where their names are crowded, as engraved on retes: الطاير، الرامح، الواقع،
# الفكه، الشاميه، اليمانيه and الدنب on 47632, الاعزل on 41122 and 51459, حوا on 47714 and 50180.
short-stars =
    .achernar = السلبار
    .aldeb = الدبران
    .aldebaran = الدبران
    .alioth = الإلية
    .aliphard = الفرد
    .alpha-centaurus = رجل قنطورس
    .alpheca = الفكة
    .altair = الطائر
    .arcturus = الرامح
    .bellatrix = المرزم
    .betelg = منكب الجوزاء
    .betelgeuse = منكب الجوزاء
    .canopus = سهيل
    .capella = العيوق
    .deneb = الذنب
    .hamal = الناطح
    .markab = منكب الفرس
    .procyon = الشامية
    .regulus = قلب الأسد
    .rigel = رجل الجبار
    .rosalhague = الحواء
    .sirius = اليمانية
    .spica = الأعزل
    .vega = الواقع

## Words

directions =
    .north = الشمال
    .south = الجنوب
    .west = المغرب
    .east = المشرق
declinations =
    .north = الميل الشمالي
    .south = الميل الجنوبي
# The shadows, as Ibn al-Ṣaffār names them.
shadows =
    .recta = الظل المبسوط
    .versa = الظل المنكوس
qibla-cities =
    .constantinople = القسطنطينية
    .isfahan = أصفهان
    .cairo = القاهرة
    .baghdad = بغداد

## The plate

# The words of the plate's inscription: «مدينة» before the city's name and «طول» before the longitude, as the Gurmukhi
# astrolabe of Patiala (1850, Sarma C031) writes “sahar lāhaur” and its “tūl”; «عرض» and «ساعاته» for the latitude and
# the longest day, as on Oxford 37148; the counted words of the time correction, which agree with their numbers, and
# the letters of its minutes and seconds in digits.
plate =
    .city = مدينة { $city }
    .latitude = عرض
    .longest-day = ساعاته
    .longitude = طول
    .south = جنوبي
    .east = شرقي
    .west = غربي
    .time-correction = تصحيح الوقت
    .minutes =
        { $count ->
            [two] دقيقتان
            [few] دقائق
           *[other] دقيقة
        }
    .seconds =
        { $count ->
            [two] ثانيتان
            [few] ثوان
           *[other] ثانية
        }
    .minute-letter = د
    .second-letter = ث
    .meridian = خط الزوال
    .horizon-east = المشرق
    .horizon-west = المغرب
horizons-plate =
    .title-start = صفيحة افاقية لجميع
    .title-end = العروض كلها
    .horizon = افق
    .equator = الاستوا

## The signature

# The default wording, as on Oxford 50853 («صنعه علي بن ابراهيم الجزار … سنة ذكد»).
signature =
    .template = صنعه { $name } سنة { $year }
    .name = الاسم
    .day = اليوم
    .month = الشهر
    .year = السنة
