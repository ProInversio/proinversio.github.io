package io.github.proinversio.giny;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class Giny extends AppWidgetProvider {
    static final String WEB = "https://proinversio.github.io/", REFRESCA = "io.github.proinversio.giny.REFRESCA";
    static final Locale CA = new Locale("ca", "ES");
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("giny", Context.MODE_PRIVATE); }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { pinta(c, null); demana(c); }
    @Override public void onReceive(Context c, Intent i) { if (REFRESCA.equals(i.getAction())) { pinta(c, "Actualitzant…"); demana(c); } else super.onReceive(c, i); }

    static void demana(Context c) {
        if (prefs(c).getString("codi", null) == null) return;
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(1, new ComponentName(c, Feina.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setOverrideDeadline(60000).build());
    }
    /** Què ensenya un giny: "tot", "net" o "p:" i la cartera. */
    static String que(Context c, int id) { return prefs(c).getString("que_" + id, "tot"); }
    static Set<String> triats(Context c) { Set<String> s = new HashSet<>(); for (int id : ids(c)) s.add(que(c, id)); return s; }
    static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, Giny.class)); }
    static String nom(Context c, String que) {
        if (que.equals("net")) return "Patrimoni net"; if (que.equals("tot")) return "Inversions";
        try { return new org.json.JSONObject(prefs(c).getString("noms", "{}")).optString(que.substring(2), "Cartera"); } catch (org.json.JSONException e) { return "Cartera"; }
    }
    @Override public void onDeleted(Context c, int[] ids) { SharedPreferences.Editor e = prefs(c).edit(); for (int id : ids) e.remove("que_" + id); e.apply(); }
    private static String signe(double v) { return v > 0 ? "+" : ""; }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { m.updateAppWidget(id, vista(c, null, o, que(c, id))); }
    /** Dibuixa l'últim valor desat a cada giny, segons la seva mida. */
    static void pinta(Context c, String avis) {
        AppWidgetManager m = AppWidgetManager.getInstance(c); for (int id : ids(c)) m.updateAppWidget(id, vista(c, avis, m.getAppWidgetOptions(id), que(c, id)));
    }
    static RemoteViews vista(Context c, String avis, Bundle o, String que) {
        int w = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT); return vista(c, avis, w > 0 ? w : 320, h > 0 ? h : 180, que);
    }
    /** Mides en dp. Amb poca alçada el gràfic va al costat; si tampoc hi ha amplada, no hi surt. */
    static RemoteViews vista(Context c, String avis, int w, int h, String que) {
        String k = que.equals("tot") ? "" : que + "|", nom = nom(c, que); boolean net = que.equals("net");
        SharedPreferences p = prefs(c); boolean connectat = p.getString("codi", null) != null, baix = h < 145, estret = w < 250;
        RemoteViews v = new RemoteViews(c.getPackageName(), baix ? R.layout.giny_baix : R.layout.giny);
        Intent obre = connectat ? new Intent(Intent.ACTION_VIEW, Uri.parse(WEB)) : new Intent(c, Inici.class);
        v.setOnClickPendingIntent(R.id.tot, PendingIntent.getActivity(c, connectat ? 1 : 2, obre.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setOnClickPendingIntent(R.id.refresca, PendingIntent.getBroadcast(c, 3, new Intent(c, Giny.class).setAction(REFRESCA), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setViewVisibility(R.id.refresca, connectat ? View.VISIBLE : View.GONE);
        if (!connectat || !p.contains(k + "valor")) {
            v.setTextViewText(R.id.titol, nom); v.setTextViewText(R.id.valor, "ProInversió"); v.setViewVisibility(R.id.dia, View.GONE); v.setViewVisibility(R.id.grafic, View.INVISIBLE); v.setTextViewText(R.id.total, "");
            v.setTextViewText(R.id.peu, avis != null ? avis : connectat ? "Carregant…" : "Toca per connectar-lo"); v.setViewVisibility(R.id.peu, View.VISIBLE); return v;
        }
        double valor = num(p, k + "valor"), cost = num(p, k + "cost"), dia = num(p, k + "dia"), abans = num(p, k + "anterior"), guany = valor - cost - num(p, k + "despeses"); double[] q = corba(p.getString(k + "corba", "")); double tres = q == null ? 0 : q[q.length - 1] - q[0]; boolean amaga = p.getBoolean("amaga", false);
        NumberFormat e = NumberFormat.getCurrencyInstance(CA), t = NumberFormat.getPercentInstance(CA); t.setMinimumFractionDigits(2); t.setMaximumFractionDigits(2); e.setCurrency(java.util.Currency.getInstance("EUR"));
        String total = net ? q == null || valor == tres ? "–" : signe(tres) + t.format(tres / Math.abs(valor - tres)) : cost > 0 ? signe(guany) + t.format(guany / cost) : "–"; int sentit = dia > .004 ? 1 : dia < -.004 ? -1 : 0;
        // Amb els imports amagats, el títol i el número gran passen a ser el guany en percentatge.
        String d = p.getString(k + "data", ""), del = d.length() == 10 ? " · " + Integer.parseInt(d.substring(8)) + "/" + Integer.parseInt(d.substring(5, 7)) : "";
        v.setTextViewText(R.id.titol, (amaga ? net ? "Patrimoni, 3 mesos" : que.equals("tot") ? "Guany total" : nom : nom) + del); String fletxa = sentit > 0 ? "▲ " : sentit < 0 ? "▼ " : "", pct = t.format(Math.abs(dia / abans)), curt = abans <= 0 ? "Sense canvis" : fletxa + (amaga ? pct : e.format(Math.abs(dia))), llarg = abans <= 0 || amaga || net ? curt : curt + " · " + pct, gran = amaga ? total : e.format(valor);
        // Amplada aproximada del text en dp: si no hi cap tot, primer cau el percentatge i després els cèntims.
        double lloc = w - 40, lletra = baix ? 10.8 : 12.6; boolean aPart = !baix && estret; if (!baix && !aPart && gran.length() * lletra + llarg.length() * 6.2 + 28 > lloc) llarg = curt;
        if (!amaga && gran.length() * lletra + (baix || aPart ? 0 : llarg.length() * 6.2 + 28) > lloc) { NumberFormat e0 = (NumberFormat) e.clone(); e0.setMaximumFractionDigits(0); e0.setMinimumFractionDigits(0); gran = e0.format(valor); }
        v.setTextViewText(R.id.valor, gran);
        v.setViewVisibility(R.id.dia, aPart ? View.GONE : View.VISIBLE); v.setTextViewText(R.id.dia, llarg);
        if (abans > 0) v.setContentDescription(R.id.dia, "Últim dia: " + signe(dia) + (amaga ? "" : e.format(dia) + ", ") + signe(dia) + t.format(dia / abans));
        v.setTextColor(R.id.dia, c.getColor(sentit > 0 ? R.color.puja : sentit < 0 ? R.color.baixa : R.color.tinta2)); v.setInt(R.id.dia, "setBackgroundResource", sentit > 0 ? R.drawable.pindola_puja : sentit < 0 ? R.drawable.pindola_baixa : R.drawable.pindola);
        boolean hiCap = !baix || w >= 250; v.setViewVisibility(R.id.grafic, q != null && hiCap ? View.VISIBLE : baix ? View.GONE : View.INVISIBLE);
        if (q != null && hiCap) {
            float dp = Math.min(c.getResources().getDisplayMetrics().density, 3); int gw = Math.round((baix ? w - 168 : w) * dp), gh = Math.round((baix ? h - 24 : h - 118) * dp); boolean puja = q[q.length - 1] >= q[0];
            v.setImageViewBitmap(R.id.grafic, Grafic.dibuixa(q, Math.max(60, Math.min(gw, 1200)), Math.max(40, Math.min(gh, 700)), dp, c.getColor(puja ? R.color.puja : R.color.baixa)));
            v.setContentDescription(R.id.grafic, (net ? "Patrimoni" : "Guany") + " dels últims tres mesos, " + (puja ? "a l'alça" : "a la baixa"));
        }
        // En un giny estret, el guany del dia va a baix.
        v.setTextViewText(R.id.peu, avis != null ? avis : aPart ? "Últim dia" : q == null ? "Vist " + new SimpleDateFormat("d/M HH:mm", CA).format(new Date(p.getLong("hora", 0))) : amaga ? (net ? "Patrimoni" : "Guany") + ", últims 3 mesos" : "3 mesos: " + signe(tres) + e.format(tres)); v.setViewVisibility(R.id.peu, baix && avis == null ? View.GONE : View.VISIBLE);
        if (baix && avis != null) v.setViewVisibility(R.id.dia, View.GONE);
        v.setTextViewText(R.id.total, aPart ? (avis != null ? "" : curt) : amaga || net ? "" : "Guany total " + total); int to = aPart ? sentit : guany > .004 ? 1 : guany < -.004 ? -1 : 0; v.setTextColor(R.id.total, c.getColor(to > 0 ? R.color.puja : to < 0 ? R.color.baixa : R.color.tinta2)); return v;
    }
    private static double[] corba(String s) {
        String[] a = s.split(","); if (a.length < 5) return null; double[] v = new double[a.length]; for (int i = 0; i < a.length; i++) v[i] = Double.parseDouble(a[i]); return v;
    }
    private static double num(SharedPreferences p, String k) { return Double.parseDouble(p.getString(k, "0")); }
}
