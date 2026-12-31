// tohfa/tohfa-script.js

/* ==========================================================
   1) الإعدادات العامة وتحميل السلة من المتصفح
   - CART_STORAGE_KEY: مفتاح واحد موحّد بنستخدمه في كل مكان بدل ما
     نكتب النص "TOHFA_CART" يدوي في أكتر من دالة (زي ما كان بيحصل
     قبل كده، وده اللي سبب باج إن السلة ما كانتش بتتمسح بعد الطلب
     لأن مكان كان بيمسح مفتاح باسم مختلف "TOHFA_STORE_CART")
   ========================================================== */
const CART_STORAGE_KEY = 'TOHFA_CART';
let cart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY)) || [];

/* ==========================================================
   2) تشغيل الكود عند تحميل الصفحة
   ========================================================== */
document.addEventListener('DOMContentLoaded', () => {
    updateCartUI();

    // 🐞 تم نقل تأثير النافبار عند السكرول هنا جوه DOMContentLoaded
    // عشان نتأكد إن عنصر .navbar موجود فعلاً قبل ما نتعامل معاه
    const nav = document.querySelector('.navbar');
    if (nav) {
        window.addEventListener('scroll', () => {
            nav.classList.toggle('scrolled', window.scrollY > 50);
        });
    }
});

/* ==========================================================
   3) فتح / قفل السلة الجانبية
   🐞 تم إصلاح: كانت بتقفل سكرول الصفحة بـ inline style مباشر
   (document.body.style.overflow) وده مش نفس الطريقة اللي باقي
   الكود (checkout) بيستخدمها (كلاس stop-scrolling). دلوقتي الاتنين
   بيستخدموا نفس الكلاس عشان يكونوا متسقين مع ملفات الـ CSS.
   ========================================================== */
function toggleCart() {
    const cartOverlay = document.getElementById('cartOverlay');
    if (!cartOverlay) return;

    cartOverlay.classList.toggle('active');
    
    // لو السلة فتحت، اقفل سكرول الصفحة الرئيسية
    if (cartOverlay.classList.contains('active')) {
        document.body.classList.add('stop-scrolling');
    } else {
        document.body.classList.remove('stop-scrolling');
    }
}

/* ==========================================================
   4) إضافة منتج للسلة
   - لو المنتج موجود بالفعل بيزود الكمية بس، غير كده بيضيفه جديد
   - بيعمل أنيميشن بسيط على زرار "أضف للسلة" (تمت الإضافة ✔)
   🐞 تم إصلاح: كانت بتعتمد على المتغير العام event مباشرة، ده بيشتغل
   بس لما الدالة متنادية من onclick="" جوه الـ HTML مباشرة. خليتها
   تستقبل الزرار كباراميتر اختياري عشان تشتغل حتى لو اتنادت من
   جافاسكريبت تاني (addEventListener مثلاً) من غير ما تتكسر.
   ========================================================== */
function addToCart(name, price, img, stock, btn) {
    // stock: أقصى كمية متاحة من المنتج (لو مش متبعتة، بتتحسب لا نهائية
    // يعني من غير حد أقصى - للتوافق مع أي استدعاء قديم للدالة)
    const maxStock = (typeof stock === 'number') ? stock : Infinity;

    const existing = cart.find(item => item.name === name);
    if (existing) {
        if (existing.qty + 1 > maxStock) {
            alert(`متأسفين، الكمية المتاحة من "${name}" هي ${maxStock} فقط ولسه عندك ${existing.qty} في السلة.`);
            return;
        }
        existing.qty += 1;
        existing.stock = maxStock; // تحديث الحد الأقصى لو اتغير
    } else {
        if (maxStock < 1) {
            alert(`متأسفين، "${name}" نفذت الكمية.`);
            return;
        }
        cart.push({ name, price, img, qty: 1, stock: maxStock });
    }
    saveAndRefresh();

    // أنيميشن زرار الطلب: بيقبل الزرار كباراميتر، ولو مش موصول بيرجع
    // لـ event.target (للتوافق مع onclick="addToCart(...)" القديمة)
    const targetBtn = btn || (typeof event !== 'undefined' ? event.target : null);
    if (targetBtn) {
        const oldText = targetBtn.innerText;
        targetBtn.innerText = "تمت الإضافة ✔";
        targetBtn.disabled = true;
        setTimeout(() => {
            targetBtn.innerText = oldText;
            targetBtn.disabled = false;
        }, 1500);
    }
}

/* ==========================================================
   4-ب) طلب منتج واحد مباشرة ("طلب المنتج")
   🐞 تم إصلاح: كل صفحات المنتجات كان فيها نظام طلب قديم منفصل
   (openForm / closeForm / sendOrder) بيستخدم نفس الـ IDs بالظبط
   اللي بيستخدمها نظام السلة الجديد (orderModal, orderForm, mTitle,
   submitBtn...). لما يتكرر نفس الـ ID مرتين في نفس الصفحة،
   getElementById بياخد أول عنصر بس - يعني زرار "إتمام الطلب" في
   السلة كان أحياناً بيفتح المودال أو يكتب في الفورم الغلط.
   الحل: نظام طلب واحد موحّد بس. الدالة دي بتضيف المنتج للسلة
   فوراً وتفتح فورم الطلب على طول، فبتدي نفس تجربة "اطلب دلوقتي"
   من غير ما يتكرر أي عنصر في الصفحة.
   ========================================================== */
function orderNow(name, price, img) {
    addToCart(name, price, img);
    checkout();
}

/* ==========================================================
   5) تغيير كمية منتج في السلة (+ / -)
   لو الكمية نزلت لأقل من 1 بيشيل المنتج من السلة تلقائياً
   ========================================================== */
function changeQty(index, delta) {
    if (!cart[index]) return;

    // منع الزيادة فوق الكمية المتاحة فعليًا من المنتج
    if (delta > 0 && typeof cart[index].stock === 'number' && cart[index].qty + delta > cart[index].stock) {
        alert(`متأسفين، الكمية المتاحة من "${cart[index].name}" هي ${cart[index].stock} فقط.`);
        return;
    }

    cart[index].qty += delta;
    if (cart[index].qty < 1) return removeFromCart(index);
    saveAndRefresh();
}

/* ==========================================================
   6) حذف منتج من السلة نهائياً
   ========================================================== */
function removeFromCart(index) {
    cart.splice(index, 1);
    saveAndRefresh();
}

/* ==========================================================
   7) حفظ السلة في localStorage وتحديث الواجهة فوراً
   ========================================================== */
function saveAndRefresh() {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    updateCartUI();
}

/* ==========================================================
   8) رسم عناصر السلة في الواجهة + حساب الإجمالي + تحديث البادج
   🐞 تم إصلاح: أضفنا تحقق (guard) على badge و totalDisp زي ما كان
   موجود بالفعل على list، عشان لو أي عنصر منهم مش موجود في الـ HTML
   الكود ميرميش error ويوقف تنفيذ باقي السكريبت.
   ========================================================== */
