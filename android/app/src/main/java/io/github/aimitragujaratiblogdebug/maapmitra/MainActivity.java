package io.github.aimitragujaratiblogdebug.maapmitra;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import java.io.PrintWriter;
import java.io.StringWriter;

/**
 * માપ મિત્ર ની શરૂઆત.
 * - વેબસાઇટને Trusted Web Activity (Chrome) માં ખોલે, જેથી AR કેમેરા ચાલે.
 * - કંઈ ભૂલ આવે તો app બંધ થવાને બદલે વેબસાઇટ સીધી browser માં ખોલે.
 * - app crash થાય તો કારણ સાચવી રાખે અને આગલી વખતે સ્ક્રીન પર બતાવે.
 */
public class MainActivity extends LauncherActivity {
    static final String TAG = "MaapMitra";
    static final String PREFS = "maap_mitra_crash";
    static final String KEY_LAST = "last_error";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        installCrashRecorder(getApplicationContext());

        String last = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_LAST, null);
        if (last != null && savedInstanceState == null) {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove(KEY_LAST).apply();
            safeSuperOnCreate(savedInstanceState, false);
            Intent i = new Intent(this, ErrorActivity.class);
            i.putExtra(ErrorActivity.EXTRA_TEXT, last);
            startActivity(i);
            finish();
            return;
        }
        safeSuperOnCreate(savedInstanceState, true);
    }

    private void safeSuperOnCreate(Bundle state, boolean launch) {
        try {
            if (launch) {
                super.onCreate(state);
            } else {
                // TWA ખોલ્યા વગર ફક્ત Activity શરૂ કરવી
                super.onCreate(new Bundle(launchedBundle()));
            }
        } catch (Throwable t) {
            Log.e(TAG, "Launch failed", t);
            record(getApplicationContext(), t);
            openInBrowser();
            finish();
        }
    }

    // LauncherActivity આ key જુએ તો TWA ફરી ખોલતી નથી
    private static Bundle launchedBundle() {
        Bundle b = new Bundle();
        b.putBoolean("android.support.customtabs.trusted.BROWSER_WAS_LAUNCHED_KEY", true);
        return b;
    }

    private void openInBrowser() {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.launch_url)));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable ignored) {
            // કોઈ browser નથી
        }
    }

    static void record(Context ctx, Throwable t) {
        StringWriter sw = new StringWriter();
        t.printStackTrace(new PrintWriter(sw));
        String text = "Android " + android.os.Build.VERSION.RELEASE
                + " (API " + android.os.Build.VERSION.SDK_INT + "), "
                + android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL
                + "\nApp " + BuildConfig.VERSION_NAME + "\n\n" + sw;
        if (text.length() > 6000) text = text.substring(0, 6000);
        ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_LAST, text).commit();
    }

    private static boolean installed = false;

    private static void installCrashRecorder(Context ctx) {
        if (installed) return;
        installed = true;
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, e) -> {
            try { record(ctx, e); } catch (Throwable ignored) { }
            if (previous != null) previous.uncaughtException(thread, e);
        });
    }
}
