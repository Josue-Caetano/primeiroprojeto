package br.com.financeiroambulante;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Financeiro Ambulante (app clássico): abre o app web (pasta assets/www) num WebView.
 *
 * - Os arquivos são servidos por WebViewAssetLoader num endereço https "de mentira"
 *   (appassets.androidplatform.net). Assim o app funciona como num site: scripts em módulo,
 *   localStorage e a proteção da senha (crypto.subtle) funcionam, sem internet.
 * - "Restaurar backup": o seletor de arquivos do Android abre pelo onShowFileChooser.
 * - "Exportar JSON (Backup)": o app chama AndroidApp.downloadBackup(json) (ponte que o app já
 *   previa) e o Android abre "Salvar como" (sem pedir permissão). Downloads de "blob:" também
 *   são interceptados, por garantia.
 */
public class MainActivity extends Activity {

    private static final String START_URL = "https://appassets.androidplatform.net/assets/www/index.html";
    private static final int REQ_PICK_FILE = 1;
    private static final int REQ_SAVE_FILE = 2;

    /**
     * Intercepta downloads de "blob:" (backup .json e relatório .pdf) e manda o conteúdo para o Android
     * salvar: texto como texto; o resto (PDF) em base64, para não estragar os bytes.
     */
    private static final String DOWNLOAD_BRIDGE_JS =
            "(function(){" +
            "  if (window.__downloadBridge) return; window.__downloadBridge = true;" +
            "  var click = HTMLAnchorElement.prototype.click;" +
            "  HTMLAnchorElement.prototype.click = function(){" +
            "    if (this.download && this.href && this.href.indexOf('blob:') === 0) {" +
            "      var name = this.download;" +
            "      fetch(this.href).then(function(r){ return r.blob(); }).then(function(b){" +
            "        var type = b.type || 'application/octet-stream';" +
            "        if (/^text\\/|json/.test(type)) return b.text().then(function(t){ AndroidBridge.saveFile(name, t); });" +
            "        return new Promise(function(ok, erro){" +
            "          var fr = new FileReader();" +
            "          fr.onload = function(){ AndroidBridge.saveBase64(name, type, String(fr.result).split(',')[1] || ''); ok(); };" +
            "          fr.onerror = function(){ erro(fr.error); };" +
            "          fr.readAsDataURL(b);" +
            "        });" +
            "      }).catch(function(e){ alert('Não foi possível salvar o arquivo: ' + e); });" +
            "      return;" +
            "    }" +
            "    return click.call(this);" +
            "  };" +
            "})();";

    private WebView webView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private byte[] pendingSaveBytes;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = new WebView(this);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // localStorage: onde o app guarda produtos, vendas e ajustes
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.addJavascriptInterface(new AppBridge(), "AndroidApp");

        webView.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(@NonNull WebView view, @NonNull WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                view.evaluateJavascript(DOWNLOAD_BRIDGE_JS, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(DOWNLOAD_BRIDGE_JS, null); // garante, caso o início tenha escapado
            }
        });

        // WebChromeClient: mostra alert()/confirm() (ex.: "Excluir esta venda?") e abre o seletor de arquivos.
        // Os avisos são desenhados pelo próprio app: sem o título "A página em https://appassets... diz:".
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.confirm())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setNegativeButton("Cancelar", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, JsPromptResult result) {
                EditText input = new EditText(MainActivity.this);
                if (defaultValue != null) input.setText(defaultValue);
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setView(input)
                        .setPositiveButton("OK", (d, w) -> result.confirm(input.getText().toString()))
                        .setNegativeButton("Cancelar", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
                pendingFileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*"); // ".json" nem sempre é reconhecido como tipo; deixa escolher qualquer arquivo
                try {
                    startActivityForResult(Intent.createChooser(intent, "Escolha o backup"), REQ_PICK_FILE);
                } catch (Exception e) {
                    pendingFileCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    /** Métodos chamados pelo JavaScript da página. */
    private class Bridge {
        @JavascriptInterface
        public void saveFile(final String fileName, final String content) {
            pedirOndeSalvar(fileName, "application/json", content.getBytes(StandardCharsets.UTF_8));
        }

        @JavascriptInterface
        public void saveBase64(final String fileName, final String mime, final String base64) {
            pedirOndeSalvar(fileName, mime, Base64.decode(base64, Base64.DEFAULT));
        }
    }

    /** Ponte usada pelo app clássico (storage.js → exportBackup). */
    private class AppBridge {
        @JavascriptInterface
        public void downloadBackup(final String json) {
            String nome = "bck_financeiro_" + System.currentTimeMillis() + ".json";
            pedirOndeSalvar(nome, "application/json", json.getBytes(StandardCharsets.UTF_8));
        }
    }

    /** Abre o "Salvar como" do Android; o arquivo é gravado em onActivityResult. */
    private void pedirOndeSalvar(final String fileName, final String mime, final byte[] bytes) {
        runOnUiThread(() -> {
            pendingSaveBytes = bytes;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mime);
            intent.putExtra(Intent.EXTRA_TITLE, fileName);
            startActivityForResult(intent, REQ_SAVE_FILE);
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_FILE) {
            if (pendingFileCallback != null) {
                Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
                pendingFileCallback.onReceiveValue(uri != null ? new Uri[]{uri} : null);
                pendingFileCallback = null;
            }
        } else if (requestCode == REQ_SAVE_FILE) {
            byte[] bytes = pendingSaveBytes;
            pendingSaveBytes = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new IllegalStateException("sem acesso ao arquivo");
                out.write(bytes);
                Toast.makeText(this, "Arquivo salvo", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Erro ao salvar o arquivo: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