function updateCartUI() {
    const list = document.getElementById('cartItemsList');
    const badge = document.getElementById('cartBadge');
    const totalDisp = document.getElementById('cartTotal');

    if (!list) return;

    list.innerHTML = '';
    let total = 0;
    let count = 0;

    cart.forEach((item, index) => {
        let priceNum = parseFloat(item.price.toString().replace(/[^\d.]/g, ''));
        total += (priceNum * item.qty);
        count += item.qty;

        list.innerHTML += `
            <div class="cart-item animate-reveal">
                <img src="${item.img}">
                <div class="item-details">
                    <h4>${item.name}</h4>
                    <div class="price-tag">${item.price}</div>
                    <div class="qty-btn-group">
                        <button onclick="changeQty(${index}, -1)">-</button>
                        <span>${item.qty}</span>
                        <button onclick="changeQty(${index}, 1)">+</button>
                    </div>
                </div>
                <div class="remove-item" onclick="removeFromCart(${index})">&times;</div>
            </div>
        `;
    });

    if (badge) badge.innerText = count;
    if (totalDisp) totalDisp.innerText = total.toLocaleString() + " ج.م";
}

/* ==========================================================
   9) إتمام الطلب: بيقفل السلة الجانبية ويفتح فورم بيانات الطلب
   🐞 تمت إضافة: تعبئة تلقائية لتفاصيل السلة (المنتجات + الإجمالي)
   جوه حقل مخفي في الفورم (لو موجود) اسمه orderSummary، عشان
   تفاصيل الطلب توصل مع الإيميل اللي بيبعته Formspree. الكود آمن:
   لو الحقل مش موجود في الـ HTML، بيتجاهل الخطوة دي من غير أي مشاكل.
   ========================================================== */
// وظيفة إتمام الطلب من السلة
// 1. وظيفة طلب منتج واحد مباشرة (الزرار اللي تحت الصورة)
function openOrderForm(name, price) {
    document.getElementById('hiddenProd').value = name;
    document.getElementById('hiddenPrice').value = price;
    document.getElementById('mTitle').innerText = "طلب: " + name;
    document.getElementById('orderModal').style.display = 'flex';
}

// 2. وظيفة إتمام الطلب من السلة (الزرار اللي جوه السلة)
// وظيفة إتمام الطلب من السلة
function checkout() {
    if (cart.length === 0) {
        alert("السلة فارغة!");
        return;
    }
    
    // تجميع المنتجات
    let itemsSummary = cart.map(item => `${item.name} (x${item.qty})`).join(' + ');
    let totalValue = document.getElementById('cartTotal').innerText;

    // ملى الخانات المخفية
    document.getElementById('hiddenProd').value = itemsSummary;
    document.getElementById('hiddenPrice').value = totalValue;
    document.getElementById('mTitle').innerText = "إتمام طلب السلة";

    const cartOverlay = document.getElementById('cartOverlay');
    if (cartOverlay) cartOverlay.classList.remove('active');
    document.body.classList.remove('stop-scrolling');

    document.getElementById('orderModal').style.display = 'flex'; // فتح الأبلكيشن
}
/* ==========================================================
   🆕 خطة بديلة لو الإرسال فشل: الطلب مايضيعش.
   لو Web3Forms رفض الطلب أو الاتصال فشل، بنعرض للعميل يبعت نفس
   الطلب على واتساب المحل بنفس البيانات اللي كتبها (من غير ما
   يكتبها تاني).
   ========================================================== */
const SHOP_WHATSAPP = '201003206544';

function sendOrderViaWhatsApp() {
    const val = id => (document.getElementById(id) ? document.getElementById(id).value : '');
    const text =
        'طلب جديد من موقع تحفة\n\n' +
        'الاسم: ' + val('cName') + '\n' +
        'الهاتف: ' + val('cPhone') + '\n' +
        'العنوان: ' + val('cAddr') + '\n\n' +
        'الطلب: ' + val('hiddenProd') + '\n' +
        'الإجمالي: ' + val('hiddenPrice');
    // location.href بدل window.open عشان المتصفحات مابتحجبهاش
    window.location.href = 'https://wa.me/' + SHOP_WHATSAPP + '?text=' + encodeURIComponent(text);
}

function offerWhatsAppFallback(reason) {
    if (confirm(reason + '\n\nتحب تبعت الطلب على واتساب بدل كده؟')) {
        sendOrderViaWhatsApp();
    }
}

async function sendFinalOrder() {
    const form = document.getElementById('orderForm');
    const btn = document.getElementById('submitBtn');

    if(form.checkValidity()) {
        btn.innerText = "جاري الإرسال...";
        btn.disabled = true;

        const formData = new FormData(form);

        try {
            const response = await fetch("https://api.web3forms.com/submit", {
                method: "POST",
                body: formData
            });

            const result = await response.json();

            if (result.success) {
                alert("تم استلام طلبك بنجاح! شكراً لك.");
                localStorage.removeItem(CART_STORAGE_KEY); // تصفير السلة
                window.location.reload(); 
            } else {
                console.error('Web3Forms رفض الطلب:', result);
                offerWhatsAppFallback("السيرفر رفض الطلب: " + (result.message || "سبب غير معروف"));
            }
        } catch (error) {
            console.error('خطأ اتصال:', error);
            offerWhatsAppFallback("فشل الاتصال بالسيرفر.");
        } finally {
            btn.innerText = "تأكيد وإرسال الطلب";
            btn.disabled = false;
        }
    } else {
        alert("برجاء ملء البيانات كاملة");
    }
}
// الوظيفة الموحدة لقفل الأبلكيشن
function closeOrderForm() {
    // بنجيب المربع الكبير
    const modal = document.getElementById('orderModal');
    
    if (modal) {
        modal.style.display = 'none'; // إخفاء المربع
        
        // مهم جداً: رجوع سكرول الصفحة الرئيسية اللي كنا قفلناه
        document.body.classList.remove('stop-scrolling');
        document.body.style.overflow = 'auto'; 
    }
}

// زيادة تأكيد: قفل المودال لو الزبون داس في أي حتة فاضية بره المربع
window.onclick = function(event) {
    const modal = document.getElementById('orderModal');
    if (event.target == modal) {
        closeOrderForm();
    }
}
// وظيفة فتح الصورة
function openLightbox(src) {
    const modal = document.getElementById('imageModal');
    const fullImg = document.getElementById('fullImage');
    if(!modal || !fullImg) return; // حماية لو الكود مش موجود في الصفحة

    fullImg.src = src;
    modal.style.display = 'flex';
    setTimeout(() => modal.classList.add('active'), 10);
    document.body.style.overflow = 'hidden'; // قفل سكرول الصفحة
}

function closeLightbox() {
    const modal = document.getElementById('imageModal');
    if(!modal) return;
    modal.classList.remove('active');
    setTimeout(() => {
        modal.style.display = 'none';
        document.body.style.overflow = 'auto'; // رجوع السكرول
    }, 400);
}

// تشغيل الميزة على كل الصور تلقائياً
document.addEventListener('click', function(e) {
    if (e.target.tagName === 'IMG' && (e.target.closest('.gallery-item') || e.target.closest('.product-img'))) {
        openLightbox(e.target.src);
    }
});
/* ==========================================================
   🆕 دالة التحقق من توفر المنتج
   - أي منتج من غير خاصية available بيتحسب متاح تلقائيًا
   - عشان تخلي منتج "خلصت كميته"، ضيف له: available: false
     مثال: { name: "...", price: 500, img: "...", available: false }
   ========================================================== */
/* ==========================================================
   🆕 دالة التحقق من توفر المنتج (نسخة محدّثة)
   - لو المنتج فيه خانة stock (رقم الكمية المتاحة)، بيتقفل تلقائي
     لما الرقم يوصل لصفر أو أقل، من غير ما تحتاج تكتب available:false
     يدوي كل مرة. مثال: { name: "...", price: 500, img: "...", stock: 3 }
   - لسه بتدعم الطريقة القديمة (available: false) لو حابب تستخدمها
     لمنتج معينه من غير عد كمية.
   - أي منتج من غير stock ومن غير available بيتحسب متاح تلقائيًا.
   ========================================================== */
