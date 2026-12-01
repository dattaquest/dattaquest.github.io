'use strict';
/* Pruebas de comportamiento sin dependencias, red ni consultas personales reales. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
let passed = 0;

class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this._text = '';
    this.dataset = {}; this.attributes = {}; this.events = {}; this.style = {};
    const classes = new Set();
    this.classList = {add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name)};
  }
  set textContent(text) { this.children = []; this._text = String(text); }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  set innerHTML(_) { throw Error('No se debe insertar HTML en los resultados'); }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  appendChild(node) { node.parent = this; this.children.push(node); return node; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(name, callback) { this.events[name] = callback; }
  querySelector(selector) { if (selector === 'button[type=submit]') return this.button; return null; }
}
function runScript(context, relative) {
  vm.runInContext(fs.readFileSync(path.join(root, relative), 'utf8'), context, {filename: relative});
}
function harness(module, overrides = {}) {
  const elements = {};
  const createdTags = [];
  for (const id of ['dqForm', 'dqValue', 'dqResult', 'dqCurrent', 'dqRefresh', 'dqUpdated', 'dqQuotes', 'dqCuilForm', 'dqCuilValue', 'dqCuilResult', 'dqCuilM', 'dqCuilF', 'dqCuilCopy', 'dqCuilCopyStatus']) elements[id] = new Element();
  elements.dqCuilValue.value = '';
  elements.dqCuilM.checked = true;
  elements.dqCuilF.checked = false;
  elements.dqForm.button = new Element('button');
  elements.dqCuilForm.button = new Element('button');
  const document = {getElementById: id => elements[id], createElement: tag => { createdTags.push(tag); return new Element(tag); }, head: new Element('head'), body: new Element('body')};
  const storage = new Map();
  const context = vm.createContext({console, setTimeout, clearTimeout, URL, AbortController, Promise, performance,
    document, location: {hostname: 'localhost'},
    DATTA_API_ENDPOINTS: module === 'cuil' ? {cuil: 'https://conector.example/api/cuil'} : {},
    localStorage: {getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value)},
    fetch: async () => { throw Error('Red no prevista por la prueba'); },
    DattaApi: {enabled: () => false}, ...overrides});
  context.window = context;
  runScript(context, 'otros-servicios/comun/base.js');
  if (module === 'informacion-patentes') require('../otros-servicios/informacion-patentes/js/formulario.mjs').iniciarConsultaPatente(context);
  else if (module) runScript(context, 'otros-servicios/' + module + '/js/consulta.js');
  return {context, elements, createdTags, async submit(value, type = 'CUIT') {
    const form = type === 'CUIL' ? elements.dqCuilForm : elements.dqForm;
    const input = type === 'CUIL' ? elements.dqCuilValue : elements.dqValue;
    input.value = value;
    await form.events.submit({preventDefault() {}, submitter: form.button});
  }};
}
function fields(element) {
  const list = element.children.find(child => child.tagName === 'DL');
  return list ? list.children.map(row => row.children.map(child => child.textContent)) : [];
}
function json(data, status = 200) {
  return {ok: status >= 200 && status < 300, status, json: async () => data, headers: {get: () => null}};
}
function syntheticCuil(dni, typePrefix = '20') {
  const prefix = typePrefix + dni.padStart(8, '0');
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let digit = 11 - [...prefix].reduce((sum, value, i) => sum + Number(value) * weights[i], 0) % 11;
  if (digit === 11) digit = 0;
  assert.notEqual(digit, 10, 'La fixture debe tener dígito válido');
  return prefix + digit;
}
async function test(name, callback) { await callback(); passed++; console.log('OK:', name); }

(async () => {
  await test('normalización de teléfonos y campos seguros', () => {
    const h = harness();
    for (const input of ['+54 9 11 1234 5678', '011 15 1234 5678', '11 1234 5678']) {
      assert.equal(h.context.DattaUtil.normalizePhone(input), '1112345678');
    }
    assert.equal(h.context.DattaUtil.normalizePhone('221 15 1234567'), '2211234567');
    h.context.DattaUtil.fields('dqResult', '<script>fixture</script>', [['Dato', '<img src=x onerror=alert(1)>'], ['Cero', 0], ['Ausente', null]], 'success');
    assert.deepEqual(fields(h.elements.dqResult), [['Dato: ', '<img src=x onerror=alert(1)>'], ['Cero: ', '0'], ['Ausente: ', 'Sin información']]);
    assert.equal(h.elements.dqResult.children[0].textContent, '<script>fixture</script>');
    assert.equal(h.elements.dqResult.children[0].tagName, 'STRONG');
  });

  await test('prestador 114195: ejemplo solicitado y sin metadatos ni aviso', async () => {
    const dataset = JSON.parse(fs.readFileSync(path.join(root, 'otros-servicios/prestadores/data/asignaciones.json'), 'utf8'));
    const modalities = JSON.parse(fs.readFileSync(path.join(root, 'otros-servicios/prestadores/data/modalidades.json'), 'utf8'));
    const urls = [];
    const h = harness('prestadores', {fetch: async value => {
      urls.push(value);
      return json(value === './data/modalidades.json' ? modalities : dataset);
    }});
    await h.submit('11 4195 0000');
    assert.equal(urls[0], './data/asignaciones.json');
    if (dataset.bloques.find(row => row[0] === '114195').length < 6) assert.equal(urls[1], './data/modalidades.json');
    assert.equal(h.elements.dqResult.children[0].textContent, 'Prestador ORIGINAL: COMPAÑIA DE RADIOCOMUNICACIONES MOVILES S.A.');
    assert.deepEqual(fields(h.elements.dqResult), [
      ['Marca comercial asociada: ', 'Personal.'], ['Modalidad: ', 'CPP (Calling Party Pays)'], ['Bloque: ', '114195'], ['Servicio registrado: ', 'SRMC'],
      ['Área cabecera: ', 'AMBA'], ['Resolución: ', 'SC 110/00']
    ]);
    const logo = h.elements.dqResult.children[1].children[0].children[1].children[0];
    assert.equal(logo.src, '../../personal.png');
    assert.equal(logo.width, 32);
    assert.equal(logo.height, 32);
    assert.doesNotMatch(h.elements.dqResult.textContent, /Fuente:|Base |portabilidad|línea está activa/);
    assert.equal(h.elements.dqCurrent.classList.contains('is-visible'), false);
  });

  await test('marcas conocidas, coincidencia más larga y limpieza de prestador actual', async () => {
    const dataset = {bloques: [
      ['11', 'ASIGNACIÓN GENÉRICA', '', '', ''],
      ['111111', 'TELEFONICA MOVILES ARGENTINA S.A.', 'PCS', 'AMBA', 'TEST', 'MPP'],
      ['112222', 'AMX ARGENTINA S.A.', 'PCS', 'AMBA', 'TEST', 'BASICA'],
      ['113333', '<img src=x onerror=alert(1)>', '', '', '']
    ]};
    let current = true;
    const h = harness('prestadores', {fetch: async () => json(dataset), DattaApi: {
      enabled: route => route === 'prestadores', request: async () => current
        ? {verificado: true, prestador_actual: 'OPERADOR DE PRUEBA', portado: true} : Promise.reject(Error('offline'))
    }});
    await h.submit('1111110000');
    assert.equal(fields(h.elements.dqResult)[0][1], 'Movistar.');
    assert.equal(fields(h.elements.dqResult)[1][1], 'MPP (Mobile Party Pays)');
    assert.equal(h.elements.dqResult.children[1].children[0].children[1].children[0].src, '../../movistar.png');
    assert.equal(h.elements.dqCurrent.classList.contains('is-visible'), true);
    await h.submit('incorrecto');
    assert.equal(h.elements.dqCurrent.textContent, '');
    assert.equal(h.elements.dqCurrent.classList.contains('is-visible'), false);
    current = false;
    await h.submit('1122220000');
    assert.equal(fields(h.elements.dqResult)[0][1], 'Claro.');
    assert.equal(fields(h.elements.dqResult)[1][1], 'Básica');
    assert.equal(h.elements.dqResult.children[1].children[0].children[1].children[0].src, '../../claro.png');
    assert.equal(h.elements.dqCurrent.classList.contains('is-visible'), false);
    await h.submit('1133330000');
    assert.match(h.elements.dqResult.children[0].textContent, /<img src=x onerror=alert\(1\)>/);
    assert.deepEqual(fields(h.elements.dqResult)[0], ['Modalidad: ', 'Sin información']);
    assert.equal(fields(h.elements.dqResult)[1][0], 'Bloque: ');
  });

  await test('CUIT verificado, fecha y datos mínimos de la fuente fiscal', async () => {
    const dni = '12345678';
    let answer;
    const h = harness('cuil', {DattaApi: {enabled: route => route === 'cuil', request: async (route, payload) => {
      assert.equal(route, 'cuil');
      assert.equal(payload.tipoClave, 'CUIT');
      return answer;
    }}});
    for (const typePrefix of ['20', '23', '24', '27']) {
      const cuit = syntheticCuil(dni, typePrefix);
      answer = {verificado: true, tipoClave: 'CUIT', dni, cuit, fuente: 'ConsultaCUIT', fechaPadron: '2026-10-10',
        denominacion: 'NO MOSTRAR NOMBRE', situacion_fiscal: {iva: 'NO MOSTRAR FISCAL'}};
      await h.submit(dni);
      assert.equal(h.elements.dqResult.dataset.type, 'success');
      assert.equal(h.elements.dqResult.children[0].textContent, 'CUIT confirmado');
      assert.deepEqual(Object.fromEntries(fields(h.elements.dqResult)), {
        'CUIT: ': typePrefix + '-' + dni + '-' + cuit.slice(10), 'DNI: ': dni,
        'Fecha del padrón: ': '10/10/2026', 'Fuente: ': 'ConsultaCUIT'
      });
      assert.equal(h.elements.dqResult.children.some(element => element.tagName === 'A'), false);
      assert.doesNotMatch(h.elements.dqResult.textContent, /NO MOSTRAR|CUIL confirmado|situacion_fiscal/);
    }
    answer = {verificado: true, tipoClave: 'CUIT', dni, cuit: '20-12345678-6'};
    await h.submit(dni);
    assert.equal(h.elements.dqResult.dataset.type, 'success');
    for (const invalidDate of [null, undefined, '2026-02-30', '2026-13-01', '10/10/2026', '<img src=x>']) {
      answer.fechaPadron = invalidDate;
      await h.submit(dni);
      assert.equal(h.elements.dqResult.dataset.type, 'success');
      assert.equal(fields(h.elements.dqResult).length, 2, 'Una fecha ausente o inválida no se presenta como actualización');
    }
    const shortDni = '1234567';
    answer = {verificado: true, tipoClave: 'CUIT', dni: '0' + shortDni, cuit: syntheticCuil(shortDni)};
    await h.submit(shortDni);
    assert.equal(h.elements.dqResult.dataset.type, 'success');
    assert.equal(fields(h.elements.dqResult)[1][1], shortDni);
  });

  await test('CUIL local calcula módulo 11, ambos casos de prefijo 23 y el dígito cero', async () => {
    const h = harness('cuil');
    for (const [dni, sex, expected] of [
      ['12.345.678', 'M', '20-12345678-6'],
      ['12345678', 'F', '27-12345678-0'],
      ['12345676', 'M', '23-12345676-9'],
      ['12345673', 'F', '23-12345673-4'],
      ['1234567', 'F', '23-01234567-4'],
      ['00000000', 'M', '20-00000000-1'],
      ['00051', 'F', '27-00000051-0']
    ]) {
      h.elements.dqCuilM.checked = sex === 'M';
      h.elements.dqCuilF.checked = sex === 'F';
      await h.submit(dni, 'CUIL');
      const result = h.elements.dqCuilResult;
      assert.equal(result.children[0].textContent, 'CUIL estimado');
      assert.equal(Object.fromEntries(fields(result))['CUIL: '], expected);
      assert.doesNotMatch(result.textContent, /confirmado|ARCA A13/);
    }
  });

  await test('el cálculo de CUIL conserva el resultado del formulario de CUIT', async () => {
    const dni = '12345678';
    const calls = [];
    const h = harness('cuil', {DattaApi: {
      enabled: () => true, request: async (route, payload, metadata) => {
        calls.push({route, payload: {...payload}, metadata: {...metadata}});
        return {verificado: true, tipoClave: 'CUIT', dni, cuit: syntheticCuil(dni)};
      }
    }});
    await h.submit(dni);
    const fiscal = h.elements.dqResult.textContent;
    await h.submit('1234', 'CUIL');
    assert.deepEqual(fields(h.elements.dqCuilResult), []);
    await h.submit('12345679', 'CUIL');
    assert.equal(Object.fromEntries(fields(h.elements.dqCuilResult))['CUIL: '], '20-12345679-4');
    await h.submit('documento inválido', 'CUIL');
    assert.deepEqual(fields(h.elements.dqCuilResult), []);
    assert.equal(h.elements.dqResult.textContent, fiscal);
    assert.deepEqual(calls, [{route:'cuil', payload:{dni, tipoClave:'CUIT'}, metadata:{entrada:dni}}]);
  });

  await test('no confirma claves calculadas, corporativas, ambiguas o de otro DNI', async () => {
    const dni = '12345678';
    const valid = {verificado: true, tipoClave: 'CUIT', dni, cuit: syntheticCuil(dni)};
    let answer = valid;
    const h = harness('cuil', {DattaApi: {enabled: () => true, request: async () => answer}});
    for (const invalid of [
      {...valid, cuit: syntheticCuil('12345679')}, {...valid, dni: '12345679'},
      {...valid, cuit: valid.cuit.slice(0, -1) + '0'}, {...valid, cuit: valid.cuit.slice(1)},
      {...valid, cuit: syntheticCuil(dni, '30')}, {...valid, cuit: syntheticCuil(dni, '33')},
      {...valid, verificado: false}, {...valid, verificado: 'true'}, {...valid, verificado: undefined},
      {...valid, tipoClave: 'CDI'}, {verificado: true, tipoClave: 'CUIL', dni, cuil: valid.cuit}, {...valid, dni: undefined},
      {...valid, cuit: Number(valid.cuit)}, {...valid, cuit: '20--12345678--6'},
      {verificado: true, claves: [valid, valid]}, null, []
    ]) {
      answer = invalid;
      await h.submit(dni);
      assert.equal(h.elements.dqResult.dataset.type, 'error');
      assert.match(h.elements.dqResult.textContent, /No se pudo verificar la clave/);
      assert.doesNotMatch(h.elements.dqResult.textContent, /CUIL confirmado|CUIT confirmado|20-12345678-6/);
      assert.equal(h.elements.dqForm.button.disabled, false);
    }
  });

  await test('CUIT distingue ausencia en fuente, ambigüedad, servicio y límite', async () => {
    const h = harness('cuil', {DattaApi: {enabled: () => true}});
    for (const [code, expected] of [
      ['dni_ambiguo', /más de una clave/], ['servicio_no_disponible', /Consulta temporalmente no disponible/],
      ['proveedor_no_autorizado', /Consulta temporalmente no disponible/], ['limite_consultas', /Esperá unos minutos/]
    ]) {
      h.context.DattaApi.request = async () => { throw Object.assign(Error(), {code}); };
      await h.submit('12345678');
      assert.equal(h.elements.dqResult.dataset.type, 'error');
      assert.match(h.elements.dqResult.textContent, expected);
      assert.doesNotMatch(h.elements.dqResult.textContent, /CUIL inexistente|CUIL no encontrado|20-12345678-6/);
      assert.equal(h.elements.dqForm.button.disabled, false);
      assert.equal(h.elements.dqForm.attributes['aria-busy'], 'false');
    }
  });

  await test('Una consulta sin coincidencias no ofrece claves calculadas ni enlaces externos', async () => {
    const dni = '12345678';
    let calls = 0, code;
    const h = harness('cuil', {DattaApi: {
      enabled: () => true, request: async () => { calls++; throw Object.assign(Error(), {code}); }
    }});
    for (const sampleDni of [dni, '1234567']) {
      code = 'clave_no_encontrada';
      await h.submit(sampleDni);
      assert.equal(h.elements.dqResult.dataset.type, 'info');
      assert.deepEqual(fields(h.elements.dqResult), []);
      assert.match(h.elements.dqResult.textContent, /Sin coincidencias en el padrón/);
      assert.doesNotMatch(h.elements.dqResult.textContent, /CUIL confirmado|CUIT confirmado|20-12345678-6/);
      assert.equal(h.elements.dqForm.button.disabled, false);
      assert.equal(h.elements.dqResult.children.some(element => element.tagName === 'A'), false);
      assert.equal(h.elements.dqForm.attributes['aria-busy'], 'false');
    }
    assert.equal(calls, 2);
  });

  await test('CUIT evita doble envío y anuncia validación y estado de carga', async () => {
    const dni = '12345678';
    let resolve, calls = 0;
    const h = harness('cuil', {DattaApi: {enabled: () => true, request: () => {
      calls++;
      return new Promise(done => { resolve = done; });
    }}});
    await h.submit('invalido');
    assert.equal(h.elements.dqValue.attributes['aria-invalid'], 'true');
    assert.equal(calls, 0);
    const pending = h.submit(dni);
    assert.equal(h.elements.dqValue.attributes['aria-invalid'], 'false');
    assert.equal(h.elements.dqForm.button.disabled, true);
    assert.equal(h.elements.dqForm.button.textContent, 'Consultando…');
    assert.equal(h.elements.dqForm.attributes['aria-busy'], 'true');
    assert.equal(h.elements.dqResult.attributes.role, 'status');
    assert.match(h.elements.dqResult.textContent, /Consultando CUIT/);
    await h.submit(dni);
    assert.equal(calls, 1, 'No se lanza otra consulta ni se reemplaza el estado pendiente');
    resolve({verificado: true, tipoClave: 'CUIT', dni, cuit: syntheticCuil(dni)});
    await pending;
    assert.equal(h.elements.dqResult.dataset.type, 'success');
    assert.equal(h.elements.dqForm.button.disabled, false);
    assert.equal(h.elements.dqForm.button.textContent, 'Consultar');
    assert.equal(h.elements.dqForm.attributes['aria-busy'], 'false');
    const html = fs.readFileSync(path.join(root, 'otros-servicios/cuil/index.html'), 'utf8');
    assert.match(html, /<label for="dqValue"/);
    assert.match(html, /aria-describedby="dqDniHelp dqResult"/);
    assert.match(html, /id="dqDniHelp"/);
    assert.match(html, /id="dqResult"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
  });

  await test('radicación muestra sólo los campos del registro y conserva resultados parciales anteriores', async () => {
    let answer = {verificado: true, patente: 'AB123CD', registro: null, codigoRegistro: null,
      direccion: 'DIRECCIÓN DE PRUEBA', localidad: null, provincia: null, consultadoEn: '2026-01-01T12:00:00.000Z'};
    const h = harness('radicacion', {DattaApi: {enabled: route => route === 'radicacion', request: async () => answer}});
    await h.submit('ab 123 cd');
    assert.equal(h.elements.dqResult.dataset.type, 'success');
    assert.equal(fields(h.elements.dqResult).find(row => row[0] === 'Registro: ')[1], 'Sin información');
    assert.equal(fields(h.elements.dqResult).find(row => row[0] === 'Dirección: ')[1], 'DIRECCIÓN DE PRUEBA');
    assert.equal(fields(h.elements.dqResult).some(row => row[0] === 'Consultado: '), true);
    assert.equal(fields(h.elements.dqResult).some(row => /Tipo de vehículo|Código postal|Teléfono del registro|Horario|Fuente/.test(row[0])), false);
    answer = {...answer, fuente: 'Argentina.gob.ar / DNRPA'};
    await h.submit('AB123CD');
    assert.equal(fields(h.elements.dqResult).find(row => row[0] === 'Fuente: ')[1], 'Argentina.gob.ar / DNRPA');
    assert.equal(fields(h.elements.dqResult).some(row => row[0] === 'Tipo de vehículo: '), false);
    answer = {...answer, registro: 'REGISTRO DE PRUEBA', codigoRegistro: '00000', localidad: 'LOCALIDAD DE PRUEBA',
      provincia: 'PROVINCIA DE PRUEBA', codigoPostal: 'C0000', telefono: '0000-0000', horario: '08:30 a 12:30',
      fuente: 'Chasis', tipoVehiculo: 'Automotor', titular: 'NO MOSTRAR TITULAR', documento: 'NO MOSTRAR DOCUMENTO',
      domicilioTitular: 'NO MOSTRAR DOMICILIO', raw: {dato: 'NO MOSTRAR RESPUESTA ORIGINAL'}};
    await h.submit('AB123CD');
    assert.deepEqual(fields(h.elements.dqResult).map(row => row[0]), ['Patente: ', 'Tipo de vehículo: ', 'Registro: ', 'Código de registro: ',
      'Dirección: ', 'Localidad: ', 'Provincia: ', 'Código postal: ', 'Teléfono del registro: ', 'Horario del registro: ', 'Fuente: ', 'Consultado: ']);
    for (const [label, value] of [['Tipo de vehículo: ', 'Automotor'], ['Código postal: ', 'C0000'], ['Teléfono del registro: ', '0000-0000'],
      ['Horario del registro: ', '08:30 a 12:30'], ['Fuente: ', 'Chasis']]) {
      assert.equal(fields(h.elements.dqResult).find(row => row[0] === label)[1], value);
    }
    assert.doesNotMatch(h.elements.dqResult.textContent, /Actualizado|NO MOSTRAR/);
    answer = {...answer, direccion: '<img src=x onerror=alert(1)>', consultadoEn: 'fecha inválida'};
    await h.submit('AB123CD');
    assert.equal(fields(h.elements.dqResult).find(row => row[0] === 'Dirección: ')[1], '<img src=x onerror=alert(1)>');
    assert.equal(h.createdTags.includes('img'), false);
    assert.equal(fields(h.elements.dqResult).some(row => row[0] === 'Consultado: '), false);
    for (const invalid of [null, [], {}, {...answer, verificado: false}, {...answer, verificado: 'true'},
      {...answer, patente: 'AC123CD'}, {...answer, patente: 'AB-123-CD'},
      {verificado: true, patente: 'AB123CD', fuente: 'Argentina.gob.ar / DNRPA', horario: '08:30 a 12:30'}]) {
      answer = invalid;
      await h.submit('AB123CD');
      assert.equal(h.elements.dqResult.dataset.type, 'error');
      assert.match(h.elements.dqResult.textContent, /No se pudo verificar la radicación/);
      assert.equal(fields(h.elements.dqResult).length, 0);
    }
  });

  await test('radicación admite los cuatro formatos de autos y motos con sólo patente', async () => {
    const calls = [];
    const h = harness('radicacion', {DattaApi: {enabled: () => true, request: async (route, payload) => {
      calls.push({route, payload});
      return {verificado: true, patente: payload.patente, registro: 'REGISTRO DE PRUEBA'};
    }}});
    for (const [input, expected] of [['abc 123', 'ABC123'], ['ab-123-cd', 'AB123CD'], ['123.abc', '123ABC'], ['a123 bcd', 'A123BCD']]) {
      await h.submit(input);
      assert.equal(h.elements.dqResult.dataset.type, 'success');
      assert.equal(calls.at(-1).route, 'radicacion');
      assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).payload)), {patente: expected});
      assert.equal(fields(h.elements.dqResult)[0][1], expected);
    }
    for (const value of ['', '12345678', 'A123BC', '123ABCD', 'ABC1234', 'AB123CÑ', '123/ABC']) {
      await h.submit(value);
      assert.equal(h.elements.dqResult.dataset.type, 'error');
      assert.equal(h.elements.dqValue.attributes['aria-invalid'], 'true');
    }
    assert.equal(calls.length, 4);
  });

  await test('radicación distingue ausencia de datos, fallo de fuente y límites de consultas', async () => {
    const h = harness('radicacion', {DattaApi: {enabled: () => true}});
    for (const [code, expected] of [
      ['formulario_cambiado', /cambió su formulario/], ['fuente_restringida', /restringió el acceso/],
      ['fuente_no_disponible', /fuente de consulta no está disponible/], ['servicio_no_disponible', /No se pudo completar/],
      ['fuente_respuesta_inconclusa', /Radicación no confirmada.*Argentina.gob.ar.*quedó sin verificar/],
      ['respuesta_no_verificada', /No se pudo verificar la radicación/], ['limite_consultas', /Esperá unos minutos/],
      ['limite_diario', /mañana/]
    ]) {
      h.context.DattaApi.request = async () => { throw Object.assign(Error(), {code}); };
      await h.submit('AB123CD');
      assert.equal(h.elements.dqResult.dataset.type, 'error');
      assert.match(h.elements.dqResult.textContent, expected);
      assert.doesNotMatch(h.elements.dqResult.textContent, /Sin datos de radicación|no registrada|no encontrada|inexistente/i);
      assert.equal(h.elements.dqForm.button.disabled, false);
      assert.equal(h.elements.dqForm.attributes['aria-busy'], 'false');
      assert.equal(h.elements.dqResult.children.some(node => node.tagName === 'A'), false);
    }
    h.context.DattaApi.request = async () => { throw Object.assign(Error(), {code: 'radicacion_no_encontrada'}); };
    await h.submit('AB123CD');
    assert.match(h.elements.dqResult.textContent, /Sin datos de radicación/);
    assert.match(h.elements.dqResult.textContent, /fuente consultada no devolvió datos/);
    assert.doesNotMatch(h.elements.dqResult.textContent, /no registrada|inexistente/i);
  });

  await test('radicación evita dobles envíos y mantiene estados accesibles', async () => {
    let resolve, calls = 0;
    const h = harness('radicacion', {DattaApi: {enabled: () => true, request: () => {
      calls++;
      return new Promise(done => { resolve = done; });
    }}});
    await h.submit('inválida');
    assert.equal(h.elements.dqValue.attributes['aria-invalid'], 'true');
    const pending = h.submit('A123BCD');
    assert.equal(h.elements.dqValue.attributes['aria-invalid'], 'false');
    assert.equal(h.elements.dqForm.button.disabled, true);
    assert.equal(h.elements.dqForm.button.textContent, 'Consultando…');
    assert.equal(h.elements.dqForm.attributes['aria-busy'], 'true');
    assert.equal(h.elements.dqResult.attributes.role, 'status');
    await h.submit('ABC123');
    assert.equal(calls, 1);
    assert.match(h.elements.dqResult.textContent, /Consultando radicación/);
    resolve({verificado: true, patente: 'A123BCD', registro: 'REGISTRO DE PRUEBA'});
    await pending;
    assert.equal(h.elements.dqResult.dataset.type, 'success');
    assert.equal(fields(h.elements.dqResult)[0][1], 'A123BCD');
    assert.equal(h.elements.dqForm.button.disabled, false);
    assert.equal(h.elements.dqForm.button.textContent, 'Consultar patente');
    assert.equal(h.elements.dqForm.attributes['aria-busy'], 'false');
    const html = fs.readFileSync(path.join(root, 'otros-servicios/radicacion/index.html'), 'utf8');
    assert.match(html, /<label for="dqValue"/);
    assert.match(html, /aria-describedby="dqPatenteHelp dqResult"/);
    assert.match(html, /id="dqPatenteHelp"/);
    assert.match(html, /id="dqResult"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
  });

  await test('CUIT y radicación rechazan basura sin consultar y admiten separadores habituales', async () => {
    for (const [module, fixture, valid, invalid, key, expected] of [
      ['cuil', {verificado: true, tipoClave: 'CUIT', dni: '12345678', cuit: syntheticCuil('12345678')},
        ['12.345.678', '12 345 678'], ['a12345678', '12345678!', '1234/5678', '00000000', '<12345678>'], 'dni', '12345678'],
      ['radicacion', {verificado: true, patente: 'AB123CD', registro: 'REGISTRO DE PRUEBA'},
        ['ab-123-cd', 'AB.123.CD'], ['AB/123CD', 'AB123CD!', '<AB123CD>', 'AB123CÑ'], 'patente', 'AB123CD']
    ]) {
      const calls = [];
      const h = harness(module, {DattaApi: {enabled: () => true, request: async (route, payload) => { calls.push({route, payload}); return fixture; }}});
      for (const value of invalid) {
        await h.submit(value);
        assert.equal(h.elements.dqResult.dataset.type, 'error');
        assert.match(h.elements.dqResult.children[0].textContent, /no válido|no válida/);
      }
      assert.equal(calls.length, 0, 'Las entradas inválidas no se envían');
      for (const value of valid) {
        await h.submit(value);
        assert.equal(h.elements.dqResult.dataset.type, 'success');
        assert.equal(calls.at(-1).payload[key], expected);
        const payload = calls.at(-1).payload;
        assert.deepEqual({...payload}, module === 'cuil' ? {dni: expected, tipoClave: 'CUIT'} : {patente: expected});
      }
    }
  });

  await test('formularios actuales de CUIL y DNRPA y errores de cupo', async () => {
    for (const [module, value] of [['cuil', '12345678'], ['radicacion', 'AB123CD']]) {
      const html = fs.readFileSync(path.join(root, 'otros-servicios', module, 'index.html'), 'utf8');
      const form = html.match(/<form\b[^>]*id="dqForm"[\s\S]*?<\/form>/)[0];
      assert.equal((form.match(/<input\b/g) || []).length, module === 'radicacion' ? 2 : 1);
      assert.equal((form.match(/<button\b[^>]*type="submit"/g) || []).length, 1);
      assert.doesNotMatch(form, /sexo/i);
      if (module === 'radicacion') {
        assert.match(form, /id="dqVerifier"/);
        assert.doesNotMatch(form, /<select\b/i);
        assert.doesNotMatch(html, /href="https?:\/\/[^"]*(?:anses|dnrpa|constancia-cuil|radicacion-vehiculo)/i);
      } else {
        assert.doesNotMatch(form, /captcha|código verificador/i);
        assert.doesNotMatch(html, /dqPrefix|dqCalculate|dqDniFoto|type="file"|leer-dni\.js/i);
        assert.doesNotMatch(form, /<select\b/i);
        assert.match(form, /<button\b[^>]*>\s*Consultar\s*<\/button>/);
        assert.doesNotMatch(html, /href="[^"]*(?:sssalud|anses|constancia-cuil)/i);
      }
      const h = harness(module);
      await h.submit(value);
      assert.match(h.elements.dqResult.textContent, /Consulta temporalmente no disponible/);
      assert.match(h.elements.dqResult.textContent, /Todavía no está habilitada/);
      assert.equal(h.elements.dqResult.children.some(node => node.tagName === 'A'), false);
      h.context.DattaApi.enabled = () => true;
      for (const code of ['proveedor_sin_configurar', 'limite_diario', 'cupo_agotado', 'solicitud_duplicada', 'dni_ambiguo']) {
        h.context.DattaApi.request = async () => { throw Object.assign(Error(), {code}); };
        await h.submit(value);
        assert.equal(h.elements.dqResult.dataset.type, 'error');
        assert.doesNotMatch(h.elements.dqResult.textContent, /ANSES|DNRPA|constancia|https?:/i);
        assert.equal(h.elements.dqResult.children.some(node => node.tagName === 'A'), false);
        if (code === 'limite_diario') {
          assert.match(h.elements.dqResult.textContent, /mañana/);
          assert.doesNotMatch(h.elements.dqResult.textContent, /minutos/);
        }
      }
    }
  });

  await test('IMEI corrige Xiaomi y nunca supone estado de bloqueo', async () => {
    const h = harness('imei', {DattaTac: {lookup: async () => ({brand: 'XAIOMI', model: 'Xiaomi, Xiaomi Redmi de prueba', source: 'NO MOSTRAR'})}});
    await h.submit('490154203237518');
    assert.equal(h.elements.dqResult.dataset.type, 'success');
    assert.deepEqual(fields(h.elements.dqResult), [['Formato de IMEI: ', 'Válido'], ['Marca: ', 'Xiaomi'],
      ['Modelo: ', 'Xiaomi Redmi de prueba'], ['Estado de bloqueo: ', 'No verificado']]);
    assert.doesNotMatch(h.elements.dqResult.textContent, /Fuente:|NO MOSTRAR/);
    await h.submit('490154203237519');
    assert.equal(h.elements.dqResult.dataset.type, 'error');
  });

  await test('TAC consulta archivos relativos locales sin CDN', async () => {
    const h = harness(); const urls = [];
    h.context.fetch = async url => { urls.push(url); return json(url.endsWith('config.json') ? {local_json: true} : {'35104463': ['Apple', 'Equipo de prueba']}); };
    runScript(h.context, 'otros-servicios/imei/js/tac-lookup.js');
    const result = await h.context.DattaTac.lookup('35104463');
    assert.equal(result.model, 'Equipo de prueba');
    assert(urls.every(url => url.startsWith('./data/')));
  });

  await test('prefijos muestra campos por código y por localidad', async () => {
    const h = harness('prefijos', {fetch: async () => json([{codigo: '11', localidad: 'AMBA', provincia: 'Buenos Aires'},
      {codigo: '351', localidad: 'Córdoba', provincia: 'Córdoba'}])});
    await h.submit('011');
    assert.deepEqual(fields(h.elements.dqResult), [['Código de área: ', '11'], ['Área cabecera: ', 'AMBA'], ['Provincia: ', 'Buenos Aires']]);
    await h.submit('Córdoba');
    const list = h.elements.dqResult.children.find(element => element.tagName === 'UL');
    assert.deepEqual(fields(list.children[0]), [['Código de área: ', '351'], ['Área cabecera: ', 'Córdoba'], ['Provincia: ', 'Córdoba']]);
    assert.doesNotMatch(h.elements.dqResult.textContent, /Fuente:|SHA-256|base local/i);
  });

  await test('cotizaciones presenta compra, venta y fecha en filas', async () => {
    const h = harness('dolar', {fetch: async () => json([{casa: 'oficial', compra: 100, venta: 110, fechaActualizacion: '2026-01-01T12:00:00.000Z'}])});
    for (let i = 0; i < 8 && h.elements.dqQuotes.children.length === 0; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.elements.dqQuotes.children.length, 1);
    const rows = fields(h.elements.dqQuotes.children[0]);
    assert.deepEqual(rows.map(row => row[0]), ['Compra: ', 'Venta: ', 'Actualizado: ']);
    assert.doesNotMatch(h.elements.dqQuotes.textContent + h.elements.dqUpdated.textContent, /DolarApi|Fuente:/);
  });

  await test('cliente API real funciona sin sitekey ni widget y envía requestId automático', async () => {
    let request;
    const requestId = '11111111-1111-4111-8111-111111111111';
    const h = harness(null, {DATTA_API_BASE: 'http://localhost:9999/api',
      DATTA_API_SERVICES: ['cuil', 'radicacion'],
      crypto: {randomUUID: () => requestId},
      fetch: async (url, options) => { request = {url, options}; return json({error: 'dni_ambiguo'}, 409); }});
    runScript(h.context, 'otros-servicios/comun/api-client.js');
    assert.equal(h.context.DattaApi.enabled('cuil'), true);
    assert.equal(h.context.DattaApi.enabled('prestadores'), false);
    await assert.rejects(h.context.DattaApi.request('cuil', {dni: '12345678'}), error => error.code === 'dni_ambiguo' && error.status === 409);
    assert.equal(request.url, 'http://localhost:9999/api/cuil');
    assert.deepEqual(JSON.parse(request.options.body), {dni: '12345678', requestId});
    assert.equal(request.options.credentials, 'omit');
    assert.equal(h.elements.dqForm.children.length, 0, 'No se crea un widget de verificación');
    assert.equal(h.context.document.head.children.length, 0, 'No se carga un script de terceros');
    assert.deepEqual(h.createdTags, [], 'El cliente no crea elementos adicionales');
    assert.equal(h.context.DATTA_TURNSTILE_SITE_KEY, undefined);
    assert.equal(h.context.turnstile, undefined);
  });

  await test('patentes: base abierta ampliada, coincidencias exactas y cobertura', async () => {
    const original=JSON.parse(fs.readFileSync(path.join(root,'otros-servicios/informacion-patentes/data/transporte-escolar.json'),'utf8'));
    const expanded=JSON.parse(fs.readFileSync(path.join(root,'otros-servicios/informacion-patentes/data/vehiculos-ampliados.json'),'utf8'));
    const regional=JSON.parse(fs.readFileSync(path.join(root,'otros-servicios/informacion-patentes/data/vehiculos-regionales.json'),'utf8'));
    const ids=['cordoba-taxis','cordoba-remises','caba-historico','salta-amt','caba-colectivos'];
    const plates=new Set(Object.keys(original.registros));
    for(const id of ids){
      const entries=Object.entries(expanded.fuentes[id].registros);
      assert.ok(entries.length>100);
      for(const [p,row] of entries){
        assert.match(p,/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/);
        assert.equal(row.length,4);assert.ok(row.every(v=>typeof v==='string'));plates.add(p);
      }
    }
    assert.equal(plates.size,15790);
    assert.ok(Object.values(original.registros).every(v=>Object.keys(v).every(k=>['marca','modelo','anio','fuente'].includes(k))));
    for (const src of Object.values(regional.fuentes)) {
      for (const [p, row] of Object.entries(src.registros)) {
        assert.match(p, /^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/);
        assert.equal(row.length, 4); plates.add(p);
      }
    }
    assert.equal(plates.size, 17803);
    const local = new Map([
      ['transporte-escolar', original], ['vehiculos-ampliados', expanded], ['vehiculos-regionales', regional]
    ]);
    for (const name of ['vehiculos-arba', 'vehiculos-federales', 'vehiculos-consultados', 'vehiculos-entrerrianos', 'vehiculos-publicaciones', 'vehiculos-vpgn']) {
      const data = JSON.parse(fs.readFileSync(path.join(root, 'otros-servicios/informacion-patentes/data', name + '.json'), 'utf8'));
      assert.equal(data.schema, 3);
      for (const source of Object.values(data.fuentes)) {
        assert.ok(source.nombre && source.fecha && source.url);
        for (const [plate, row] of Object.entries(source.registros)) {
          assert.match(plate, /^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/);
          assert.equal(row.length, 4);
          assert.ok(row.every(value => typeof value === 'string'));
          plates.add(plate);
        }
      }
      local.set(name, data);
    }
    const {segmentoAutomotor} = require('../otros-servicios/informacion-patentes/js/padrones.mjs');
    for (let shard = 0; shard < 10; shard++) {
      const name = 'arba-historico/' + shard;
      const data = JSON.parse(fs.readFileSync(path.join(root, 'otros-servicios/informacion-patentes/data', name + '.json'), 'utf8'));
      for (const fuente of Object.values(data.fuentes)) {
        for (const [p, row] of Object.entries(fuente.registros)) {
          assert.equal(segmentoAutomotor(p),shard);
          assert.equal(row.length,4); assert.equal(row[3],'');
          assert.ok(row[0] && row[1]); plates.add(p);
        }
      }
      local.set(name,data);
    }
    assert.equal(plates.size, 113547);
    const descargados = [];
    const h=harness('informacion-patentes',{fetch:async url=>{
      const name = url.match(/data\/([a-z0-9/-]+)\.json/)[1];
      descargados.push(name);
      assert.ok(local.has(name));
      return json(local.get(name));
    }});
    await h.submit('cqk-929');
    assert.deepEqual(fields(h.elements.dqResult).slice(0,5).map(row => row[1]),
      ['CQK929','RENAULT','MEGANE RT DT BIC','No informado','1999']);
    assert.deepEqual(descargados.filter(n => n.startsWith('arba-historico/')),['arba-historico/9']);
    await h.submit('NTB 460');
    assert.deepEqual(fields(h.elements.dqResult).slice(1,5).map(row => row[1]),['TOYOTA','ETIOS XLS 1.5 M/T','No informado','2014']);
    assert.match(h.elements.dqResult.textContent,/Herbo Express/);
    await h.submit('AA005JH');
    assert.deepEqual(fields(h.elements.dqResult).slice(1,5).map(row => row[1]),['FORD','FOCUS','4P 2.0L N MT SE','No informado']);
    assert.match(h.elements.dqResult.textContent,/detalle según ARBA/);
    await h.submit('AA039XO');
    assert.ok(fields(h.elements.dqResult).some(row => row[0] === 'Año de fabricación: ' && row[1] === '2016'));
    await h.submit('AG051OI');
    assert.deepEqual(fields(h.elements.dqResult).slice(1,5).map(row => row[1]),
      ['TOYOTA','ETIOS','X1.5 6M/T','2023']);
    await h.submit('AD946XK');
    assert.deepEqual(fields(h.elements.dqResult).slice(1,5).map(row => row[1]),
      ['TOYOTA','HILUX','4X4 D/C SRX 2.8 TDI 6 A/T','No informado']);
    for(const id of ids){
      const source=expanded.fuentes[id].registros;
      const plate=Object.keys(source).find(p=>!Object.hasOwn(original.registros,p)&&ids.filter(i=>i!==id).every(i=>!Object.hasOwn(expanded.fuentes[i].registros,p)));
      if(!plate)continue;
      const row=source[plate];
      await h.submit(plate.toLowerCase());
      assert.equal(h.elements.dqResult.children[0].textContent,'Datos básicos del vehículo');
      const f=fields(h.elements.dqResult);
      assert.deepEqual(f[0],['Patente: ',plate]);
      assert.equal(f[1][1],row[0]||'No informado');
      assert.equal(f[2][1],row[1]||'No informado');
      assert.equal(f[3][1],row[2]||'No informado');
      assert.equal(f[4][1],row[3]||'No informado');
      if(id==='caba-colectivos')assert.equal(f[2][0],'Modelo del chasis: ');
      if(id.startsWith('cordoba-'))assert.match(h.elements.dqResult.textContent,/histórico/);
    }
    const schoolPlate=Object.keys(original.registros)[0];
    await h.submit(schoolPlate);assert.equal(h.elements.dqResult.children[0].textContent,'Datos básicos del vehículo');
    const absent=['ZZ000ZZ','ZZ999ZZ','ZZZ000'].find(p=>!plates.has(p));assert.ok(absent);
    await h.submit(absent);assert.match(h.elements.dqResult.textContent,/Sin datos en las fuentes disponibles/);
    await h.submit('A123BCD');assert.match(h.elements.dqResult.textContent,/cobertura de autos y motos es parcial/);
    await h.submit('A 302 ISV');assert.match(h.elements.dqResult.textContent,/HONDA/);assert.match(h.elements.dqResult.textContent,/TRX 420FM/);
    assert.match(h.elements.dqResult.textContent,/Inventario 2026/);
    await h.submit('invalida!');assert.match(h.elements.dqResult.textContent,/Patente no válida/);
  });
  await test('patentes: una fuente fuera de servicio no oculta resultados disponibles', async () => {
    const original={schema:1,fuentes:[{id:0}],registros:{ABC123:{marca:'MARCA ESCOLAR',modelo:'',anio:'2015',fuente:0}}};
    const h=harness('informacion-patentes',{fetch:async url=>{if(url.includes('vehiculos-ampliados'))throw Error('offline');return json(original);}});
    await h.submit('ABC123');assert.match(h.elements.dqResult.textContent,/MARCA ESCOLAR/);assert.match(h.elements.dqResult.textContent,/Una de las bases no pudo cargarse/);
    await h.submit('ABC124');assert.match(h.elements.dqResult.textContent,/Base técnica temporalmente no disponible/);
  });
  await test('patentes: conflicto de datos no mezcla marcas, modelos y años', async () => {
    const original={schema:1,fuentes:[{id:0}],registros:{ABC123:{marca:'MARCA A',modelo:'',anio:'2015',fuente:0}}};
    const sources=Object.fromEntries(['cordoba-taxis','cordoba-remises','caba-historico','salta-amt','caba-colectivos'].map(id=>[id,{registros:{}}]));
    sources['salta-amt'].registros.ABC123=['MARCA B','MODELO B','','2020'];
    const expanded={schema:2,fuentes:sources};
    const h=harness('informacion-patentes',{fetch:async url=>json(url.includes('vehiculos-ampliados')?expanded:original)});
    await h.submit('ABC123');
    const f=fields(h.elements.dqResult);
    assert.deepEqual(f[1],['Marca: ','MARCA B']);
    assert.deepEqual(f[2],['Modelo: ','MODELO B']);
    assert.deepEqual(f[4],['Año: ','2020']);
    assert.match(h.elements.dqResult.textContent,/Otra fuente con diferencias/);
    assert.match(h.elements.dqResult.textContent,/MARCA A/);
  });
  await test('patentes: error de ambas bases se distingue de falta de coincidencias', async () => {
    const h=harness('informacion-patentes',{fetch:async()=>{throw Error('offline');}});
    await h.submit('ABC123');assert.match(h.elements.dqResult.textContent,/Base técnica temporalmente no disponible/);
  });
  await test('patentes: conector habilitado conserva prioridad y recurre a datos abiertos', async () => {
    const fixture={schema:1,fuentes:[{id:0}],registros:{ABC123:{marca:'MARCA DE PRUEBA',modelo:'MODELO DE PRUEBA',anio:'2015',fuente:0}}};
    const sources=Object.fromEntries(['cordoba-taxis','cordoba-remises','caba-historico','salta-amt','caba-colectivos'].map(id=>[id,{registros:{}}]));
    let remote=true, localCalls=0;
    const h=harness('informacion-patentes',{fetch:async url=>{localCalls++;return json(url.includes('vehiculos-ampliados')?{schema:2,fuentes:sources}:fixture);},DattaApi:{enabled:()=>true,request:async()=>{if(!remote)throw Object.assign(Error(),{code:'patente_sin_datos'});return {verificado:true,patente:'ABC123',marca:'MARCA API',modelo:'MODELO API',version:'VERSIÓN API',anio:2020};}}});
    await h.submit('ABC123');assert.match(h.elements.dqResult.textContent,/MARCA API/);
    assert.equal(localCalls,0);
    remote=false;await h.submit('ABC123');assert.match(h.elements.dqResult.textContent,/MARCA DE PRUEBA/);
  });

  console.log('\n' + passed + ' pruebas de frontend aprobadas.');
})().catch(error => { console.error(error); process.exitCode = 1; });
