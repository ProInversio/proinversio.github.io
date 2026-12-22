package io.github.proinversio.giny;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;

/** Baixa les dades en segon pla i repinta el giny. */
public class Feina extends JobService {
    @Override public boolean onStartJob(final JobParameters j) {
        new Thread() { @Override public void run() {
            SharedPreferences p = Giny.prefs(Feina.this); String codi = p.getString("codi", null), avis = null; boolean torna = false;
            if (codi != null) try {
                Dades d = Dades.baixa(codi);
                if (d == null) avis = "Encara no hi ha dades sincronitzades";
                else if (codi.equals(p.getString("codi", null))) p.edit().putString("valor", "" + d.valor).putString("cost", "" + d.cost).putString("despeses", "" + d.despeses).putString("dia", "" + d.dia).putString("anterior", "" + d.anterior).putString("data", d.data).putString("corba", d.corba).putLong("hora", System.currentTimeMillis()).apply();
            } catch (Exception e) { avis = "No s'ha pogut actualitzar"; torna = true; }
            Giny.pinta(Feina.this, avis); jobFinished(j, torna);
        } }.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters j) { return true; }
}