/* ==========================================================
   🎨 ألوان المنتج (اختياري لأي منتج)
   عشان منتج يبقى له ألوان، ضيف له خانة colors جوه بياناته:

   { name: "فاز سيراميك", price: "700 ج.م", img: "tohfa/vase/a.jpeg", stock: 1,
     colors: [
        { name: "أسود", hex: "#111111", img: "tohfa/vase/a-black.jpeg" },
        { name: "أبيض", hex: "#ffffff", img: "tohfa/vase/a-white.jpeg", stock: 2 },
        { name: "ذهبي", hex: "#d4af37", img: "tohfa/vase/a-gold.jpeg",  stock: 0 }
     ] }

   - name : اسم اللون (بيظهر للعميل وبيتكتب في الطلب).      (مطلوب)
   - hex  : لون الدايرة (#111 أو red). لو مش مكتوب بيظهر زرار بالاسم. (اختياري)
   - img  : صورة المنتج بالون ده، بتظهر لما العميل يختاره.   (اختياري)
   - stock: الكمية المتاحة من اللون ده. لو مش مكتوب بنستخدم stock المنتج
            (يعني كل لون عنده نفس الكمية). stock: 0 = اللون ده خلص.
   المنتج كله بيتعلّم Sold Out لما كل ألوانه تخلص.
   ========================================================== */
function hasColors(item) {
    return Array.isArray(item.colors) && item.colors.length > 0;
}

function colorStock(item, color) {
    if (typeof color.stock === 'number') return color.stock;
    if (typeof item.stock === 'number') return item.stock;
    return Infinity;
}

function colorAvailable(item, color) {
    return color.available !== false && colorStock(item, color) > 0;
}

function isAvailable(item) {
    if (hasColors(item)) return item.colors.some(c => colorAvailable(item, c));
    if (typeof item.stock === 'number') return item.stock > 0;
    return item.available !== false;
}

// القوايم بالمفتاح بتاعها (بتتنده وقت الضغط، فمفيش مشكلة إنها متعرّفة تحت)
function getColorList(key) {
    const lists = { all: allProducts, flowers: flowerProducts, vases: vasesProducts, wall: wallProducts };
    return lists[key] || [];
}

// صورة الكارت الأولى: لو لون واحد بس متاح وله صورة، بنعرضها
function cardImg(item) {
    if (!hasColors(item)) return item.img;
    const avail = item.colors.filter(c => colorAvailable(item, c));
    return (avail.length === 1 && avail[0].img) ? avail[0].img : item.img;
}

// شريط اختيار الألوان اللي بيتحط تحت السعر
function colorPickerHtml(item, key, idx) {
    if (!hasColors(item)) return '';
    const avail = item.colors.filter(c => colorAvailable(item, c));
    const pre = avail.length === 1 ? item.colors.indexOf(avail[0]) : -1; // لون واحد متاح = بيتختار لوحده
    const swatches = item.colors.map((c, i) => {
        const ok = colorAvailable(item, c);
        const cls = 'color-swatch' + (c.hex ? '' : ' text') + (ok ? '' : ' sold') + (i === pre ? ' selected' : '');
        const style = c.hex ? ` style="--swatch:${c.hex}"` : '';
        return `<button type="button" class="${cls}"${style} title="${c.name}" data-color="${i}" ${ok ? '' : 'disabled'} onclick="pickColor(this)">${c.hex ? '' : c.name}</button>`;
    }).join('');
    return `<div class="color-picker" data-list="${key}" data-idx="${idx}" data-selected="${pre}">
                        <span class="color-label">اللون: <b class="color-name">${pre >= 0 ? item.colors[pre].name : 'اختار اللون'}</b></span>
                        <div class="color-swatches">${swatches}</div>
                    </div>`;
}

// لما العميل يدوس على لون: نعلّمه ونبدّل صورة الكارت
function pickColor(btn) {
    const picker = btn.closest('.color-picker');
    const card = btn.closest('.product-card');
    if (!picker || !card) return;
    const item = getColorList(picker.dataset.list)[picker.dataset.idx];
    if (!item) return;
    const color = item.colors[btn.dataset.color];
    picker.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    picker.dataset.selected = btn.dataset.color;
    picker.querySelector('.color-name').textContent = color.name;
    picker.classList.remove('need-pick');

    const img = card.querySelector('.product-img');
    if (img && color.img && img.getAttribute('src') !== color.img) {
        img.classList.add('color-swap');
        const done = () => img.classList.remove('color-swap');
        img.onload = done;
        img.onerror = done;
        img.src = color.img;
    }
}

// اللون اللي اتختار للكارت اللي فيه الزرار ده (أو تنبيه لو لسه ماتختارش)
function getSelectedColor(btn) {
    const card = btn.closest('.product-card');
    const picker = card && card.querySelector('.color-picker');
    if (!picker) return null;
    const item = getColorList(picker.dataset.list)[picker.dataset.idx];
    const i = parseInt(picker.dataset.selected, 10);
    if (!item || isNaN(i) || i < 0) {
        picker.classList.add('need-pick');
        setTimeout(() => picker.classList.remove('need-pick'), 1200);
        alert('اختار اللون الأول');
        return null;
    }
    return { item, color: item.colors[i] };
}

// اسم المنتج بعد ما اللون يتضاف له (ده اللي بيظهر في السلة وفي إيميل الطلب)
function colorizedName(item, color) {
    return String(item.name).trim() + ' - لون ' + color.name;
}

function orderColor(btn) {
    const sel = getSelectedColor(btn);
    if (!sel) return;
    const priceText = (typeof sel.item.price === 'number') ? sel.item.price + ' ج.م' : sel.item.price;
    openOrderForm(colorizedName(sel.item, sel.color), priceText);
}

function cartColor(btn) {
    const sel = getSelectedColor(btn);
    if (!sel) return;
    const stock = colorStock(sel.item, sel.color);
    addToCart(colorizedName(sel.item, sel.color), sel.item.price, sel.color.img || sel.item.img,
              isFinite(stock) ? stock : undefined, btn);
}

// خصائص زراري "طلب" و"🛒": المنتج العادي زي ما كان، والمنتج اللي له ألوان بيستخدم دوال الألوان
function orderBtnAttr(item, available, priceText) {
    if (!available) return 'disabled';
    if (hasColors(item)) return 'onclick="orderColor(this)"';
    return `onclick="openOrderForm('${item.name}', '${priceText}')"`;
}

function cartBtnAttr(item, available) {
    if (!available) return 'disabled';
    if (hasColors(item)) return 'onclick="cartColor(this)"';
    const priceArg = (typeof item.price === 'number') ? item.price : `'${item.price}'`;
    return `onclick="addToCart('${item.name}', ${priceArg}, '${item.img}', ${typeof item.stock === 'number' ? item.stock : 'undefined'})"`;
}


