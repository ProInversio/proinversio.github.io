package io.github.proinversio.giny;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONObject;

/** Baixa les dades en segon pla i repinta el giny. */
public class Feina extends JobService {
    @Override public boolean onStartJob(final JobParameters j) {
        new Thread() { @Override public void run() {
            SharedPreferences p = Giny.prefs(Feina.this); String codi = p.getString("codi", null), avis = null; boolean torna = false;
            if (codi != null) try {
                JSONObject rec = Dades.llegeix(codi); if (rec == null) avis = "Encara no hi ha dades sincronitzades";
                else {
                    Map<String, TreeMap<String, Double>> memo = new HashMap<>(); JSONObject noms = Dades.noms(rec); Dades tot = Dades.calcula(rec, memo); SharedPreferences.Editor e = p.edit().putString("noms", noms.toString()); desa(e, "", tot);
                    for (String que : Giny.triats(Feina.this)) {
                        if (que.equals("net")) desa(e, "net|", Dades.patrimoni(rec, tot));
                        else if (que.startsWith("p:") && noms.has(que.substring(2))) desa(e, que + "|", Dades.calcula(Dades.cartera(rec, que.substring(2)), memo));
                    }
                    if (codi.equals(p.getString("codi", null))) e.putLong("hora", System.currentTimeMillis()).apply();
                }
            } catch (Exception e) { avis = "No s'ha pogut actualitzar"; torna = true; }
            Giny.pinta(Feina.this, avis); jobFinished(j, torna);
        } }.start();
        return true;
    }
    private static void desa(SharedPreferences.Editor e, String k, Dades d) { e.putString(k + "valor", "" + d.valor).putString(k + "cost", "" + d.cost).putString(k + "despeses", "" + d.despeses).putString(k + "dia", "" + d.dia).putString(k + "anterior", "" + d.anterior).putString(k + "data", d.data).putString(k + "corba", d.corba); }
    @Override public boolean onStopJob(JobParameters j) { return true; }
}
