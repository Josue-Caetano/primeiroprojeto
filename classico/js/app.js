// ================= GLOBAIS PARA CHAMADAS VIA ONCLICK =================
window.AppRemoveFromCart = (index) => { AppUI.cart.splice(index, 1); AppUI.renderCartList(); };

// Toque no produto: por unidade soma 1 no carrinho; no quilo pede o peso
window.AppTapProduct = (id) => {
    const product = StorageHelper.getProducts().find(p => p.id === id);
    if (!product) return;
    if (Logic.getSaleMode(product) === 'weight') {
        AppUI.weightProductId = product.id;
        document.getElementById('weight-title').textContent = String(product.name).trim();
        document.getElementById('weight-price').textContent = Logic.formatUnitPrice(product.price, 'weight');
        document.getElementById('weight-qty').value = '';
        document.getElementById('weight-total').textContent = '';
        AppUI.openModal('modal-weight');
        setTimeout(() => document.getElementById('weight-qty').focus(), 50);
        return;
    }
    const item = AppUI.cart.find(i => i.id === product.id && i.saleMode !== 'weight');
    if (item) item.qty += 1;
    else AppUI.cart.push({ id: product.id, name: product.name, price: product.price, qty: 1, saleMode: 'unit' });
    AppUI.renderCartList();
};

window.AppChangeCartQty = (index, delta) => {
    const item = AppUI.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) AppUI.cart.splice(index, 1);
    AppUI.renderCartList();
};

window.AppOpenCheckout = () => {
    if (AppUI.cart.length === 0) {
        AppUI.showToast("O carrinho está vazio.", "error");
        return;
    }
    AppUI.payments = [];
    document.getElementById('checkout-total').textContent = Logic.formatMoney(AppUI.cartTotal());
    document.getElementById('checkout-cash').value = '';
    document.getElementById('checkout-change').textContent = '';
    document.getElementById('checkout-split').style.display = 'none';
    document.getElementById('btn-toggle-split').classList.remove('active');
    AppUI.renderPaymentList();
    AppUI.openModal('modal-checkout');
};

window.AppUpdateChange = () => {
    const recebido = parseFloat(document.getElementById('checkout-cash').value);
    const total = AppUI.cartTotal();
    const el = document.getElementById('checkout-change');
    if (isNaN(recebido) || recebido <= 0) { el.textContent = ''; return; }
    const troco = Math.round((recebido - total) * 100) / 100;
    el.className = 'text-sm font-bold mt-2 ' + (troco >= 0 ? 'text-neon-cyan' : 'text-neon-red');
    el.textContent = troco >= 0 ? `Troco: ${Logic.formatMoney(troco)}` : `Faltam ${Logic.formatMoney(-troco)}`;
};

// Registra a venda do carrinho com os pagamentos informados
window.AppFinalizeSale = (payments) => {
    if (AppUI.cart.length === 0) {
        AppUI.showToast("O carrinho está vazio.", "error");
        return false;
    }
    const totalCart = AppUI.cartTotal();
    const totalPaid = payments.reduce((s, p) => s + p.value, 0);
    if (totalPaid < totalCart - 0.01) { // margem de erro de centavo
        AppUI.showToast(`Pagamento insuficiente. Falta ${Logic.formatMoney(totalCart - totalPaid)}`, "error");
        return false;
    }

    const batchId = StorageHelper.generateId();
    const totalFees = Logic.calculateTotalFees(payments);
    const methodDisplay = payments.length === 1 ? payments[0].method : "Múltiplos";

    try {
        AppUI.cart.forEach(item => {
            const itemGross = item.price * item.qty;
            const itemFeeProportion = totalFees * (itemGross / totalCart);
            // Proporcionalizar os pagamentos para cada item para o histórico
            const itemPayments = payments.map(p => ({
                method: p.method,
                value: Number((p.value * (itemGross / totalCart)).toFixed(2))
            }));
            Logic.registerSale(item.id, item.qty, methodDisplay, batchId, itemFeeProportion, itemPayments);
        });
    } catch (e) {
        console.error(e);
        return false;
    }

    AppUI.cart = [];
    AppUI.payments = [];
    AppUI.renderCartList();
    AppUI.renderDashboard();
    AppUI.renderRecentSales();
    AppUI.showToast(`Venda de ${Logic.formatMoney(totalCart)} registrada!`);
    return true;
};
window.AppRemovePayment = (index) => { AppUI.payments.splice(index, 1); AppUI.renderPaymentList(); };