// 1. مخزن المنتجات (ضيف هنا كل المنتجات اللي معاك في ثواني)
const allProducts = [
    { name: "شمعدان ايكيا مستورد", price: "400 ج.م", img: "tohfa/sham3dan.jpeg", stock: 1,
  colors: [
    { name: "أسود", hex: "#111111", img: "tohfa/sham3dan-b.jpeg", stock: 2 },
    { name: "فضي", hex: "#b8adad", img: "tohfa/sham3dan.jpeg", stock: 2 },
    { name: "ذهبي", hex: "#d4af37", img: "tohfa/sham3dan-g.jpeg",  stock: 2}
  ] },

    { name: "طقم شمعدان استرس معدن ", price: 750, img: "tohfa/sham3dan4.jpeg", stock: 2 },
    { name: "   طقم شمعدان اسود مموج", price: 1050, img: "tohfa/sham3dan5.jpeg", stock: 3 },
    { name: " طقم شمعدان معدن كريستال ", price: 550, img: "tohfa/sham3dan6.jpeg", stock: 2 },
    { name: "  طقم شمعدان معدن كريستال عريض", price: 550, img: "tohfa/sham3dan7.jpeg", stock: 2 },
    { name: " شمعدان معدن فردي ", price: 250, img: "tohfa/sham3dan8.jpeg", stock: 2 },
    { name: " شمعدان معدن زوجي ", price: 350, img: "tohfa/sham3dan10.jpeg", stock : 2 },
    { name: " طقم شمعدان نحاس شمبين ", price: 1350, img: "tohfa/sham3dan9.jpeg", stock: 1 },

    { name: "طقم شمعدان ميرور حلقات ", price: 1100, img: "tohfa/sham3dan1.jpeg", stock: 2 },
    { name: "طقم شمعدان ميرور ورد ", price: 1250, img: "tohfa/sham3dan2.jpeg", stock: 2 },
    { name: "راقصه باليه كريستال ", price: 1900, img: "tohfa/kr0.jpeg", stock: 1 },

    { name: "كره ارضيه ", price: 2200, img: "tohfa/kora.jpeg", stock: 1 },
    { name: "كره ارضيه استانلس", price: 1650, img: "tohfa/kora1.jpeg", stock: 1 },
    { name: "مبخره هيدستينس افريقيه", price: 630, img: "tohfa/decorm.jpeg", stock: 1 },
    { name: "مبخره شلال", price: 700, img: "tohfa/mab5aras.jpeg", stock: 1 },
    { name: "مبخره شلال بوزي", price: 550, img: "tohfa/mab5aras0.jpeg", stock: 1 },
    { name: " طقم طرابيزه 3 قطع اسود", price: 1550, img: "tohfa/tb.jpeg", stock: 1 },
    { name: " طقم طرابيزه 3 قطع ازرق", price: 1550, img: "tohfa/tbl.jpeg", stock: 1 },
    { name: " طقم طرابيزه قطعتين بابيبلو", price: 1650, img: "tohfa/tw.jpeg", stock: 1 },
    { name: "طرابيزه اسود", price: 650, img: "tohfa/tb1.jpeg", stock: 1 },
    { name: " طقم فاميلي 4 قطع", price:400 , img: "tohfa/3ela0.jpeg", stock: 3 },
    { name: "انتيك حصان مضلع", price:800 , img: "tohfa/m0.jpeg", stock: 3 },
    { name: "انتيك طقم غزال", price:900 , img: "tohfa/m2.jpeg", stock: 2 },
    { name: "انتيك ارنب جالس", price:700 , img: "tohfa/m3.jpeg", stock: 2},
    { name: "انتيك ارنب سماعه", price:600 , img: "tohfa/m4.jpeg", stock: 3 },
    { name: "انتيك ارنب فاشون", price:1100 , img: "tohfa/m5.jpeg", stock: 3 },
    { name: "انتيك ميكي ", price:1400 , img: "tohfa/m7.jpeg", stock: 3 },
    { name: "انتيك دب فايبر جلاس", price:1900 , img: "tohfa/m8.jpeg", stock: 3 },
    { name: "انتيك ماسك زوجي", price:500 , img: "tohfa/m9.jpeg", stock: 3 },

    { name: "ديكور اب", price: 450, img: "tohfa/decor0.jpeg", stock: 1 },
    { name: "بنت عوسه ابيض", price: 800, img: "tohfa/decor3.jpeg", stock: 1 },
    { name: "بنت عوسه مع طبق", price: 900, img: "tohfa/decor4.jpeg", stock: 1},
    { name: "كاواس  مع طبق ", price: 750, img: "tohfa/decor8.jpeg", stock: 1, colors: [
    { name: "أسود", hex: "#111111", img: "tohfa/decor9.jpeg", stock: 2 },
    { name: "فضي", hex: "#b8adad", img: "tohfa/decor8.jpeg", stock: 2 },
  ] },




    { name: "انتيك امراه يوجا", price: 850, img: "tohfa/yoga.jpeg", stock: 1 ,colors: [
    { name: "أسود", hex: "#111111", img:  "tohfa/yoga0.jpeg", stock: 2 },
    { name: "كحلي", hex: "#0a133f", img: "tohfa/yoga.jpeg", stock: 2 },
  ] },

    { name: "انتيك امراه دهبي", price: 705, img: "tohfa/decor5.jpeg", stock: 1 },
    { name: "طقم تفاحه مستورد ", price: 1300, img: "tohfa/decor6.jpeg", stock: 1 },

    { name: "بلوره تاور", price: 400, img: "tohfa/decorb2.jpeg", stock: 1 },
    { name: "انتيكه اقراص ملونه", price: 500, img: "tohfa/decoran.jpeg", stock: 1 },

    { name: " اباجوره كوب مضيئه", price:850 , img: "tohfa/ab0.jpeg", stock: 3 ,
  colors: [
    { name: "أسود", hex: "#000000", img:"tohfa/ab0.jpeg", stock: 2 },
    { name: "أبيض", hex: "#ffffff", img: "tohfa/ab1.jpeg", stock: 2 },
    { name: "ذهبي", hex: "#d1531d", img: "tohfa/ab2.jpeg",  stock: 2}
  ] },

    { name: " اباجوره شاين مضيئه", price:600 , img: "tohfa/ab3.jpeg", stock: 3 },

    { name: " اباجوره يقطينه مضيئه", price:845 , img: "tohfa/decora.jpeg", stock: 1 },

    { name: "بوكس مناديل فخار ابيض", price:900 , img: "tohfa/mn.jpeg", stock: 1 },
    { name: "بوكس مناديل ماجنتيك اسود", price:800 , img: "tohfa/mn0.jpeg", stock: 1 },
    { name: "بوكس مناديل ماجنتيك ابيض", price:800 , img: "tohfa/mn1.jpeg", stock: 1 },

    { name: "بوكس مناديل بابلز ابيض", price:500 , img: "tohfa/decor3w.jpeg", stock: 1 },
    { name: "بوكس مناديل بابلز اسود", price:400 , img: "tohfa/decor3b.jpeg", stock: 1 },
    { name: "بوكس مناديل حبل مستورد", price:550 , img: "tohfa/decore3w0.jpeg", stock: 1 },
    { name: "بوكس مناديل صدفه ", price:600 , img: "tohfa/decore3g.jpeg", stock: 1 },
    { name: "بوكس مناديل شنطه يد", price:650 , img: "tohfa/decore3g0.jpeg", stock: 1 },

    { name: "رصيف", price:600 , img: "tohfa/decorr.jpeg", stock: 1 },
        { name: "كره استانلس  ", price:700 , img: "tohfa/decor1.jpeg", stock: 1 },
    { name: "مركب بحري ديكور صغير  ", price:600 , img: "tohfa/decormr.jpeg", stock: 1 },
    { name: "مركب بحري ديكور كبير  ", price:720 , img: "tohfa/decormr1.jpeg", stock: 1 },
    
    { name: "مرايا بابلز  ", price:250 , img: "tohfa/dm.jpeg", stock: 1 },
    { name: "مرايا كريستال  ", price:490 , img: "tohfa/dm0.jpeg", stock: 1 },

    { name: "مبخره ليد   ", price:490 , img: "tohfa/df.jpeg", stock: 1 },
    { name: "فواحه اطفال ", price:320 , img: "tohfa/df0.jpeg", stock: 1 },
    { name: "فواحه اطفال قطه  ", price:230 , img: "tohfa/df1.jpeg", stock: 1 },
    { name: "فاز فواحه معطر  ", price:485 , img: "tohfa/fowaha.jpeg", stock: 1 },

    { name: "شياله ميرور  ", price:1500 , img: "tohfa/shayala0.jpeg", stock: 2 },
        { name: "طثم شياله قطعتين ميرور  ", price:1550 , img: "tohfa/shayala11.jpeg", stock: 2 },

    { name: "صينيه تقديم  ", price:350 , img: "tohfa/shayala.jpeg", stock: 1 },
    { name: "منظم ابيض  ", price:1100 , img: "tohfa/shayala1.jpeg", stock: 1 },
    { name: "صينيه معدن ورقه صغير  ", price:300 , img: "tohfa/shayala2.jpeg", stock: 1 },
    { name: "صينيه معدن ورقه كبير  ", price:400 , img: "tohfa/shayala3.jpeg", stock: 1 },
    { name: "طقم ستاند قطعتين ميرور  ", price:2600 , img: "tohfa/shayala4.jpeg", stock: 1 },
    { name: "بوله ميرور ", price:685 , img: "tohfa/shayala5.jpeg", stock: 1 },
    { name: "طبق ميرور", price:850 , img: "tohfa/shayala6.jpeg", stock: 1 },
    { name: "طبق الترا", price:1450 , img: "tohfa/shayala7.jpeg", stock: 1 },
    { name: "طبق الترا عريض", price:1450 , img: "tohfa/shayala8.jpeg", stock: 1 },

    { name: "ساعه دبل فيس جولد   ", price:550 , img: "tohfa/sa3a4.jpeg", stock: 1 },
    { name: "ساعه دبل فيس    ", price:550 , img: "tohfa/sa3a5.jpeg", stock: 1 },
    { name: "ساعه ريزن مستورد  ", price:2200 , img: "tohfa/sa3a3.jpeg", stock: 1 },
    { name: "ساعه بحار اطفال  ", price:735 , img: "tohfa/sa3a.jpeg", stock: 1 },
    { name: "ساعه منبه باستل تركي  ", price:600 , img: "tohfa/sa3a1.jpeg", stock: 1 },
    { name: "ساعه منبه صغير  ", price:300 , img: "tohfa/sa3a2.jpeg", stock: 1 },

    // عشان تضيف منتج جديد.. خد السطر اللي فوق "نسخ" وغير البيانات بس
];

