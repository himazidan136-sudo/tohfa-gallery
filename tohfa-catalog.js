// بعد tohfa-script.js و tohfa-orders.js: المنتجات وأسعارها ومخزونها من قاعدة البيانات
(async function () {
    let rows;
    try {
        const res = await fetch(SUPABASE_URL + '/rest/v1/products?select=*&order=id', { headers: { apikey: SUPABASE_KEY } });
        if (!res.ok) return;
        rows = await res.json();
    } catch (e) { return console.error(e); } // لو فشل، الموقع يعرض القوائم القديمة
    if (!rows.length) return;

    const left = new Map(rows.map(r => [r.name, r]));
    const take = name => { const r = left.get(name); left.delete(name); return r; };
    const price = r => Number(r.price) + ' ج.م';
    const lists = { home: allProducts, flowers: flowerProducts, vases: vasesProducts, wall: wallProducts };
    const seen = {};

    for (const list of Object.values(lists)) {
        const kept = [];
        for (const item of list) {
            const base = item.name.trim();
            if (item.colors && item.colors.length) {
                let found;
                for (const c of item.colors) {
                    const r = take(base + ' - لون ' + c.name);
                    c.stock = r ? r.stock : 0;
                    delete c.available;
                    if (r) { found = r; if (c.img === r.image_url || !r.image_url) continue; c.img = r.image_url; }
                }
                if (found) { item.price = price(found); kept.push(item); }
            } else {
                seen[base] = (seen[base] || 0) + 1;
                const name = seen[base] > 1 ? base + ' (' + seen[base] + ')' : base;
                const r = take(name);
                if (r) kept.push(Object.assign(item, { name, price: price(r), stock: r.stock, img: r.image_url || item.img }));
            }
        }
        list.splice(0, list.length, ...kept);
    }
    // المنتجات الجديدة اللي اتضافت من لوحة التحكم تظهر الأول
    for (const r of left.values()) {
        if (lists[r.category]) lists[r.category].unshift({ name: r.name, price: price(r), img: r.image_url, stock: r.stock });
    }
    const draw = () => [renderProducts, renderFlowers, rendervases, renderwall, renderDailyGallery].forEach(f => f());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw);
    else draw();
})();