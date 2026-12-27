package io.github.proinversio.giny;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.Iterator;
import org.json.JSONObject;

/** Què ensenya un giny: totes les inversions, una cartera o el patrimoni net. S'obre en posar-lo i des de l'app del giny. */
public class Tria extends Activity {
    private int giny;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); giny = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0); setResult(RESULT_CANCELED, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, giny)); if (giny == 0) { finish(); return; }
        final String codi = Giny.prefs(this).getString("codi", null); if (codi == null) { posa("tot"); return; }
        mostra(); if (!Giny.prefs(this).contains("noms")) new Thread() { @Override public void run() {
            try { Giny.prefs(Tria.this).edit().putString("noms", Dades.noms(Dades.llegeix(codi)).toString()).commit(); } catch (Exception e) { return; }
            runOnUiThread(new Runnable() { @Override public void run() { if (!isFinishing()) mostra(); } });
        } }.start();
    }
    private void posa(String que) {
        Giny.prefs(this).edit().putString("que_" + giny, que).commit(); Giny.pinta(this, null); Giny.demana(this); setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, giny)); finish();
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void opcio(LinearLayout l, String nom, final String que) {
        boolean es = que.equals(Giny.que(this, giny)); Button b = new Button(this); b.setText(nom); b.setAllCaps(false); b.setTextSize(16); b.setStateListAnimator(null); b.setBackgroundResource(es ? R.drawable.boto_primer : R.drawable.boto); b.setTextColor(getColor(es ? R.color.sobre : R.color.tinta));
        b.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { posa(que); } }); LinearLayout.LayoutParams q = new LinearLayout.LayoutParams(-1, dp(54)); q.bottomMargin = dp(10); l.addView(b, q);
    }
    private void mostra() {
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(20), dp(24), dp(20), dp(24)); ScrollView s = new ScrollView(this); s.addView(l); setContentView(s);
        TextView t = new TextView(this); t.setText("Què vols veure en aquest giny?"); t.setTextSize(19); t.setTextColor(getColor(R.color.tinta)); t.setPadding(0, 0, 0, dp(18)); l.addView(t);
        opcio(l, "Totes les inversions", "tot");
        try { JSONObject n = new JSONObject(Giny.prefs(this).getString("noms", "{}")); if (n.length() > 1) for (Iterator<String> it = n.keys(); it.hasNext(); ) { String k = it.next(); opcio(l, n.getString(k), "p:" + k); } } catch (org.json.JSONException e) { /* encara no se saben els noms */ }
        opcio(l, "Patrimoni net", "net");
    }
}
