package sunshine.emulator.device;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.location.Criteria;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.Process;

/**
 * The test location providers of the emulator run (change {@code emulator-dialog-providers}), in
 * the test APK's own process, not in the app's.
 *
 * <p>The platform records the package that adds a test provider as the provider's own. When the
 * instrumentation added them through the app's {@code LocationManager}, the app became a "location
 * provider package", and the permission controller granted a request for approximate access alone
 * without its dialog (steps 29 and 256). A component of the test APK runs in a process of the test
 * package, with its uid, so the providers belong to the test package and the app is what a real
 * install is: a client of the platform's location service.
 *
 * <p>Java, not Kotlin: the test APK leaves out what the app's APK holds, the Kotlin library among
 * it, and in the test package's own process the app's classes are not there. It uses the platform
 * alone.
 *
 * <p>{@link FeederClient} calls it with {@code ContentResolver.call} ({@link #AUTHORITY}); it
 * answers only the app's uid, which the instrumentation runs in. Each call returns when the
 * platform has taken it; a failure comes back as {@link #KEY_ERROR}. The test package needs the app
 * op {@code android:mock_location}, which {@link EmuPositions} sets through the shell.
 */
public final class PositionFeeder extends ContentProvider {
    public static final String APP = "com.sunshine.app";
    public static final String AUTHORITY = "com.sunshine.app.test.positions";
    public static final String METHOD_ADD = "add";
    public static final String METHOD_REMOVE = "remove";
    public static final String METHOD_SET = "set";
    public static final String KEY_ERROR = "error";
    public static final String KEY_LAT = "lat";
    public static final String KEY_LON = "lon";
    public static final String KEY_ACCURACY = "accuracy";
    public static final String KEY_TIME_MS = "timeMs";
    public static final String KEY_ELAPSED_NS = "elapsedNs";

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        Bundle out = new Bundle();
        try {
            checkCaller();
            if (arg == null) throw new IllegalArgumentException("no provider named");
            switch (method) {
                case METHOD_ADD:
                    add(arg);
                    break;
                case METHOD_REMOVE:
                    manager().removeTestProvider(arg);
                    break;
                case METHOD_SET:
                    if (extras == null) throw new IllegalArgumentException("no position");
                    set(arg, extras);
                    break;
                default:
                    throw new IllegalArgumentException("no method " + method);
            }
        } catch (Throwable e) {
            out.putString(KEY_ERROR, e.toString());
        }
        return out;
    }

    private LocationManager manager() {
        return getContext().getSystemService(LocationManager.class);
    }

    /** Only the app's uid, which the instrumentation runs in, may feed positions. */
    private void checkCaller() throws Exception {
        int caller = Binder.getCallingUid();
        if (caller == Process.myUid()) return;
        int app = getContext().getPackageManager().getPackageUid(APP, 0);
        if (caller != app) throw new SecurityException("uid " + caller + " is not the app's (" + app + ")");
    }

    @SuppressWarnings("deprecation")
    private void add(String name) {
        LocationManager manager = manager();
        try {
            manager.removeTestProvider(name);
        } catch (IllegalArgumentException e) {
            // None was left by an earlier scenario.
        }
        manager.addTestProvider(
                name,
                false,
                LocationManager.GPS_PROVIDER.equals(name),
                false,
                false,
                true,
                true,
                true,
                Criteria.POWER_LOW,
                Criteria.ACCURACY_FINE);
        manager.setTestProviderEnabled(name, true);
    }

    private void set(String name, Bundle e) {
        Location location = new Location(name);
        location.setLatitude(e.getDouble(KEY_LAT));
        location.setLongitude(e.getDouble(KEY_LON));
        location.setAccuracy(e.getFloat(KEY_ACCURACY));
        location.setTime(e.getLong(KEY_TIME_MS));
        location.setElapsedRealtimeNanos(e.getLong(KEY_ELAPSED_NS));
        manager().setTestProviderLocation(name, location);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override
    public String getType(Uri uri) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
