package com.starfalldescent.tv;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

/**
 * STARFALL shared-screen theatre for Android TV (NVIDIA Shield, HY300 Pro projector, …).
 * Shows the game server's /tv page in a hardware-accelerated WebView, plays the optional SUB/WAVE
 * radio stream natively (android.media.MediaPlayer, so the app needs no third-party libraries)
 * and speaks AI narration through the system text-to-speech engine.
 */
public class MainActivity extends Activity {
    private static final int BG = Color.rgb(5, 11, 24), CYAN = Color.rgb(99, 234, 255), GOLD = Color.rgb(255, 209, 102), WHITE = Color.rgb(233, 247, 255);
    private WebView map;
    private MediaPlayer radio;
    private boolean radioPrepared = false;
    private float radioVolume = 0.8f;
    private Button radioButton;
    private String loadedStreamUrl = "";
    private boolean gmSubwaveEnabled = false, radioManuallyPaused = false, showing = false;
    private TextView radioStatus;
    private TextView mapMessage;
    private LinearLayout controlBar;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Runnable hideControls = new Runnable() {
        @Override public void run() {
            final LinearLayout bar = controlBar;
            if (bar == null || bar.getVisibility() != View.VISIBLE) return;
            bar.animate().alpha(0f).translationY(bar.getHeight() * 0.6f).setDuration(350).withEndAction(new Runnable() {
                @Override public void run() {
                    if (controlBar != bar) return;
                    bar.setVisibility(View.GONE); bar.setAlpha(1f); bar.setTranslationY(0);
                    if (map != null) map.requestFocus();
                }
            }).start();
        }
    };
    private EditText serverInput;
    private TextToSpeech narrator;
    private FrameLayout scene;
    private String serverUrl = "", streamUrl;
    private boolean mapError = false;
    private static final String CRASH_KEY = "lastCrash";

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        installCrashReporter();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        String previousCrash = prefs().getString(CRASH_KEY, "");
        if (!previousCrash.isEmpty()) { showCrashReport(previousCrash); return; }
        try { startNormally(); } catch (Throwable t) { showCrashReport(describe(t)); }
    }

    private void startNormally() {
        immersive();
        narrator = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override public void onInit(int status) { if (status == TextToSpeech.SUCCESS && narrator != null) narrator.setLanguage(Locale.US); }
        });
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
        String savedUrl = prefs().getString("server", ""), draft = prefs().getString("serverDraft", "");
        if (!draft.isEmpty() && !validServer(draft)) { serverUrl = savedUrl; showSetup(); }
        else if (!draft.isEmpty()) { serverUrl = normalizeServer(draft); prefs().edit().putString("server", serverUrl).commit(); launchShow(); }
        else { serverUrl = savedUrl; if (serverUrl.isEmpty()) showSetup(); else launchShow(); }
    }

    private String describe(Throwable t) { java.io.StringWriter w = new java.io.StringWriter(); t.printStackTrace(new java.io.PrintWriter(w)); return "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + "), " + Build.MANUFACTURER + " " + Build.MODEL + "\n" + w; }

    /** Saves any uncaught exception so the next launch can show it instead of failing silently (parity with the phone app). */
    private void installCrashReporter() {
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread thread, Throwable error) {
                try { prefs().edit().putString(CRASH_KEY, describe(error)).commit(); } catch (Throwable ignored) { }
                if (previous != null) previous.uncaughtException(thread, error); else System.exit(1);
            }
        });
    }

    private void showCrashReport(final String report) {
        leaveShow();
        LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setBackgroundColor(BG); box.setPadding(34, 28, 34, 28);
        TextView title = label("STARFALL hit an error", 24, CYAN); box.addView(title);
        TextView hint = label("Send this text to get it fixed, then press CONTINUE.", 15, WHITE); hint.setPadding(0, 6, 0, 10); box.addView(hint);
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        TextView body = label(report, 12, WHITE); body.setTypeface(Typeface.MONOSPACE); scroll.addView(body);
        box.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        Button go = button("CONTINUE"); box.addView(go);
        go.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            prefs().edit().remove(CRASH_KEY).commit();
            try { startNormally(); } catch (Throwable t) { showCrashReport(describe(t)); }
        } });
        setContentView(box); go.requestFocus();
    }

    private android.content.SharedPreferences prefs() { return getSharedPreferences("starfall-tv", MODE_PRIVATE); }
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) immersive(); }
    private GradientDrawable panel(int color) { GradientDrawable d = new GradientDrawable(); d.setColor(color); d.setCornerRadius(18); d.setStroke(2, 0xff1f4a68); return d; }
    private TextView label(String text, int size, int color) { TextView v = new TextView(this); v.setText(text); v.setTextColor(color); v.setTextSize(size); v.setGravity(Gravity.CENTER_VERTICAL); return v; }
    private Button button(String text) {
        final Button b = new Button(this); b.setText(text); b.setTextColor(0xff04101c); b.setTextSize(15); b.setTypeface(null, Typeface.BOLD);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(CYAN)); b.setFocusable(true); b.setFocusableInTouchMode(true);
        b.setOnFocusChangeListener(new View.OnFocusChangeListener() { @Override public void onFocusChange(View v, boolean focused) { b.setScaleX(focused ? 1.08f : 1f); } });
        return b;
    }

    /** Tears down the map view, radio and control bar so the setup screen starts from a clean state. */
    private void leaveShow() {
        showing = false;
        uiHandler.removeCallbacks(hideControls);
        releaseRadio();
        gmSubwaveEnabled = false; radioManuallyPaused = false;
        if (map != null) { WebView old = map; map = null; old.stopLoading(); old.destroy(); }
        if (narrator != null) narrator.stop();
        controlBar = null; radioButton = null; radioStatus = null; mapMessage = null; scene = null;
    }

    private void showSetup() {
        leaveShow();
        LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(34, 28, 34, 28); box.setBackground(panel(0xf00b1a2e));
        TextView title = label("✦  STARFALL · ANDROID TV", 25, CYAN); title.setGravity(Gravity.CENTER); title.setPadding(0, 0, 0, 12); box.addView(title);
        TextView note = label("Connect to the computer running the game. Find its Wi-Fi address in your router or computer network settings. The address saves as you type, and STARFALL reconnects when reopened.", 16, WHITE); note.setGravity(Gravity.CENTER); note.setPadding(8, 0, 8, 12); box.addView(note);
        serverInput = new EditText(this); serverInput.setSingleLine(true); serverInput.setTextColor(WHITE); serverInput.setHintTextColor(0xff7fa3bd); serverInput.setHint("Game server, e.g. http://192.168.1.20:8090");
        serverInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        String draft = prefs().getString("serverDraft", ""); serverInput.setText(draft.isEmpty() ? serverUrl : draft);
        box.addView(serverInput, new LinearLayout.LayoutParams(-1, -2));
        serverInput.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            public void onTextChanged(CharSequence s, int start, int before, int count) { rememberServerAddress(s.toString()); }
            public void afterTextChanged(Editable e) {}
        });
        Button start = button("START GALACTIC BROADCAST"); LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, -2); bp.topMargin = 14; box.addView(start, bp);
        TextView tip = label("The map is GPU accelerated. Configure the SUB/WAVE stream in the game host's /gm settings; audio and narration play natively, no remote press needed.", 13, GOLD); tip.setGravity(Gravity.CENTER); tip.setPadding(8, 12, 8, 0); box.addView(tip);
        LinearLayout root = new LinearLayout(this); root.setGravity(Gravity.CENTER); root.setPadding(50, 24, 50, 24); root.setBackgroundColor(BG); root.addView(box, new LinearLayout.LayoutParams(760, -2)); setContentView(root);
        start.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String s = serverInput.getText().toString().trim();
                if (!validServer(s)) { serverInput.setError("Enter a complete address, such as http://192.168.1.20:8090"); return; }
                serverUrl = normalizeServer(s); prefs().edit().putString("server", serverUrl).putString("serverDraft", serverUrl).commit(); hideKeyboard(); launchShow();
            }
        });
        start.requestFocus();
    }
    private void hideKeyboard() { if (serverInput != null) { Object service = getSystemService(Context.INPUT_METHOD_SERVICE); if (service instanceof android.view.inputmethod.InputMethodManager) ((android.view.inputmethod.InputMethodManager) service).hideSoftInputFromWindow(serverInput.getWindowToken(), 0); serverInput.clearFocus(); } }
    private String normalizeServer(String value) {
        String s = value.trim(); if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://" + s;
        int scheme = s.indexOf("://") + 3, slash = s.indexOf('/', scheme); if (slash >= 0) s = s.substring(0, slash);
        return s + "/";
    }
    private boolean validServer(String value) {
        try { Uri u = Uri.parse(normalizeServer(value)); String host = u.getHost(); return host != null && !host.isEmpty() && ("http".equals(u.getScheme()) || "https".equals(u.getScheme())) && (host.contains(".") || host.equalsIgnoreCase("localhost")) && (u.getPort() < 0 || u.getPort() <= 65535); }
        catch (Exception e) { return false; }
    }
    private void rememberServerAddress(String value) { android.content.SharedPreferences.Editor edit = prefs().edit().putString("serverDraft", value); if (validServer(value)) edit.putString("server", normalizeServer(value)); edit.apply(); }

    private void launchShow() {
        leaveShow();
        showing = true;
        scene = new FrameLayout(this); scene.setBackgroundColor(Color.BLACK);
        map = new WebView(this); map.setLayerType(View.LAYER_TYPE_HARDWARE, null); map.setBackgroundColor(Color.BLACK);
        WebSettings ws = map.getSettings(); ws.setJavaScriptEnabled(true); ws.setDomStorageEnabled(true); ws.setMediaPlaybackRequiresUserGesture(false); ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE); ws.setSupportZoom(false); ws.setUseWideViewPort(true); ws.setLoadWithOverviewMode(false); ws.setTextZoom(100); // 12.36.4: without wide viewport WebView lays out at ~980 CSS px and stretches it over the 1080p/4K panel (grainy, HUD out of place)
        ws.setOffscreenPreRaster(true); ws.setAllowFileAccess(false); ws.setAllowContentAccess(false); ws.setAllowFileAccessFromFileURLs(false); ws.setAllowUniversalAccessFromFileURLs(false);
        map.addJavascriptInterface(new Object() {
            // 12.28.2: device identity for the web graphics profile — Shield
            // (Tegra) gets HIGH/GPU defaults, projector-class boxes stay lean.
            @JavascriptInterface public String deviceInfo() {
                ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                long totalMemMb = 0; int memoryClassMb = 0;
                if (am != null) { am.getMemoryInfo(mi); totalMemMb = mi.totalMem / (1024 * 1024); memoryClassMb = am.getMemoryClass(); }
                return "{\"model\":\"" + json(Build.MODEL) + "\",\"manufacturer\":\"" + json(Build.MANUFACTURER)
                    + "\",\"device\":\"" + json(Build.DEVICE) + "\",\"hardware\":\"" + json(Build.HARDWARE)
                    + "\",\"board\":\"" + json(Build.BOARD) + "\",\"memoryClassMb\":" + memoryClassMb
                    + ",\"totalMemMb\":" + totalMemMb + ",\"hardwareConcurrency\":" + Runtime.getRuntime().availableProcessors() + "}";
            }
            private String json(String v) { return v == null ? "" : v.replace("\\", "").replace("\"", ""); }
            @JavascriptInterface public void gameStateReady() { runOnUiThread(new Runnable() { @Override public void run() { mapError = false; if (mapMessage != null) mapMessage.setVisibility(View.GONE); } }); }
            @JavascriptInterface public void configureSubwave(final String url, final boolean enabled, final double volume) {
                runOnUiThread(new Runnable() { @Override public void run() { MainActivity.this.configureSubwave(url, enabled, volume); } });
            }
            @JavascriptInterface public void speakNarration(final String text, final String faction) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        if (narrator == null || text == null) return;
                        float pitch = 0.95f, rate = 0.95f;
                        if ("choir".equals(faction)) { pitch = 1.15f; rate = 0.82f; }
                        else if ("helix".equals(faction)) { pitch = 1.2f; rate = 0.9f; }
                        else if ("leviathan".equals(faction)) { pitch = 0.65f; rate = 0.78f; }
                        else if ("syndicate".equals(faction)) { pitch = 0.85f; rate = 1.02f; }
                        narrator.setPitch(pitch); narrator.setSpeechRate(rate); narrator.speak(text, TextToSpeech.QUEUE_FLUSH, null, "starfall-narration");
                    }
                });
            }
            @JavascriptInterface public void stopNarration() { runOnUiThread(new Runnable() { @Override public void run() { if (narrator != null) narrator.stop(); } }); }
        }, "StarfallNative");
        scene.addView(map, new FrameLayout.LayoutParams(-1, -1));
        mapMessage = new TextView(this); mapMessage.setText("CONNECTING TO STARFALL…"); mapMessage.setTextColor(CYAN); mapMessage.setTextSize(22); mapMessage.setGravity(Gravity.CENTER); mapMessage.setPadding(28, 22, 28, 22); mapMessage.setBackground(panel(0xc90b1a2e));
        FrameLayout.LayoutParams messageLp = new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER); messageLp.setMargins(32, 32, 32, 72); scene.addView(mapMessage, messageLp);
        mapMessage.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (mapError) retryMap(); } });
        map.setWebChromeClient(new WebChromeClient());
        map.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { mapError = false; if (mapMessage != null) { mapMessage.setText("CONNECTING TO STARFALL…"); mapMessage.setVisibility(View.VISIBLE); } }
            @Override public void onReceivedError(WebView v, android.webkit.WebResourceRequest req, android.webkit.WebResourceError err) {
                if (req.isForMainFrame()) showMapError("CAN’T REACH GAME SERVER\nCheck the server address and Wi-Fi.\nOK: retry   ·   MENU: server / radio");
            }
            @Override public void onReceivedHttpError(WebView v, android.webkit.WebResourceRequest req, android.webkit.WebResourceResponse resp) {
                if (req.isForMainFrame()) showMapError("GAME SERVER ANSWERED HTTP " + resp.getStatusCode() + "\nCheck the server address.\nOK: retry   ·   MENU: server / radio");
            }
        });
        controlBar = new LinearLayout(this); controlBar.setGravity(Gravity.CENTER_VERTICAL); controlBar.setOrientation(LinearLayout.HORIZONTAL); controlBar.setPadding(22, 8, 22, 8); controlBar.setBackground(panel(0xe90b1a2e));
        radioStatus = label("SUB/WAVE · CONNECTING   (MENU key: show/hide this bar)", 16, GOLD); controlBar.addView(radioStatus, new LinearLayout.LayoutParams(0, -2, 1));
        radioButton = button("RADIO PAUSE"); radioButton.setTextSize(18); Button reconnect = button("SERVER / RADIO"); reconnect.setTextSize(18); controlBar.addView(radioButton); controlBar.addView(reconnect);
        FrameLayout.LayoutParams barLp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL); barLp.bottomMargin = 8; scene.addView(controlBar, barLp);
        radioButton.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { toggleRadio(); } });
        reconnect.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { showSetup(); } });
        map.setFocusable(true); map.setFocusableInTouchMode(true);
        map.setOnTouchListener(new View.OnTouchListener() { @Override public boolean onTouch(View v, MotionEvent event) { if (event.getAction() == MotionEvent.ACTION_DOWN) revealControls(false); return false; } });
        setContentView(scene); immersive(); getWindow().setFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        radioButton.post(new Runnable() { @Override public void run() { if (radioButton != null) { revealControls(false); if (map != null) map.requestFocus(); } } });
        map.loadUrl(serverUrl + "tv"); // 12.36.4: explicit shared-screen route, never the player console
        radioStatus.setText("D-PAD: menus/settings on screen   ·   MENU/SETTINGS key: show/hide this bar");
    }

    private void showMapError(final String text) {
        runOnUiThread(new Runnable() { @Override public void run() { mapError = true; if (mapMessage != null) { mapMessage.setText(text); mapMessage.setVisibility(View.VISIBLE); } } });
    }
    private void retryMap() { if (map != null) { mapError = false; map.loadUrl(serverUrl + "tv"); } }

    private boolean radioPlaying() { try { return radio != null && radioPrepared && radio.isPlaying(); } catch (IllegalStateException e) { return false; } }
    private void setRadioStatus(String text) { if (radioStatus != null) radioStatus.setText(text); }
    private void setRadioButton(String text) { if (radioButton != null) radioButton.setText(text); }

    private void startRadio() {
        if (streamUrl == null || streamUrl.isEmpty()) { setRadioStatus("SUB/WAVE · NO STREAM ADDRESS"); return; }
        releaseRadio();
        final MediaPlayer mp = new MediaPlayer(); radio = mp; loadedStreamUrl = streamUrl; radioPrepared = false;
        mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        mp.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
            @Override public void onPrepared(MediaPlayer m) {
                if (radio != m) return;
                radioPrepared = true; m.setVolume(radioVolume, radioVolume);
                if (radioManuallyPaused) { setRadioStatus("SUB/WAVE · PAUSED"); setRadioButton("RADIO PLAY"); }
                else { m.start(); setRadioStatus("SUB/WAVE · ON AIR"); setRadioButton("RADIO PAUSE"); }
            }
        });
        mp.setOnInfoListener(new MediaPlayer.OnInfoListener() {
            @Override public boolean onInfo(MediaPlayer m, int what, int extra) {
                if (radio != m) return false;
                if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) setRadioStatus("SUB/WAVE · TUNING IN");
                else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END && !radioManuallyPaused) setRadioStatus("SUB/WAVE · ON AIR");
                return false;
            }
        });
        mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override public boolean onError(MediaPlayer m, int what, int extra) { if (radio == m) { radioPrepared = false; setRadioStatus("SUB/WAVE · CHECK STREAM URL / NETWORK"); } return true; }
        });
        try { mp.setDataSource(streamUrl); setRadioStatus("SUB/WAVE · TUNING IN"); mp.prepareAsync(); }
        catch (Exception e) { setRadioStatus("SUB/WAVE · CHECK STREAM URL / NETWORK"); }
    }
    private void configureSubwave(String url, boolean enabled, double volume) {
        String next = url == null ? "" : url.trim(); radioVolume = (float) Math.max(0, Math.min(1, volume));
        if (!enabled || next.isEmpty()) { gmSubwaveEnabled = false; radioManuallyPaused = false; releaseRadio(); setRadioStatus("SUB/WAVE · OFF IN GM SETTINGS"); setRadioButton("RADIO PLAY"); return; }
        boolean changed = !next.equals(loadedStreamUrl), activated = !gmSubwaveEnabled;
        gmSubwaveEnabled = true;
        if (radio == null || changed) { radioManuallyPaused = false; streamUrl = next; startRadio(); }
        else {
            try { radio.setVolume(radioVolume, radioVolume); } catch (IllegalStateException e) { /* player is being rebuilt */ }
            if (activated) radioManuallyPaused = false;
            if (!radioManuallyPaused && radioPrepared && !radioPlaying()) { try { radio.start(); } catch (IllegalStateException e) { /* ignore */ } }
        }
        if (radioManuallyPaused) setRadioStatus("SUB/WAVE · PAUSED"); else if (radioPrepared) setRadioStatus("SUB/WAVE · ON AIR");
        setRadioButton(radioManuallyPaused ? "RADIO PLAY" : "RADIO PAUSE");
    }
    private void releaseRadio() {
        if (radio != null) { MediaPlayer old = radio; radio = null; radioPrepared = false; try { old.setOnPreparedListener(null); old.setOnErrorListener(null); old.setOnInfoListener(null); old.reset(); } catch (Exception e) { /* ignore */ } old.release(); }
        loadedStreamUrl = "";
    }
    private void revealControls(boolean focusControl) {
        if (controlBar == null) return;
        uiHandler.removeCallbacks(hideControls);
        controlBar.animate().cancel(); controlBar.setVisibility(View.VISIBLE); controlBar.setAlpha(1f); controlBar.setTranslationY(0);
        if (focusControl && radioButton != null) radioButton.requestFocus();
        uiHandler.postDelayed(hideControls, 6500);
    }
    private boolean barVisible() { return controlBar != null && controlBar.getVisibility() == View.VISIBLE; }
    private void hideBarNow() {
        uiHandler.removeCallbacks(hideControls);
        if (controlBar != null) { controlBar.animate().cancel(); controlBar.setVisibility(View.GONE); controlBar.setAlpha(1f); controlBar.setTranslationY(0); }
        if (map != null) map.requestFocus();
    }
    /**
     * Remote keys go to the game page (the D-pad drives the map; audio auto-unlocks via the native bridge).
     * MENU opens the radio / server bar and gives it focus; UP or MENU again closes it.
     */
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if (!showing) return super.dispatchKeyEvent(event);
        int code = event.getKeyCode();
        if (event.getAction() == KeyEvent.ACTION_UP && code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) { toggleRadio(); return true; }
        if (mapError && (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_NUMPAD_ENTER)) { if (event.getAction() == KeyEvent.ACTION_UP) retryMap(); return true; }
        // Shield remote has no MENU key on some models: MENU / SETTINGS /
        // GUIDE / INFO all reveal (or hide) the radio / server bar.
        if (code == KeyEvent.KEYCODE_MENU || code == KeyEvent.KEYCODE_SETTINGS || code == KeyEvent.KEYCODE_GUIDE || code == KeyEvent.KEYCODE_INFO) {
            if (event.getAction() == KeyEvent.ACTION_UP) { if (barVisible()) hideBarNow(); else revealControls(true); }
            return true;
        }
        if (barVisible() && controlBar.hasFocus()) {
            if (code == KeyEvent.KEYCODE_DPAD_UP) { if (event.getAction() == KeyEvent.ACTION_DOWN) hideBarNow(); return true; }
            if (event.getAction() == KeyEvent.ACTION_DOWN) revealControls(false);
        }
        return super.dispatchKeyEvent(event);
    }
    private void toggleRadio() {
        if (radio == null && !gmSubwaveEnabled) { setRadioStatus("SUB/WAVE · ENABLE IT IN GM SETTINGS"); return; }
        if (radio == null) { radioManuallyPaused = false; startRadio(); }
        else if (radioPlaying()) { radio.pause(); radioManuallyPaused = true; setRadioStatus("SUB/WAVE · PAUSED"); setRadioButton("RADIO PLAY"); }
        else if (radioPrepared) { radio.start(); radioManuallyPaused = false; setRadioStatus("SUB/WAVE · ON AIR"); setRadioButton("RADIO PAUSE"); }
    }
    /** Back first escapes in-page focus (minimap aim, overlays, panels — Karl
        Shield minimap trap); only unhandled Back leaves for the setup screen. */
    @Override public void onBackPressed() {
        if (showing && map != null) {
            map.evaluateJavascript("window.__tvBack&&window.__tvBack()?'1':'0'", r -> { if (!"\"1\"".equals(r)) showSetup(); });
        } else super.onBackPressed();
    }
    @Override protected void onResume() { super.onResume(); if (map != null) map.onResume(); }
    @Override protected void onPause() { if (map != null) map.onPause(); super.onPause(); }
    @Override protected void onDestroy() {
        uiHandler.removeCallbacks(hideControls);
        releaseRadio();
        if (map != null) { map.destroy(); map = null; }
        if (narrator != null) { narrator.stop(); narrator.shutdown(); narrator = null; }
        super.onDestroy();
    }
}
