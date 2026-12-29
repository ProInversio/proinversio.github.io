package io.github.proinversio.giny;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** Llegeix les dades sincronitzades (xifrades) i en calcula el valor. Sense res d'Android, per poder-ho provar a l'ordinador. */
final class Dades {
    static final String SERVEI = "https://proinversio-preus.ferro-app.workers.dev";
    double valor, cost, despeses, dia, anterior;
    String data = "";
    /** Guany de cada dia dels últims tres mesos, separat per comes. */
    String corba = "";
    /** Per dia: { guany, valor }. */
    TreeMap<String, double[]> valors = new TreeMap<>();
    private static final int DIES = 92;

    private static byte[] sha(String s) throws Exception { return MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")); }
    static String id(String codi) throws Exception { return Base64.getUrlEncoder().withoutPadding().encodeToString(sha("proinvest-id:" + codi)); }
    static String desxifra(String codi, String dades) throws Exception {
        String[] p = dades.split("\\."); Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(sha("proinvest-key:" + codi), "AES"), new GCMParameterSpec(128, Base64.getUrlDecoder().decode(p[0])));
        return new String(c.doFinal(Base64.getUrlDecoder().decode(p[1])), "UTF-8");
    }
    private static String demana(String cami, String cos) throws IOException { return obre(SERVEI + cami, cos); }
    private static String obre(String url, String cos) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(15000); h.setReadTimeout(30000); h.setRequestProperty("Origin", "https://proinversio.github.io");
            if (cos != null) { h.setRequestMethod("POST"); h.setDoOutput(true); h.getOutputStream().write(cos.getBytes("UTF-8")); }
            if (h.getResponseCode() != 200) throw new IOException("HTTP " + h.getResponseCode());
            InputStream in = h.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return out.toString("UTF-8");
        } finally { h.disconnect(); }
    }

    static final class Posicio { double n, cost; String divisa, isin, simbol; TreeMap<String, Double> propis = new TreeMap<>(); }
    private static final class Lot { double n, cost; String d; Lot(double n, double cost, String d) { this.n = n; this.cost = cost; this.d = d; } }

    private static int ordre(String t) { return t.equals("buy") ? 0 : t.equals("transfer") ? 1 : 2; }
    /** Mateix FIFO per cartera que l'app. */
    static Map<String, Posicio> posicions(JSONObject rec) throws Exception { return posicions(rec, "9999"); }
    /** El que hi havia un dia concret. Una posició inicial sense data compta com si hi hagués estat sempre, igual que al gràfic de l'app. */
    static Map<String, Posicio> posicions(JSONObject rec, String fins) throws Exception {
        List<JSONObject> tx = new ArrayList<>(); Map<String, Posicio> out = new HashMap<>();
        for (Iterator<String> it = rec.keys(); it.hasNext(); ) {
            String k = it.next(); JSONObject o = rec.getJSONObject(k);
            if (k.startsWith("t:")) { if (Boolean.TRUE.equals(o.opt("open")) || o.optString("d").compareTo(fins) <= 0) tx.add(o); }
            else if (k.startsWith("f:")) {
                Posicio p = new Posicio(); p.divisa = o.optString("ccy", "EUR"); p.isin = o.optString("isin", ""); p.simbol = o.optString("symbol", "");
                JSONArray m = o.optJSONArray("manual"); if (m != null) for (int i = 0; i < m.length(); i++) p.propis.put(m.getJSONArray(i).getString(0), m.getJSONArray(i).getDouble(1));
                out.put(k.substring(2), p);
            }
        }
        Collections.sort(tx, new Comparator<JSONObject>() { @Override public int compare(JSONObject a, JSONObject b) {
            int c = a.optString("d").compareTo(b.optString("d")); return c != 0 ? c : ordre(a.optString("t")) - ordre(b.optString("t")); } });
        Map<String, ArrayDeque<Lot>> lots = new HashMap<>();
        for (JSONObject t : tx) {
            String f = t.getString("f"), port = t.optString("p") + "|", tipus = t.getString("t"); double n = t.getDouble("n"), px = t.getDouble("px");
            if (!out.containsKey(f) || !rec.has("p:" + t.optString("p"))) continue;
            out.get(f).propis.put(t.getString("d"), px);
            if (tipus.equals("buy")) { cua(lots, port + f).add(new Lot(n, t.optDouble("basis", n * px * t.optDouble("fx", 1) + t.optDouble("fee", 0)), t.getString("d"))); continue; }
            List<Lot> trets = new ArrayList<>(); double falta = n, tret = 0; ArrayDeque<Lot> q = cua(lots, port + f);
            while (falta > 1e-6 && !q.isEmpty()) {
                Lot l = q.peek(); double x = Math.min(l.n, falta), c = l.cost * x / l.n; trets.add(new Lot(x, c, l.d)); l.n -= x; l.cost -= c; falta -= x; tret += x; if (l.n <= 1e-6) q.poll();
            }
            if (tipus.equals("transfer") && tret > 0) {
                JSONObject to = t.getJSONObject("to"); String g = to.getString("f"); if (!out.containsKey(g)) continue;
                if (to.optDouble("px", 0) > 0) out.get(g).propis.put(t.getString("d"), to.getDouble("px"));
                List<Lot> tots = new ArrayList<>(cua(lots, port + g)); for (Lot l : trets) tots.add(new Lot(to.getDouble("n") * l.n / tret, l.cost, l.d));
                Collections.sort(tots, new Comparator<Lot>() { @Override public int compare(Lot a, Lot b) { return a.d.compareTo(b.d); } });
                lots.put(port + g, new ArrayDeque<>(tots));
            }
        }
        for (Map.Entry<String, ArrayDeque<Lot>> e : lots.entrySet()) { Posicio p = out.get(e.getKey().substring(e.getKey().indexOf('|') + 1)); for (Lot l : e.getValue()) { p.n += l.n; p.cost += l.cost; } }
        for (Iterator<Posicio> it = out.values().iterator(); it.hasNext(); ) if (it.next().n <= 1e-6) it.remove();
        return out;
    }
    private static ArrayDeque<Lot> cua(Map<String, ArrayDeque<Lot>> m, String k) { ArrayDeque<Lot> q = m.get(k); if (q == null) { q = new ArrayDeque<>(); m.put(k, q); } return q; }

    /** Els preus ja baixats es guarden a `memo`: uns quants ginys poden fer servir els mateixos fons. */
    private static TreeMap<String, Double> preus(String cami, Map<String, TreeMap<String, Double>> memo) throws Exception {
        if (memo.containsKey(cami)) return memo.get(cami); JSONArray a = new JSONObject(demana(cami, null)).getJSONArray("prices"); TreeMap<String, Double> m = new TreeMap<>(); memo.put(cami, m);
        for (int i = 0; i < a.length(); i++) m.put(a.getJSONArray(i).getString(0), a.getJSONArray(i).getDouble(1)); return m;
    }
    private static double en(TreeMap<String, Double> m, String d) { Map.Entry<String, Double> e = m.floorEntry(d); return (e != null ? e : m.firstEntry()).getValue(); }

    static Dades calcula(JSONObject rec) throws Exception { return calcula(rec, new HashMap<String, TreeMap<String, Double>>()); }
    static Dades calcula(JSONObject rec, Map<String, TreeMap<String, Double>> memo) throws Exception {
        Dades r = new Dades(); Calendar c = Calendar.getInstance(); c.add(Calendar.DAY_OF_MONTH, -DIES - 10); String des = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime()), avui = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        c.add(Calendar.DAY_OF_MONTH, 10); String inici = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime()); Map<String, TreeMap<String, Double>> tots = new HashMap<>(), divises = new HashMap<>(); TreeSet<String> dies = new TreeSet<>();
        for (Iterator<String> it = rec.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith("c:")) r.despeses += rec.getJSONObject(k).optDouble("eur", 0); }
        Map<String, TreeMap<String, Double>> canvis = new HashMap<>();
        Map<String, Posicio> ara0 = posicions(rec);
        for (Map.Entry<String, Posicio> e0 : ara0.entrySet()) {
            Posicio p = e0.getValue();
            TreeMap<String, Double> fx = new TreeMap<>(); fx.put(avui, 1.0);
            if (!p.divisa.equals("EUR")) { if (!canvis.containsKey(p.divisa)) canvis.put(p.divisa, preus("/fx?ccy=" + p.divisa + "&from=" + des, memo)); fx = canvis.get(p.divisa); }
            TreeMap<String, Double> m = null;
            if (!p.isin.isEmpty() || !p.simbol.isEmpty()) try { m = preus("/prices?symbol=" + URLEncoder.encode(p.simbol, "UTF-8") + "&isin=" + URLEncoder.encode(p.isin, "UTF-8") + "&from=" + des, memo); } catch (IOException e) { if (p.propis.isEmpty()) throw e; }
            boolean mercat = m != null && !m.isEmpty(); if (!mercat) m = p.propis; tots.put(e0.getKey(), m); divises.put(e0.getKey(), fx); if (mercat) dies.addAll(m.tailMap(inici).keySet());
            double ara = p.n * m.lastEntry().getValue() * en(fx, avui); r.valor += ara; r.cost += p.cost;
            if (mercat && m.size() > 1) {
                String d1 = m.lastKey(), d0 = m.lowerKey(d1); double[] nou = noves(rec, e0.getKey(), d0, d1, m.get(d1) * en(fx, d1)); double canvi = Math.max(0, p.n - nou[0]) * (m.get(d1) * en(fx, d1) - m.get(d0) * en(fx, d0)) + nou[1];
                r.dia += canvi; r.anterior += ara - canvi; if (d1.compareTo(r.data) > 0) r.data = d1;
            }
        }
        r.valors = corba(rec, dies, tots, divises); r.corba = text(r.valors, 0);
        return r;
    }
    /** Participacions entrades després del valor anterior i el que han guanyat des del preu que es va pagar. Mateix càlcul que l'app. */
    private static double[] noves(JSONObject rec, String f, String d0, String d1, double preu) throws Exception {
        double n = 0, g = 0;
        for (Iterator<String> it = rec.keys(); it.hasNext(); ) {
            String k = it.next(); if (!k.startsWith("t:")) continue; JSONObject t = rec.getJSONObject(k), to = t.optJSONObject("to"); String d = t.optString("d");
            if (t.has("open") || !rec.has("p:" + t.optString("p")) || d.compareTo(d0) <= 0) continue;
            if (t.optString("t").equals("buy") && t.optString("f").equals(f)) { n += t.getDouble("n"); if (d.compareTo(d1) <= 0) g += t.getDouble("n") * (preu - t.getDouble("px") * t.optDouble("fx", 1)); }
            else if (t.optString("t").equals("transfer") && to != null && to.optString("f").equals(f)) n += to.getDouble("n");
        }
        return new double[] {n, g};
    }
    /** El guany de cada dia amb el que hi havia aleshores. Els fons que ja s'han venut o traspassat es valoren amb l'últim preu apuntat. */
    private static TreeMap<String, double[]> corba(JSONObject rec, TreeSet<String> dies, Map<String, TreeMap<String, Double>> tots, Map<String, TreeMap<String, Double>> divises) throws Exception {
        TreeMap<String, double[]> r = new TreeMap<>(); List<JSONObject> comissions = new ArrayList<>(), dividends = new ArrayList<>();
        for (Iterator<String> it = rec.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith("c:")) comissions.add(rec.getJSONObject(k)); else if (k.startsWith("d:")) dividends.add(rec.getJSONObject(k)); }
        for (String d : dies) {
            double g = 0, valor = 0; Map<String, Posicio> h = posicions(rec, d); if (h.isEmpty()) continue;
            for (Map.Entry<String, Posicio> e : h.entrySet()) {
                Posicio p = e.getValue(); TreeMap<String, Double> m = tots.get(e.getKey()), fx = divises.get(e.getKey()); if (m == null) m = p.propis;
                if (fx == null && !p.divisa.equals("EUR")) return new TreeMap<>();
                double v = p.n * en(m, d) * (fx == null ? 1 : en(fx, d)); valor += v; g += v - p.cost;
            }
            for (JSONObject c : comissions) if (c.optString("d").compareTo(d) <= 0) g -= c.optDouble("eur", 0);
            for (JSONObject c : dividends) if (c.optString("d").compareTo(d) <= 0) g += c.optDouble("eur", 0);
            r.put(d, new double[] {g, valor});
        }
        return r;
    }
    private static String text(TreeMap<String, double[]> m, int i) { StringBuilder b = new StringBuilder(); for (double[] v : m.values()) { if (b.length() > 0) b.append(','); b.append(Math.round(v[i] * 100) / 100.0); } return b.toString(); }

    /** Només el que és d'una cartera. */
    static JSONObject cartera(JSONObject rec, String id) throws Exception {
        JSONObject r = new JSONObject(); for (Iterator<String> it = rec.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith("f:") || k.equals("p:" + id) || "tcd".indexOf(k.charAt(0)) >= 0 && rec.getJSONObject(k).optString("p").equals(id)) r.put(k, rec.get(k)); } return r;
    }
    static JSONObject noms(JSONObject rec) throws Exception { JSONObject r = new JSONObject(); for (Iterator<String> it = rec.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith("p:")) r.put(k.substring(2), rec.getJSONObject(k).optString("name")); } return r; }
    private static TreeMap<String, Double> habitatge() {
        TreeMap<String, Double> m = new TreeMap<>();
        try {
            JSONArray a = new JSONObject(obre("https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/IPV1387?nult=200", null)).getJSONArray("Data");
            for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); int q = o.optInt("FK_Periodo") - 19; if (q >= 0 && q < 4 && o.optDouble("Valor", 0) > 0) m.put(o.getInt("Anyo") + "-" + new String[] {"03-31", "06-30", "09-30", "12-31"}[q], o.getDouble("Valor")); }
        } catch (Exception e) { return null; } return m;
    }
    /** Patrimoni net: inversions, comptes, casa i altres béns menys préstecs. `inv` és el càlcul de totes les inversions. */
    static Dades patrimoni(JSONObject rec, Dades inv) throws Exception {
        TreeMap<String, Double> index = new TreeMap<>(); if (Patrimoni.teCases(rec)) { index = habitatge(); if (index == null) throw new IOException("Sense índex"); }
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US); String avui = f.format(new Date()), des = Patrimoni.complet(rec, index, inv.valors, avui); Dades r = new Dades(); r.valor = inv.valor + Patrimoni.total(rec, index, avui); r.dia = inv.dia; r.anterior = inv.anterior; r.data = inv.data;
        Calendar c = Calendar.getInstance(); c.add(Calendar.DAY_OF_MONTH, -DIES);
        for (int i = 0; i <= DIES; i++, c.add(Calendar.DAY_OF_MONTH, 1)) { String d = f.format(c.getTime()); if (d.compareTo(des) < 0) continue; Map.Entry<String, double[]> e = inv.valors.floorEntry(d); if (e == null) e = inv.valors.firstEntry(); double v = i == DIES ? r.valor : (e == null ? 0 : e.getValue()[1]) + Patrimoni.total(rec, index, d); r.valors.put(d, new double[] {v, v}); }
        r.corba = text(r.valors, 0); return r;
    }
    /** Els registres sincronitzats, o null si el codi ja no té dades. */
    static JSONObject llegeix(String codi) throws Exception {
        JSONObject j = new JSONObject(demana("/sync-get", "{\"id\":\"" + id(codi) + "\"}")); if (j.isNull("data")) return null;
        return new JSONObject(desxifra(codi, j.getString("data"))).getJSONObject("rec");
    }
}
