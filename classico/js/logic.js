/**
 * logic.js - Core Business Logic
 */

const Logic = {
    // Adicionar um novo produto
    addProduct(type, name, price, cost, saleMode = 'unit') {
        if (!name || isNaN(price) || isNaN(cost)) return false;
        
        const products = StorageHelper.getProducts();
        
        const newProd = {
            id: StorageHelper.generateId(),
            type,
            name,
            price: parseFloat(price),
            cost: parseFloat(cost),
            saleMode: saleMode === 'weight' ? 'weight' : 'unit',
            createdAt: new Date().toISOString()
        };
        
        products.push(newProd);
        StorageHelper.saveProducts(products);
        return true;
    },

    updateProduct(id, type, name, price, cost, saleMode = 'unit') {
        if (!name || isNaN(price) || isNaN(cost) || !id) return false;
        const products = StorageHelper.getProducts();
        const idx = products.findIndex(p => p.id === id);
        if (idx === -1) return false;
        
        products[idx].type = type;
        products[idx].name = name;
        products[idx].price = parseFloat(price);
        products[idx].cost = parseFloat(cost);
        products[idx].saleMode = saleMode === 'weight' ? 'weight' : 'unit';
        
        StorageHelper.saveProducts(products);
        return true;
    },

    deleteProduct(id) {
        let prods = StorageHelper.getProducts();
        prods = prods.filter(p => p.id !== id);
        StorageHelper.saveProducts(prods);
        return true;
    },

    // Registrar uma venda
    registerSale(productId, qty, method, batchId = null, manualFee = null, payments = null) {
        const products = StorageHelper.getProducts();
        const product = products.find(p => p.id === productId);
        if (!product) return { success: false, msg: "Produto não encontrado." };

        const settings = StorageHelper.getSettings();
        const qtyNumber = parseFloat(qty);
        const saleMode = this.getSaleMode(product);
        
        const grossValue = product.price * qtyNumber;
        const totalCostValue = product.cost * qtyNumber;
        
        // Calcula a taxa da maquininha
        let feeValue = 0;
        if (manualFee !== null) {
            feeValue = parseFloat(manualFee.toFixed(2));
        } else {
            let feePercentage = 0;
            if (method === 'debito') feePercentage = parseFloat(settings.feeDebit);
            else if (method === 'credito') feePercentage = parseFloat(settings.feeCredit);
            else if (method === 'pix_mq') feePercentage = parseFloat(settings.feePix || 0);
            feeValue = parseFloat((grossValue * (feePercentage / 100)).toFixed(2));
        }
        
        const netProfit = parseFloat((grossValue - totalCostValue - feeValue).toFixed(2));

        const sale = {
            id: StorageHelper.generateId(),
            batchId: batchId || StorageHelper.generateId(),
            productId: product.id,
            productName: product.name,
            productType: product.type,
            qty: qtyNumber,
            saleMode,
            method: method,
            payments: payments || [{ method, value: grossValue }],
            grossValue: grossValue,
            costValue: totalCostValue,
            feeValue: feeValue,
            netProfit: netProfit,
            date: new Date().toISOString()
        };

        const sales = StorageHelper.getSales();
        sales.push(sale);
        StorageHelper.saveSales(sales);
        return { success: true, sale };
    },

    // Calcula taxas totais de uma lista de pagamentos
    calculateTotalFees(payments) {
        const settings = StorageHelper.getSettings();
        let totalFee = 0;

        payments.forEach(p => {
            let feePercentage = 0;
            if (p.method === 'debito') feePercentage = parseFloat(settings.feeDebit);
            else if (p.method === 'credito') feePercentage = parseFloat(settings.feeCredit);
            else if (p.method === 'pix_mq') feePercentage = parseFloat(settings.feePix || 0);
            
            totalFee += p.value * (feePercentage / 100);
        });

        return parseFloat(totalFee.toFixed(2));
    },

    deleteSaleBatch(batchId) {
        if(!batchId) return false;
        let sales = StorageHelper.getSales();
        // Remove todos que tem o mesmo batchId OU id (caso seja venda antiga sem batchId)
        sales = sales.filter(s => s.batchId !== batchId && s.id !== batchId);
        StorageHelper.saveSales(sales);
        return true;
    },

    // Métricas do Dashboard
    getDashboardMetrics(period = 'week', customStart = null, customEnd = null) {
        const sales = StorageHelper.getSales();
        const products = StorageHelper.getProducts();
        const productMap = {};
        products.forEach(product => {
            productMap[product.id] = product;
        });
        const now = new Date();
        const todayStr = now.toDateString();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        // Determinar Datas de Início e Fim da Filtragem
        let startDate = new Date(0); 
        let endDate = new Date();
        
        if (period === 'today') {
            startDate = new Date();
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date();
            endDate.setHours(23, 59, 59, 999);
        } else if (period === 'week') {
            const day = now.getDay();
            const diff = now.getDate() - day + (day === 0 ? -6 : 1);
            startDate = new Date(now.setDate(diff));
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date(startDate);
            endDate.setDate(endDate.getDate() + 6);
            endDate.setHours(23, 59, 59, 999);
        } else if (period === 'month') {
            startDate = new Date(currentYear, currentMonth, 1);
            endDate = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59);
        } else if (period === 'year') {
            startDate = new Date(currentYear, 0, 1);
            endDate = new Date(currentYear, 11, 31, 23, 59, 59);
        } else if (period === 'custom' && customStart) {
            const [sYear, sMonth, sDay] = customStart.split('-').map(Number);
            startDate = new Date(sYear, sMonth - 1, sDay, 0, 0, 0, 0);
            
            if (customEnd) {
                const [eYear, eMonth, eDay] = customEnd.split('-').map(Number);
                endDate = new Date(eYear, eMonth - 1, eDay, 23, 59, 59, 999);
            }
        }

        if (period === 'all' && sales.length > 0) {
            const sortedSales = [...sales].sort((a,b) => new Date(a.date) - new Date(b.date));
            startDate = new Date(sortedSales[0].date);
            startDate.setHours(0, 0, 0, 0);
        }

        let filteredSales = sales.filter(s => {
            const d = new Date(s.date);
            return d >= startDate && d <= endDate;
        });
        if (period === 'all') filteredSales = sales;

        let totalGross = 0;
        let totalNet = 0;
        let totalCosts = 0;
        let totalFees = 0;
        let todaySalesCount = 0;
        let totalItemsCount = 0;
        let totalUnitItems = 0;
        const totalWeightByCategory = {};

        let productProfitMap = {};

        filteredSales.forEach(sale => {
            const saleDate = new Date(sale.date);
            const saleMode = this.getSaleMode(sale);
            const productType = this.getProductType(sale, productMap);
            totalGross += sale.grossValue;
            totalNet += sale.netProfit;
            totalCosts += sale.costValue;
            totalFees += sale.feeValue;
            totalItemsCount += sale.qty;

            if (saleMode === 'weight') {
                totalWeightByCategory[productType] = (totalWeightByCategory[productType] || 0) + sale.qty;
            } else {
                totalUnitItems += sale.qty;
            }

            if (saleDate.toDateString() === todayStr) {
                todaySalesCount += sale.qty;
            }

            if (!productProfitMap[sale.productId]) {
                productProfitMap[sale.productId] = {
                    name: sale.productName,
                    profit: 0,
                    qty: 0,
                    saleMode,
                    productType
                };
            }
            productProfitMap[sale.productId].profit += sale.netProfit;
            productProfitMap[sale.productId].qty += sale.qty;
        });

        // Top Produto e Detalhamento
        let productsArray = Object.values(productProfitMap).sort((a,b) => b.profit - a.profit);
        const topProduct = productsArray[0] || null;
        const allProducts = productsArray; // Todos os produtos para o gráfico

        const isSingleDayRange = startDate.toDateString() === endDate.toDateString();
        const shouldUseHourlyChart = period === 'today' || (period === 'custom' && isSingleDayRange);

        // Lógica dos Gráficos
        let chartLabels = [];
        let chartData = [];
        let chartType = 'bar';
        let chartDatasetLabel = 'Lucro Líquido (R$)';
        let chartTitle = null;
        let tooltipLabel = 'Lucro';
        let maxTicksLimit = undefined;

        // Agrupamento Inteligente
        const diffTime = Math.abs(endDate - startDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (shouldUseHourlyChart) {
            chartType = 'line';
            chartDatasetLabel = 'Vendas a Cada 10 Min (R$)';
            chartTitle = period === 'today'
                ? 'Vendas a Cada 10 Min (Hoje)'
                : 'Vendas a Cada 10 Min (Personalizado)';
            tooltipLabel = 'Vendas';
            maxTicksLimit = 12;

            const intervalGross = Array.from({ length: 24 * 6 }, (_, index) => {
                const hour = Math.floor(index / 6);
                const minute = (index % 6) * 10;
                return {
                    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
                    value: 0
                };
            });

            filteredSales.forEach(sale => {
                const saleDate = new Date(sale.date);
                const saleHour = saleDate.getHours();
                const saleMinute = saleDate.getMinutes();
                const intervalIndex = (saleHour * 6) + Math.floor(saleMinute / 10);
                if (intervalGross[intervalIndex]) {
                    intervalGross[intervalIndex].value += sale.grossValue;
                }
            });

            chartLabels = intervalGross.map(item => item.label);
            chartData = intervalGross.map(item => parseFloat(item.value.toFixed(2)));
        } else if (diffDays <= 31 || period === 'week') {
            // Agrupar por DIA
            const daysToIterate = period === 'week' ? 7 : diffDays;
            for (let i = 0; i < daysToIterate; i++) {
                const d = new Date(startDate);
                d.setDate(d.getDate() + i);
                const dStr = d.toDateString();
                
                chartLabels.push(d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
                
                const dailyNet = filteredSales
                    .filter(s => new Date(s.date).toDateString() === dStr)
                    .reduce((sum, s) => sum + s.netProfit, 0);
                chartData.push(dailyNet);
            }
        } else {
            // Agrupar por MÊS (para intervalos longos)
            const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
            
            // Se for "Todo Período", pegar apenas meses que tem venda
            let startMonth = startDate.getMonth();
            let startYear = startDate.getFullYear();
            let endMonth = endDate.getMonth();
            let endYear = endDate.getFullYear();

            // Loop simples por meses (limitado a 24 meses para não explodir a UI)
            let currMonth = startMonth;
            let currYear = startYear;
            let count = 0;

            while ((currYear < endYear || (currYear === endYear && currMonth <= endMonth)) && count < 24) {
                chartLabels.push(`${months[currMonth]}/${currYear.toString().slice(-2)}`);
                
                const monthlyNet = filteredSales
                    .filter(s => {
                        const d = new Date(s.date);
                        return d.getMonth() === currMonth && d.getFullYear() === currYear;
                    })
                    .reduce((sum, s) => sum + s.netProfit, 0);
                chartData.push(monthlyNet);

                currMonth++;
                if (currMonth > 11) {
                    currMonth = 0;
                    currYear++;
                }
                count++;
            }
        }

        return {
            totalGross,
            totalNet,
            totalCosts,
            totalFees,
            todaySalesCount,
            totalItemsCount,
            totalUnitItems,
            totalWeightByCategory,
            periodGrossValue: totalGross,
            topProduct,
            productBreakdown: productsArray,
            chartData: {
                labels: chartLabels,
                data: chartData,
                chartType,
                datasetLabel: chartDatasetLabel,
                mainTitle: chartTitle,
                tooltipLabel,
                maxTicksLimit,
                labelsTop5: allProducts.map(p => p.name),
                dataTop5: allProducts.map(p => p.profit)
            }
        };
    },

    // Buscar vendas com filtros flexíveis
    getFilteredSales(startDateStr, endDateStr, method) {
        const sales = StorageHelper.getSales();
        let filtered = sales;

        if (startDateStr) {
            const [sYear, sMonth, sDay] = startDateStr.split('-').map(Number);
            const start = new Date(sYear, sMonth - 1, sDay, 0, 0, 0, 0);
            filtered = filtered.filter(s => new Date(s.date) >= start);
        }
        if (endDateStr) {
            const [eYear, eMonth, eDay] = endDateStr.split('-').map(Number);
            const end = new Date(eYear, eMonth - 1, eDay, 23, 59, 59, 999);
            filtered = filtered.filter(s => new Date(s.date) <= end);
        }
        
        if (method && method !== 'all') {
            const searchMethod = method.toLowerCase().trim();
            filtered = filtered.filter(s => {
                // 1. Verificar na lista de pagamentos (novo formato)
                if (s.payments && Array.isArray(s.payments) && s.payments.length > 0) {
                    return s.payments.some(p => p.method && p.method.toLowerCase().trim() === searchMethod);
                }
                // 2. Fallback para o campo method direto (formato antigo ou único)
                if (s.method) {
                    const m = s.method.toLowerCase().trim();
                    // Se a venda é "múltiplos" e estamos filtrando por algo, vamos assumir que pode estar lá 
                    // para garantir que a venda apareça e a lógica do UI decida o valor
                    return m === searchMethod || m === 'múltiplos';
                }
                return false;
            });
        }

        return filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
    },

    // === MÓDULO DE PRECIFICAÇÃO ===
    
    // Calcula quanto custa 1g/1ml/1un de um insumo
    calculateInsumoUnitPrice(insumo) {
        if (!insumo || insumo.weight <= 0) return 0;
        return insumo.price / insumo.weight;
    },

    // Calcula o custo total de uma receita
    calculateRecipeTotals(ingredients, opFeePerc, markup, packaging, yieldQty) {
        const insumos = StorageHelper.getInsumos();
        let rawCost = 0;

        ingredients.forEach(item => {
            const insumo = insumos.find(i => i.id === item.insumoId);
            if (insumo) {
                const unitPrice = this.calculateInsumoUnitPrice(insumo);
                rawCost += unitPrice * item.qty;
            }
        });

        const opFeeValue = rawCost * (parseFloat(opFeePerc) / 100);
        const totalProductionCost = rawCost + opFeeValue;
        
        // Custo Unitário Total (Produção + Embalagem)
        const unitProductionCost = parseFloat(((totalProductionCost / yieldQty) + parseFloat(packaging)).toFixed(2));

        // Preço Sugerido (Custo Unitário Total x Markup)
        const unitSuggestedPrice = parseFloat((unitProductionCost * parseFloat(markup)).toFixed(2));

        return {
            rawCost: parseFloat(rawCost.toFixed(2)),
            opFeeValue: parseFloat(opFeeValue.toFixed(2)),
            totalProductionCost: parseFloat(totalProductionCost.toFixed(2)),
            unitProductionCost,
            unitSuggestedPrice
        };
    },

    // Sincroniza o custo calculado com o produto no estoque
    syncRecipeToProduct(recipeOrName, calculatedCost) {
        const products = StorageHelper.getProducts();
        const recipe = typeof recipeOrName === 'string'
            ? { name: recipeOrName }
            : (recipeOrName || {});
        const product = this.findLinkedProduct(recipe, products);

        if (product) {
            product.cost = calculatedCost;
            StorageHelper.saveProducts(products);
            return true;
        }
        return false;
    },

    normalizeName(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .replace(/\s+/g, ' ')
            .toLowerCase();
    },

    findLinkedProduct(recipe, products = null) {
        const allProducts = products || StorageHelper.getProducts();

        if (recipe?.linkedProductId) {
            const byId = allProducts.find(product => product.id === recipe.linkedProductId);
            if (byId) return byId;
        }

        const normalizedRecipeName = this.normalizeName(recipe?.name);
        if (!normalizedRecipeName) return null;

        return allProducts.find(product => this.normalizeName(product.name) === normalizedRecipeName) || null;
    },

    recalculateAndSyncAllRecipes() {
        const recipes = StorageHelper.getRecipes();
        if (recipes.length === 0) {
            return {
                updatedRecipes: 0,
                syncedProducts: 0
            };
        }

        const products = StorageHelper.getProducts();
        let updatedRecipes = 0;
        let syncedProducts = 0;

        recipes.forEach(recipe => {
            const totals = this.calculateRecipeTotals(
                recipe.ingredients || [],
                recipe.opFeePercentage || 0,
                recipe.markup || 0,
                recipe.packagingCost || 0,
                recipe.yieldQty || 1
            );

            recipe.unitCost = totals.unitProductionCost;
            recipe.suggestedPrice = totals.unitSuggestedPrice;

            const linkedProduct = this.findLinkedProduct(recipe, products);
            if (linkedProduct) {
                recipe.linkedProductId = linkedProduct.id;
                linkedProduct.cost = totals.unitProductionCost;
                syncedProducts++;
            }

            updatedRecipes++;
        });

        StorageHelper.saveRecipes(recipes);
        StorageHelper.saveProducts(products);

        return {
            updatedRecipes,
            syncedProducts
        };
    },

    getSaleMode(item) {
        return item && item.saleMode === 'weight' ? 'weight' : 'unit';
    },

    getProductType(item, productMap = null) {
        if (item?.productType) return item.productType;
        if (productMap && item?.productId && productMap[item.productId]?.type) {
            return productMap[item.productId].type;
        }
        return 'produtos';
    },

    pluralizeCategoryLabel(category) {
        const normalized = String(category || 'produtos').trim().toLowerCase();
        if (!normalized) return 'produtos';
        if (normalized.endsWith('s')) return normalized;
        return `${normalized}s`;
    },

    formatQuantity(qty, saleMode = 'unit') {
        const mode = this.getSaleMode({ saleMode });
        if (mode === 'weight') {
            return `${Number(qty).toLocaleString('pt-BR', {
                minimumFractionDigits: 0,
                maximumFractionDigits: 3
            })} kg`;
        }

        return `${Number(qty).toLocaleString('pt-BR', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        })}x`;
    },

    formatSoldQuantity(qty, saleMode = 'unit') {
        const mode = this.getSaleMode({ saleMode });
        if (mode === 'weight') {
            return `${Number(qty).toLocaleString('pt-BR', {
                minimumFractionDigits: 0,
                maximumFractionDigits: 3
            })} kg vendidos`;
        }

        return `${Number(qty).toLocaleString('pt-BR', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        })} itens vendidos`;
    },

    formatUnitPrice(price, saleMode = 'unit') {
        const mode = this.getSaleMode({ saleMode });
        return `${this.formatMoney(price)}${mode === 'weight' ? '/kg' : '/un'}`;
    },

    // Formatador utilitário
    formatMoney(value) {
        return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }
};

window.Logic = Logic;
