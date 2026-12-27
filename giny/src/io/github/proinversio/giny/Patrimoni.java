package io.github.proinversio.giny;

import java.util.Iterator;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Comptes, casa, altres béns i préstecs. Els mateixos càlculs que tools.js. Les dates són text AAAA-MM-DD. */
final class Patrimoni {
    private static long dia(String d) { return java.util.Date.UTC(Integer.parseInt(d.substring(0, 4)) - 1900, Integer.parseInt(d.substring(5, 7)) - 1, Integer.parseInt(d.substring(8, 10)), 0, 0, 0) / 86400000L; }
    private static double centims(double v) { return Math.round(v * 100 + 1e-7) / 100.0; }
    /** L'últim saldo posat fins a un dia, o null. */
    private static JSONArray ultim(JSONArray b, String d) throws JSONException { JSONArray r = null; for (int i = 0; i < b.length(); i++) if (b.getJSONArray(i).getString(0).compareTo(d) <= 0) r = b.getJSONArray(i); return r; }

    static double compte(JSONArray saldos, String d) throws JSONException {
        JSONArray b = ultim(saldos, d); if (b == null) return 0; double v = b.getDouble(1), e = b.optDouble(2, 0); long n = Math.max(0, dia(d) - dia(b.getString(0)));
        if (b.length() < 4 || b.isNull(3) || e == 0) return v * Math.pow(1 + e, n / 365.0);
        double sostre = b.getDouble(3), e2 = b.optDouble(4, 0);
        for (; n > 0; n -= 30) { double y = Math.min(30, n) / 365.0; v += Math.min(v, sostre) * (Math.pow(1 + e, y) - 1) + Math.max(0, v - sostre) * (Math.pow(1 + e2, y) - 1); }
        return v;
    }
    /** Un habitatge es mou amb l'índex trimestral des del trimestre en què es va posar el valor. */
    static double casa(JSONArray valors, TreeMap<String, Double> index, String d) throws JSONException {
        JSONArray b = ultim(valors, d); if (b == null) return 0; double v = b.getDouble(1); String q = b.getString(0), fi = q.substring(0, 4) + "-" + new String[] {"03-31", "06-30", "09-30", "12-31"}[(Integer.parseInt(q.substring(5, 7)) - 1) / 3];
        Map.Entry<String, Double> de = index.floorEntry(fi), a = index.floorEntry(d); return de != null && a != null && a.getKey().compareTo(de.getKey()) > 0 ? v * a.getValue() / de.getValue() : v;
    }
    static double be(JSONObject g, String d) { String d0 = g.optString("d"); return d.compareTo(d0) < 0 ? 0 : g.optDouble("eur", 0) * Math.pow(1 - g.optDouble("down", 0) / 100, (dia(d) - dia(d0)) / 365.0); }
    private static String quota(String d, int diaMes) {
        int y = Integer.parseInt(d.substring(0, 4)), m = Integer.parseInt(d.substring(5, 7));
        for (;;) {
            int ult = m == 2 ? (y % 4 == 0 && y % 100 != 0 || y % 400 == 0 ? 29 : 28) : m == 4 || m == 6 || m == 9 || m == 11 ? 30 : 31;
            String p = y + (m < 10 ? "-0" : "-") + m + (Math.min(diaMes, ult) < 10 ? "-0" : "-") + Math.min(diaMes, ult); if (p.compareTo(d) > 0) return p; if (++m > 12) { m = 1; y++; }
        }
    }
    static double prestec(JSONObject l, String d) throws JSONException {
        JSONArray b = ultim(l.getJSONArray("bal"), d), abans = l.optJSONArray("was"); if (b == null) return 0; double queda = b.getDouble(1); int dm = l.optInt("day", 1);
        for (String p = quota(b.getString(0), dm); p.compareTo(d) <= 0 && queda > 0; p = quota(p, dm)) {
            double interes = l.optDouble("rate", 0), pay = l.optDouble("pay", 0);
            if (abans != null) for (int i = 0; i < abans.length(); i++) if (p.compareTo(abans.getJSONArray(i).getString(0)) <= 0) { interes = abans.getJSONArray(i).getDouble(1); pay = abans.getJSONArray(i).getDouble(2); break; }
            queda = Math.max(0, centims(queda + centims(queda * interes / 1200) - pay));
        }
        return queda;
    }

    static boolean teCases(JSONObject rec) throws JSONException { for (Iterator<String> it = rec.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith("a:") && rec.getJSONObject(k).optString("kind").equals("Habitatge")) return true; } return false; }
    /** Valor d'una part un dia, amb el deute en negatiu. */
    private static double part(String k, JSONObject o, TreeMap<String, Double> index, String d) throws JSONException {
        return k.startsWith("b:") ? be(o, d) : k.startsWith("l:") ? -prestec(o, d) : o.optString("kind").equals("Habitatge") ? casa(o.getJSONArray("bal"), index, d) : compte(o.getJSONArray("bal"), d);
    }
    static boolean es(String k) { return k.startsWith("a:") || k.startsWith("l:") || k.startsWith("b:"); }
    /** Tot menys les inversions. */
    static double total(JSONObject rec, TreeMap<String, Double> index, String d) throws JSONException { double v = 0; for (Iterator<String> it = rec.keys(); it.hasNext(); ) { String k = it.next(); if (es(k)) v += part(k, rec.getJSONObject(k), index, d); } return v; }
    /** Quan es va afegir l'última part grossa (casa, hipoteca): abans, la línia faria un salt que no és cap guany. */
    static String complet(JSONObject rec, TreeMap<String, Double> index, TreeMap<String, double[]> inversions, String avui) throws JSONException {
        String r = "";
        for (Iterator<String> it = rec.keys(); it.hasNext(); ) {
            String k = it.next(); if (!es(k)) continue; JSONObject o = rec.getJSONObject(k); String d = k.startsWith("b:") ? o.optString("d") : o.getJSONArray("bal").getJSONArray(0).getString(0); if (d.compareTo(avui) > 0) continue;
            Map.Entry<String, double[]> i = inversions.floorEntry(d); double tens = i == null ? 0 : i.getValue()[1];
            for (Iterator<String> jt = rec.keys(); jt.hasNext(); ) { String j = jt.next(); if (es(j) && !j.startsWith("l:")) tens += part(j, rec.getJSONObject(j), index, d); }
            if (Math.abs(part(k, o, index, d)) > .2 * tens && d.compareTo(r) > 0) r = d;
        }
        return r;
    }
}
