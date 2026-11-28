/**
 * ui.js - Controla manipulação do DOM e Elementos
 */

const AppUI = {
    currentView: 'view-dashboard',
    cart: [],
    payments: [],
    // Novos estados para precificação
    tempRecipeIngredients: [],
    chartWeek: null,
    chartTop: null,
    dashboardPeriod: 'week',
    historyLimit: 100,
    hasInitializedListeners: false, // Flag para evitar listeners duplicados

    init() {
        // 1. Verificar autenticação ANTES de fazer qualquer outra coisa
        if (!this.checkAuth()) return;

        // 2. Inicializar o app completo
        this.initApp();
    },

    // Inicializa o app completo (bind listeners + renders)
    initApp() {
        // Bind Nav apenas se não tiver sido inicializado ainda
        if (!this.hasInitializedListeners) {
            this.bindNavigation();

            // Listener para Filtro de Dashboard
            const filterSelect = document.getElementById('dash-filter-period');
            const customDatesContainer = document.getElementById('dash-custom-dates');
            const startDateInput = document.getElementById('dash-start-date');
            const endDateInput = document.getElementById('dash-end-date');

            if (filterSelect) {
                filterSelect.addEventListener('change', (e) => {
                    this.dashboardPeriod = e.target.value;
                    if (this.dashboardPeriod === 'custom') {
                        customDatesContainer.style.display = 'flex';
                        // Set default dates if empty (Local Time)
                        if (!startDateInput.value) {
                            const now = new Date();
                            const offset = now.getTimezoneOffset() * 60000;
                            const localISOTime = new Date(now - offset).toISOString().slice(0, 10);
                            startDateInput.value = localISOTime;
                        }
                        if (!endDateInput.value) {
                            const now = new Date();
                            const offset = now.getTimezoneOffset() * 60000;
                            const localISOTime = new Date(now - offset).toISOString().slice(0, 10);
                            endDateInput.value = localISOTime;
                        }
                    } else {
                        customDatesContainer.style.display = 'none';
                    }
                    this.renderDashboard();
                });
            }

            if (startDateInput) startDateInput.addEventListener('change', () => this.renderDashboard());
            if (endDateInput) endDateInput.addEventListener('change', () => this.renderDashboard());

            this.hasInitializedListeners = true; // Marca que os listeners já foram adicionados
        }

        const filterSelect = document.getElementById('dash-filter-period');
        const customDatesContainer = document.getElementById('dash-custom-dates');
        if (filterSelect) {
            this.dashboardPeriod = filterSelect.value || 'week';
            if (customDatesContainer) {
                customDatesContainer.style.display = this.dashboardPeriod === 'custom' ? 'flex' : 'none';
            }
        }

        // Renderizar inicial com segurança
        try {
            // Sincronizar título inicial com o nome da loja
            const settings = StorageHelper.getSettings();
            document.getElementById('header-title').textContent = settings.storeName || "Dashboard";

            this.renderDashboard();
            this.renderProductsList();
            this.renderPdvDropdown();
            this.updatePdvQuantityUI();
            this.renderProductTypes();
            this.renderRecentSales();
            this.renderCartList();
            this.updateProductSaleModeUI();
            this.applyHistoryPeriodFilter(document.getElementById('hist-period-filter')?.value || 'today', false);
            
            // Novos renders (Precificação)
            this.renderInsumosList();
            this.renderRecipesList();
            this.renderPricingDropdown();
        } catch (e) {
            console.error("Erro na inicialização da UI:", e);
        }
    },

    // Bind navigation listeners
    bindNavigation() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.currentTarget.getAttribute('data-target');
                this.switchView(target, e.currentTarget);
            });
        });
    },

    getLocalDateInputValue(date = new Date()) {
        const offset = date.getTimezoneOffset() * 60000;
        return new Date(date - offset).toISOString().slice(0, 10);
    },

    applyHistoryPeriodFilter(period = 'today', shouldRender = true) {
        const periodSelect = document.getElementById('hist-period-filter');
        const customDatesContainer = document.getElementById('hist-custom-dates');
        const startDateInput = document.getElementById('hist-start-date');
        const endDateInput = document.getElementById('hist-end-date');

        if (!startDateInput || !endDateInput) return;

        const now = new Date();
        let startDate = null;
        let endDate = null;

        if (period === 'today') {
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        } else if (period === 'week') {
            const day = now.getDay();
            const diff = now.getDate() - day + (day === 0 ? -6 : 1);
            startDate = new Date(now.getFullYear(), now.getMonth(), diff);
            endDate = new Date(startDate);
            endDate.setDate(startDate.getDate() + 6);
        } else if (period === 'month') {
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        } else if (period === 'year') {
            startDate = new Date(now.getFullYear(), 0, 1);
            endDate = new Date(now.getFullYear(), 11, 31);
        }

        if (periodSelect) {
            periodSelect.value = period;
        }

        if (customDatesContainer) {
            customDatesContainer.style.display = period === 'custom' ? 'grid' : 'none';
        }

        if (period === 'all') {
            startDateInput.value = '';
            endDateInput.value = '';
        } else if (period === 'custom') {
            if (!startDateInput.value) startDateInput.value = this.getLocalDateInputValue(now);
            if (!endDateInput.value) endDateInput.value = this.getLocalDateInputValue(now);
        } else if (startDate && endDate) {
            startDateInput.value = this.getLocalDateInputValue(startDate);
            endDateInput.value = this.getLocalDateInputValue(endDate);
        }

        if (shouldRender) {
            this.historyLimit = 100;
            this.renderHistory();
        }
    },

    updateProductSaleModeUI() {
        const saleMode = document.getElementById('prod-sale-mode')?.value || 'unit';
        const priceHelp = document.getElementById('prod-price-help');
        const costHelp = document.getElementById('prod-cost-help');

        if (priceHelp) {
            priceHelp.textContent = saleMode === 'weight'
                ? 'Informe o valor de venda por quilo.'
                : 'Informe o valor de venda por unidade.';
        }

        if (costHelp) {
            costHelp.textContent = saleMode === 'weight'
                ? 'Insira o custo que voce paga ou gasta para produzir/comprar 1 kg desse produto.'
                : 'Insira o custo unitario que voce paga ou gasta de insumos para fazer 1 unidade.';
        }
    },

    // A quantidade agora vem do toque no produto (e do peso, no modal de peso)
    updatePdvQuantityUI() {},

    formatSaleItemSummary(item) {
        const productName = item.name || item.productName || 'Produto';
        return `${Logic.formatQuantity(item.qty, item.saleMode)} ${productName}`;
    },

    buildDashboardItemsSummary(metrics, itemsLabel) {
        const lines = [];

        if (metrics.totalUnitItems > 0) {
            lines.push(`${Number(metrics.totalUnitItems).toLocaleString('pt-BR', {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            })} itens vendidos ${itemsLabel}`);
        }

        Object.entries(metrics.totalWeightByCategory || {}).forEach(([category, qty]) => {
            const categoryLabel = Logic.pluralizeCategoryLabel(category);
            lines.push(`${Number(qty).toLocaleString('pt-BR', {
                minimumFractionDigits: 0,
                maximumFractionDigits: 3
            })} kg de ${categoryLabel} vendidos ${itemsLabel}`);
        });

        if (lines.length === 0) {
            return `0 itens vendidos ${itemsLabel}`;
        }

        return lines.join('<br>');
    },

    // Verifica autenticação e mostra a tela de login se necessário
    checkAuth() {
        // Se não tem senha cadastrada, mostra a tela de cadastro
        if (!StorageHelper.hasPassword()) {
            StorageHelper.setLoggedIn(false); // Garante que o estado de login seja consistente
            this.bindPasswordToggle();
            this.showLogin();
            return false;
        }

        // Se tem senha e está logado, mostra o app normalmente
        if (StorageHelper.isLoggedIn()) {
            this.showApp();
            return true;
        }

        // Se tem senha mas não está logado, mostra a tela de login
        this.bindPasswordToggle();
        this.showLogin();
        return false;
    },

    // Bind apenas do toggle de password
    bindPasswordToggle() {
        // Toggle password visibility
        const toggleBtn = document.getElementById('toggle-password');
        const loginInput = document.getElementById('login-password');
        
        toggleBtn?.addEventListener('click', () => {
            if (loginInput.type === 'password') {
                loginInput.type = 'text';
                toggleBtn.innerHTML = '<i class="fas fa-eye-slash"></i>';
            } else {
                loginInput.type = 'password';
                toggleBtn.innerHTML = '<i class="fas fa-eye"></i>';
            }
        });
    },

    // Processa o login
    async handleLogin() {
        const password = document.getElementById('login-password').value;
        
        if (!password) {
            this.showToast('Digite sua senha!', 'warning');
            return;
        }

        if (await StorageHelper.verifyPassword(password)) {
            StorageHelper.setLoggedIn(true);
            this.showToast('Bem-vindo!', 'success');
            this.showApp();
            this.initApp(); // Inicializa TODO o app completo!
        } else {
            this.showToast('Senha incorreta!', 'error');
        }
    },

    // Processa o setup da senha (primeiro acesso)
    async handleSetup() {
        const p1 = document.getElementById('setup-password').value;
        const p2 = document.getElementById('setup-confirm').value;

        if (!p1 || p1.length < 4) {
            this.showToast('A senha deve ter pelo menos 4 caracteres!', 'warning');
            return;
        }

        if (p1 !== p2) {
            this.showToast('As senhas não conferem!', 'error');
            return;
        }

        await StorageHelper.setupPassword(p1);
        StorageHelper.setLoggedIn(true);
        this.showToast('Senha criada com sucesso!', 'success');
        this.showApp();
        this.initApp(); // Inicializa TODO o app completo!
    },

    // Altera a senha
    async handleChangePassword() {
        const current = document.getElementById('config-current-password').value;
        const newPwd = document.getElementById('config-new-password').value;
        const confirm = document.getElementById('config-confirm-password').value;

        if (!current || !newPwd || !confirm) {
            this.showToast('Preencha todos os campos!', 'warning');
            return;
        }

        if (newPwd.length < 4) {
            this.showToast('A nova senha deve ter pelo menos 4 caracteres!', 'warning');
            return;
        }

        if (newPwd !== confirm) {
            this.showToast('As senhas não conferem!', 'error');
            return;
        }

        const success = await StorageHelper.changePassword(current, newPwd);
        if (success) {
            this.showToast('Senha alterada com sucesso!', 'success');
            document.getElementById('config-current-password').value = '';
            document.getElementById('config-new-password').value = '';
            document.getElementById('config-confirm-password').value = '';
        } else {
            this.showToast('Senha atual incorreta!', 'error');
        }
    },

    // Faz logout
    handleLogout() {
        StorageHelper.setLoggedIn(false);
        this.showLogin();
        // Limpa o formulário de login
        document.getElementById('login-password').value = '';
    },

    // Mostra a tela de login e esconde o app
    showLogin() {
        document.body.classList.remove('has-cart-bar');
        document.getElementById('view-login').classList.add('active');
        document.getElementById('view-login').style.display = 'block';
        document.getElementById('header-title').textContent = 'Login';
        
        // Verifica se tem senha cadastrada e mostra a tela correta
        // No primeiro acesso, mostra só "Criar senha" (o campo de entrar fica escondido)
        const campoSenha = document.getElementById('login-password').closest('.form-group');
        if (StorageHelper.hasPassword()) {
            document.getElementById('login-setup').style.display = 'none';
            document.getElementById('btn-login').style.display = 'block';
            campoSenha.style.display = '';
        } else {
            document.getElementById('login-setup').style.display = 'block';
            document.getElementById('btn-login').style.display = 'none';
            campoSenha.style.display = 'none';
        }
        
        // Esconde todas as outras views
        document.querySelectorAll('.view:not(#view-login)').forEach(view => {
            view.classList.remove('active');
            view.style.display = 'none';
        });
    },

    // Mostra o app e esconde a tela de login
    showApp() {
        document.getElementById('view-login').classList.remove('active');
        document.getElementById('view-login').style.display = 'none';
        
        // Mostra o dashboard como padrão
        this.currentView = 'view-dashboard';
        document.getElementById('view-dashboard').classList.add('active');
        document.getElementById('view-dashboard').style.display = 'block';
        
        const settings = StorageHelper.getSettings();
        document.getElementById('header-title').textContent = settings.storeName || "Dashboard";
    },

    switchView(viewId, navElement) {
        // Esconder antiga
        document.getElementById(this.currentView).classList.remove('active');
        document.getElementById(this.currentView).style.display = 'none';
        
        // Atualizar Nav
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        if(navElement) navElement.classList.add('active');

        // Mostrar Nova
        this.currentView = viewId;
        const newView = document.getElementById(this.currentView);
        newView.style.display = 'block';
        
        // Reseta animação hack
        newView.classList.remove('active');
        void newView.offsetWidth; // trigger reflow
        newView.classList.add('active');

        // Atualizar Título Header
        let title = StorageHelper.getSettings().storeName || "Dashboard";
        if(viewId === 'view-pdv') title = "Caixa / PDV";
        else if(viewId === 'view-products') title = "Estoque";
        else if(viewId === 'view-settings') title = "Configurações";
        document.getElementById('header-title').textContent = title;

        // Ao dar switch, recarregar dados do view especifico 
        if(viewId === 'view-dashboard') this.renderDashboard();
        document.body.classList.toggle('has-cart-bar', viewId === 'view-pdv' && this.cart.length > 0);
        if(viewId === 'view-pdv') {
            this.renderPdvDropdown();
            this.renderRecentSales();
            this.renderPaymentList();
        }
        if(viewId === 'view-history') {
            this.historyLimit = 100;
            this.renderHistory();
        }
        if(viewId === 'view-products') this.renderProductsList();
        if(viewId === 'view-pricing') {
            this.renderInsumosList();
            this.renderRecipesList();
            this.renderPricingDropdown();
        }
    },

    openModal(id) {
        document.getElementById(id).classList.add('active');
    },

    closeModal(id) {
        document.getElementById(id).classList.remove('active');
    },

    showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const icon = type === 'success' ? '<i class="fas fa-check-circle text-neon-cyan"></i>' : '<i class="fas fa-exclamation-triangle text-neon-red"></i>';
        toast.innerHTML = `${icon} <span>${message}</span>`;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => { toast.remove(); }, 300);
        }, 3000);
    },

    // Renders
    renderDashboard() {
        const filterSelect = document.getElementById('dash-filter-period');
        if (filterSelect && filterSelect.value !== this.dashboardPeriod) {
            filterSelect.value = this.dashboardPeriod;
        }

        const startCustom = document.getElementById('dash-start-date')?.value;
        const endCustom = document.getElementById('dash-end-date')?.value;

        const metrics = Logic.getDashboardMetrics(this.dashboardPeriod, startCustom, endCustom);
        document.getElementById('dash-net-profit').textContent = Logic.formatMoney(metrics.totalNet);
        document.getElementById('dash-gross-sales').textContent = Logic.formatMoney(metrics.totalGross);
        document.getElementById('dash-total-costs').textContent = Logic.formatMoney(metrics.totalCosts);
        document.getElementById('dash-total-fees').textContent = Logic.formatMoney(metrics.totalFees);
        
        // Ajustar Label do periodo
        let periodLabel = "Período";
        let itemsLabel = "no período";
        
        if(this.dashboardPeriod === 'today') {
            periodLabel = "Hoje";
            itemsLabel = "hoje";
        } else if(this.dashboardPeriod === 'week') {
            periodLabel = "Esta Semana";
            itemsLabel = "na semana";
        } else if(this.dashboardPeriod === 'month') {
            periodLabel = "Este Mês";
            itemsLabel = "no mês";
        } else if(this.dashboardPeriod === 'year') {
            periodLabel = "Este Ano";
            itemsLabel = "no ano";
        } else if(this.dashboardPeriod === 'custom') {
            periodLabel = "Personalizado";
            itemsLabel = "no período";
        } else {
            periodLabel = "Todo Período";
            itemsLabel = "ao todo";
        }

        document.getElementById('dash-today-sales').innerHTML = this.buildDashboardItemsSummary(metrics, itemsLabel);
        
        // Atualizar títulos dos cards
        const card1Title = document.getElementById('dash-card-1-title');
        const card2Title = document.getElementById('dash-card-2-title');
        
        if (card1Title) card1Title.textContent = "Itens Vendidos";
        if (card2Title) card2Title.textContent = periodLabel;
        
        // Atualizar títulos dos gráficos
        const chartMainTitle = document.getElementById('dash-chart-title');
        const chartItemsTitle = document.getElementById('dash-items-chart-title');
        
        if (chartMainTitle) chartMainTitle.textContent = metrics.chartData.mainTitle || `Vendas (${periodLabel})`;
        if (chartItemsTitle) chartItemsTitle.textContent = `Itens Mais Vendidos (${periodLabel})`;

        document.getElementById('dash-month-sales').textContent = Logic.formatMoney(metrics.totalGross);
        
        // Renderizar Resumo por Produto
        const summaryList = document.getElementById('dash-product-summary-list');
        if (summaryList) {
            if (metrics.productBreakdown && metrics.productBreakdown.length > 0) {
                summaryList.innerHTML = metrics.productBreakdown.map((p, idx) => `
                    <div class="flex-between ${idx > 0 ? 'mt-3 pt-3 border-t border-white-10' : ''}">
                        <div style="flex: 1;">
                            <span class="block font-bold text-sm">${p.name}</span>
                            <span class="text-xs text-muted">${Logic.formatSoldQuantity(p.qty, p.saleMode)}</span>
                        </div>
                        <div class="text-right">
                            <span class="text-neon-cyan font-bold block">${Logic.formatMoney(p.profit)}</span>
                            <span class="text-xs text-muted">lucro líquido</span>
                        </div>
                    </div>
                `).join('');
                document.getElementById('dash-product-summary-title').textContent = `Resumo por Produto (${periodLabel})`;
            } else {
                summaryList.innerHTML = `<div class="flex-between"><span>Nenhum dado ainda</span><span class="text-neon-cyan">R$ 0,00</span></div>`;
            }
        }

        // Renderizar/Atualizar Gráficos
        const ctxWeek = document.getElementById('chart-sales-week').getContext('2d');
        const mainChartType = metrics.chartData.chartType || 'bar';
        const mainDatasetLabel = metrics.chartData.datasetLabel || 'Lucro Líquido (R$)';
        const tooltipLabel = metrics.chartData.tooltipLabel || 'Lucro';
        const xMaxTicksLimit = metrics.chartData.maxTicksLimit;

        if (this.chartWeek && this.chartWeek.config.type !== mainChartType) {
            this.chartWeek.destroy();
            this.chartWeek = null;
        }

        if (this.chartWeek) {
            this.chartWeek.data.labels = metrics.chartData.labels;
            this.chartWeek.data.datasets[0].label = mainDatasetLabel;
            this.chartWeek.data.datasets[0].data = metrics.chartData.data;
            this.chartWeek.options.scales.x.ticks = {
                maxTicksLimit: xMaxTicksLimit
            };
            this.chartWeek.options.plugins.tooltip.callbacks.label = (context) => `${tooltipLabel}: ${Logic.formatMoney(context.raw)}`;
            this.chartWeek.update();
        } else {
            this.chartWeek = new Chart(ctxWeek, {
                type: mainChartType,
                data: {
                    labels: metrics.chartData.labels,
                    datasets: [{
                        label: mainDatasetLabel,
                        data: metrics.chartData.data,
                        backgroundColor: mainChartType === 'line' ? 'rgba(8, 145, 178, 0.15)' : 'rgba(8, 145, 178, 0.5)',
                        borderColor: '#0891b2',
                        borderWidth: 1,
                        borderRadius: mainChartType === 'line' ? 0 : 4,
                        fill: mainChartType === 'line',
                        tension: mainChartType === 'line' ? 0.35 : 0,
                        pointRadius: mainChartType === 'line' ? 3 : 0,
                        pointHoverRadius: mainChartType === 'line' ? 5 : 0
                    }]
                },
                options: {
                    responsive: true,
                    scales: {
                        y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
                        x: {
                            grid: { display: false },
                            ticks: { maxTicksLimit: xMaxTicksLimit }
                        }
                    },
                    plugins: { 
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: (context) => `${tooltipLabel}: ${Logic.formatMoney(context.raw)}`
                            }
                        }
                    }
                }
            });
        }

        const ctxTop = document.getElementById('chart-top-products').getContext('2d');
        if (this.chartTop) {
            this.chartTop.data.labels = metrics.chartData.labelsTop5;
            this.chartTop.data.datasets[0].data = metrics.chartData.dataTop5;
            this.chartTop.update();
        } else {
            this.chartTop = new Chart(ctxTop, {
                type: 'doughnut',
                data: {
                    labels: metrics.chartData.labelsTop5,
                    datasets: [{
                        data: metrics.chartData.dataTop5,
                        backgroundColor: [
                            '#7c3aed', '#0891b2', '#e11d48', '#f59e0b', '#10b981',
                            '#ec4899', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316',
                            '#ef4444', '#3b82f6', '#14b8a6', '#a855f7', '#f43f5e'
                        ],
                        borderWidth: 0
                    }]
                },
                options: {
                    responsive: true,
                    plugins: { 
                        legend: { position: 'bottom', labels: { color: '#9ca3af' } },
                        tooltip: {
                            callbacks: {
                                label: (context) => `Lucro: ${Logic.formatMoney(context.raw)}`
                            }
                        }
                    }
                }
            });
        }
    },

    renderProductsList() {
        const list = document.getElementById('products-list');
        const prods = StorageHelper.getProducts();
        
        if(prods.length === 0) {
            list.innerHTML = `<p class="text-muted text-center italic">Nenhum produto cadastrado.</p>`;
            return;
        }

        list.innerHTML = '';
        prods.forEach(p => {
            const margin = p.price - p.cost;
            const saleMode = Logic.getSaleMode(p);
            const div = document.createElement('div');
            div.className = 'list-item fade-in';
            div.innerHTML = `
                <div class="item-info">
                    <h4>${p.name} <span class="text-xs text-muted">(${p.type})</span></h4>
                    <p>Venda: ${Logic.formatUnitPrice(p.price, saleMode)} | Custo: ${Logic.formatUnitPrice(p.cost, saleMode)}</p>
                    <p class="text-xs mt-1 text-neon-cyan">Lucro Bruto ${saleMode === 'weight' ? 'por kg' : 'un.'}: ${Logic.formatMoney(margin)}</p>
                </div>
                <div class="item-action">
                    <button onclick="AppEditProduct('${p.id}')" class="text-neon-cyan" style="color: #00f2fe; margin-right: 10px;"><i class="fas fa-pen"></i></button>
                    <button onclick="AppDeleteProduct('${p.id}')"><i class="fas fa-trash"></i></button>
                </div>
            `;
            list.appendChild(div);
        });
    },

    pdvCategory: '',

    escapeHtml(t) {
        return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    // Grade de produtos: um toque põe 1 no carrinho (os mais vendidos aparecem primeiro)
    renderPdvDropdown() {
        const grid = document.getElementById('pdv-product-grid');
        const chips = document.getElementById('pdv-categories');
        if (!grid) return;
        const prods = StorageHelper.getProducts();

        const cats = [...new Set(prods.map(p => p.type).filter(Boolean))];
        if (!cats.includes(this.pdvCategory)) this.pdvCategory = '';
        chips.innerHTML = cats.length > 1
            ? ['', ...cats].map(c => `<button class="pdv-chip ${c === this.pdvCategory ? 'active' : ''}" data-cat="${this.escapeHtml(c)}">${c ? this.escapeHtml(c) : 'Todos'}</button>`).join('')
            : '';
        chips.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => {
            this.pdvCategory = b.dataset.cat;
            this.renderPdvDropdown();
        }));

        if (prods.length === 0) {
            grid.innerHTML = `<p class="text-muted text-center italic" style="grid-column: 1 / -1;">Nenhum produto cadastrado. Cadastre em Estoque.</p>`;
            this.updatePdvSubtotal();
            return;
        }

        const rank = {};
        StorageHelper.getSales().slice(-2000).forEach(v => { rank[v.productId] = (rank[v.productId] || 0) + (Number(v.qty) || 0); });
        const list = prods
            .filter(p => !this.pdvCategory || p.type === this.pdvCategory)
            .sort((a, b) => (rank[b.id] || 0) - (rank[a.id] || 0) || String(a.name).localeCompare(String(b.name)));

        grid.innerHTML = list.map(p => {
            const noCarrinho = this.cart.filter(i => i.id === p.id).reduce((s, i) => s + i.qty, 0);
            const mode = Logic.getSaleMode(p);
            const badge = noCarrinho ? `<span class="pdv-badge">${mode === 'weight' ? '<i class="fas fa-weight-hanging"></i>' : noCarrinho}</span>` : '';
            return `<button class="pdv-tile ${noCarrinho ? 'in-cart' : ''}" data-id="${this.escapeHtml(p.id)}">
                ${badge}
                <span class="pdv-tile-name">${this.escapeHtml(String(p.name).trim())}</span>
                <span class="pdv-tile-price">${Logic.formatUnitPrice(p.price, mode)}</span>
            </button>`;
        }).join('');
        grid.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => AppTapProduct(b.dataset.id)));

        this.updatePdvSubtotal();
    },

    cartTotal() {
        return Math.round(this.cart.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
    },

    updatePdvSubtotal() {
        const subtotal = this.cartTotal();
        document.getElementById('pdv-subtotal').textContent = Logic.formatMoney(subtotal);

        // barra fixa com o botão Cobrar
        const bar = document.getElementById('pdv-cart-bar');
        if (bar) {
            const unidades = this.cart.filter(i => i.saleMode !== 'weight').reduce((s, i) => s + i.qty, 0);
            const kg = this.cart.filter(i => i.saleMode === 'weight').length;
            const partes = [];
            if (unidades) partes.push(`${unidades} ${unidades === 1 ? 'item' : 'itens'}`);
            if (kg) partes.push(`${kg} no peso`);
            document.getElementById('pdv-bar-items').textContent = partes.join(' + ');
            document.getElementById('pdv-bar-total').textContent = Logic.formatMoney(subtotal);
        }
        document.body.classList.toggle('has-cart-bar', this.cart.length > 0 && this.currentView === 'view-pdv');
    },

    renderCartList() {
        const list = document.getElementById('pdv-cart-list');

        // Limpar o valor do input de pagamento para que seja recalculado com o novo total do carrinho
        const inputVal = document.getElementById('pdv-method-value');
        if (inputVal) inputVal.value = '';

        if(this.cart.length === 0) {
            list.innerHTML = `<p class="text-muted text-center italic">Carrinho vazio.</p>`;
            this.payments = [];
            this.renderPaymentList();
            this.renderPdvDropdown();
            return;
        }

        list.innerHTML = '';
        this.cart.forEach((item, index) => {
            const sum = item.price * item.qty;
            const div = document.createElement('div');
            div.className = 'list-item';
            const qtyCtrl = item.saleMode === 'weight' ? '' : `
                    <button onclick="AppChangeCartQty(${index}, -1)" class="pdv-qty-btn" aria-label="Diminuir"><i class="fas fa-minus"></i></button>
                    <button onclick="AppChangeCartQty(${index}, 1)" class="pdv-qty-btn" aria-label="Aumentar"><i class="fas fa-plus"></i></button>`;
            div.innerHTML = `
                <div class="item-info">
                    <h4>${this.escapeHtml(this.formatSaleItemSummary(item))}</h4>
                    <p>${Logic.formatMoney(sum)}</p>
                </div>
                <div class="item-action pdv-cart-actions">${qtyCtrl}
                    <button onclick="AppRemoveFromCart(${index})" aria-label="Remover"><i class="fas fa-times text-neon-red"></i></button>
                </div>
            `;
            list.appendChild(div);
        });

        this.renderPaymentList();
        this.renderPdvDropdown();
    },

    renderPaymentList() {
        const list = document.getElementById('pdv-payment-list');
        if (!list) return;

        let subtotal = 0;
        this.cart.forEach(item => subtotal += item.price * item.qty);

        let totalPaid = 0;
        this.payments.forEach(p => totalPaid += p.value);

        const remaining = subtotal - totalPaid;

        if (this.payments.length === 0) {
            list.innerHTML = `<p class="text-xs text-muted italic text-center">Nenhum pagamento adicionado.</p>`;
        } else {
            list.innerHTML = '';
            this.payments.forEach((p, index) => {
                const div = document.createElement('div');
                div.className = 'flex-between text-xs mb-2 p-2 bg-white-10 rounded';
                div.style.background = 'rgba(255,255,255,0.1)';
                div.style.padding = '8px';
                div.style.borderRadius = '6px';
                
                const methodLabel = {
                    'dinheiro': 'Dinheiro',
                    'pix': 'Pix',
                    'pix_mq': 'Pix Maq.',
                    'fiado': 'Fiado',
                    'debito': 'Débito',
                    'credito': 'Crédito'
                }[p.method] || p.method;

                div.innerHTML = `
                    <span>${methodLabel}: <b>${Logic.formatMoney(p.value)}</b></span>
                    <button onclick="AppRemovePayment(${index})" class="text-neon-red"><i class="fas fa-times"></i></button>
                `;
                list.appendChild(div);
            });
        }

        document.getElementById('pdv-total-paid').textContent = Logic.formatMoney(totalPaid);
        const elRemaining = document.getElementById('pdv-total-remaining');
        elRemaining.textContent = Logic.formatMoney(Math.max(0, remaining));
        
        if (remaining > 0) {
            elRemaining.className = 'text-xs font-bold text-neon-red';
        } else {
            elRemaining.className = 'text-xs font-bold text-neon-cyan';
        }

        // Sugerir o valor restante no input e no placeholder
        const inputVal = document.getElementById('pdv-method-value');
        if (inputVal && remaining > 0) {
            inputVal.placeholder = remaining.toFixed(2);
            if (!inputVal.value) {
                inputVal.value = remaining.toFixed(2);
            }
        } else if (inputVal) {
            inputVal.placeholder = "0.00";
        }
    },

    renderRecentSales() {
        const list = document.getElementById('recent-sales-list');
        const allSales = StorageHelper.getSales();
        
        if(allSales.length === 0) {
            list.innerHTML = `<p class="text-muted text-center italic">Nenhuma venda hoje.</p>`;
            return;
        }

        // Agrupar por batchId
        const groups = {};
        allSales.forEach(s => {
            const bId = s.batchId || s.id; // compatibilidade com vendas antigas sem batchId
            if(!groups[bId]) {
                groups[bId] = {
                    id: bId,
                    items: [],
                    totalGross: 0,
                    totalNet: 0,
                    date: s.date,
                    method: s.method
                };
            }
            groups[bId].items.push(s);
            groups[bId].totalGross += s.grossValue;
            groups[bId].totalNet += s.netProfit;
        });

        // transformar em array e ordenar (mais recentes primeiro)
        const sortedGroups = Object.values(groups).sort((a,b) => new Date(b.date) - new Date(a.date));
        const recentGroups = sortedGroups.slice(0, 10);

        list.innerHTML = '';
        recentGroups.forEach(g => {
            const div = document.createElement('div');
            div.className = 'list-item fade-in';
            
            // Metodo label
            let methIcon = '<i class="fas fa-money-bill"></i>';
            let methLabel = g.method ? g.method.toUpperCase() : "DINHEIRO";
            if(g.method === 'pix') methIcon = '<i class="fab fa-pix"></i>';
            if(g.method === 'pix_mq') {
                methIcon = '<i class="fab fa-pix"></i><i class="fas fa-print" style="margin-left: 2px; font-size:0.7em;"></i>';
                methLabel = 'PIX MAQUININHA';
            }
            if(g.method === 'debito' || g.method === 'credito') methIcon = '<i class="fas fa-credit-card"></i>';
            if(g.method === 'Múltiplos') {
                methIcon = '<i class="fas fa-layer-group"></i>';
                methLabel = 'MÚLTIPLOS';
            }

            // Gerar resumo de produtos
            const itemSummary = g.items.map(it => this.formatSaleItemSummary(it)).join(', ');

            // Gerar resumo de pagamentos se for múltiplos
            let paymentSummary = '';
            // Verificar se qualquer item no grupo tem múltiplos pagamentos
            const hasMultiplePayments = g.items.some(item => item.payments && item.payments.length > 1);
            
            if (hasMultiplePayments) {
                const pSummaries = [];
                const pGroups = {};
                g.items.forEach(item => {
                    if (item.payments) {
                        item.payments.forEach(p => {
                            pGroups[p.method] = (pGroups[p.method] || 0) + p.value;
                        });
                    }
                });
                
                for (const [m, v] of Object.entries(pGroups)) {
                    const label = {
                        'dinheiro': 'Din', 'pix': 'Pix', 'pix_mq': 'Pix Maq', 'debito': 'Deb', 'credito': 'Cred', 'fiado': 'Fiado'
                    }[m] || m;
                    pSummaries.push(`${label}: ${Logic.formatMoney(v)}`);
                }
                paymentSummary = `<p class="text-xs text-muted italic mt-1">${pSummaries.join(' | ')}</p>`;
            }

            div.innerHTML = `
                <div class="item-info" style="flex: 1;">
                    <h4 class="text-sm">${itemSummary}</h4>
                    <p class="text-xs uppercase" style="font-size: 0.75rem;">${methIcon} ${methLabel} | ${new Date(g.date).toLocaleTimeString()}</p>
                    ${paymentSummary}
                </div>
                <div class="text-right" style="min-width: 100px; padding: 0 10px;">
                    <p class="font-bold">${Logic.formatMoney(g.totalGross)}</p>
                    <p class="text-xs text-neon-cyan" style="font-size: 0.75rem;">Lucro: ${Logic.formatMoney(g.totalNet)}</p>
                </div>
                <div class="item-action">
                    <button onclick="AppDeleteSale('${g.id}')" class="btn-icon text-muted" title="Excluir Venda">
                        <i class="fas fa-trash-alt" style="color: #ff4d4d; font-size: 1.1rem;"></i>
                    </button>
                </div>
            `;
            list.appendChild(div);
        });
    },

    renderHistory() {
        const list = document.getElementById('history-sales-list');
        const startDate = document.getElementById('hist-start-date')?.value;
        const endDate = document.getElementById('hist-end-date')?.value;
        const method = document.getElementById('hist-method-filter')?.value;

        const filteredSales = Logic.getFilteredSales(startDate, endDate, method);
        
        // Calcular Totais do Período Filtrado
        let totalGross = 0;
        let totalNet = 0;
        
        // Agrupar por batchId (Igual ao renderRecentSales)
        const groups = {};
        filteredSales.forEach(s => {
            const bId = s.batchId || s.id;
            if(!groups[bId]) {
                groups[bId] = {
                    id: bId,
                    items: [],
                    totalGross: 0,
                    totalNet: 0,
                    date: s.date,
                    method: s.method,
                    payments: s.payments || []
                };
            }
            groups[bId].items.push(s);
            groups[bId].totalGross += s.grossValue;
            groups[bId].totalNet += s.netProfit;
            
            // Somar totais globais da filtragem
            if (method && method !== 'all') {
                const searchMethod = method.toLowerCase().trim();
                let foundSpecificPayment = false;

                // Se estiver filtrando por um método específico, somar apenas o valor desse método
                if (s.payments && Array.isArray(s.payments) && s.payments.length > 0) {
                    const pay = s.payments.find(p => p.method && p.method.toLowerCase().trim() === searchMethod);
                    if (pay) {
                        totalGross += pay.value;
                        totalNet += (s.netProfit * (pay.value / s.grossValue));
                        foundSpecificPayment = true;
                    }
                }
                
                // Se não encontrou o pagamento específico mas a venda passou no filtro (pelo fallback "múltiplos")
                // e NÃO temos a lista de pagamentos detalhada, somamos o total (para vendas antigas)
                if (!foundSpecificPayment) {
                    if (s.method && s.method.toLowerCase().trim() === searchMethod) {
                        totalGross += s.grossValue;
                        totalNet += s.netProfit;
                    } else if (s.method && s.method.toLowerCase().trim() === 'múltiplos' && (!s.payments || s.payments.length === 0)) {
                        // Venda antiga marcada como múltiplos mas sem lista de pagamentos
                        totalGross += s.grossValue;
                        totalNet += s.netProfit;
                    }
                }
            } else {
                totalGross += s.grossValue;
                totalNet += s.netProfit;
            }
        });

        // Atualizar Sumário
        document.getElementById('hist-total-gross').textContent = Logic.formatMoney(totalGross);
        document.getElementById('hist-total-net').textContent = Logic.formatMoney(totalNet);

        if(Object.keys(groups).length === 0) {
            list.innerHTML = `<p class="text-muted text-center italic">Nenhuma venda encontrada com estes filtros.</p>`;
            return;
        }

        const sortedGroups = Object.values(groups).sort((a,b) => new Date(b.date) - new Date(a.date));
        const totalGroups = sortedGroups.length;
        const visibleGroups = sortedGroups.slice(0, this.historyLimit);

        list.innerHTML = '';
        visibleGroups.forEach(g => {
            const div = document.createElement('div');
            div.className = 'list-item fade-in';
            
            let methIcon = '<i class="fas fa-money-bill"></i>';
            let methLabel = g.method ? g.method.toUpperCase() : "DINHEIRO";
            if(g.method === 'pix') methIcon = '<i class="fab fa-pix"></i>';
            if(g.method === 'pix_mq') {
                methIcon = '<i class="fab fa-pix"></i><i class="fas fa-print" style="margin-left: 2px; font-size:0.7em;"></i>';
                methLabel = 'PIX MAQUININHA';
            }
            if(g.method === 'debito' || g.method === 'credito') methIcon = '<i class="fas fa-credit-card"></i>';
            if(g.method === 'Múltiplos') {
                methIcon = '<i class="fas fa-layer-group"></i>';
                methLabel = 'MÚLTIPLOS';
            }

            // Gerar resumo de produtos
            const itemSummary = g.items.map(it => this.formatSaleItemSummary(it)).join(', ');
            
            // Gerar resumo de pagamentos se for múltiplos
            let paymentSummary = '';
            if (g.payments && g.payments.length > 1) {
                const pSummaries = [];
                // Agrupar pagamentos do mesmo método no batch
                const pGroups = {};
                g.items.forEach(item => {
                    if (item.payments) {
                        item.payments.forEach(p => {
                            pGroups[p.method] = (pGroups[p.method] || 0) + p.value;
                        });
                    }
                });
                
                for (const [m, v] of Object.entries(pGroups)) {
                    const label = {
                        'dinheiro': 'Din', 'pix': 'Pix', 'pix_mq': 'Pix Maq', 'debito': 'Deb', 'credito': 'Cred', 'fiado': 'Fiado'
                    }[m] || m;
                    pSummaries.push(`${label}: ${Logic.formatMoney(v)}`);
                }
                paymentSummary = `<p class="text-xs text-muted italic mt-1">${pSummaries.join(' | ')}</p>`;
            }

            div.innerHTML = `
                <div class="item-info" style="flex: 1;">
                    <h4 class="text-sm">${itemSummary}</h4>
                    <p class="text-xs uppercase" style="font-size: 0.75rem;">${methIcon} ${methLabel} | ${new Date(g.date).toLocaleTimeString()}</p>
                    ${paymentSummary}
                </div>
                <div class="text-right" style="min-width: 100px; padding: 0 10px;">
                    <p class="font-bold">${Logic.formatMoney(g.totalGross)}</p>
                    <p class="text-xs text-neon-cyan" style="font-size: 0.75rem;">Lucro: ${Logic.formatMoney(g.totalNet)}</p>
                </div>
                <div class="item-action">
                    <button onclick="AppDeleteSale('${g.id}')" class="btn-icon text-muted" title="Excluir Venda">
                        <i class="fas fa-trash-alt" style="color: #ff4d4d; font-size: 1.1rem;"></i>
                    </button>
                </div>
            `;
            list.appendChild(div);
        });

        // Mostrar ou Esconder botão Ver Mais
        const loadMoreContainer = document.getElementById('history-load-more-container');
        if (totalGroups > this.historyLimit) {
            loadMoreContainer.style.display = 'block';
        } else {
            loadMoreContainer.style.display = 'none';
        }
    },

    loadMoreHistory() {
        this.historyLimit += 100;
        this.renderHistory();
    },

    // --- PRECIFICAÇÃO RENDERS ---
    
    renderInsumosList() {
        const list = document.getElementById('insumos-list');
        if(!list) return; // Segurança

        const insumos = StorageHelper.getInsumos();
        
        if(insumos.length === 0) {
            list.innerHTML = `<p class="text-muted text-center italic text-xs">Nenhum ingrediente cadastrado.</p>`;
            return;
        }

        list.innerHTML = '';
        insumos.forEach(i => {
            const div = document.createElement('div');
            div.className = 'list-item fade-in';
            div.innerHTML = `
                <div class="item-info">
                    <h4>${i.name}</h4>
                    <p>${Logic.formatMoney(i.price)} por ${i.weight}${i.unit}</p>
                </div>
                <div class="item-action">
                    <button onclick="AppEditInsumo('${i.id}')" class="text-neon-cyan mr-2"><i class="fas fa-pen"></i></button>
                    <button onclick="AppDeleteInsumo('${i.id}')"><i class="fas fa-trash"></i></button>
                </div>
            `;
            list.appendChild(div);
        });
    },

    renderPricingDropdown() {
        const select = document.getElementById('recipe-insumo-select');
        if(!select) return;
        const insumos = StorageHelper.getInsumos();
        select.innerHTML = '<option value="">Insumo...</option>';
        insumos.forEach(i => {
            const opt = document.createElement('option');
            opt.value = i.id;
            opt.textContent = i.name;
            select.appendChild(opt);
        });
    },

    renderRecipesList() {
        const list = document.getElementById('recipes-list');
        if(!list) return; // Segurança

        const recipes = StorageHelper.getRecipes();

        if(recipes.length === 0) {
            list.innerHTML = `<p class="text-muted text-center italic text-xs">Nenhuma ficha técnica cadastrada.</p>`;
            return;
        }

        list.innerHTML = '';
        recipes.forEach(r => {
            const div = document.createElement('div');
            div.className = 'list-item fade-in';
            div.innerHTML = `
                <div class="item-info">
                    <h4>${r.name}</h4>
                    <p class="text-neon-cyan font-bold">Venda Sugerida: ${Logic.formatMoney(r.suggestedPrice)}</p>
                    <p class="text-xs">Custo Produção: ${Logic.formatMoney(r.unitCost)}</p>
                </div>
                <div class="item-action">
                    <button onclick="AppEditRecipe('${r.id}')" class="text-neon-purple mr-2"><i class="fas fa-edit"></i></button>
                    <button onclick="AppDeleteRecipe('${r.id}')"><i class="fas fa-trash"></i></button>
                </div>
            `;
            list.appendChild(div);
        });
    },

    renderTempIngredients() {
        const list = document.getElementById('recipe-ingredients-list');
        const insumos = StorageHelper.getInsumos();
        
        if(this.tempRecipeIngredients.length === 0) {
            list.innerHTML = '<p class="text-xs text-muted italic">Ainda não há materiais adicionados.</p>';
            return;
        }

        list.innerHTML = '';
        this.tempRecipeIngredients.forEach((item, index) => {
            const insumo = insumos.find(i => i.id === item.insumoId);
            const subtotal = Logic.calculateInsumoUnitPrice(insumo) * item.qty;
            
            const div = document.createElement('div');
            div.className = 'flex-between text-xs mb-1 py-1 border-b border-white-10';
            div.innerHTML = `
                <span>${insumo ? insumo.name : 'Excluído'} (${item.qty}${insumo ? insumo.unit : ''})</span>
                <div class="flex-align-center">
                    <span class="mr-2">${Logic.formatMoney(subtotal)}</span>
                    <button onclick="AppRemoveIngredientFromRecipe(${index})" class="text-neon-red px-1"><i class="fas fa-times text-xs"></i></button>
                </div>
            `;
            list.appendChild(div);
        });

        this.updateRecipeLiveSummary();
    },

    updateRecipeLiveSummary() {
        const opFee = document.getElementById('recipe-op-fee').value;
        const markup = document.getElementById('recipe-markup').value;
        const yieldQty = document.getElementById('recipe-yield').value;
        const packaging = document.getElementById('recipe-packaging').value;

        const res = Logic.calculateRecipeTotals(
            this.tempRecipeIngredients, 
            opFee, 
            markup, 
            packaging, 
            yieldQty
        );

        document.getElementById('recipe-calc-cost').textContent = Logic.formatMoney(res.unitProductionCost);
        document.getElementById('recipe-calc-price').textContent = Logic.formatMoney(res.unitSuggestedPrice);
    },

    renderProductTypes() {
        const select = document.getElementById('prod-type');
        if(!select) return;
        const setts = StorageHelper.getSettings();
        const categories = setts.categories || ['Salgado', 'Suco', 'Revenda'];
        
        select.innerHTML = '';
        categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            select.appendChild(opt);
        });
    }
};

window.AppUI = AppUI;
