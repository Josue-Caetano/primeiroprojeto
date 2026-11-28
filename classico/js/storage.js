/**
 * storage.js - Gerencia toda a persistência de dados no LocalStorage
 */

const StorageHelper = {
    keys: {
        PRODUCTS: 'amb_products',
        SALES: 'amb_sales',
        SETTINGS: 'amb_settings',
        INSUMOS: 'amb_insumos',
        RECIPES: 'amb_recipes',
        AUTH: 'amb_auth',
        // Partes do backup que este app não usa (gastos, fiado, clientes...): guardadas para voltarem no backup
        EXTRA: 'amb_extra'
    },

    defaultSettings: {
        feeDebit: 1.99,
        feeCredit: 4.99,
        feePix: 0.99,
        storeName: 'App Ambulante',
        userName: 'Vendedor',
        categories: ['Salgado', 'Suco', 'Revenda', 'Doce', 'Bebida']
    },

    // Senha: o formato antigo era só base64 (btoa). As senhas novas são gravadas como
    // "sha256:<hex>", o mesmo formato do app novo; os dois formatos são aceitos.
    hashPassword(password) {
        return btoa(unescape(encodeURIComponent(password)));
    },

    async sha256Hash(password) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
        return 'sha256:' + [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    },

    // Verifica se a senha está correta (assíncrono por causa do sha256)
    async verifyPassword(password) {
        const auth = this.get(this.keys.AUTH, null);
        if (!auth || !auth.passwordHash) return false;
        if (auth.passwordHash.startsWith('sha256:')) return (await this.sha256Hash(password)) === auth.passwordHash;
        return auth.passwordHash === this.hashPassword(password);
    },

    // Salva a senha (apenas no primeiro acesso)
    async setupPassword(password) {
        this.save(this.keys.AUTH, {
            passwordHash: await this.sha256Hash(password),
            createdAt: new Date().toISOString()
        });
    },

    // Altera a senha
    async changePassword(currentPassword, newPassword) {
        if (!(await this.verifyPassword(currentPassword))) return false;
        await this.setupPassword(newPassword);
        return true;
    },

    // Verifica se já tem senha configurada
    hasPassword() {
        return this.get(this.keys.AUTH, null) !== null;
    },

    // Seta o estado de login
    setLoggedIn(value) {
        if (value) {
            localStorage.setItem('amb_logged_in', '1');
        } else {
            localStorage.removeItem('amb_logged_in');
        }
    },

    // Verifica se está logado
    isLoggedIn() {
        return localStorage.getItem('amb_logged_in') === '1';
    },

    // Retorna todos os dados de uma chave, parseado
    get(key, defaultValue = []) {
        const data = localStorage.getItem(key);
        if (!data) return defaultValue;
        try {
            return JSON.parse(data);
        } catch (e) {
            console.error("Erro ao ler LocalStorage", e);
            return defaultValue;
        }
    },

    // Salva na chave
    save(key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
        } catch (e) {
            if (window.AppUI && !this.importando) AppUI.showToast("Sem espaço para salvar os dados neste navegador.", "error");
            throw e;
        }
    },

    // Atalhos
    getProducts() { return this.get(this.keys.PRODUCTS, []); },
    saveProducts(prods) { this.save(this.keys.PRODUCTS, prods); },

    getSales() { return this.get(this.keys.SALES, []); },
    saveSales(sales) { this.save(this.keys.SALES, sales); },

    getSettings() { 
        const s = this.get(this.keys.SETTINGS, null); 
        return s ? s : this.defaultSettings;
    },
    saveSettings(settings) { this.save(this.keys.SETTINGS, settings); },

    getInsumos() { return this.get(this.keys.INSUMOS, []); },
    saveInsumos(data) { this.save(this.keys.INSUMOS, data); },

    getRecipes() { return this.get(this.keys.RECIPES, []); },
    saveRecipes(data) { this.save(this.keys.RECIPES, data); },

    // Helpers Útil
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    },

    // Limpa todos os dados (incluindo autenticação)
    wipeAll() {
        localStorage.removeItem(this.keys.PRODUCTS);
        localStorage.removeItem(this.keys.SALES);
        localStorage.removeItem(this.keys.INSUMOS);
        localStorage.removeItem(this.keys.RECIPES);
        localStorage.removeItem(this.keys.AUTH);
        localStorage.removeItem(this.keys.EXTRA);
        localStorage.removeItem('amb_logged_in');
    },

    // Exportar Dados
    exportBackup() {
        const data = {
            ...this.get(this.keys.EXTRA, {}),
            products: this.getProducts(),
            sales: this.getSales(),
            insumos: this.getInsumos(),
            recipes: this.getRecipes(),
            settings: this.getSettings(),
            auth: this.get(this.keys.AUTH, null) || undefined,
            exportDate: new Date().toISOString()
        };
        const jsonString = JSON.stringify(data, null, 2);

        // Se estiver rodando no App Android (nossa ponte Java)
        if (window.AndroidApp && window.AndroidApp.downloadBackup) {
            window.AndroidApp.downloadBackup(jsonString);
            return;
        }

        // Se estiver rodando no Navegador comum
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(jsonString);
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href",     dataStr);
        downloadAnchorNode.setAttribute("download", "bck_financeiro_" + Date.now() + ".json");
        document.body.appendChild(downloadAnchorNode); // required for firefox
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    },

    importBackup(jsonString) {
        let data;
        try {
            data = JSON.parse(jsonString);
        } catch (e) {
            console.error("Erro ao importar JSON", e);
            return false;
        }
        if (!data || !Array.isArray(data.products) || !Array.isArray(data.sales)) return false;

        // Uma versão antiga gravava o Pix da maquininha como "pixMaquina"
        const forma = (m) => (m === 'pixMaquina' ? 'pix_mq' : m);
        data.sales.forEach(s => {
            s.method = forma(s.method);
            if (Array.isArray(s.payments)) s.payments.forEach(p => { p.method = forma(p.method); });
        });

        const conhecidas = ['products', 'sales', 'insumos', 'recipes', 'settings', 'auth', 'exportDate'];
        const extra = {};
        Object.keys(data).forEach(k => { if (!conhecidas.includes(k)) extra[k] = data[k]; });

        // guarda o que estava antes: se faltar espaço no meio, volta tudo como era
        const antes = {};
        Object.values(this.keys).forEach(k => { antes[k] = localStorage.getItem(k); });
        this.importando = true;
        try {
            this.saveProducts(data.products);
            this.saveSales(data.sales);
            this.saveInsumos(Array.isArray(data.insumos) ? data.insumos : []);
            this.saveRecipes(Array.isArray(data.recipes) ? data.recipes : []);
            if (data.settings) this.saveSettings({ ...this.defaultSettings, ...data.settings });
            this.save(this.keys.EXTRA, extra);
            if (data.auth && data.auth.passwordHash) {
                this.save(this.keys.AUTH, data.auth);
                this.setLoggedIn(true); // Se o backup tem senha, já loga automaticamente
            }
            return true;
        } catch (e) {
            console.error("Erro ao gravar o backup", e);
            Object.entries(antes).forEach(([k, v]) => {
                if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
            });
            return 'sem-espaco';
        } finally {
            this.importando = false;
        }
    }
};

window.StorageHelper = StorageHelper;
