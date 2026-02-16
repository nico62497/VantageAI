chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "SCAN_PAGE") {
        let price = null;
        let name = document.title;

        // --- 1. STRATÉGIE SPÉCIFIQUE AMAZON ---
        if (window.location.hostname.includes("amazon")) {
            const amzPrice = document.querySelector('.a-price .a-offscreen') || 
                             document.querySelector('#priceblock_ourprice') || 
                             document.querySelector('#priceblock_dealprice') ||
                             document.querySelector('.a-price-whole');
            if (amzPrice) {
                price = amzPrice.innerText || amzPrice.textContent;
                // Amazon split parfois le prix, on récupère le titre si besoin
                const amzTitle = document.querySelector('#productTitle');
                if (amzTitle) name = amzTitle.innerText.trim();
            }
        }

        // --- 2. STRATÉGIE SPÉCIFIQUE DECATHLON ---
        if (!price && window.location.hostname.includes("decathlon")) {
            const decatPrice = document.querySelector('.vtmn-price') || 
                               document.querySelector('[itemprop="price"]');
            if (decatPrice) {
                price = decatPrice.getAttribute('content') || decatPrice.innerText;
            }
        }

        // --- 3. STRATÉGIE UNIVERSELLE (JSON-LD / SCHEMA.ORG) ---
        // On garde ta logique initiale qui fonctionne pour Zara et Fnac
        if (!price) {
            const scripts = document.querySelectorAll('script[type="application/ld+json"]');
            scripts.forEach(script => {
                try {
                    const data = JSON.parse(script.innerText);
                    const findPrice = (obj) => {
                        if (obj.offers) {
                            const offers = Array.isArray(obj.offers) ? obj.offers[0] : obj.offers;
                            if (offers.price) price = offers.price;
                        }
                        if (obj.name && name === document.title) name = obj.name;
                    };
                    Array.isArray(data) ? data.forEach(findPrice) : findPrice(data);
                } catch (e) {}
            });
        }

        // --- 4. SECOURS (BALISES META) ---
        if (!price) {
            const metaPrice = document.querySelector('meta[property="product:price:amount"]') || 
                             document.querySelector('meta[property="og:price:amount"]');
            if (metaPrice) price = metaPrice.getAttribute('content');
        }

        // --- NETTOYAGE FINAL ---
        // On s'assure que "36,99 €" devient "36.99"
        if (price) {
            price = price.toString().replace(/[^\d.,]/g, '').replace(',', '.');
        }

        sendResponse({
            success: !!price && price !== "0",
            name: name.substring(0, 100),
            price: price || "0",
            url: window.location.href
        });
    }
    return true; 
});