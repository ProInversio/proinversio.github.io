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
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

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
    private static String signe(double v) { return v > 0 ? "+" : ""; }
    /** Dibuixa l'últim valor desat. */
    static void pinta(Context c, String avis) {
        AppWidgetManager m = AppWidgetManager.getInstance(c); int[] ids = m.getAppWidgetIds(new ComponentName(c, Giny.class)); if (ids.length > 0) m.updateAppWidget(ids, vista(c, avis));
    }
    static RemoteViews vista(Context c, String avis) {
        SharedPreferences p = prefs(c); RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.giny); boolean connectat = p.getString("codi", null) != null;
        Intent obre = connectat ? new Intent(Intent.ACTION_VIEW, Uri.parse(WEB)) : new Intent(c, Inici.class);
        v.setOnClickPendingIntent(R.id.tot, PendingIntent.getActivity(c, connectat ? 1 : 2, obre.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setOnClickPendingIntent(R.id.refresca, PendingIntent.getBroadcast(c, 3, new Intent(c, Giny.class).setAction(REFRESCA), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setViewVisibility(R.id.refresca, connectat ? View.VISIBLE : View.GONE);
        if (!connectat || !p.contains("valor")) {
            v.setTextViewText(R.id.valor, "ProInversió"); v.setTextColor(R.id.dia, c.getColor(R.color.tinta2)); v.setTextViewText(R.id.dia, connectat ? "Carregant…" : "Toca per connectar-lo"); v.setTextViewText(R.id.peu, avis == null ? "" : avis); return v;
        }
        double valor = num(p, "valor"), cost = num(p, "cost"), dia = num(p, "dia"), abans = num(p, "anterior"); double guany = valor - cost - num(p, "despeses"); boolean amaga = p.getBoolean("amaga", false);
        NumberFormat e = NumberFormat.getCurrencyInstance(CA), t = NumberFormat.getPercentInstance(CA); t.setMinimumFractionDigits(2); t.setMaximumFractionDigits(2); e.setCurrency(java.util.Currency.getInstance("EUR"));
        String pd = abans > 0 ? signe(dia) + t.format(dia / abans) : "", total = cost > 0 ? signe(guany) + t.format(guany / cost) : "";
        v.setTextViewText(R.id.valor, amaga ? "Guany " + total : e.format(valor));
        v.setTextViewText(R.id.dia, abans <= 0 ? "Sense canvis" : amaga ? pd + " últim dia" : signe(dia) + e.format(dia) + "  " + pd);
        v.setTextColor(R.id.dia, c.getColor(dia > .004 ? R.color.puja : dia < -.004 ? R.color.baixa : R.color.tinta2));
        String d = p.getString("data", ""), peu = avis;
        if (peu == null) { peu = (amaga ? "" : "Guany " + total + " · ") + "vist " + new SimpleDateFormat("d/M HH:mm", CA).format(new Date(p.getLong("hora", 0))); if (d.length() == 10) peu = "Valor del " + Integer.parseInt(d.substring(8)) + "/" + Integer.parseInt(d.substring(5, 7)) + " · " + peu; }
        v.setTextViewText(R.id.peu, peu); return v;
    }
    private static double num(SharedPreferences p, String k) { return Double.parseDouble(p.getString(k, "0")); }
}
