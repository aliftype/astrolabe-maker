import com.wymarc.astrolabe.Location;
import com.wymarc.astrolabe.Star;
import com.wymarc.astrolabe.math.AstroMath;
import com.wymarc.astrolabe.math.InterSect;
import com.wymarc.astrolabe.math.ThreePointCenter;

import java.awt.geom.Point2D;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;

/**
 * Usage: java -cp <classes> MathFixtures <output.json>
 */
public class MathFixtures {
    private static final StringBuilder out = new StringBuilder();
    private static boolean first = true;

    public static void main(String[] args) throws Exception {
        double T = AstroMath.getT();
        out.append("{");
        entry("year", num(Calendar.getInstance().get(Calendar.YEAR)));
        entry("getT", num(T));

        double[] angles = {-725.5, -377, -360, -0.5, 0, 17, 270, 359.999, 360, 377, 725.25};
        List<String> rows = new ArrayList<>();
        for (double a : angles) rows.add(arr(num(a), num(AstroMath.normal(a))));
        entry("normal", list(rows));

        rows = new ArrayList<>();
        for (double x : new double[]{-481.53, -0.5, 0, 377, 481.43, 481.53}) {
            rows.add(arr(num(x), num(AstroMath.integerPart(x))));
        }
        entry("integerPart", list(rows));

        rows = new ArrayList<>();
        double[][] polarIn = {{1, 1}, {-1, 1}, {-1, -1}, {0, -1}, {0, 0}, {3, 0}, {-3, 0}};
        for (double[] p : polarIn) rows.add(arr(num(p[0]), num(p[1]), num(AstroMath.polar(p[0], p[1]))));
        entry("polar", list(rows));

        rows = new ArrayList<>();
        double[][] jdIn = {{0, 1, 2000, 0}, {0, 1, 2000, 12}, {9, 4, 2026, 12}, {8, 2, 1752, 0},
                {1, 29, 2024, 6.5}, {11, 31, 1999, 23.9}, {2, 15, 1500, 0}, {1, 1, 1900, 0}};
        for (double[] p : jdIn) {
            rows.add(arr(num(p[0]), num(p[1]), num(p[2]), num(p[3]),
                    num(AstroMath.julianDay((int) p[0], (int) p[1], (int) p[2], p[3]))));
        }
        entry("julianDay", list(rows));

        // functions of the Julian century
        List<Double> ts = new ArrayList<>(List.of(-1.0, -0.25, 0.0, 0.1, 0.2675, 1.0));
        for (int day = 0; day <= 365; day++) ts.add(T + day / 36525.0);
        rows = new ArrayList<>();
        for (double t : ts) {
            rows.add(obj(
                    "T", num(t),
                    "ecc", num(AstroMath.ecc(t)),
                    "kepler", num(AstroMath.kepler(t)),
                    "tanom", num(AstroMath.tanom(t)),
                    "manom", num(AstroMath.manom(t)),
                    "mlong", num(AstroMath.mlong(t)),
                    "geolong", num(AstroMath.geolong(t)),
                    "obliquity", num(AstroMath.obliquity(t)),
                    "solarDeclination", num(AstroMath.solarDeclination(t)),
                    "angleOfLineOfApsides", num(AstroMath.angleOfLineOfApsides(t))));
        }
        entry("century", list(rows));

        rows = new ArrayList<>();
        double[][] noonIn = {{0, 1, 2026, 40.976}, {5, 21, 2026, 40.976}, {11, 21, 2026, -33.9},
                {2, 20, 2000, 0}, {8, 23, 1990, 65.5}};
        for (double[] p : noonIn) {
            rows.add(arr(num(p[0]), num(p[1]), num(p[2]), num(p[3]),
                    num(AstroMath.solarNoonAltitude((int) p[0], (int) p[1], (int) p[2], p[3]))));
        }
        entry("solarNoonAltitude", list(rows));

        rows = new ArrayList<>();
        double[][] noonDayIn = {{1, 2026, 40.976}, {172, 2026, 40.976}, {365, 2026, 25}, {60, 2024, 50}, {366, 2024, 10}};
        for (double[] p : noonDayIn) {
            rows.add(arr(num(p[0]), num(p[1]), num(p[2]),
                    num(AstroMath.solarNoonAltitude((int) p[0], (int) p[1], p[2]))));
        }
        entry("solarNoonAltitudeForDay", list(rows));

        rows = new ArrayList<>();
        int[][] dates = {{0, 1, 2026}, {27, 2, 2026}, {28, 2, 2024}, {28, 2, 2026}, {30, 4, 2026},
                {29, 4, 2026}, {0, 13, 2026}, {0, 0, 2026}, {30, 12, 2026}, {31, 1, 2026}};
        for (int[] d : dates) {
            rows.add(arr(num(d[0]), num(d[1]), num(d[2]), bool(AstroMath.isLegalDate(d[0], d[1], d[2]))));
        }
        entry("isLegalDate", list(rows));

        rows = new ArrayList<>();
        for (String hemisphere : new String[]{"N", "S"}) {
            for (Star star : Star.getStarsList(hemisphere)) {
                HashMap<String, Double> p = AstroMath.precess(star.ra, star.dec);
                rows.add(arr(num(star.ra), num(star.dec), num(p.get("precessedRA")), num(p.get("precessedDec"))));
            }
        }
        entry("precess", list(rows));

        rows = new ArrayList<>();
        for (double lat : new double[]{-45, 0, 23.5, 40.976}) {
            for (double z : new double[]{0, 45, 90, 180, 270, 315}) {
                rows.add(arr(num(lat), num(z), num(AstroMath.sunsNoonAltitude(lat, z))));
            }
        }
        entry("sunsNoonAltitude", list(rows));

        rows = new ArrayList<>();
        String[] places = {"405835N 0800809W", "410100N 0285800E", "300300N 0311500E", "333900S 1511200E",
                "514800N 0000700W", "000000N 0000000E", "212524N 0394924E"};
        for (String place : places) {
            Location loc = new Location();
            loc.setLocation(place);
            rows.add(obj(
                    "text", str(place),
                    "valid", bool(Location.isValidLocation(place)),
                    "latitude", num(loc.getLatitude()),
                    "longitude", num(loc.getLongitude()),
                    "display", str(loc.getDisplayString()),
                    "qibla", num(AstroMath.qiblaAngle(loc)),
                    "timeCorrection", str(AstroMath.getTimeCorrection(loc.getLonDeg(), loc.getLonMin(),
                            loc.getLonSec(), loc.getLonDir()))));
        }
        entry("locations", list(rows));

        rows = new ArrayList<>();
        String[] candidates = {"405835N 0800809W", "900000N 1800000W", "900001N 0000000E", "000000N 1800100E",
                "605959S 0596060E", "916000N 0000000E", "405835N 080089W", "405835n 0800809W", "405835N 1900000W", ""};
        for (String c : candidates) rows.add(arr(str(c), bool(Location.isValidLocation(c))));
        entry("isValidLocation", list(rows));

        rows = new ArrayList<>();
        for (int day = 0; day <= 365; day++) rows.add(num(AstroMath.equationOfTime(day)));
        entry("equationOfTime", list(rows));

        rows = new ArrayList<>();
        for (Point2D p : AstroMath.equationOfTimePoints(43.0, 172.0)) rows.add(arr(num(p.getX()), num(p.getY())));
        entry("equationOfTimePoints", list(rows));

        rows = new ArrayList<>();
        double[][] asrIn = {{1.0, 1}, {1.0, 2}, {3.3, 1}};
        for (double[] p : asrIn) {
            List<String> line = new ArrayList<>();
            for (Point2D q : AstroMath.defineAsrLine(p[0], p[1])) line.add(arr(num(q.getX()), num(q.getY())));
            rows.add(obj("interval", num(p[0]), "multiplier", num(p[1]), "points", list(line)));
        }
        entry("asrLine", list(rows));

        rows = new ArrayList<>();
        for (int y : new int[]{1600, 1900, 1999, 2000, 2023, 2024, 2025, 2026, 2100}) {
            rows.add(arr(num(y), str(AstroMath.getDominicalLetter(y)), bool(AstroMath.isLeapYear(y))));
        }
        entry("dominicalLetter", list(rows));

        rows = new ArrayList<>();
        double[][] circles = {
                {0, 0, 10, 5, 0, 10}, {0, 0, 10, 0, 5, 10}, {0, 0, 10, 30, 0, 5}, {0, 0, 10, 1, 0, 2},
                {0, 120, 300, 0, 0, 202}, {50, 30, 80, 0, 0, 202}, {-50, 30, 80, 0, 0, 202},
                {0, 0, 5, 0, 10, 5}, {3, 4, 5, -3, 4, 5}, {0, -100, 150, 0, 0, 120}};
        for (double[] c : circles) {
            InterSect s = new InterSect(c[0], c[1], c[2], c[3], c[4], c[5]);
            rows.add(obj(
                    "in", arr(num(c[0]), num(c[1]), num(c[2]), num(c[3]), num(c[4]), num(c[5])),
                    "intersection", bool(s.getIntersection()),
                    "xi", num(s.getXi()), "yi", num(s.getYi()),
                    "xiPrime", num(s.getXi_prime()), "yiPrime", num(s.getYi_prime()),
                    "angle1", num(s.getAngle1()), "angle2", num(s.getAngle2())));
        }
        entry("intersect", list(rows));

        rows = new ArrayList<>();
        double[][] triples = {
                {0, 0, 1, 1, 2, 0}, {0, 0, 0, 1, 0, 2}, {0, 0, 1, 0, 2, 0}, {0, 0, 0, 2, 2, 2},
                {0, 0, 0, 2, 0, 5}, {1, 1, 2, 2, 3, 3}, {12, 7, 87, 7, 40, 40}, {-5, 3, 5, 3, 0, -2},
                {0, -60, 0, 120, 150, 0}, {0, -60, 0, 120, 75, 130}};
        for (double[] t : triples) {
            ThreePointCenter c = new ThreePointCenter(new Point2D.Double(t[0], t[1]),
                    new Point2D.Double(t[2], t[3]), new Point2D.Double(t[4], t[5]));
            rows.add(obj(
                    "in", arr(num(t[0]), num(t[1]), num(t[2]), num(t[3]), num(t[4]), num(t[5])),
                    "isCircle", bool(c.isCircle()),
                    "x", num(c.getCenter().x), "y", num(c.getCenter().y), "radius", num(c.getRadius())));
        }
        entry("threePointCircle", list(rows));

        out.append("\n}\n");
        Files.writeString(Path.of(args[0]), out.toString(), StandardCharsets.UTF_8);
    }

    private static void entry(String key, String value) {
        out.append(first ? "\n" : ",\n").append(str(key)).append(": ").append(value);
        first = false;
    }

    private static String num(double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) return str(Double.toString(d));
        return Double.toString(d);
    }

    private static String bool(boolean b) {
        return Boolean.toString(b);
    }

    private static String str(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    private static String arr(String... items) {
        return "[" + String.join(", ", items) + "]";
    }

    private static String list(List<String> items) {
        return "[\n  " + String.join(",\n  ", items) + "\n]";
    }

    private static String obj(String... kv) {
        StringBuilder b = new StringBuilder("{");
        for (int i = 0; i < kv.length; i += 2) {
            if (i > 0) b.append(", ");
            b.append(str(kv[i])).append(": ").append(kv[i + 1]);
        }
        return b.append("}").toString();
    }
}
