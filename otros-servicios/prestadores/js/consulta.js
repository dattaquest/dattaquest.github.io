/* Asignación original del bloque; prestador actual sólo cuando está confirmado. */
(function () {
  'use strict';
  const form = document.getElementById('dqForm');
  let datasetPromise;
  let modalitiesPromise;

  function normalizedCompany(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  function knownBrand(company) {
    const name = normalizedCompany(company);
    if (/^TELEFONICA MOVILES ARGENTINA(?: S A| SOCIEDAD ANONIMA)?$/.test(name)) return 'Movistar';
    if (/^COMPANIA DE RADIOCOMUNICACIONES MOVILES(?: S A| SOCIEDAD ANONIMA)?$/.test(name)) return 'Personal';
    if (/^AMX ARGENTINA(?: S A| SOCIEDAD ANONIMA)?$/.test(name)) return 'Claro';
    return '';
  }
  const brandLogos = Object.freeze({
    Movistar: '../../movistar.png',
    Personal: '../../personal.png',
    Claro: '../../claro.png'
  });
  function appendBrandLogo(brand) {
    const src = brandLogos[brand];
    if (!src) return;
    const result = document.getElementById('dqResult');
    const list = Array.from(result.children).find(el => el.tagName === 'DL');
    const row = list && Array.from(list.children).find(el => el.children[0]?.textContent === 'Marca comercial asociada: ');
    if (!row || !row.children[1]) return;
    const logo = document.createElement('img');
    logo.className = 'dq-brand-logo';
    logo.width = 32;
    logo.height = 32;
    logo.alt = '';
    logo.setAttribute('aria-hidden', 'true');
    logo.addEventListener('error', () => logo.remove(), {once: true});
    logo.src = src;
    row.children[1].appendChild(logo);
  }
  function formatModality(raw) {
    const value = String(raw || '').trim();
    const key = normalizedCompany(value);
    if (key === 'CPP') return 'CPP (Calling Party Pays)';
    if (key === 'MPP') return 'MPP (Mobile Party Pays)';
    if (key === 'BASICA' || key === 'BASICO') return 'Básica';
    if (!key || key === 'SIN DATO' || key === 'SIN INFORMACION') return 'Sin información';
    return value;
  }
  function loadModalities() {
    if (!modalitiesPromise) modalitiesPromise = fetch('./data/modalidades.json', {cache: 'default'})
      .then(response => {
        if (!response.ok) throw Error('SIN_MODALIDADES');
        return response.json();
      }).then(source => {
        if (!source || !source.meta || !source.modalidades) throw Error('MODALIDADES_INVALIDAS');
        const map = new Map();
        for (const [modality, keys] of Object.entries(source.modalidades)) {
          if (typeof keys !== 'string') throw Error('MODALIDADES_INVALIDAS');
          for (const key of keys.split(' ')) {
            if (!key) continue;
            if (!/^\d{2,10}$/.test(key) || map.has(key)) throw Error('MODALIDADES_INVALIDAS');
            map.set(key, modality);
          }
        }
        if (map.size !== source.meta.bloques) throw Error('MODALIDADES_INVALIDAS');
        return {meta: source.meta, map};
      }).catch(error => { modalitiesPromise = null; throw error; });
    return modalitiesPromise;
  }
  async function blockModality(match, data) {
    // Las importaciones futuras incluyen la columna MODALIDAD en la propia fila.
    if (match.length >= 6) return formatModality(match[5]);
    // Base anterior: usar únicamente el complemento del mismo XLS, nunca inferir por operador.
    if (!data.meta || !data.meta.sha256) return 'Sin información';
    try {
      const source = await loadModalities();
      if (source.meta.sha256 === data.meta.sha256 && source.meta.bloques === data.bloques.length) {
        return formatModality(source.map.get(match[0]));
      }
    } catch (ignore) { /* Los demás campos siempre siguen disponibles. */ }
    return 'Sin información';
  }
  function loadAssignments() {
    if (!datasetPromise) datasetPromise = fetch('./data/asignaciones.json', {cache: 'default'})
      .then(response => {
        if (!response.ok) throw Error('SIN_DATOS');
        return response.json();
      }).then(data => {
        if (!data || !Array.isArray(data.bloques) || !data.bloques.length) throw Error('DATOS_INVALIDOS');
        return data;
      }).catch(error => { datasetPromise = null; throw error; });
    return datasetPromise;
  }
  function originalMatch(number, data) {
    let best = null;
    for (const item of data.bloques) {
      const key = item[0];
      if (typeof key === 'string' && number.startsWith(key) && (!best || key.length > best[0].length)) best = item;
    }
    return best;
  }
  async function queryCurrent(numero) {
    if (!DattaApi.enabled('prestadores')) return;
    try {
      const result = await DattaApi.request('prestadores', {numero});
      if (result.verificado === true && typeof result.prestador_actual === 'string' && result.prestador_actual.trim()) {
        const rows = [];
        if (typeof result.portado === 'boolean') rows.push(['Número portado', result.portado ? 'Sí' : 'No']);
        DattaUtil.fields('dqCurrent', 'Prestador ACTUAL: ' + result.prestador_actual, rows, 'success');
      }
    } catch (ignore) { /* La consulta original sigue disponible. */ }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const started = performance.now();
    const current = document.getElementById('dqCurrent');
    current.textContent = '';
    current.classList.remove('is-visible');
    const numero = DattaUtil.normalizePhone(document.getElementById('dqValue').value);
    if (!/^\d{10}$/.test(numero)) {
      window.DattaRegistro?.begin('prestadores','invalida',started)?.('invalida');
      DattaUtil.result('dqResult', 'Número inválido', 'Ingresá 10 dígitos nacionales, sin el 0 ni el 15.', 'error');
      return;
    }
    const finish = window.DattaRegistro?.begin('prestadores','consulta',started) || (() => {});
    const detail = {ultimos:numero.slice(-2)};
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    DattaUtil.result('dqResult', 'Consultando numeración', 'Buscando el prestador original...', 'info');
    try {
      let data = null;
      try { data = await loadAssignments(); } catch (ignore) {}
      const match = data ? originalMatch(numero, data) : null;
      if (match) {
        const rows = [];
        const brand = knownBrand(match[1]);
        if (brand) rows.push(['Marca comercial asociada', brand + '.']);
        rows.push(['Modalidad', await blockModality(match, data)]);
        rows.push(
          ['Bloque', match[0]],
          ['Servicio registrado', match[2] || 'Sin información'],
          ['Área cabecera', match[3] || 'Sin información'],
          ['Resolución', match[4] || 'Sin información']
        );
        DattaUtil.fields('dqResult', 'Prestador ORIGINAL: ' + match[1], rows, 'success');
        if (brand) appendBrandLogo(brand);
      } else if (data) {
        DattaUtil.result('dqResult', 'Sin asignación para ese bloque', 'No se encontró un prestador original para el número ingresado.', 'info');
      } else {
        DattaUtil.result('dqResult', 'Consulta no disponible', 'No se pudieron cargar las asignaciones. Intentá nuevamente.', 'error');
      }
      await queryCurrent(numero);
      finish(match ? "ok" : data ? "sin_coincidencias" : "error", {...detail, marca:match ? knownBrand(match[1]) : ""});
    } finally { finish("error",detail); button.disabled = false; }
  });
})();