// 2. وظيفة "رص" المنتجات تلقائياً في الصفحة
function renderProducts() {
    const container = document.getElementById('products-list');
    if (!container) return; // حماية لو الصفحة مفيهاش المكان ده

    container.innerHTML = ''; // تنظيف المكان الأول

    allProducts.forEach((product, idx) => {
        const available = isAvailable(product);
        container.innerHTML += `
            <div class="product-card glass-card ${available ? '' : 'out-of-stock'}">
                <img src="${cardImg(product)}" class="product-img" loading="lazy">
                ${available ? '' : '<span class="out-of-stock-badge">Sold Out</span>'}
                <span class="product-name">${product.name}</span>
                <span class="product-price">${product.price} ج.م</span>
                    ${colorPickerHtml(product, 'all', idx)}
                <div class="btn-group">
                    <button class="order-btn" ${orderBtnAttr(product, available, product.price + ' ج.م')}>طلب</button>
                    <button class="add-to-cart-btn" ${cartBtnAttr(product, available)}>🛒</button>
                </div>
            </div>
        `;
    });
}

// تشغيل الوظيفة أول ما الصفحة تفتح
document.addEventListener('DOMContentLoaded', renderProducts);






// 1. مخزن بيانات الورد (كل منتج في سطر واحد زي ما طلبت)
const flowerProducts = [
    { name: "بوت فايبر كبير مع زرع عصفوره الجنه ", price: "4750 ج.م", img: "tohfa/z/b7.jpeg", stock: 1 },


    { name: "بوت فايبر كوبايه مع زرع اريكا", price: "2200 ج.م", img: "tohfa/z/b.jpeg", stock: 1 },
    { name: "بوت فايبر مع زرع شاميدورا", price: "2000 ج.م", img: "tohfa/z/b0.jpeg", stock: 1 },
    { name: "حوض + مجاميع كبير ", price: "1550 ج.م", img: "tohfa/z/b1.jpeg", stock: 1 },
    { name: "حوض + مجاميع صغير ", price: "1100 ج.م", img: "tohfa/z/b2.jpeg", stock: 1 },
    { name: "بوت فراوله مع زرع كولكاسيا", price: "480 ج.م", img: "tohfa/z/b3.jpeg", stock: 1 },
    { name: "بوت كريستاله مع كريز ", price: "1120 ج.م", img: "tohfa/z/b4.jpeg", stock: 1 },
    
    { name: "مجموعه 2 ريش مستورد  ", price: "250 ج.م", img: "tohfa/z/z23.jpeg", stock: 1 },
    { name: "مجموعه 2 ريش بني مستورد  ", price: "250 ج.م", img: "tohfa/z/z24.jpeg", stock: 1 },
    { name: "مجموعه ورد كلا مستورد  ", price: "300 ج.م", img: "tohfa/z/z25.jpeg", stock: 1 },
    { name: "مجموعه بنش ازرق مستورد  ", price: "250 ج.م", img: "tohfa/z/z27.jpeg", stock: 1 },

    { name: "لوزه 9 ورده مستورد  ", price: "210 ج.م", img: "tohfa/z/z15.jpeg", stock: 1 },
    { name: "مجموعه ورد احمر قطيفه مستورد  ", price: "210 ج.م", img: "tohfa/z/z16.jpeg", stock: 1 },
    { name: "براعم 2 لون مستورد  ", price: "150 ج.م", img: "tohfa/z/z17.jpeg", stock: 1 },
    { name: "براعم 5 ورده بينك مستورد  ", price: "110 ج.م", img: "tohfa/z/z18.jpeg", stock: 1 },
    { name: "براعم 5 ورده لبني مستورد  ", price: "110 ج.م", img: "tohfa/z/z19.jpeg", stock: 1 },

    { name: "فرع عباد شمس مستورد  ", price: "295 ج.م", img: "tohfa/z/z1.jpeg", stock: 1 },
    { name: "فرع كريز مستورد  ", price: "320 ج.م", img: "tohfa/z/z2.jpeg", stock: 1 },
    { name: "فروع نباتات مختلفه اخضر ", price: "235 ج.م", img: "tohfa/z/z5.jpeg", stock: 1 },
    { name: "فرع كالبتوس مستورد  ", price: "170 ج.م", img: "tohfa/z/z7.jpeg", stock: 1 },
    { name: "جهنميه اسود مستورد  ", price: "175 ج.م", img: "tohfa/z/z8.jpeg", stock: 1 },
    { name: "فرع 70 سم اصفر مستورد ", price: "145 ج.م", img: "tohfa/z/z9.jpeg", stock: 1 },
    { name: "فرع 70 سم احمر مستورد ", price: "145 ج.م", img: "tohfa/z/z10.jpeg", stock: 1 },
    { name: "فرع 70 سم دهبي مستورد ", price: "145 ج.م", img: "tohfa/z/z11.jpeg", stock: 1 },
    { name: "فروع نباتات مختلفه اخضر ", price: "235 ج.م", img: "tohfa/z/z12.jpeg", stock: 1 },
    { name: "بامبو 19 ورقه سباعي مستورد ", price: "195 ج.م", img: "tohfa/z/z13.jpeg", stock: 1 },

        { name: " مقزمه وجه مستورد  ", price: "550 ج.م", img: "tohfa/z/m.jpeg", stock: 1 },
        { name: " مقزمه ابيض دائري مستورد  ", price: "600 ج.م", img: "tohfa/z/m0.jpeg", stock: 1 },
        { name: " مقزمه باكيرا مستورد  ", price: "550 ج.م", img: "tohfa/z/m1.jpeg", stock: 1 },
        { name: " مقزمه بونصاي صنوبر مستورد  ", price: "550 ج.م", img: "tohfa/z/m2.jpeg", stock: 1 },
        { name: " مقزمه ورد احمر مستورد  ", price: "400 ج.م", img: "tohfa/z/m3.jpeg", stock: 1 },
        { name: " مقزمه لافندر مستورد  ", price: "550 ج.م", img: "tohfa/z/m4.jpeg", stock: 1 ,
            colors: [
    { name: "رمادي", hex: "#514a4a", img: "tohfa/z/m4-r.jpeg", stock: 1 },
    { name: "أبيض", hex: "#ffffff", img: "tohfa/z/m4.jpeg", stock: 1 },
  ] },

    { name: " مقزمه معدن مضيئه ابيض ", price: "520 ج.م", img: "tohfa/z/f.jpeg", stock: 1 },
    { name: "  مقزمه معدن مضيئه اسود", price: "520 ج.م", img: "tohfa/z/f0.jpeg", stock: 1 },
    { name: "  مقزمه مضلع ابيض", price: "195 ج.م", img: "tohfa/z/f1.jpeg", stock: 1 },
    { name: " مقزمه فخار حجري كبير ", price: "250 ج.م", img: "tohfa/z/f2.jpeg", stock: 1 },
    { name: "  مقزمه فخار حجري صغير", price: "150 ج.م", img: "tohfa/z/f3.jpeg", stock: 1 },
    { name: "  مقزمه فخار حجري صغير", price: "150 ج.م", img: "tohfa/z/f4.jpeg", stock: 1 },

    { name: "صباره فستان استانلس", price: "300 ج.م", img: "tohfa/z/flowersf.jpeg", stock: 1 },
    { name: "صباره وش استانلس", price: "300 ج.م", img: "tohfa/z/flowersw.jpeg", stock: 1 },
    { name: "حامل نباتات استانلس", price: "200 ج.م", img: "tohfa/z/flowersh.jpeg", stock: 1 },
    { name: "صباره رخام اسود", price: "200 ج.م", img: "tohfa/z/flowerss.jpeg", stock: 1 },
    { name: "صباره رخام ابيض", price: "200 ج.م", img: "tohfa/z/flowerss0.jpeg", stock: 1 },

    { name: "وعاء نباتات سيراميك صغير اسود", price: "400 ج.م", img: "tohfa/z/flowersw0.jpeg", stock: 1 },
    { name: "وعاء نباتات سيراميك صغير دهبي", price: "400 ج.م", img: "tohfa/z/flowersw1.jpeg", stock: 1 },
    { name: "وعاء نباتات سيراميك صغير ابيض", price: "400 ج.م", img: "tohfa/z/flowersw2.jpeg", stock: 1 },
    { name: "وعاء نباتات سيراميك كبير ابيض", price: "740 ج.م", img: "tohfa/z/flowerswl.jpeg", stock: 1 },
    { name: "وعاء نباتات سيراميك كبير دهبي", price: "740 ج.م", img: "tohfa/z/flowerswl0.jpeg", stock: 1 },
    { name: "بوت زرع ديكور صغير ابيض", price: "250 ج.م", img: "tohfa/z/flowersb.jpeg", stock: 1 },
    { name: "بوت زرع ديكور صغير اسود", price: "250 ج.م", img: "tohfa/z/flowersb0.jpeg", stock: 1 },
    { name: "بوت زرع ديكور صغير دهبي", price: "250 ج.م", img: "tohfa/z/flowersb1.jpeg", stock: 1 },
    { name: "نبتة صبار مدهب صغير اسود", price: "250 ج.م", img: "tohfa/z/flowersn.jpeg", stock: 1 },

];

