package io.github.proinversio.giny;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public class Inici extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); if (b == null) rep(getIntent()); mostra(); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); rep(i); mostra(); }

    /** El codi de sincronització arriba des del botó «Connecta'l» de l'app. */
    private void rep(Intent i) {
        String c = i.getStringExtra("codi"); if (c == null || !Intent.ACTION_VIEW.equals(i.getAction())) return;
        if (!c.matches("[\\w-]{22}")) { Toast.makeText(this, "El codi no és correcte", Toast.LENGTH_LONG).show(); return; }
        if (!c.equals(Giny.prefs(this).getString("codi", null))) { boolean amaga = Giny.prefs(this).getBoolean("amaga", false); Giny.prefs(this).edit().clear().putString("codi", c).putBoolean("amaga", amaga).commit(); }
        Giny.pinta(this, null); Giny.demana(this); Toast.makeText(this, "Connectat", Toast.LENGTH_SHORT).show();
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void text(LinearLayout l, String s) { TextView t = new TextView(this); t.setText(s); t.setTextSize(17); t.setLineSpacing(0, 1.2f); t.setPadding(0, 0, 0, dp(18)); l.addView(t); }
    private void boto(LinearLayout l, String s, View.OnClickListener f) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(16); b.setOnClickListener(f); l.addView(b, new LinearLayout.LayoutParams(-1, dp(56))); }
    private void web() { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Giny.WEB))); }

    private void mostra() {
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(20), dp(24), dp(20), dp(24)); ScrollView s = new ScrollView(this); s.addView(l); setContentView(s);
        if (Giny.prefs(this).getString("codi", null) == null) {
            text(l, "Per connectar-lo, obre ProInversió, ves a Configuració i, a «Giny per a Android», prem «Connecta'l».");
            boto(l, "Obre ProInversió", new View.OnClickListener() { @Override public void onClick(View v) { web(); } }); return;
        }
        text(l, "Connectat. El giny s'actualitza cada dues hores i quan prems la fletxa. Les dades viatgen xifrades.");
        boto(l, "Afegeix el giny a la pantalla", new View.OnClickListener() { @Override public void onClick(View v) { afegeix(); } });
        boto(l, "Obre ProInversió", new View.OnClickListener() { @Override public void onClick(View v) { web(); } });
        CheckBox a = new CheckBox(this); a.setText("Amaga els imports i ensenya només els percentatges"); a.setTextSize(16); a.setPadding(dp(8), dp(14), 0, dp(14)); a.setChecked(Giny.prefs(this).getBoolean("amaga", false)); l.addView(a);
        a.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() { @Override public void onCheckedChanged(CompoundButton v, boolean x) { Giny.prefs(Inici.this).edit().putBoolean("amaga", x).commit(); Giny.pinta(Inici.this, null); } });
        boto(l, "Desconnecta", new View.OnClickListener() { @Override public void onClick(View v) { Giny.prefs(Inici.this).edit().clear().commit(); Giny.pinta(Inici.this, null); mostra(); } });
    }
    /** requestPinAppWidget és de l'API 26 i es compila amb una de més antiga. */
    private void afegeix() {
        try { if ((Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, android.app.PendingIntent.class).invoke(getSystemService(AppWidgetManager.class), new ComponentName(this, Giny.class), null, null)) return; } catch (Exception e) { /* el llançador no ho permet */ }
        Toast.makeText(this, "Mantén premuda la pantalla d'inici, tria Ginys i busca ProInversió", Toast.LENGTH_LONG).show();
    }
}