window.AppDeleteSale = (batchId) => { 
    // Usando uma confirmação simples. Se o browser bloquear o confirm, a venda não será excluída,
    // mas garantimos que a função seja encontrada globalmente.
    if(confirm("Excluir esta venda?")) { 
        if(Logic.deleteSaleBatch(batchId)) { 
            AppUI.showToast("Venda excluída."); 
            AppUI.renderRecentSales(); 
            AppUI.renderDashboard(); 
        }
    } 
};

window.AppNewInsumo = () => { document.getElementById('insumo-edit-id').value = ''; document.getElementById('insumo-name').value = ''; document.getElementById('insumo-price').value = ''; document.getElementById('insumo-weight').value = ''; document.getElementById('insumo-unit').value = 'g'; document.getElementById('modal-insumo-title').textContent = "Cadastrar Ingrediente"; AppUI.openModal('modal-add-insumo'); };
window.AppEditInsumo = (id) => { const i = StorageHelper.getInsumos().find(i => i.id === id); if(!i) return; document.getElementById('insumo-edit-id').value = i.id; document.getElementById('insumo-name').value = i.name; document.getElementById('insumo-price').value = i.price; document.getElementById('insumo-weight').value = i.weight; document.getElementById('insumo-unit').value = i.unit; document.getElementById('modal-insumo-title').textContent = "Editar Ingrediente"; AppUI.openModal('modal-add-insumo'); };
window.AppDeleteInsumo = (id) => {
    if(confirm("Excluir ingrediente?")) {
        StorageHelper.saveInsumos(StorageHelper.getInsumos().filter(i => i.id !== id));
        const syncResult = Logic.recalculateAndSyncAllRecipes();
        AppUI.renderInsumosList();
        AppUI.renderPricingDropdown();
        AppUI.renderRecipesList();
        AppUI.renderProductsList();
        if (syncResult.syncedProducts > 0) {
            AppUI.showToast("Ingrediente removido e custos no estoque atualizados!");
        } else {
            AppUI.showToast("Removido.");
        }
    }
};

window.AppNewRecipe = () => { if(StorageHelper.getInsumos().length === 0) { AppUI.showToast("Cadastre ingredientes primeiro.", "error"); return; } document.getElementById('recipe-edit-id').value = ''; document.getElementById('recipe-name').value = ''; document.getElementById('recipe-packaging').value = '0.00'; document.getElementById('recipe-yield').value = '1'; AppUI.tempRecipeIngredients = []; AppUI.renderTempIngredients(); document.getElementById('modal-recipe-title').textContent = "Nova Ficha Técnica"; AppUI.openModal('modal-add-recipe'); };
window.AppAddIngredientToRecipe = () => { const id = document.getElementById('recipe-insumo-select').value; const q = document.getElementById('recipe-insumo-qty').value; if(!id || !q || q <= 0) { AppUI.showToast("Selecione insumo e qtd.", "error"); return; } AppUI.tempRecipeIngredients.push({ insumoId: id, qty: parseFloat(q) }); AppUI.renderTempIngredients(); document.getElementById('recipe-insumo-qty').value = ''; };
window.AppRemoveIngredientFromRecipe = (idx) => { AppUI.tempRecipeIngredients.splice(idx, 1); AppUI.renderTempIngredients(); };
window.AppEditRecipe = (id) => { const r = StorageHelper.getRecipes().find(r => r.id === id); if(!r) return; document.getElementById('recipe-edit-id').value = r.id; document.getElementById('recipe-name').value = r.name; document.getElementById('recipe-op-fee').value = r.opFeePercentage; document.getElementById('recipe-markup').value = r.markup; document.getElementById('recipe-packaging').value = r.packagingCost; document.getElementById('recipe-yield').value = r.yieldQty; AppUI.tempRecipeIngredients = [...r.ingredients]; AppUI.renderTempIngredients(); document.getElementById('modal-recipe-title').textContent = "Editar Ficha Técnica"; AppUI.openModal('modal-add-recipe'); };
window.AppDeleteRecipe = (id) => { if(confirm("Excluir ficha técnica?")) { StorageHelper.saveRecipes(StorageHelper.getRecipes().filter(r => r.id !== id)); AppUI.renderRecipesList(); AppUI.showToast("Removida."); } };