// 2. وظيفة عرض الورد تلقائياً
function renderFlowers() {
    const container = document.getElementById('flowers-list');
    
    // لو إحنا في صفحة الورد (لقى الـ id المخصص للورد)
    if (container) {
        container.innerHTML = ''; 
        
        flowerProducts.forEach((item, idx) => {
            const available = isAvailable(item);
            container.innerHTML += `
                <div class="product-card glass-card ${available ? '' : 'out-of-stock'}">
                    <img src="${cardImg(item)}" class="product-img">
                    ${available ? '' : '<span class="out-of-stock-badge">Sold Out</span>'}
                    <span class="product-name">${item.name}</span>
                    <span class="product-price">${item.price}</span>
                    ${colorPickerHtml(item, 'flowers', idx)}
                    <div class="btn-group">
                        <button class="order-btn" ${orderBtnAttr(item, available, item.price)}>طلب</button>
                        <button class="add-to-cart-btn" ${cartBtnAttr(item, available)}>🛒</button>
                    </div>
                </div>
            `;
        });
    }
}

// 3. التأكد من تشغيل الوظيفة
document.addEventListener('DOMContentLoaded', renderFlowers);






const vasesProducts = [

    { name: "فاز زجاج وسط", price: "350 ج.م", img: "tohfa/vase/vg.jpeg", stock: 1 },
    { name: "فاز زجاج كبير", price: "400 ج.م", img: "tohfa/vase/vg0.jpeg", stock: 0},
    { name: "فاز زجاج كبير مستورد", price: "1200 ج.م", img: "tohfa/vase/vg1.jpeg", stock: 1 },
    { name: "فاز زجاج مربعات كبير مستورد", price: "1200 ج.م", img: "tohfa/vase/vg2.jpeg", stock: 1 },
    { name: " فاز زجاج اخضر كبير مستورد", price: "1200 ج.م", img: "tohfa/vase/vg3.jpeg", stock: 1 },
    { name: " فاز زجاج اخضر صغير مستورد", price: "800 ج.م", img: "tohfa/vase/vg4.jpeg", stock: 1 },

    { name: "فاز خوص كبير", price: "1100 ج.م", img: "tohfa/vase/vk.jpeg", stock: 1 },
    { name: "فاز خوص صغير", price: "800 ج.م", img: "tohfa/vase/vk0.jpeg", stock: 1 },
    { name: "طقم فاز فخار صغير", price: "600 ج.م", img: "tohfa/vase/b.jpeg", stock: 1 ,
         colors: [
    { name: "بيج", hex: "#d9d8a8", img:"tohfa/vase/b.jpeg", stock: 1 },
    { name: "بني", hex: "#342a06", img: "tohfa/vase/b-b.jpeg",  stock: 1}
  ] },
    { name: "طقم فاز فخار جركن", price: "1100 ج.م", img: "tohfa/vase/b1.jpeg", stock: 1 },
    { name: "طقم فاز فخار كندا", price: "1050 ج.م", img: "tohfa/vase/b3.jpeg", stock: 1 },
    { name: "فاز فخار حلقات", price: "500 ج.م", img: "tohfa/vase/b2.jpeg", stock: 1 },
    { name: " فاز فخار معوج", price: "500 ج.م", img: "tohfa/vase/b4.jpeg", stock: 1 ,
         colors: [
    { name: "أبيض", hex: "#ffffff", img: "tohfa/vase/b4.jpeg", stock: 1 },
    { name: "جملي", hex: "#ba2e1b", img: "tohfa/vase/b4-g.jpeg",  stock: 1}
  ] },
    
    { name: " فاز فخار حلزوني صغير", price: "200 ج.م", img: "tohfa/vase/b5-s.jpeg", stock: 1 },
    { name: " فاز فخار حلزوني كبير", price: "300 ج.م", img: "tohfa/vase/b5-l.jpeg", stock: 1 },
    { name: "    فاز فخار معوج", price: "250 ج.م", img: "tohfa/vase/b6-s.jpeg", stock: 1 },
    { name: "    فاز فخار معوج", price: "400 ج.م", img: "tohfa/vase/b6-l.jpeg", stock: 1 },

    { name: "   طقم فاز فخار كبير", price: "1050 ج.م", img: "tohfa/vase/vasef.jpeg", stock: 1 ,
     colors: [
    { name: "اورنج", hex: "#df6610", img:"tohfa/vase/vasef.jpeg", stock: 1 },
    { name: "ابيض", hex: "#ffffff", img: "tohfa/vase/vasef0.jpeg",  stock: 1}
  ] },

    { name: "  فاز فخار  ", price: "500 ج.م", img: "tohfa/vase/vasef5.jpeg", stock: 1 ,
         colors: [
    { name: "رمادي", hex: "#8c7979", img:"tohfa/vase/vasef5.jpeg", stock: 1 },
    { name: "اخضر", hex: "#05583e", img: "tohfa/vase/vasef6.jpeg",  stock: 1}
  ] },

    { name: "مزهريه ذهبيه كبير", price: "750 ج.م", img: "tohfa/vase/vasesm.jpeg", stock: 1 },
    { name: "مزهريه ذهبيه صغير", price: "580 ج.م", img: "tohfa/vase/vasesms.jpeg", stock: 1 },
    { name: "مزهريه خزفيه ذهبيه كبير", price: "820 ج.م", img: "tohfa/vase/vasesmk.jpeg", stock: 1 },
    { name: "مزهريه خزفيه ذهبيه وسط", price: "650 ج.م", img: "tohfa/vase/vasesmkm.jpeg", stock: 1 },
    { name: "مزهريه خزفيه ذهبيه صغير", price: "550 ج.م", img: "tohfa/vase/vasesmks.jpeg", stock: 1 },
    { name: "فاز ذهبيه شاين", price: "550 ج.م", img: "tohfa/vase/vasems0.jpeg", stock: 1 },

    { name: "فاز زور اسود ", price: "700 ج.م", img: "tohfa/vase/vasesz.jpeg", stock: 1 },
    { name: "فاز زور اسود كبير", price: "800 ج.م", img: "tohfa/vase/vasesz0.jpeg", stock: 1 },
    { name: "مزهريه زجاجيه اسود صغير", price: "780 ج.م", img: "tohfa/vase/vasesmz1.jpeg", stock: 1 },
    { name: "مزهريه زجاجيه اسود ", price: "850 ج.م", img: "tohfa/vase/vasesmz2.jpeg", stock: 1 },
    { name: "فاز اسود ميرور ", price: "1650 ج.م", img: "tohfa/vase/vasesb.jpeg", stock: 1 },
    { name: "فاز اسود مدهب ", price: "450 ج.م", img: "tohfa/vase/vasesb0.jpeg", stock: 1 },
    { name: "فاز كريستال شاطئ  ", price: "1200 ج.م", img: "tohfa/vase/vasess.jpeg", stock: 1 },
    { name: "فاز خشبي كرمزي  ", price: "1200 ج.م", img: "tohfa/vase/vasess0.jpeg", stock: 1 },
    { name: "فاز كريستال صغير  ", price: "500 ج.م", img: "tohfa/vase/vase.jpeg", stock: 1 },
    { name: "فاز نحاس مدهب ابيض   ", price: "1900 ج.م", img: "tohfa/vase/vasesn.jpeg", stock: 1 },
    { name: "فاز نحاس مدهب ابيض صغير  ", price: "1700 ج.م", img: "tohfa/vase/vasesn0.jpeg", stock: 1 },
    { name: "فاز نحاس شامبيه   ", price: "1400 ج.م", img: "tohfa/vase/vasesn1.jpeg", stock: 1 },

];

