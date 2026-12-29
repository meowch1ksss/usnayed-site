(() => {
  'use strict';

  function findProduct(item) {
    const products = window.LUNCH_DATA?.products ?? [];
    let product = products.find(p => String(p.id) === String(item.id));
    if (product || !item.name) return product;

    product = products.find(p =>
      p.name === item.name &&
      (item.price == null || Number(p.price) === Number(item.price))
    );
    return product || products.find(p => p.name === item.name);
  }

  function repeat(order, options = {}) {
    const toast = window.showToast || (() => {});
    if (!order || !Array.isArray(order.items) || !order.items.length) {
      toast('В заказе нет блюд для повтора', 'error');
      return false;
    }

    const cart = [];
    let skipped = 0;

    order.items.forEach(item => {
      const product = findProduct(item);
      if (!product) {
        skipped++;
        return;
      }
      const qty = Math.max(1, Math.min(99, Math.round(Number(item.qty) || 1)));
      const id = String(product.id);
      const existing = cart.find(row => row.id === id);
      if (existing) existing.qty = Math.min(99, existing.qty + qty);
      else cart.push({ id, qty });
    });

    if (!cart.length) {
      toast('Блюда из этого заказа сейчас недоступны в меню', 'error');
      return false;
    }

    Store.saveCart(cart);

    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    if (skipped > 0) {
      toast(`В корзине ${totalQty} шт., ${skipped} поз. недоступны`, 'success');
    } else {
      toast(`Заказ повторён: ${totalQty} шт. в корзине`, 'success');
    }

    if (options.redirect !== false) {
      const destination = options.redirectTo || 'cart.html';
      setTimeout(() => {
        window.location.href = destination;
      }, options.delay ?? 450);
    }
    return true;
  }

  window.Reorder = { repeat };
  window.repeatOrder = repeat;
})();
