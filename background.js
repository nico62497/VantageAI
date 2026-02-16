const SUPABASE_URL = "https://jquhapisjlafcgsmncpq.supabase.co";
const SUPABASE_KEY = "sb_publishable_tPTfRrIGTqgWjIkAaLHfCQ_z3lj-LG4";

// --- GESTION DE L'IDENTITÉ ---
async function getUserId() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['vantage_user_id'], (result) => {
            if (result.vantage_user_id) {
                resolve(result.vantage_user_id);
            } else {
                const newId = 'user-' + Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
                chrome.storage.local.set({ vantage_user_id: newId }, () => {
                    resolve(newId);
                });
            }
        });
    });
}

// --- ALARME & SCAN ---
chrome.alarms.create("dailyCheck", { periodInMinutes: 60 });

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "dailyCheck") runStealthScan();
});

async function runStealthScan() {
    const userId = await getUserId();

    try {
        // On ne récupère que les produits de CET utilisateur
        const response = await fetch(`${SUPABASE_URL}/rest/v1/trackings?status=eq.active&user_id=eq.${userId}&select=*`, {
            headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
        });
        
        const products = await response.json();
        const now = new Date();

        for (const product of products) {
            const lastCheck = product.last_checked_at ? new Date(product.last_checked_at) : new Date(0);
            const hoursDiff = (now - lastCheck) / (1000 * 60 * 60);

            if (hoursDiff < 23) continue;

            await checkSingleProduct(product);
            const randomDelay = Math.floor(Math.random() * 10000) + 5000;
            await new Promise(r => setTimeout(r, randomDelay));
        }
    } catch (error) {
        console.error("Erreur scan:", error);
    }
}

async function checkSingleProduct(product) {
    try {
        const response = await fetch(product.product_url);
        const text = await response.text();
        let price = 0.0;
        
        const priceMatch = text.match(/<span class="a-price-whole">([\d,.]+)<\/span>/);
        if (priceMatch) {
            let cleanPrice = priceMatch[1].replace('.', '').replace(',', '.');
            price = parseFloat(cleanPrice);
            const fractionMatch = text.match(/<span class="a-price-fraction">(\d+)<\/span>/);
            if (fractionMatch) price += parseFloat("0." + fractionMatch[1]);
        }

        if (price > 0) {
            await fetch(`${SUPABASE_URL}/rest/v1/trackings?id=eq.${product.id}`, {
                method: 'PATCH',
                headers: {
                    'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`,
                    'Content-Type': 'application/json', 'Prefer': 'return=minimal'
                },
                body: JSON.stringify({ current_price: price, last_checked_at: new Date().toISOString() })
            });

            if (price < product.purchase_price) {
                chrome.notifications.create(`alert-${product.id}`, {
                    type: 'basic', iconUrl: 'icon.png', title: '🔥 BAISSE DE PRIX !',
                    message: `${product.product_name.substring(0, 30)}... est à ${price}€ !`, priority: 2
                });
            }
        }
    } catch (e) { console.error("Erreur lecture", e); }
}