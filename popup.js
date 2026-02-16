const SUPABASE_URL = "https://jquhapisjlafcgsmncpq.supabase.co"; 
const SUPABASE_KEY = "sb_publishable_tPTfRrIGTqgWjIkAaLHfCQ_z3lj-LG4";

document.addEventListener('DOMContentLoaded', function() {
    const trackBtn = document.getElementById('track-btn');
    const statusMsg = document.getElementById('status-msg');
    let currentProduct = { name: "", price: 0, url: "" };

    // 1. DÉMARRER L'ANALYSE AUTOMATIQUEMENT
    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
            currentProduct.url = tabs[0].url;
            chrome.tabs.sendMessage(tabs[0].id, {action: "SCAN_PAGE"}, function(response) {
                if (response && response.success) {
                    currentProduct.name = response.name;
                    currentProduct.price = parseFloat(response.price);
                    document.getElementById('product-name').innerText = response.name;
                    document.getElementById('price-display').innerText = response.price + " €";
                }
            });
        }
    });

    // 2. CHARGER VOTRE LISTE EXISTANTE
    refreshList();

    // 3. ACTION DU BOUTON SURVEILLER (CORRIGÉE)
    trackBtn.addEventListener('click', async () => {
        trackBtn.innerText = "⏳...";
        
        chrome.storage.local.get(['vantage_user_id'], async (result) => {
            // Création de l'ID si c'est un nouvel utilisateur
            let userId = result.vantage_user_id;
            if (!userId) {
                userId = 'user-' + Math.random().toString(36).substr(2, 9);
                chrome.storage.local.set({ vantage_user_id: userId });
            }

            try {
                const response = await fetch(`${SUPABASE_URL}/rest/v1/trackings`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': SUPABASE_KEY,
                        'Authorization': `Bearer ${SUPABASE_KEY}`
                    },
                    body: JSON.stringify({
                        user_id: userId,
                        product_name: currentProduct.name,
                        product_url: currentProduct.url,
                        purchase_price: currentProduct.price,
                        currency: "EUR",
                        status: "active"
                    })
                });

                if (response.ok) {
                    trackBtn.innerText = "✅ Surveillé !";
                    trackBtn.style.backgroundColor = "#10b981";
                    refreshList();
                }
            } catch (error) {
                trackBtn.innerText = "Erreur ❌";
                console.error("Erreur Supabase:", error);
            }
        });
    });
});

// FONCTION DE MISE À JOUR DE LA LISTE
async function refreshList() {
    const listContainer = document.getElementById('tracking-list');
    const savingsDisplay = document.getElementById('total-savings');

    chrome.storage.local.get(['vantage_user_id'], async (result) => {
        const userId = result.vantage_user_id;
        if (!userId) return;

        try {
            const response = await fetch(`${SUPABASE_URL}/rest/v1/trackings?user_id=eq.${userId}&select=*&order=created_at.desc`, {
                headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
            });
            const products = await response.json();
            
            listContainer.innerHTML = "";
            let totalSaved = 0;

            products.forEach(p => {
                if (p.current_price > 0 && p.current_price < p.purchase_price) {
                    totalSaved += (p.purchase_price - p.current_price);
                }

                const item = document.createElement('div');
                item.className = 'product-item';
                item.innerHTML = `
                    <div style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.product_name}</div>
                    <div style="margin-left:8px; font-weight:bold; color:#059669;">${p.purchase_price}€</div>
                    <div class="delete-btn" data-id="${p.id}">✕</div>
                `;
                listContainer.appendChild(item);
            });

            savingsDisplay.innerText = totalSaved.toFixed(2) + " €";

            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', (e) => deleteProduct(e.target.dataset.id));
            });
        } catch (e) { console.error("Erreur Refresh:", e); }
    });
}

// FONCTION DE SUPPRESSION
async function deleteProduct(id) {
    if (!confirm("Arrêter le suivi ?")) return;
    await fetch(`${SUPABASE_URL}/rest/v1/trackings?id=eq.${id}`, {
        method: 'DELETE',
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
    });
    refreshList();
}