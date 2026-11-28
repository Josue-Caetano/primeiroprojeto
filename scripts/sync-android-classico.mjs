// Copia o app clássico (pasta classico/) para o projeto Android Studio dele
// (android-classico/app/src/main/assets/www). Uso: npm run android-classico:sync
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const www = root + 'android-classico/app/src/main/assets/www';

rmSync(www, { recursive: true, force: true });
// sw.js e manifest só servem para o site; no Android os arquivos já estão no aparelho
cpSync(root + 'classico', www, { recursive: true, filter: (src) => !/[\\/](sw\.js|manifest\.webmanifest)$/.test(src) });
writeFileSync(www + '/LEIA-ME.txt', 'Arquivos copiados de classico/ por "npm run android-classico:sync". Não edite aqui.\n');
console.log('App clássico copiado para', www);
