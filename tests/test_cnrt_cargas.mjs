import assert from 'node:assert/strict';
import {test} from 'node:test';
import {consultarCargasCNRT} from '../backend-consultacuit/cnrt-cargas.mjs';

const plate = 'AE351IV';
const token = 'token_de_formulario_de_prueba_123';
const endpoint = 'https://consultapme.cnrt.gob.ar/vehiculos_habilitados';
const session = 'PHPSESSID=sesiondeensayo';
const headers = ['Dominio', 'Modelo', 'Paut', 'T. Doc', 'Nro. Doc', 'Pais', 'Chasis Nro',
  'Cant Ejes', 'Tipo Vehiculo', 'Chasis Marca', 'Tipo Carroceria', 'Permisos'];
const response = (content, type, extra = {}) => new Response(content, {headers: {'Content-Type': type, ...extra}});
const example = [plate + '\n', '2020', null, null, null, 'AR', null, null, null, 'SCANIA', null, null, null];
const grid = (rows, overrides = {}) => ({sEcho: 1, aaData: rows, iTotalDisplayRecords: String(rows.length), iTotalRecords: String(rows.length), ...overrides});

function mockServer({data = grid([example]), changeForm = x => x, changeListing = x => x, gridResponse, check, withCookie = true} = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    const address = new URL(url);
    calls.push(address.pathname);
    assert.equal(options.redirect, 'manual');
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(address.origin, new URL(endpoint).origin);
    if (calls.length === 1) {
      assert.equal(options.headers.has('cookie'), false);
      return response(changeForm('<form method="post" action="/vehiculos_habilitados"><input name="vehiculos_habilitados[_token]" type="hidden" value="' + token + '"></form>'),
        'text/html; charset=UTF-8', withCookie ? {'Set-Cookie': session + '; Path=/; HttpOnly'} : {});
    }
    assert.equal(options.headers.get('cookie'), session);
    if (calls.length === 2) {
      assert.equal(options.method, 'POST');
      assert.equal(options.body.get('vehiculos_habilitados[dominio]'), plate);
      assert.equal(options.body.get('vehiculos_habilitados[tipoTransporte]'), 'ca');
      assert.equal(options.body.get('vehiculos_habilitados[_token]'), token);
      const filters = new URLSearchParams();
      for (const [field, v] of options.body) filters.append(field.replace('vehiculos_habilitados', 'data'), v);
      const declaration = JSON.stringify({sAjaxSource: '/vehiculo_cargas/grid?' + filters});
      const listing = '<span>Dominio: ' + plate + '</span><table><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') +
        '</tr></thead></table><script>var $options = ' + declaration + ';</script>';
      return response(changeListing(listing), 'text/html; charset=utf-8');
    }
    assert.equal(calls.length, 3);
    assert.equal(address.pathname, '/vehiculo_cargas/grid');
    assert.equal(address.searchParams.get('data[dominio]'), plate);
    assert.equal(address.searchParams.get('iDisplayLength'), '10');
    assert.equal(address.searchParams.get('iDisplayStart'), '0');
    assert.equal(options.headers.get('x-requested-with'), 'XMLHttpRequest');
    check?.();
    return gridResponse || response(JSON.stringify(data), 'application/json');
  };
  return {calls, fetchImpl};
}

test('devuelve las tres propiedades de chasis asignando una sesión efímera a cada consulta', async () => {
  for (let i = 0; i < 2; i++) {
    const {calls, fetchImpl} = mockServer();
    assert.deepEqual(await consultarCargasCNRT({patente: plate, fetchImpl}), {patente: plate, marcaChasis: 'SCANIA', anioModeloChasis: 2020});
    assert.equal(calls.length, 3);
  }
});
test('sólo una tabla vacía y confirmada representa una consulta sin coincidencias', async () => {
  const {fetchImpl} = mockServer({data: grid([])});
  assert.equal(await consultarCargasCNRT({patente: plate, fetchImpl}), null);
});

