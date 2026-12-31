package ch.duartesantos.opengym;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.util.Base64;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Receives Android Share Sheet intents (text/links from Coupang, Naver, iHerb and screenshots)
 * and provides an In-App WebView product scanner with floating 1-tap viewport capture
 * (avoiding WAF/bot-blocking while letting users capture price + nutrition label in 1-2 taps).
 */
@CapacitorPlugin(name = "ShareImport")
public class ShareImportPlugin extends Plugin {
    private static final int MAX_IMG_DIM = 1400;
    private static final int MAX_IMAGES = 6;
    private static volatile JSObject pendingShare = null;
    private static volatile ShareImportPlugin activeInstance = null;

    @Override
    public void load() {
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) activeInstance = null;
        super.handleOnDestroy();
    }

    /** Called from MainActivity onCreate and onNewIntent. */
    public static void captureIntent(Context ctx, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;

        JSObject payload = new JSObject();
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (text != null && !text.trim().isEmpty()) payload.put("text", text.trim());
        if (subject != null && !subject.trim().isEmpty()) payload.put("subject", subject.trim());

        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else {
            ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        }

        JSArray images = new JSArray();
        for (int i = 0; i < uris.size() && images.length() < MAX_IMAGES; i++) {
            String dataUrl = readUriAsDataUrl(ctx, uris.get(i));
            if (dataUrl != null) images.put(dataUrl);
        }
        if (images.length() > 0) payload.put("images", images);

        if (!payload.has("text") && !payload.has("subject") && images.length() == 0) return;

        pendingShare = payload;
        ShareImportPlugin inst = activeInstance;
        if (inst != null) {
            inst.notifyListeners("shareReceived", payload, true);
        }
    }

    @PluginMethod
    public void consumePendingShare(PluginCall call) {
        JSObject out = new JSObject();
        JSObject item = pendingShare;
        pendingShare = null;
        if (item != null) out.put("share", item);
        call.resolve(out);
    }

    /**
     * Opens a fullscreen In-App WebView for a shared product URL with floating
     * "Scan screen" (capture viewport as JPEG) and "Done" buttons.
     */
    @PluginMethod
    public void openProductScanner(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://"))) {
            call.reject("Invalid URL");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                Dialog dialog = new Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
                dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

                LinearLayout root = new LinearLayout(activity);
                root.setOrientation(LinearLayout.VERTICAL);
                root.setBackgroundColor(Color.parseColor("#111114"));
                root.setFitsSystemWindows(true);

                // Top header bar
                LinearLayout topBar = new LinearLayout(activity);
                topBar.setOrientation(LinearLayout.HORIZONTAL);
                topBar.setGravity(Gravity.CENTER_VERTICAL);
                topBar.setPadding(dp(activity, 12), dp(activity, 10), dp(activity, 12), dp(activity, 10));
                topBar.setBackgroundColor(Color.parseColor("#18181c"));

                TextView titleView = new TextView(activity);
                titleView.setText(rawUrl);
                titleView.setTextColor(Color.WHITE);
                titleView.setTextSize(13f);
                titleView.setSingleLine(true);
                LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                titleView.setLayoutParams(titleLp);

                Button closeBtn = makePillButton(activity, "닫기", "#2c2c32", Color.WHITE);
                topBar.addView(titleView);
                topBar.addView(closeBtn);
                root.addView(topBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                // WebView container
                FrameLayout webFrame = new FrameLayout(activity);
                WebView webView = new WebView(activity);
                WebSettings ws = webView.getSettings();
                ws.setJavaScriptEnabled(true);
                ws.setDomStorageEnabled(true);
                ws.setLoadWithOverviewMode(true);
                ws.setUseWideViewPort(true);
                ws.setBuiltInZoomControls(true);
                ws.setDisplayZoomControls(false);
                CookieManager.getInstance().setAcceptCookie(true);
                CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

                webView.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        Uri u = request != null ? request.getUrl() : null;
                        String scheme = u != null ? u.getScheme() : null;
                        // Keep http/https inside the scanner; ignore intent:// app-hijack redirects (e.g. Coupang app open)
                        if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                            return false;
                        }
                        return true;
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        String pageTitle = view.getTitle();
                        if (pageTitle != null && !pageTitle.trim().isEmpty()) {
                            titleView.setText(pageTitle.trim());
                        }
                    }
                });

                webFrame.addView(webView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                root.addView(webFrame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

                // Bottom action bar: [Capture screen] [Analyze & Done]
                LinearLayout botBar = new LinearLayout(activity);
                botBar.setOrientation(LinearLayout.HORIZONTAL);
                botBar.setGravity(Gravity.CENTER_VERTICAL);
                botBar.setPadding(dp(activity, 12), dp(activity, 10), dp(activity, 12), dp(activity, 12));
                botBar.setBackgroundColor(Color.parseColor("#18181c"));

                List<String> captures = new ArrayList<>();
                Button captureBtn = makePillButton(activity, "📸 현재 화면 스캔 (0)", "#a3e635", Color.parseColor("#111114"));
                Button doneBtn = makePillButton(activity, "분석 완료", "#2c2c32", Color.WHITE);

                LinearLayout.LayoutParams capLp = new LinearLayout.LayoutParams(0, dp(activity, 44), 1.4f);
                capLp.setMarginEnd(dp(activity, 8));
                captureBtn.setLayoutParams(capLp);
                LinearLayout.LayoutParams doneLp = new LinearLayout.LayoutParams(0, dp(activity, 44), 1f);
                doneBtn.setLayoutParams(doneLp);

                botBar.addView(captureBtn);
                botBar.addView(doneBtn);
                root.addView(botBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                final boolean[] resolved = {false};

                captureBtn.setOnClickListener(v -> {
                    if (captures.size() >= MAX_IMAGES) {
                        Toast.makeText(activity, "최대 6장까지 캡처할 수 있습니다.", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String shot = captureViewAsDataUrl(webView);
                    if (shot != null) {
                        captures.add(shot);
                        captureBtn.setText("📸 현재 화면 스캔 (" + captures.size() + ")");
                        doneBtn.setBackground(pillBg(activity, "#3b82f6"));
                        Toast.makeText(activity, captures.size() + "장 캡처됨 (성분표로 스크롤 후 추가 캡처 가능)", Toast.LENGTH_SHORT).show();
                    }
                });

                doneBtn.setOnClickListener(v -> {
                    if (resolved[0]) return;
                    resolved[0] = true;
                    // If user tapped Done without capturing yet, auto-capture current viewport once
                    if (captures.isEmpty()) {
                        String shot = captureViewAsDataUrl(webView);
                        if (shot != null) captures.add(shot);
                    }
                    String pageTitle = webView.getTitle() != null ? webView.getTitle() : "";
                    String pageUrl = webView.getUrl() != null ? webView.getUrl() : rawUrl;
                    String priceJs = "(function(){try{"
                        + "var m=document.querySelector('meta[property=\"product:price:amount\"],meta[property=\"og:price:amount\"]');"
                        + "if(m&&m.content){var n=parseInt(String(m.content).replace(/[^0-9]/g,''),10);if(n>=1000&&n<5000000)return String(n);}"
                        + "var lds=document.querySelectorAll('script[type=\"application/ld+json\"]');"
                        + "for(var i=0;i<lds.length;i++){try{var j=JSON.parse(lds[i].textContent||'{}');var off=j.offers||(Array.isArray(j['@graph'])?j['@graph'].find(function(x){return x&&x.offers;})?.offers:null);var p=Array.isArray(off)?off[0]?.price:off?.price||off?.lowPrice;if(p){var n2=parseInt(String(p).replace(/[^0-9]/g,''),10);if(n2>=1000&&n2<5000000)return String(n2);}}catch(e){}}"
                        + "var sels=['.total-price strong','.final-price-amount','.price-value','[class*=\"sale-price\"]','[class*=\"final-price\"]'];"
                        + "for(var k=0;k<sels.length;k++){var el=document.querySelector(sels[k]);if(el&&el.textContent){var n3=parseInt(el.textContent.replace(/[^0-9]/g,''),10);if(n3>=1000&&n3<5000000)return String(n3);}}"
                        + "}catch(e){}return '';})()";
                    webView.evaluateJavascript(priceJs, val -> {
                        JSObject out = new JSObject();
                        out.put("title", pageTitle);
                        out.put("url", pageUrl);
                        if (val != null) {
                            String digits = val.replaceAll("[^0-9]", "");
                            if (!digits.isEmpty()) {
                                try {
                                    long p = Long.parseLong(digits);
                                    if (p >= 1000 && p < 5000000) out.put("pagePrice", p);
                                } catch (NumberFormatException ignored) {}
                            }
                        }
                        JSArray arr = new JSArray();
                        for (String c : captures) arr.put(c);
                        out.put("captures", arr);
                        dialog.dismiss();
                        webView.destroy();
                        call.resolve(out);
                    });
                });

                closeBtn.setOnClickListener(v -> {
                    if (resolved[0]) return;
                    resolved[0] = true;
                    JSObject out = new JSObject();
                    out.put("cancelled", true);
                    out.put("captures", new JSArray());
                    dialog.dismiss();
                    webView.destroy();
                    call.resolve(out);
                });

                dialog.setOnCancelListener(d -> {
                    if (resolved[0]) return;
                    resolved[0] = true;
                    JSObject out = new JSObject();
                    out.put("cancelled", true);
                    out.put("captures", new JSArray());
                    webView.destroy();
                    call.resolve(out);
                });

                dialog.setContentView(root);
                dialog.show();
                webView.loadUrl(rawUrl);
            } catch (Throwable e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    private static int dp(Context c, int v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    private static GradientDrawable pillBg(Context c, String hex) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(Color.parseColor(hex));
        gd.setCornerRadius(dp(c, 12));
        return gd;
    }

    private static Button makePillButton(Context c, String label, String bgHex, int textColor) {
        Button b = new Button(c);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(textColor);
        b.setTextSize(13f);
        b.setPadding(dp(c, 12), 0, dp(c, 12), 0);
        b.setBackground(pillBg(c, bgHex));
        return b;
    }

    private static String captureViewAsDataUrl(WebView view) {
        try {
            int w = view.getWidth();
            int h = view.getHeight();
            if (w <= 0 || h <= 0) return null;
            Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            view.draw(canvas);
            return encodeBitmapDataUrl(bmp);
        } catch (Throwable e) {
            return null;
        }
    }

    private static String readUriAsDataUrl(Context ctx, Uri uri) {
        try (InputStream is = ctx.getContentResolver().openInputStream(uri)) {
            if (is == null) return null;
            Bitmap bmp = BitmapFactory.decodeStream(is);
            if (bmp == null) return null;
            return encodeBitmapDataUrl(bmp);
        } catch (Throwable e) {
            return null;
        }
    }

    private static String encodeBitmapDataUrl(Bitmap src) {
        try {
            int w = src.getWidth();
            int h = src.getHeight();
            float scale = Math.min(1f, (float) MAX_IMG_DIM / Math.max(w, h));
            Bitmap out = scale < 1f
                    ? Bitmap.createScaledBitmap(src, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), true)
                    : src;
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            out.compress(Bitmap.CompressFormat.JPEG, 84, baos);
            if (out != src) out.recycle();
            src.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable e) {
            return null;
        }
    }
}
