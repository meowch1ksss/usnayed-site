/**
 * Ленивая загрузка 3D-сцены борща (Three.js + HDRI).
 *
 * На мобильных (ширина ≤ 760px) 3D-модель не показывается: скрипты
 * Three.js и cook3d.js вообще не загружаются, поэтому страница лёгкая.
 * На десктопе скрипты подгружаются заранее — за ~500px до блока.
 */
(function () {
  'use strict';

  const section = document.getElementById('cooking');
  const canvas = document.getElementById('cookCanvas');
  if (!section || !canvas) return;

  const desktop = window.matchMedia('(min-width: 761px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

  let started = false;

  function shouldLoad() {
    if (!desktop.matches) return false;
    // Экономный режим браузера — обходимся без 3D, показываем статичное фото борща
    if (conn && conn.saveData) return false;
    return true;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Не удалось загрузить ' + src)); };
      document.head.appendChild(s);
    });
  }

  function start() {
    if (started) return;
    started = true;

    // Устройство повернули или уменьшили окно до телефона — показываем офлайн-картинку
    if (!shouldLoad()) {
      section.classList.add('cook3d--no-webgl');
      return;
    }

    section.classList.add('cook3d--loading');
    loadScript('js/vendor/three.min.js')
      .then(function () { return loadScript('js/vendor/RGBELoader.js'); })
      .then(function () { return loadScript('js/cook3d.js'); })
      .then(function () { section.classList.remove('cook3d--loading'); })
      .catch(function () {
        section.classList.remove('cook3d--loading');
        section.classList.add('cook3d--no-webgl');
      });
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        start();
      }
    }, { rootMargin: '500px 0px' });
    io.observe(section);
  } else {
    start();
  }

  // Если окно расширили с телефонной ширины до десктопной — дозагружаем сцену
  const onMediaChange = function () {
    if (desktop.matches) start();
  };
  if (desktop.addEventListener) desktop.addEventListener('change', onMediaChange);
  else if (desktop.addListener) desktop.addListener(onMediaChange);

  // Пользователь включил «уменьшить движение» уже после старта — cook3d.js сам
  // слушает этот медиазапрос, здесь только держим ссылку, чтобы не удалить неиспользуемое
  void reduceMotion;
})();