for (const [name, mutate] of [
  ['otra patente', r => {r[0] = 'AE351IW';}],
  ['dominio parcial o con HTML', r => {r[0] = '<b>AE351IV</b>';}],
  ['dominio de otro país', r => {r[5] = 'BR';}],
  ['año ausente', r => {r[1] = '';}],
  ['año fuera de rango', r => {r[1] = '2999';}],
  ['marca con HTML', r => {r[9] = '<b>SCANIA</b>';}],
  ['marca ausente', r => {r[9] = 'SIN INFORMAR';}],
  ['año con texto de otra columna', r => {r[1] = '2020 SCANIA';}],
]) {
  test('rechaza ' + name, async () => {
    const row = [...example];
    mutate(row);
    const {fetchImpl} = mockServer({data: grid([row])});
    await assert.rejects(consultarCargasCNRT({patente: plate, fetchImpl}), {code: 'respuesta_no_verificada'});
  });
}

for (const [name, settings, expected] of [
  ['dos coincidencias', {data: grid([example, example])}, 'respuesta_no_verificada'],
  ['resultado paginado incompleto', {data: grid([example], {iTotalRecords: 2, iTotalDisplayRecords: 2})}, 'respuesta_no_verificada'],
  ['país y columnas sin verificar', {changeListing: s => s.replace('<th>Pais</th>', '<th>Desconocido</th>')}, 'respuesta_no_verificada'],
  ['cambio del dominio de búsqueda', {changeListing: s => s.replace('data%5Bdominio%5D=AE351IV', 'data%5Bdominio%5D=')}, 'respuesta_no_verificada'],
  ['origen de grilla inesperado', {changeListing: s => s.replace('/vehiculo_cargas/grid?', 'https://example.invalid/vehiculo_cargas/grid?')}, 'respuesta_no_verificada'],
  ['sesión ausente', {withCookie: false}, 'respuesta_no_verificada'],
  ['formulario con verificación adicional', {changeForm: s => s.replace('</form>', '<div class="g-recaptcha"></div></form>')}, 'respuesta_no_verificada'],
  ['grilla HTML de error', {gridResponse: response('{}', 'text/html')}, 'respuesta_no_verificada'],
  ['JSON inválido', {gridResponse: response('no es json', 'application/json')}, 'respuesta_no_verificada'],
  ['cuerpo demasiado extenso aunque carece de Content-Length', {gridResponse: response(' '.repeat(35 * 1024), 'application/json')}, 'respuesta_no_verificada'],
  ['límite de consultas', {gridResponse: new Response('', {status: 429})}, 'servicio_no_disponible'],
]) {
  test('maneja ' + name, async () => {
    const {fetchImpl} = mockServer(settings);
    await assert.rejects(consultarCargasCNRT({patente: plate, fetchImpl}), {code: expected});
  });
}
test('rechaza dominios sin normalizar antes de abrir una sesión', async () => {
  let calls = 0;
  await assert.rejects(consultarCargasCNRT({patente: 'AE-351-IV', fetchImpl: () => {calls++;}}), {code: 'dato_invalido'});
  assert.equal(calls, 0);
});
test('propaga la cancelación al transporte sin incluir información de la sesión en el error', async () => {
  const signal = AbortSignal.abort();
  await assert.rejects(consultarCargasCNRT({patente: plate, signal, fetchImpl: async (_, init) => {
    assert.equal(init.signal.aborted, true);
    throw new Error('upstream URL con un token de sesión');
  }}), error => error.code === 'servicio_no_disponible' && error.message === 'servicio_no_disponible');
});

test('una redirección interrumpe la búsqueda antes de enviar datos al destino', async () => {
  let solicitudes = 0;
  const fetchImpl = async (_url, init) => {
    solicitudes++;
    assert.equal(init.redirect, 'manual');
    return new Response('', {status: 302, headers: {Location: 'https://destino.invalid/'}});
  };
  await assert.rejects(consultarCargasCNRT({patente: plate, fetchImpl}), {code: 'respuesta_no_verificada'});
  assert.equal(solicitudes, 1);
});

test('lee las cookies de cada encabezado con la interfaz de Workers', async () => {
  const {fetchImpl: upstream} = mockServer({});
  const fetchImpl = async (url, init) => {
    const res = await upstream(url, init);
    res.headers.getAll = name => {
      assert.equal(name, 'Set-Cookie');
      return res.headers.getSetCookie();
    };
    return res;
  };
  assert.equal((await consultarCargasCNRT({patente: plate, fetchImpl})).anioModeloChasis, 2020);
});
