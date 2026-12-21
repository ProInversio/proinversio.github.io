package java.util;
/** Només per compilar: aquesta classe existeix al mòbil des de l'API 26 i l'android.jar que es fa servir és més antic. No s'inclou a l'APK. */
public class Base64 {
    public static Encoder getUrlEncoder() { return null; }
    public static Decoder getUrlDecoder() { return null; }
    public static class Encoder { public Encoder withoutPadding() { return null; } public String encodeToString(byte[] b) { return null; } }
    public static class Decoder { public byte[] decode(String s) { return null; } }
}
