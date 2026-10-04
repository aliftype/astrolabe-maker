import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Usage: java Build.java <source-root> <output-dir> [extra .java files...]
 */
public class Build {
    public static void main(String[] args) throws Exception {
        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        if (compiler == null) {
            System.err.println("No Java compiler available (needs a runtime with the jdk.compiler module).");
            System.exit(2);
        }
        List<String> files;
        try (Stream<Path> walk = Files.walk(Path.of(args[0]))) {
            files = walk.map(Path::toString).filter(p -> p.endsWith(".java")).collect(Collectors.toList());
        }
        List<String> options = new ArrayList<>(List.of("-d", args[1], "-nowarn", "-encoding", "UTF-8",
                "-cp", args[1], "-Xlint:none"));
        options.addAll(files);
        for (int i = 2; i < args.length; i++) {
            options.add(args[i]);
        }
        System.exit(compiler.run(null, null, null, options.toArray(new String[0])));
    }
}
