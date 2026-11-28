# Financeiro Ambulante (app clássico) no Android Studio

Projeto Android que abre o app clássico (pasta `classico/` do repositório) dentro do celular, sem internet.
É um app separado do "Vendas Ambulante" (outro `applicationId`): os dois podem ficar instalados juntos.

## Abrir e gerar o APK

1. No Android Studio: **File → Open…** e escolha esta pasta (`android-classico`).
2. Espere o Gradle sincronizar (na primeira vez ele baixa o que precisa; leva alguns minutos).
3. Para gerar o APK: **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
   O arquivo sai em `app/build/outputs/apk/debug/app-debug.apk` (o Android Studio mostra um link "locate").
4. Ou ligue o celular no USB (com depuração USB ativada) e toque em **Run ▶**.

O APK já sai assinado com a chave fixa `app/vendas.keystore`. Cada APK novo instala por cima do anterior
sem apagar os dados. Essa chave é para uso pessoal. Para publicar na Play Store, gere uma chave própria.

## Atualizar o app depois de mudar a pasta `classico/`

Os arquivos do app ficam copiados em `app/src/main/assets/www`. Depois de mudar algo em `classico/`, rode
na raiz do repositório:

    npm run android-classico:sync

e gere o APK de novo.

## Como funciona

- O app web roda num WebView, servido como site seguro (`https://appassets.androidplatform.net`).
  Os dados ficam no localStorage do próprio app, separados do navegador e do outro app.
- **Restaurar backup** abre o seletor de arquivos do Android.
- **Exportar JSON (Backup)** abre o "Salvar como" do Android (Downloads, Drive...).
- Avisos e confirmações aparecem como janelas do próprio app.
