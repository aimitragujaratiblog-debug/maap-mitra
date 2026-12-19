package io.github.aimitragujaratiblogdebug.maapmitra;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** પાછલી વખતે app બંધ થઈ ગઈ હોય તો તેનું કારણ બતાવે, જેથી ભૂલ સુધારી શકાય. */
public class ErrorActivity extends Activity {
    static final String EXTRA_TEXT = "text";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final String text = getIntent().getStringExtra(EXTRA_TEXT);
        new AlertDialog.Builder(this)
                .setTitle("માપ મિત્ર: પાછલી વખતે ભૂલ આવી હતી")
                .setMessage("આ લખાણ કૉપિ કરી Claude ને મોકલો, જેથી ભૂલ સુધારી શકાય.\n\n" + text)
                .setPositiveButton("કૉપિ કરો", (d, w) -> {
                    ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Maap Mitra error", text));
                    Toast.makeText(this, "કૉપિ થઈ ગયું", Toast.LENGTH_SHORT).show();
                    finish();
                })
                .setNegativeButton("Chrome માં ખોલો", (d, w) -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.launch_url))));
                    } catch (Throwable ignored) { }
                    finish();
                })
                .setOnCancelListener(d -> finish())
                .show();
    }
}
