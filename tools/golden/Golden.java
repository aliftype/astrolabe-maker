import com.wymarc.astrolabe.Astrolabe;
import com.wymarc.astrolabe.generator.printengines.postscript.BackPrintEngine;
import com.wymarc.astrolabe.generator.printengines.postscript.FrontPrintEngine;
import com.wymarc.astrolabe.generator.printengines.postscript.RetePrintEngine;
import com.wymarc.astrolabe.generator.printengines.postscript.RulePrintEngine;
import com.wymarc.astrolabe.generator.printengines.postscript.extras.horary.AdvancedHoraryQuadrant;
import com.wymarc.astrolabe.generator.printengines.postscript.extras.horary.BasicHoraryQuadrant;
import com.wymarc.astrolabe.generator.printengines.postscript.extras.horary.EqualHours;
import com.wymarc.astrolabe.generator.printengines.postscript.extras.sine.SineQuadrant;
import com.wymarc.astrolabe.generator.printengines.postscript.extras.sine.VernierSineQuadrant;
import com.wymarc.astrolabe.generator.printengines.postscript.extras.universal.UniversalPrintEngine;

import java.io.Reader;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Calendar;
import java.util.Properties;

/**
 * Usage: java -cp <classes> Golden <cases-dir> <output-dir>
 */
public class Golden {
    public static void main(String[] args) throws Exception {
        Path output = Path.of(args[1]);
        try (DirectoryStream<Path> cases = Files.newDirectoryStream(Path.of(args[0]), "*.properties")) {
            for (Path file : cases) {
                String name = file.getFileName().toString().replace(".properties", "");
                Properties settings = new Properties();
                try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                    settings.load(reader);
                }
                Path dir = output.resolve(name);
                Files.createDirectories(dir);
                for (String component : settings.getProperty("components").split(",")) {
                    String eps = render(component, makeAstrolabe(settings));
                    Files.writeString(dir.resolve(component + ".eps"), eps, StandardCharsets.ISO_8859_1);
                }
            }
        }
        System.out.println("year=" + Calendar.getInstance().get(Calendar.YEAR));
    }

    private static Astrolabe makeAstrolabe(Properties settings) throws Exception {
        Astrolabe astrolabe = new Astrolabe();
        for (String key : settings.stringPropertyNames()) {
            String value = settings.getProperty(key);
            if (key.equals("components")) {
                continue;
            } else if (key.equals("location")) {
                astrolabe.getLocation().setLocation(value);
            } else if (key.equals("locationName")) {
                astrolabe.getLocation().setLocationName(value);
            } else {
                Method setter = findSetter(key);
                Class<?> type = setter.getParameterTypes()[0];
                if (type == int.class) {
                    setter.invoke(astrolabe, Integer.parseInt(value));
                } else if (type == boolean.class || type == Boolean.class) {
                    setter.invoke(astrolabe, Boolean.parseBoolean(value));
                } else if (type == double.class) {
                    setter.invoke(astrolabe, Double.parseDouble(value));
                } else {
                    setter.invoke(astrolabe, value);
                }
            }
        }
        return astrolabe;
    }

    private static Method findSetter(String name) {
        for (Method method : Astrolabe.class.getMethods()) {
            if (method.getName().equals(name) && method.getParameterCount() == 1) {
                return method;
            }
        }
        throw new IllegalArgumentException("No setter " + name);
    }

    private static String render(String component, Astrolabe astrolabe) {
        switch (component) {
            case "AstrolabeFront":
                return new FrontPrintEngine().createFront(astrolabe);
            case "AstrolabeBack":
                return new BackPrintEngine().createBack(astrolabe);
            case "AstrolabeRete":
                return new RetePrintEngine().createRete(astrolabe);
            case "AstrolabeRules":
                return new RulePrintEngine().createCombinedSheet(astrolabe, true);
            case "UniversalPlate":
                return new UniversalPrintEngine().createPlate(astrolabe);
            case "UniversalPlateRete":
                return new UniversalPrintEngine().createRete(astrolabe);
            case "UniversalPlateRegula":
                return new UniversalPrintEngine().createRegula(astrolabe);
            case "AstrolabeRulesSheet":
                return new RulePrintEngine().buildRulesSheet(astrolabe, astrolabe.isCounterChanged());
            case "AstrolabeAlidadeSheet":
                return new RulePrintEngine().buildAlidadeSheet(astrolabe, astrolabe.isCounterChanged());
            case "BasicHoraryQuadrant":
                return new BasicHoraryQuadrant().printQuadrant();
            case "AdvancedHoraryQuadrant":
                return new AdvancedHoraryQuadrant().printQuadrant(astrolabe);
            case "SineQuadrant":
                return new SineQuadrant().printQuadrant(false);
            case "ColorSineQuadrant":
                return new SineQuadrant().printQuadrant(true);
            case "VernierSineQuadrant":
                return new VernierSineQuadrant().printQuadrant();
            case "EqualHoursQuadrantBack":
                return new EqualHours(astrolabe, false, false).createQuadrantBack();
            case "EqualHoursQuadrantFront":
                return new EqualHours(astrolabe, true, false).createQuadrantFront();
            default:
                throw new IllegalArgumentException("Unknown component " + component);
        }
    }
}
