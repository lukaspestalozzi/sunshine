package sunshine.testguard;

import java.io.IOException;
import java.lang.instrument.Instrumentation;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.ProxySelector;
import java.net.SocketAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * No test reaches a server (QA-6), held by a check: a Java agent that every unit-test and JVM
 * scenario JVM of every module starts with (`android/build.gradle.kts`, `-javaagent`). It makes
 * itself the JVM's default {@link ProxySelector}, which every client that picks a proxy asks
 * (OkHttp, {@code HttpURLConnection}, {@code java.net.http}) before it connects, and which every
 * {@code java.net.Socket} asks again for its own address when it connects:
 *
 * <ul>
 *   <li>a loopback host ({@code localhost}, {@code *.localhost}, 127.0.0.0/8, ::1) gets no proxy:
 *       the harness's and the tests' own servers on the loopback interface are reached directly,
 *       also where the environment gives the JVM a proxy ({@code JAVA_TOOL_OPTIONS});
 *   <li>any other host is refused with a {@link SecurityException} whose message starts with
 *       {@code QA-6}, before a name is looked up or a byte is sent; the refusal is added to the
 *       system property {@link #REFUSED}, one line each, which a test can read whatever its class
 *       loader.
 * </ul>
 *
 * The refusal is unchecked, as a security manager's was: OkHttp ends the call at once with a
 * failure that names it (an {@code IOException} from the selector would make OkHttp 5 plan the
 * same route again until the call's timeout), and a caller that expects only I/O failures fails
 * loudly.
 *
 * Plain Java without dependencies, so that it runs before the test's class path is read.
 * Trust-critical (QA-8).
 */
public final class NetworkGuard extends ProxySelector {
    /** The system property that lists the refused addresses, one a line. */
    public static final String REFUSED = "sunshine.testguard.refused";

    private static final Pattern IPV4 = Pattern.compile("\\d{1,3}(\\.\\d{1,3}){3}");

    private NetworkGuard() {}

    /** The agent's entry: the guard becomes the JVM's default selector before any test runs. */
    public static void premain(String arguments, Instrumentation instrumentation) {
        ProxySelector.setDefault(new NetworkGuard());
    }

    @Override
    public List<Proxy> select(URI uri) {
        String host = hostOf(uri);
        if (isLoopback(host)) return List.of(Proxy.NO_PROXY);
        String what = host == null ? String.valueOf(uri) : host;
        synchronized (NetworkGuard.class) {
            String before = System.getProperty(REFUSED, "");
            System.setProperty(REFUSED, before + uri + "\n");
        }
        throw new SecurityException(
            "QA-6: a test connects to no server; " + what + " is not a loopback host (" + uri + ", android/testguard)");
    }

    @Override
    public void connectFailed(URI uri, SocketAddress address, IOException e) {}

    /** The host of {@code uri}, also where {@code java.net.URI} finds none (an underscore in the name). */
    static String hostOf(URI uri) {
        if (uri == null) return null;
        String host = uri.getHost();
        if (host != null) return host;
        String authority = uri.getRawAuthority();
        if (authority == null) return null;
        String rest = authority.substring(authority.lastIndexOf('@') + 1);
        if (rest.startsWith("[")) {
            int end = rest.indexOf(']');
            return end < 0 ? null : rest.substring(0, end + 1);
        }
        int colon = rest.lastIndexOf(':');
        return colon < 0 ? rest : rest.substring(0, colon);
    }

    /** Whether {@code host} is a loopback host, decided without a name lookup. */
    static boolean isLoopback(String host) {
        if (host == null || host.isEmpty()) return false;
        String h = host.toLowerCase(Locale.ROOT);
        if (h.startsWith("[") && h.endsWith("]")) h = h.substring(1, h.length() - 1);
        if (h.equals("localhost") || h.endsWith(".localhost")) return true;
        if (!IPV4.matcher(h).matches() && h.indexOf(':') < 0) return false;
        try {
            // A literal address: parsed, never looked up.
            return InetAddress.getByName(h).isLoopbackAddress();
        } catch (UnknownHostException e) {
            return false;
        }
    }
}
