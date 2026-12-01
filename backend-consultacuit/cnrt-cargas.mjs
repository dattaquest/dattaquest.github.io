// Interfaz pública de la CNRT. La sesión se limita a las tres solicitudes de un dominio.
const origin = 'https://consultapme.cnrt.gob.ar';
const formUrl = origin + '/vehiculos_habilitados';
const carPlate = /^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/;
const gridHeaders = [
  'Dominio', 'Modelo', 'Paut', 'T. Doc', 'Nro. Doc', 'Pais', 'Chasis Nro',
  'Cant Ejes', 'Tipo Vehiculo', 'Chasis Marca', 'Tipo Carroceria', 'Permisos'
];
const tokenPattern = /^[A-Za-z0-9_-]{16,200}$/;
const makePattern = /^[\p{L}\d][\p{L}\d &.()-]{1,46}$/u;
const fail = (code = 'respuesta_no_verificada', status = 502) =>
  Object.assign(new Error(code), {code, status});

async function readLimited(response, type, limit) {
  if (!response.ok) throw fail('servicio_no_disponible', 503);
  if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== type ||
      Number(response.headers.get('content-length')) > limit || !response.body) {
    await response.body?.cancel();
    throw fail();
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let size = 0;
  let content = '';
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return content + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw fail();
      }
      content += decoder.decode(value, {stream: true});
    }
  } finally {
    reader.releaseLock();
  }
}

function sessionCookie(headers) {
  const cookies = typeof headers.getAll === 'function' ? headers.getAll('Set-Cookie')
    : typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [headers.get('set-cookie') || ''];
  const sessions = new Set();
  for (const cookie of cookies) {
    const match = /(?:^|,\s*)(PHPSESSID=[A-Za-z0-9,-]{8,128})(?=;|,\s|$)/.exec(cookie);
    if (match) sessions.add(match[1]);
  }
  if (sessions.size > 1) throw fail();
  return [...sessions][0];
}

function formToken(html) {
  const form = /<form\b[^>]{0,1500}\baction="\/vehiculos_habilitados"[^>]*>([\s\S]*?)<\/form>/i.exec(html)?.[1];
  if (!form || /captcha|turnstile|type=["']password["']/i.test(form)) throw fail();
  const inputs = form.match(/<input\b[^>]{0,1200}>/gi) || [];
  const hidden = inputs.filter(tag => /\btype="hidden"/i.test(tag) && /\bname="vehiculos_habilitados\[_token\]"/.test(tag));
  const token = hidden.length === 1 && /\bvalue="([^"]+)"/.exec(hidden[0])?.[1];
  if (!token || !tokenPattern.test(token)) throw fail();
  return token;
}

function locateGrid(html, plate, formFields) {
  const headers = [...(html.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1] || '')
    .matchAll(/<th\b[^>]*>\s*([^<>]+?)\s*<\/th>/gi)].map(match => match[1].trim());
  if (headers.join('|') !== gridHeaders.join('|') || !html.includes('Dominio: ' + plate + '</span>')) throw fail();
  const declaration = /\bvar\s+\$options\s*=\s*(\{[^<>{}]{1,3400}\})\s*;/.exec(html);
  if (!declaration) throw fail();
  const address = JSON.parse(declaration[1]).sAjaxSource;
  if (typeof address !== 'string' || !address.startsWith('/vehiculo_cargas/grid?')) throw fail();
  const url = new URL(address, origin);
  if (url.origin !== origin || url.pathname !== '/vehiculo_cargas/grid' || url.hash) throw fail();
  const expected = Object.entries(formFields).map(([key, val]) => ['data[' + key + ']', val]);
  if ([...url.searchParams].length !== expected.length ||
      expected.some(([key, val]) => url.searchParams.get(key) !== val)) throw fail();
  const tableFields = {sEcho: '1', iColumns: '12', sColumns: ','.repeat(11), iDisplayStart: '0',
    iDisplayLength: '10', iSortCol_0: '0', sSortDir_0: 'asc', iSortingCols: '1'};
  for (const [key, value] of Object.entries(tableFields)) url.searchParams.set(key, value);
  for (let index = 0; index < gridHeaders.length; index++) {
    url.searchParams.set('mDataProp_' + index, String(index));
    url.searchParams.set('bSortable_' + index, 'true');
  }
  return url;
}

