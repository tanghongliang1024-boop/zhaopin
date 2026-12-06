package com.gaojiu.career;

import android.util.Base64;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import org.json.JSONObject;

// Lives in the separate instrumentation APK. Only the public-key response
// is substituted; the release WebView runs the actual SDK signature check.
final class VerifiedFixture {
    private static final String ISSUER = "https://xaklxubzlqzxnaropcnt.supabase.co/auth/v1";
    private static final String OWNER = "00000000-0000-4000-8000-000000000001";
    private static final String EMAIL = "mobile@example.test";
    final String session;
    private final byte[] keys;

    private static String encode(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }
    private static String unsigned(BigInteger number) {
        byte[] value = number.toByteArray();
        return encode(value[0] == 0 ? Arrays.copyOfRange(value, 1, value.length) : value);
    }

    VerifiedFixture() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair pair = generator.generateKeyPair();
        RSAPublicKey publicKey = (RSAPublicKey) pair.getPublic();
        keys = ("{\"issuer\":\"" + ISSUER + "\",\"jwks\":{\"keys\":[{\"kty\":\"RSA\",\"kid\":\"device-test\","
            + "\"use\":\"sig\",\"alg\":\"RS256\",\"n\":\"" + unsigned(publicKey.getModulus())
            + "\",\"e\":\"" + unsigned(publicKey.getPublicExponent()) + "\"}]}}").getBytes(StandardCharsets.UTF_8);
        long expires = System.currentTimeMillis() / 1000 + 3600;
        String header = "{\"alg\":\"RS256\",\"typ\":\"JWT\",\"kid\":\"device-test\"}";
        String claims = "{\"iss\":\"" + ISSUER + "\",\"sub\":\"" + OWNER + "\",\"email\":\"" + EMAIL
            + "\",\"exp\":" + expires + ",\"is_anonymous\":false,\"aud\":\"authenticated\",\"role\":\"authenticated\","
            + "\"app_metadata\":{\"provider\":\"email\"},\"amr\":[{\"method\":\"password\"}]}";
        String body = encode(header.getBytes(StandardCharsets.UTF_8)) + "." + encode(claims.getBytes(StandardCharsets.UTF_8));
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(pair.getPrivate());
        signer.update(body.getBytes(StandardCharsets.US_ASCII));
        JSONObject user = new JSONObject().put("id", OWNER).put("email", EMAIL).put("is_anonymous", false)
            .put("email_confirmed_at", "2026-01-01T00:00:00Z");
        session = new JSONObject().put("access_token", body + "." + encode(signer.sign())).put("refresh_token", "fixture")
            .put("token_type", "bearer").put("expires_at", expires).put("user", user).toString();
    }

    void useTestIssuer(Bridge bridge) {
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if ("/mobile/auth-keys.json".equals(request.getUrl().getPath()))
                    return new WebResourceResponse("application/json", "utf-8", new ByteArrayInputStream(keys));
                return super.shouldInterceptRequest(view, request);
            }
        });
    }
}