document.addEventListener('DOMContentLoaded', () => {
    // 1. Inicializa UI
    AppUI.init();

    // 2. Carrega configurações nos inputs
    const settings = StorageHelper.getSettings();
    document.getElementById('config-fee-debit').value = settings.feeDebit;
    document.getElementById('config-fee-credit').value = settings.feeCredit;
    document.getElementById('config-fee-pix').value = settings.feePix !== undefined ? settings.feePix : 0.99;
    document.getElementById('config-store-name').value = settings.storeName || 'App Ambulante';
    document.getElementById('config-user-name').value = settings.userName || 'Vendedor';
    if(settings.categories) document.getElementById('config-categories').value = settings.categories.join(', ');

    // Helper para adicionar eventos com segurança
    const safeAddListener = (id, event, callback) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, callback);
    };

    // ================= EVENT LISTENERS =================

    // --- PRODUTOS ---
    function handleSaveProduct(closeModal) {
        const id = document.getElementById('prod-edit-id').value;
        const type = document.getElementById('prod-type').value;
        const name = document.getElementById('prod-name').value;
        const saleMode = document.getElementById('prod-sale-mode').value;
        const price = document.getElementById('prod-price').value;
        const cost = document.getElementById('prod-cost').value;

        if(!name || !price || !cost) {
            AppUI.showToast("Preencha todos os campos corretamente.", "error");
            return;
        }

        let success;
        if(id) {
            success = Logic.updateProduct(id, type, name, price, cost, saleMode);
            if(success) AppUI.showToast("Produto atualizado com sucesso!");
        } else {
            success = Logic.addProduct(type, name, price, cost, saleMode);
            if(success) AppUI.showToast("Produto salvo!");
        }

        if(success) {
            if(closeModal) {
                AppUI.closeModal('modal-add-product');
            } else {
                document.getElementById('prod-edit-id').value = '';
                document.getElementById('prod-name').value = '';
                document.getElementById('prod-sale-mode').value = 'unit';
                document.getElementById('prod-price').value = '';
                document.getElementById('prod-cost').value = '';
                document.getElementById('modal-product-title').textContent = "Cadastrar Novo Produto";
                AppUI.updateProductSaleModeUI();
                document.getElementById('prod-name').focus();
            }
            AppUI.renderProductsList();
            AppUI.renderPdvDropdown();
        } else {
            AppUI.showToast("Erro ao processar produto.", "error");
        }
    }

    safeAddListener('btn-save-product', 'click', () => handleSaveProduct(true));
    safeAddListener('btn-save-product-continue', 'click', () => handleSaveProduct(false));

    window.AppNewProduct = function() {
        document.getElementById('prod-edit-id').value = '';
        document.getElementById('prod-name').value = '';
        document.getElementById('prod-sale-mode').value = 'unit';
        document.getElementById('prod-price').value = '';
        document.getElementById('prod-cost').value = '';
        document.getElementById('modal-product-title').textContent = "Cadastrar Produto";
        AppUI.updateProductSaleModeUI();
        AppUI.openModal('modal-add-product');
    };

    window.AppEditProduct = function(id) {
        const p = StorageHelper.getProducts().find(x => x.id === id);
        if(!p) return;
        document.getElementById('prod-edit-id').value = p.id;
        document.getElementById('prod-type').value = p.type;
        document.getElementById('prod-name').value = p.name;
        document.getElementById('prod-sale-mode').value = Logic.getSaleMode(p);
        document.getElementById('prod-price').value = p.price;
        document.getElementById('prod-cost').value = p.cost;
        document.getElementById('modal-product-title').textContent = "Editar Produto";
        AppUI.updateProductSaleModeUI();
        AppUI.openModal('modal-add-product');
    };

    window.AppDeleteProduct = function(id) {
        if(confirm("Tem certeza que deseja deletar este produto?")) {
            Logic.deleteProduct(id);
            AppUI.showToast("Produto deletado.");
            AppUI.renderProductsList();
            AppUI.renderPdvDropdown();
        }
    };

    // --- PDV / VENDAS ---
    // 3 toques: produto → Cobrar → forma de pagamento
    safeAddListener('btn-checkout', 'click', () => AppOpenCheckout());
    document.querySelectorAll('#modal-checkout .pay-btn[data-method]').forEach(btn => {
        btn.addEventListener('click', () => {
            const total = AppUI.cartTotal();
            if (!AppFinalizeSale([{ method: btn.dataset.method, value: total }])) return;
            AppUI.closeModal('modal-checkout');
        });
    });
    safeAddListener('btn-toggle-split', 'click', () => {
        const box = document.getElementById('checkout-split');
        const abrir = box.style.display === 'none';
        box.style.display = abrir ? 'block' : 'none';
        document.getElementById('btn-toggle-split').classList.toggle('active', abrir);
        if (abrir) {
            AppUI.renderPaymentList();
            box.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    });
    safeAddListener('checkout-cash', 'input', () => AppUpdateChange());

    safeAddListener('weight-qty', 'input', () => {
        const p = StorageHelper.getProducts().find(x => x.id === AppUI.weightProductId);
        const kg = parseFloat(document.getElementById('weight-qty').value);
        document.getElementById('weight-total').textContent = p && kg > 0 ? `Total: ${Logic.formatMoney(p.price * kg)}` : '';
    });
    safeAddListener('btn-weight-add', 'click', () => {
        const product = StorageHelper.getProducts().find(x => x.id === AppUI.weightProductId);
        const kg = parseFloat(document.getElementById('weight-qty').value);
        if (!product) return;
        if (isNaN(kg) || kg <= 0) {
            AppUI.showToast("Informe o peso em kg.", "error");
            return;
        }
        AppUI.cart.push({ id: product.id, name: product.name, price: product.price, qty: kg, saleMode: 'weight' });
        AppUI.closeModal('modal-weight');
        AppUI.renderCartList();
    });
    safeAddListener('weight-qty', 'keypress', (e) => { if (e.key === 'Enter') document.getElementById('btn-weight-add').click(); });

    safeAddListener('btn-add-payment', 'click', () => {
        const method = document.getElementById('pdv-method-select').value;
        const valInput = document.getElementById('pdv-method-value');
        const val = parseFloat(valInput.value);

        if (isNaN(val) || val <= 0) {
            AppUI.showToast("Informe um valor válido.", "error");
            return;
        }

        AppUI.payments.push({ method, value: val });
        valInput.value = '';
        AppUI.renderPaymentList();
    });

    safeAddListener('btn-register-sale', 'click', () => {
        // Sem pagamentos adicionados: usa a forma selecionada para o valor todo
        const payments = AppUI.payments.length
            ? AppUI.payments
            : [{ method: document.getElementById('pdv-method-select').value, value: AppUI.cartTotal() }];
        if (AppFinalizeSale(payments)) AppUI.closeModal('modal-checkout');
    });

    // --- HISTÓRICO ---
    safeAddListener('hist-period-filter', 'change', (e) => {
        AppUI.applyHistoryPeriodFilter(e.target.value);
    });

    ['hist-start-date', 'hist-end-date', 'hist-method-filter'].forEach(id => {
        safeAddListener(id, 'change', () => {
            if (id === 'hist-start-date' || id === 'hist-end-date') {
                const periodSelect = document.getElementById('hist-period-filter');
                if (periodSelect && periodSelect.value !== 'custom') {
                    periodSelect.value = 'custom';
                    AppUI.applyHistoryPeriodFilter('custom', false);
                }
            }
            AppUI.historyLimit = 100;
            AppUI.renderHistory();
        });
    });

    safeAddListener('btn-history-load-more', 'click', () => AppUI.loadMoreHistory());

    // --- CONFIGURAÇÕES ---
    safeAddListener('btn-save-profile', 'click', () => {
        const storeName = document.getElementById('config-store-name').value;
        const userName = document.getElementById('config-user-name').value;

        const setts = StorageHelper.getSettings();
        setts.storeName = storeName;
        setts.userName = userName;

        StorageHelper.saveSettings(setts);
        
        // Atualizar título do header se estiver no dashboard
        if(AppUI.currentView === 'view-dashboard') {
            document.getElementById('header-title').textContent = storeName || "Dashboard";
        }
        
        AppUI.showToast("Perfil atualizado!");
    });
    safeAddListener('btn-save-settings', 'click', () => {
        const storeName = document.getElementById('config-store-name').value;
        const userName = document.getElementById('config-user-name').value;
        const feeDebit = document.getElementById('config-fee-debit').value;
        const feeCredit = document.getElementById('config-fee-credit').value;
        const feePix = document.getElementById('config-fee-pix').value;

        const setts = StorageHelper.getSettings();
        setts.storeName = storeName;
        setts.userName = userName;
        setts.feeDebit = parseFloat(feeDebit) || 0;
        setts.feeCredit = parseFloat(feeCredit) || 0;
        setts.feePix = parseFloat(feePix) || 0;

        StorageHelper.saveSettings(setts);
        AppUI.renderDashboard();
        AppUI.showToast("Configurações salvas!");
    });

    safeAddListener('btn-save-categories', 'click', () => {
        const catStr = document.getElementById('config-categories').value;
        const catArr = catStr.split(',').map(c => c.trim()).filter(c => c.length > 0);
        if(catArr.length === 0) {
            AppUI.showToast("Insira ao menos uma categoria.", "error");
            return;
        }
        const setts = StorageHelper.getSettings();
        setts.categories = catArr;
        StorageHelper.saveSettings(setts);
        AppUI.renderProductTypes();
        AppUI.showToast("Categorias atualizadas!");
    });

    safeAddListener('btn-export-data', 'click', () => {
        StorageHelper.exportBackup();
        AppUI.showToast("Download iniciado!");
    });

    safeAddListener('input-restore-file', 'change', (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if(!file) return;
        if (StorageHelper.getProducts().length && !confirm("Os dados atuais deste aparelho serão trocados pelos do backup. Continuar?")) return;
        const reader = new FileReader();
        reader.onload = function(event) {
            const success = StorageHelper.importBackup(event.target.result);
            if (success === 'sem-espaco') {
                AppUI.showToast("O backup é grande demais para este app. Nada foi alterado.", "error");
            } else if(success) {
                AppUI.showToast("Backup Restaurado com Sucesso!", "success");
                setTimeout(() => window.location.reload(), 1500);
            } else {
                AppUI.showToast("Arquivo JSON inválido ou corrompido.", "error");
            }
        };
        reader.readAsText(file);
    });

    safeAddListener('btn-danger-wipe', 'click', () => {
        if(confirm("ATENÇÃO: Isso apagará TODOS os produtos e vendas. Deseja continuar?")) {
            StorageHelper.wipeAll();
            AppUI.showToast("Todos os dados foram apagados.", "success");
            setTimeout(() => window.location.reload(), 1500);
        }
    });

    // --- AUTENTICAÇÃO ---
    safeAddListener('btn-login', 'click', () => AppUI.handleLogin());
    safeAddListener('btn-setup', 'click', () => AppUI.handleSetup());
    safeAddListener('btn-change-password', 'click', () => AppUI.handleChangePassword());
    safeAddListener('btn-logout', 'click', () => AppUI.handleLogout());
    
    // Enter no campo de senha
    const loginInput = document.getElementById('login-password');
    if(loginInput) loginInput.addEventListener('keypress', (e) => {
        if(e.key === 'Enter') AppUI.handleLogin();
    });

    // --- INSUMOS (INGREDIENTES) ---
    safeAddListener('btn-save-insumo', 'click', () => {
        const id = document.getElementById('insumo-edit-id').value;
        const name = document.getElementById('insumo-name').value;
        const price = document.getElementById('insumo-price').value;
        const weight = document.getElementById('insumo-weight').value;
        const unit = document.getElementById('insumo-unit').value;

        if(!name || !price || !weight) {
            AppUI.showToast("Preencha todos os campos do ingrediente.", "error");
            return;
        }

        const insumos = StorageHelper.getInsumos();
        if(id) {
            const idx = insumos.findIndex(i => i.id === id);
            if(idx !== -1) {
                insumos[idx] = { id, name, price: parseFloat(price), weight: parseFloat(weight), unit };
            }
        } else {
            insumos.push({
                id: StorageHelper.generateId(),
                name,
                price: parseFloat(price),
                weight: parseFloat(weight),
                unit
            });
        }

        StorageHelper.saveInsumos(insumos);
        const syncResult = Logic.recalculateAndSyncAllRecipes();
        AppUI.closeModal('modal-add-insumo');
        AppUI.renderInsumosList();
        AppUI.renderPricingDropdown();
        AppUI.renderRecipesList();
        AppUI.renderProductsList();
        if (syncResult.syncedProducts > 0) {
            AppUI.showToast("Ingrediente salvo e custos no estoque atualizados!");
        } else {
            AppUI.showToast("Ingrediente salvo!");
        }
    });

    // --- FICHAS TÉCNICAS (RECEITAS) ---
    ['recipe-op-fee', 'recipe-markup', 'recipe-yield', 'recipe-packaging'].forEach(id => {
        safeAddListener(id, 'input', () => AppUI.updateRecipeLiveSummary());
    });

    safeAddListener('btn-save-recipe', 'click', () => {
        const id = document.getElementById('recipe-edit-id').value;
        const name = document.getElementById('recipe-name').value;
        const opFee = document.getElementById('recipe-op-fee').value;
        const markup = document.getElementById('recipe-markup').value;
        const packaging = document.getElementById('recipe-packaging').value;
        const yieldQty = document.getElementById('recipe-yield').value;

        if(!name || AppUI.tempRecipeIngredients.length === 0) {
            AppUI.showToast("Dê um nome e adicione pelo menos um ingrediente.", "error");
            return;
        }

        const res = Logic.calculateRecipeTotals(AppUI.tempRecipeIngredients, opFee, markup, packaging, yieldQty);

        const recipes = StorageHelper.getRecipes();
        const recipeData = {
            id: id || StorageHelper.generateId(),
            name,
            ingredients: [...AppUI.tempRecipeIngredients],
            opFeePercentage: parseFloat(opFee),
            markup: parseFloat(markup),
            packagingCost: parseFloat(packaging),
            yieldQty: parseFloat(yieldQty),
            unitCost: res.unitProductionCost,
            suggestedPrice: res.unitSuggestedPrice
        };

        const linkedProduct = Logic.findLinkedProduct(recipeData);
        if (linkedProduct) {
            recipeData.linkedProductId = linkedProduct.id;
        }

        if(id) {
            const idx = recipes.findIndex(r => r.id === id);
            if(idx !== -1) recipes[idx] = recipeData;
        } else {
            recipes.push(recipeData);
        }

        StorageHelper.saveRecipes(recipes);
        AppUI.closeModal('modal-add-recipe');
        AppUI.renderRecipesList();
        
        if(Logic.syncRecipeToProduct(name, res.unitProductionCost)) {
            AppUI.showToast("Ficha salva e Custo no Estoque atualizado!");
            AppUI.renderProductsList();
        } else {
            AppUI.showToast("Ficha Técnica salva!");
        }
    });
});

// Funciona sem internet depois do primeiro acesso (no site).
// No app Android os arquivos já estão no aparelho: não precisa de service worker.
if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.hostname !== 'appassets.androidplatform.net') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
