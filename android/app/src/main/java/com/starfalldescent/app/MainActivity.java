package com.starfalldescent.app;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowManager;
import android.view.Window;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.text.Editable;
import android.text.TextWatcher;

public class MainActivity extends Activity {
    private static final String CRASH_KEY = "lastCrash";
    private WebView web;
    private EditText address;
    private LinearLayout start;
    private final int bg = Color.rgb(5, 11, 24), cyan = Color.rgb(99, 234, 255), white = Color.rgb(233, 247, 255);

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        installCrashReporter();
        try {
            try { getWindow().setStatusBarColor(bg); getWindow().setNavigationBarColor(bg); } catch (Throwable ignored) { }
            try { applyImmersiveMode(); } catch (Throwable ignored) { }
            getWindow().setSoftInputMode(WindowManagerSoftInputMode());
            android.content.SharedPreferences p = getPreferences(MODE_PRIVATE);
            String previousCrash = p.getString(CRASH_KEY, "");
            if (!previousCrash.isEmpty()) { showCrashReport(previousCrash); return; }
            startNormally();
        } catch (Throwable t) { showCrashReport(describe(t)); }
    }

    private void startNormally() {
        android.content.SharedPreferences p = getPreferences(MODE_PRIVATE);
        String saved = p.getString("server", ""), draft = p.getString("serverDraft", "");
        if (!draft.isEmpty() && !validServer(draft)) { buildStart(); }
        else if (!draft.isEmpty()) connect(draft);
        else if (!saved.isEmpty()) connect(saved);
        else buildStart();
    }

    private String describe(Throwable t) { java.io.StringWriter w = new java.io.StringWriter(); t.printStackTrace(new java.io.PrintWriter(w)); return "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + "), " + Build.MANUFACTURER + " " + Build.MODEL + "\n" + w; }

    /** Saves any uncaught exception so the next launch can show it instead of failing silently. */
    private void installCrashReporter() {
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread thread, Throwable error) {
                try { getPreferences(MODE_PRIVATE).edit().putString(CRASH_KEY, describe(error)).commit(); } catch (Throwable ignored) { }
                if (previous != null) previous.uncaughtException(thread, error); else System.exit(1);
            }
        });
    }

    private void showCrashReport(final String report) {
        LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setBackgroundColor(bg); box.setPadding(24, 40, 24, 24);
        TextView title = new TextView(this); title.setText("STARFALL hit an error"); title.setTextColor(cyan); title.setTextSize(22); box.addView(title);
        TextView hint = new TextView(this); hint.setText("Send this text to get it fixed, then tap CONTINUE."); hint.setTextColor(white); hint.setTextSize(14); hint.setPadding(0, 6, 0, 10); box.addView(hint);
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        TextView body = new TextView(this); body.setText(report); body.setTextColor(white); body.setTextSize(11); body.setTextIsSelectable(true); body.setTypeface(android.graphics.Typeface.MONOSPACE); scroll.addView(body);
        box.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        Button go = new Button(this); go.setText("CONTINUE"); go.setTextColor(bg); go.setBackgroundTintList(android.content.res.ColorStateList.valueOf(cyan)); box.addView(go);
        go.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            getPreferences(MODE_PRIVATE).edit().remove(CRASH_KEY).commit();
            try { startNormally(); } catch (Throwable t) { showCrashReport(describe(t)); }
        } });
        setContentView(box);
    }

    private int WindowManagerSoftInputMode() { return android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE; }

    private void applyImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) applyImmersiveMode(); }

    private void fitSafeArea(View view) { /* the web page applies env(safe-area-inset-*) itself; the setup screen uses fixed padding */ }

    private void buildStart() {
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        start = new LinearLayout(this); start.setOrientation(LinearLayout.VERTICAL); start.setGravity(Gravity.CENTER); start.setPadding(28, 60, 28, 30); start.setBackgroundColor(bg);
        TextView title = new TextView(this); title.setText("✦ STARFALL"); title.setTextColor(cyan); title.setTextSize(28); title.setGravity(Gravity.CENTER); title.setPadding(0,0,0,12); start.addView(title);
        TextView caption = new TextView(this); caption.setText("Connect to the computer running your game. Enter its local network address, such as http://192.168.1.20:8090/app. The address saves as you type, and the app reconnects when reopened."); caption.setTextColor(white); caption.setTextSize(15); caption.setGravity(Gravity.CENTER); caption.setPadding(0,0,0,18); start.addView(caption);
        address = new EditText(this); address.setSingleLine(true); address.setHint("http://192.168.1.20:8090/app"); address.setTextColor(white); address.setHintTextColor(Color.GRAY); address.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI); start.addView(address, new LinearLayout.LayoutParams(-1, -2));
        String saved = getPreferences(MODE_PRIVATE).getString("serverDraft", getPreferences(MODE_PRIVATE).getString("server", "")); address.setText(saved);
        address.addTextChangedListener(new TextWatcher() { public void beforeTextChanged(CharSequence s,int st,int count,int after){} public void onTextChanged(CharSequence s,int st,int before,int count){rememberAddress(s.toString());} public void afterTextChanged(Editable e){} });
        Button go = new Button(this); go.setText("CONNECT TO GAME"); go.setTextColor(bg); go.setBackgroundTintList(android.content.res.ColorStateList.valueOf(cyan)); start.addView(go); go.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { String entered=address.getText().toString().trim(); if(!validServer(entered)){address.setError("Enter a complete address, such as http://192.168.1.20:8090");return;} connect(entered); } });
        fitSafeArea(start); setContentView(start);
    }

    private String baseUrl(String value) { String s=value.trim();if(!s.startsWith("http://")&&!s.startsWith("https://"))s="http://"+s;int scheme=s.indexOf("://")+3,slash=s.indexOf('/',scheme);return slash>=0?s.substring(0,slash):s; }
    private boolean validServer(String value) { try { Uri u=Uri.parse(baseUrl(value));String host=u.getHost();return ("http".equals(u.getScheme())||"https".equals(u.getScheme()))&&host!=null&&!host.isEmpty()&&(host.contains(".")||host.equalsIgnoreCase("localhost"))&&(u.getPort()<0||u.getPort()<=65535); } catch(Exception e){return false;} }
    private void rememberAddress(String value) { android.content.SharedPreferences.Editor edit=getPreferences(MODE_PRIVATE).edit().putString("serverDraft",value);if(validServer(value))edit.putString("server",baseUrl(value)+"/app");edit.apply(); }
    @Override protected void onPause(){if(address!=null&&web==null)rememberAddress(address.getText().toString());if(web!=null)web.onPause();super.onPause();}

    private void connect(String url) {
        if (url == null || url.trim().isEmpty()) { if (start == null) buildStart(); return; }
        url = baseUrl(url) + "/app";
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // command deck stays awake during play
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // command deck stays awake during play
        getPreferences(MODE_PRIVATE).edit().putString("server", url).putString("serverDraft", url).commit();
        final String target = url;
        destroyWeb();
        web = new WebView(this); web.setBackgroundColor(bg); web.setVerticalScrollBarEnabled(false); web.setHorizontalScrollBarEnabled(false); web.setOverScrollMode(View.OVER_SCROLL_NEVER); WebSettings settings = web.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true); settings.setMediaPlaybackRequiresUserGesture(false); settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE); settings.setSupportZoom(false); settings.setBuiltInZoomControls(false); settings.setDisplayZoomControls(false); settings.setUseWideViewPort(true); settings.setLoadWithOverviewMode(true); settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false); settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
        fitSafeArea(web);
        web.setWebChromeClient(new WebChromeClient()); web.setWebViewClient(new WebViewClient() {
            @Override public void onReceivedError(final WebView view, android.webkit.WebResourceRequest request, android.webkit.WebResourceError error) { if (request.isForMainFrame()) backToSetup(view, target, "Can't reach the game server — check the address and Wi-Fi."); }
            @Override public void onReceivedHttpError(final WebView view, android.webkit.WebResourceRequest request, android.webkit.WebResourceResponse response) { if (request.isForMainFrame()) backToSetup(view, target, "Server answered HTTP " + response.getStatusCode() + " — check the address (it should open the game)."); }
        });
        setContentView(web); web.loadUrl(target);
    }

    private void backToSetup(final WebView view, final String target, final String message) {
        if (web == view) web = null;
        buildStart();
        if (address != null) { address.setText(target); address.setError(message); }
        view.post(new Runnable() { @Override public void run() { view.destroy(); } });
    }

    private void backToSetup(final WebView view, final String target, final String message) {
        if (web == view) web = null;
        buildStart();
        if (address != null) { address.setText(target); address.setError(message); }
        view.post(new Runnable() { @Override public void run() { view.destroy(); } });
    }

    private void destroyWeb() { if (web != null) { WebView old = web; web = null; old.stopLoading(); old.destroy(); } }

    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else if (web != null) { destroyWeb(); buildStart(); } else super.onBackPressed(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { destroyWeb(); super.onDestroy(); }
}