// 2. وظيفة عرض الورد تلقائياً
function rendervases() {
    const container = document.getElementById('vases-list');
    
    // لو إحنا في صفحة الورد (لقى الـ id المخصص للورد)
    if (container) {
        container.innerHTML = ''; 
        
        vasesProducts.forEach((item, idx) => {
            const available = isAvailable(item);
            container.innerHTML += `
                <div class="product-card glass-card ${available ? '' : 'out-of-stock'}">
                    <img src="${cardImg(item)}" class="product-img">
                    ${available ? '' : '<span class="out-of-stock-badge">Sold Out</span>'}
                    <span class="product-name">${item.name}</span>
                    <span class="product-price">${item.price}</span>
                    ${colorPickerHtml(item, 'vases', idx)}
                    <div class="btn-group">
                        <button class="order-btn" ${orderBtnAttr(item, available, item.price)}>طلب</button>
                        <button class="add-to-cart-btn" ${cartBtnAttr(item, available)}>🛒</button>
                    </div>
                </div>
            `;
        });
    }
}

// 3. التأكد من تشغيل الوظيفة
document.addEventListener('DOMContentLoaded', rendervases);






const wallProducts = [
    { name: "تابلوه جلد شجر 120*80", price: "1200 ج.م", img: "tohfa/wall/w0.jpeg", stock: 1 },
    { name: "تابلوه جلد عرايس 120*80", price: "1200 ج.م", img: "tohfa/wall/w1.jpeg", stock: 1 },
    { name: "تابلوه كلاسيك زيت خشب بني غامق 120*60", price: "1590 ج.م", img: "tohfa/wall/w2.jpeg", stock: 1 },
    { name: "تابلوه كلاسيك زيت خشب بني 120*60", price: "1590 ج.م", img: "tohfa/wall/w3.jpeg", stock: 1 },
    { name: "تابلوه كلاسيك زيت خشب دهبي 120*60", price: "1690 ج.م", img: "tohfa/wall/w4.jpeg", stock: 1 },
    { name: "تابلوه هاند ميد اسلامي بارز 90*70", price: "3200 ج.م", img: "tohfa/wall/w19.jpeg", stock: 1 },

    { name: "تابلوه هاند ميد مدهب بارز 150*80", price: "2500 ج.م", img: "tohfa/wall/w5.jpeg", stock: 1 },
    { name: "تابلوه هاند ميد مدهب اخضر بارز 150*80", price: "2500 ج.م", img: "tohfa/wall/w6.jpeg", stock: 1},
    { name: "تابلوه هاند ميد ورد بارز 150*80", price: "2500 ج.م", img: "tohfa/wall/w7.jpeg", stock: 1 },
    { name: "تابلوه هاند ميد ورد بارز اخضر  120*80 ", price: "2950 ج.م", img: "tohfa/wall/w8.jpeg", stock: 1 },
    { name: "تابلوه جلد بنت افريقيه 120*80", price: "1200 ج.م", img: "tohfa/wall/w9.jpeg", stock: 1 },
    { name: "تابلوه جلد بحار 120*80", price: "1200 ج.م", img: "tohfa/wall/w10.jpeg", stock: 1 },

    { name: "تابلوه مدخل مضئ جملي  40*70", price: "1350 ج.م", img: "tohfa/wall/w14.jpeg", stock: 1 },
    { name: "تابلوه مدخل مضئ رمادي 40*70", price: "1350 ج.م", img: "tohfa/wall/w15.jpeg", stock: 1 },
    { name: "تابلوه مدخل مضئ home  ", price: "1550 ج.م", img: "tohfa/wall/w16.jpeg", stock: 1 },
    { name: "تابلوه مدخل دائري مضئ ", price: "1350 ج.م", img: "tohfa/wall/w17.jpeg", stock: 1 },
    { name: "تابلوه لوحه مفاتيح  ", price: "780 ج.م", img: "tohfa/wall/w18.jpeg", stock: 1 },

       { name: "برواز استرس افريقيه", price: "450 ج.م", img: "tohfa/wall/t.jpeg", stock: 0 },
       { name: "برواز استرس غزاله", price: "450 ج.م", img: "tohfa/wall/t0.jpeg", stock: 1 },
       { name: "برواز ثلاثي 40*60 مودرن ابيض", price: "900 ج.م", img: "tohfa/wall/t1.jpeg", stock: 1 },
       { name: "برواز ثلاثي 40*60 مودرن اسود", price: "900ج.م", img: "tohfa/wall/t2.jpeg", stock: 1 },
       { name: "برواز ثلاثي 40*60 مودرن مخطط", price: "900ج.م", img: "tohfa/wall/t3.jpeg", stock: 1 },
       { name: "برواز ثلاثي 40*60 قران سور", price: "900ج.م", img: "tohfa/wall/t4.jpeg", stock: 1 },
       { name: "برواز ثلاثي 40*60 قران ", price: "900ج.م", img: "tohfa/wall/t5.jpeg", stock: 0   },
       { name: "برواز ثلاثي 40*60 اطفال قران", price: "900ج.م", img: "tohfa/wall/t7.jpeg", stock: 1 },
       { name: "برواز ثلاثي 40*60 موردن بيج", price: "900 ج.م", img: "tohfa/wall/t8.jpeg", stock: 1 },
       { name: "برواز ثلاثي  ", price: "500ج.م", img: "tohfa/wall/t6.jpeg", stock: 1 },
       { name: "برواز سداسي مودرن طوبي", price: "800 ج.م", img: "tohfa/wall/t9.jpeg", stock: 0 },
       { name: "برواز سداسي مودرن جراي", price: "800 ج.م", img: "tohfa/wall/t10.jpeg", stock: 1 },
       { name: "برواز سداسي عربي", price: "800 ج.م", img: "tohfa/wall/t11.jpeg", stock: 1 },
       { name: "برواز سداسي اطفال", price: "800 ج.م", img: "tohfa/wall/t12.jpeg", stock: 1 },
       { name: " برواز بلاستيك", price: "180 ج.م", img: "tohfa/wall/t13.jpeg", stock: 1 },
       { name: "برواز1 خشب 40*30", price: "200 ج.م", img: "tohfa/wall/t14.jpeg", stock: 1 },
       { name: "برواز 3d chanel", price: "300 ج.م", img: "tohfa/wall/t16.jpeg", stock: 1 },
       { name: "برواز 3d ماركات", price: "300 ج.م", img: "tohfa/wall/t15.jpeg", stock: 1 },
       { name: "برواز2 خشب 40*30", price: "200 ج.م", img: "tohfa/wall/t17.jpeg", stock: 1 },
       { name: "برواز3 خشب 40*30", price: "200 ج.م", img: "tohfa/wall/t18.jpeg", stock: 1 },









    
];

