(function () {
    'use strict';
    var tipo = document.currentScript.getAttribute('data-informe');
    function activar() {
        if (!document.getElementById('dq-android-layout')) return false;
        document.documentElement.setAttribute('data-dq-informe-app', tipo);
        return true;
    }
    if (activar()) return;
    var observador = new MutationObserver(function () {
        if (activar()) observador.disconnect();
    });
    observador.observe(document.head, {childList: true});
})();
