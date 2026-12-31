// حطه في كل صفحة بعد tohfa-script.js
const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_KEY = 'YOUR-PUBLISHABLE-KEY'; // المفتاح العام فقط، ممنوع secret

async function sendFinalOrder() {
    const form = document.getElementById('orderForm');
    const btn = document.getElementById('submitBtn');
    if (!form.checkValidity()) return alert('برجاء ملء البيانات كاملة');

    const val = id => document.getElementById(id).value;
    const fromCart = document.getElementById('mTitle').innerText.trim() === 'إتمام طلب السلة';
    const items = fromCart
        ? cart.map(i => ({ name: i.name, qty: i.qty }))
        : [{ name: val('hiddenProd'), qty: 1 }];

    btn.disabled = true;
    btn.innerText = 'جاري الإرسال...';
    try {
        const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/place_order', {
            method: 'POST',
            headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                p_name: val('cName'), p_phone: val('cPhone'),
                p_address: val('cAddr'), p_items: items
            })
        });
        const data = await res.json();
        if (!res.ok) return offerWhatsAppFallback(data.message || 'السيرفر رفض الطلب');

        // إشعار الإيميل القديم (لو فشل، الطلب متسجل خلاص)
        document.getElementById('hiddenPrice').value = data.total + ' ج.م (طلب رقم ' + data.order_id + ')';
        await fetch('https://api.web3forms.com/submit', { method: 'POST', body: new FormData(form) })
            .catch(console.error);

        alert('تم استلام طلبك رقم ' + data.order_id + '. الإجمالي: ' + data.total + ' ج.م');
        if (fromCart) localStorage.removeItem(CART_STORAGE_KEY);
        window.location.reload();
    } catch (e) {
        console.error(e);
        offerWhatsAppFallback('فشل الاتصال بالسيرفر.');
    } finally {
        btn.disabled = false;
        btn.innerText = 'تأكيد وإرسال الطلب';
    }
}