function vehicleFromGrid(data, plate) {
  if (!data || !Array.isArray(data.aaData) || String(data.sEcho) !== '1') throw fail();
  const rows = data.aaData;
  if (String(data.iTotalDisplayRecords) !== String(rows.length) ||
      String(data.iTotalRecords) !== String(rows.length) || rows.length > 1) throw fail();
  if (!rows.length) return null;
  const [row] = rows;
  if (!Array.isArray(row) || row.length < gridHeaders.length || typeof row[0] !== 'string' ||
      row[0].trim() !== plate || typeof row[5] !== 'string' || row[5].trim() !== 'AR') throw fail();
  const marcaChasis = typeof row[9] === 'string' ? row[9].trim() : '';
  const year = typeof row[1] === 'string' || typeof row[1] === 'number' ? String(row[1]).trim() : '';
  if (!makePattern.test(marcaChasis) || !/\p{L}/u.test(marcaChasis) ||
      /^(?:SIN (?:DATOS?|MARCA|INFORMAR)|NO (?:INFORMA(?:DO)?|REGISTRA)|DESCONOCID[AO]|S\.?D\.?)$/i.test(marcaChasis) ||
      !/^\d{4}$/.test(year) || Number(year) < 1886 || Number(year) > new Date().getUTCFullYear() + 1) throw fail();
  return {patente: plate, marcaChasis, anioModeloChasis: Number(year)};
}

export async function consultarCargasCNRT({patente, fetchImpl = fetch, signal}) {
  if (typeof patente !== 'string' || !carPlate.test(patente)) throw fail('dato_invalido', 400);
  const deadline = AbortSignal.timeout(12000);
  const activeSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  let cookie;
  let stage = 'formulario';
  let http = 0;
  async function request(url, init = {}) {
    const headers = new Headers(init.headers);
    if (cookie) headers.set('Cookie', cookie);
    http = 0;
    const response = await fetchImpl(url, {...init, headers, redirect: 'manual', signal: activeSignal, cache: 'no-store'});
    http = response.status;
    if (response.redirected || (http >= 300 && http < 400)) {
      await response.body?.cancel();
      throw fail();
    }
    cookie = sessionCookie(response.headers) || cookie;
    return response;
  }
  try {
    const landing = await request(formUrl);
    const form = await readLimited(landing, 'text/html', 64 * 1024);
    stage = 'sesion';
    if (!cookie) throw fail();
    stage = 'campos';
    const fields = {tipoTransporte: 'ca', dominio: patente, empresaNro: '', paut: '', 'Enviar consulta': '', _token: formToken(form)};
    const body = new URLSearchParams(Object.entries(fields).map(([key, val]) => ['vehiculos_habilitados[' + key + ']', val]));
    stage = 'consulta';
    const listing = await request(formUrl, {method: 'POST', body, headers: {Referer: formUrl}});
    const html = await readLimited(listing, 'text/html', 64 * 1024);
    stage = 'tabla';
    const grid = locateGrid(html, patente, fields);
    stage = 'filas';
    const rows = await request(grid, {headers: {Referer: formUrl, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'}});
    const data = JSON.parse(await readLimited(rows, 'application/json', 32 * 1024));
    stage = 'identificacion';
    return vehicleFromGrid(data, patente);
  } catch (error) {
    // Registrar sólo etapas y códigos. Las URLs de grilla contienen el token del formulario.
    if (fetchImpl === fetch) console.warn('CNRT cargas', stage, http);
    if (error?.status && ['respuesta_no_verificada', 'servicio_no_disponible'].includes(error.code)) throw error;
    if (error instanceof SyntaxError || error instanceof TypeError && error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') throw fail();
    throw fail('servicio_no_disponible', 503);
  }
}