// 2. وظيفة عرض الورد تلقائياً
function renderwall() {
    const container = document.getElementById('wall-list');
    
    // لو إحنا في صفحة الورد (لقى الـ id المخصص للورد)
    if (container) {
        container.innerHTML = ''; 
        
       wallProducts.forEach((item, idx) => {
            const available = isAvailable(item);
            container.innerHTML += `
                <div class="product-card glass-card ${available ? '' : 'out-of-stock'}">
                    <img src="${cardImg(item)}" class="product-img">
                    ${available ? '' : '<span class="out-of-stock-badge">Sold Out</span>'}
                    <span class="product-name">${item.name}</span>
                    <span class="product-price">${item.price}</span>
                    ${colorPickerHtml(item, 'wall', idx)}
                    <div class="btn-group">
                        <button class="order-btn" ${orderBtnAttr(item, available, item.price)}>طلب</button>
                        <button class="add-to-cart-btn" ${cartBtnAttr(item, available)}>🛒</button>
                    </div>
                </div>
            `;
        });
    }
}

// 3. التأكد من تشغيل الوظيفة
document.addEventListener('DOMContentLoaded', renderwall);

const DAILY_GALLERY_PER_CATEGORY = 3;

// مولّد أرقام عشوائية ثابت: نفس الـseed = نفس السلسلة (mulberry32)
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// اختيار صور اليوم: [{ name, img }, ...]
function dailyGalleryPick(date) {
    const d = date || new Date();
    const rnd = mulberry32(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate());
    const shuffle = arr => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    };
    const seen = new Set();
    const picks = [];
    [flowerProducts, vasesProducts, allProducts, wallProducts].forEach(list => {
        let taken = 0;
        for (const p of shuffle(list.filter(x => x && x.img && isAvailable(x)))) {
            if (taken >= DAILY_GALLERY_PER_CATEGORY) break;
            const img = cardImg(p);
            if (seen.has(img)) continue; // نفس الصورة مرتين لا
            seen.add(img);
            picks.push({ name: String(p.name).trim(), img: img });
            taken++;
        }
    });
    return shuffle(picks); // خلط الترتيب عشان الأقسام تتوزع
}

function renderDailyGallery() {
    const box = document.querySelector('#dailyGallery, .bento-gallery');
    if (!box) return;
    const picks = dailyGalleryPick(new Date());
    if (!picks.length) return; // مفيش منتجات: نسيب الصور اللي في الصفحة زي ما هي

    box.innerHTML = picks.map((p, i) => `
                <div class="bento-item" style="transition-delay:${((i % 6) * 0.08).toFixed(2)}s">
                    <img src="${p.img}" loading="lazy" alt="${escHtml(p.name)}">
                    <div class="bento-overlay"><span>${escHtml(p.name)}</span></div>
                </div>`).join('');

    // أنيميشن الظهور المتتالي لما الكروت تدخل الشاشة
    const items = box.querySelectorAll('.bento-item');
    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.15 });
        items.forEach(el => obs.observe(el));
    } else {
        items.forEach(el => el.classList.add('active'));
    }
}
document.addEventListener('DOMContentLoaded', renderDailyGallery);
