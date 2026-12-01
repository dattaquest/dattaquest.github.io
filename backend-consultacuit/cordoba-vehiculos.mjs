import {validPlate} from '../otros-servicios/informacion-patentes/js/padrones.mjs';

// Fuente del botón Buscar y de la columna «Dominio colocado» del portal público de Córdoba.
const url = 'https://www.justiciacordoba.gob.ar/justiciacordoba/Servicios/VehiculosSecuestrados.aspx/Search';
const brand = /^(MERCEDES[ -]BENZ|ALFA ROMEO|LAND ROVER|DS AUTOMOBILES|MASSEY FERGUSON|NEW HOLLAND|HARLEY[ -]DAVIDSON|ROYAL ENFIELD|VOLKSWAGEN|CHEVROLET|CHRYSLER|CITRO[EË]N|RENAULT TRUCKS|RENAULT|PEUGEOT|FORD|FIAT|AUDI|BMW|VOLVO|IVECO|TOYOTA|NISSAN|HONDA|SUZUKI|DODGE|JEEP|RAM|MITSUBISHI|KIA|ISUZU|HYUNDAI|KAWASAKI|BAJAJ|GILERA|GUERRERO|ZANELLA|CORVEN|MOTOMEL|MONDIAL|KELLER|YAMAHA|KYMCO|BETA|SIAM|OPEL|LADA|IKA|GMC|CHERY|SEAT|SUBARU|DAEWOO|DAIHATSU)(?= |$)/i;
const technicalText = /^[\p{L}\p{N}][\p{L}\p{N} .,+/'’()–-]{0,120}$/u;
const embeddedIdentifier = /(?:\b(?:DOMINIO|PATENTE|CHASIS|SERIE|MOTOR|LEGAJO|DNI|CUIT|DEPOSITARIO|POLIC[IÍ]A|TITULAR)\b|\b[A-Z0-9]{12,}\b|\d{6,}|\b(?:[A-Z]{3}-?\d{3}|[A-Z]{2}-?\d{3}-?[A-Z]{2}|\d{3}-?[A-Z]{3}|[A-Z]-?\d{3}-?[A-Z]{3})\b)/i;
const maxBytes = 64 * 1024;
const invalidResponse = () => failure('respuesta_no_verificada', 502);
function failure(code, status) {
  return Object.assign(new Error(code), {code, status});
}

// Windows-1252 es la codificación declarada por el origen. Workers garantiza TextDecoder UTF-8.
function decodeLegacy(bytes) {
  const punctuation = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) {
    text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  }
  return text.replace(/[\x80-\x9f]/g, char => punctuation[char.charCodeAt(0) - 128]);
}

async function readJson(response) {
  const mime = response.headers.get('Content-Type') || '';
  if (!/^application\/json(?:\s*;|$)/i.test(mime) || !response.body) throw invalidResponse();
  if (Number(response.headers.get('Content-Length')) > maxBytes) throw invalidResponse();
  const charset = (mime.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] || 'utf-8').toLowerCase();
  if (!['utf-8', 'utf8', 'windows-1252', 'iso-8859-1'].includes(charset)) throw invalidResponse();
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw invalidResponse();
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = charset.startsWith('utf')
      ? new TextDecoder('utf-8', {fatal: true}).decode(bytes)
      : decodeLegacy(bytes);
    return JSON.parse(text);
  } catch {
    throw invalidResponse();
  } finally {
    reader.releaseLock();
  }
}

export async function consultarCordoba({patente, fetchImpl = fetch, signal} = {}) {
  if (typeof patente !== 'string' || !validPlate.test(patente)) throw failure('dato_invalido', 400);
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      redirect: 'manual',
      cache: 'no-store',
      signal: signal ?? AbortSignal.timeout(5000),
      headers: {Accept: 'application/json', 'Content-Type': 'application/json; charset=utf-8'},
      body: JSON.stringify({
        idModelo: '', dominio: patente, dominioLey8550: '',
        pageSize: 10, pageIndex: 0, sortColumn: null, sortDirection: 'asc'
      })
    });
  } catch {
    throw failure('servicio_no_disponible', 503);
  }
  if (response.redirected) throw invalidResponse();
  if (response.status === 429) throw failure('limite_consultas', 429);
  if (response.status >= 500 || response.status === 403) throw failure('servicio_no_disponible', 503);
  if (response.status !== 200) throw invalidResponse();
  const envelope = (await readJson(response))?.d;
  if (envelope?.IsSuccess !== true || !Array.isArray(envelope.ObjectData)) throw invalidResponse();
  const rows = envelope.ObjectData;
  // Una página llena no descarta registros contradictorios en una siguiente página.
  if (rows.length >= 10) throw invalidResponse();
  const descriptions = new Set();
  for (const row of rows) {
    if (!row || typeof row.Dominio !== 'string') throw invalidResponse();
    if (row.Dominio.trim().toUpperCase() !== patente) continue;
    if (typeof row.Modelo !== 'string' || !technicalText.test(row.Modelo.trim())) throw invalidResponse();
    const description = row.Modelo.trim().replace(/ +/g, ' ').toUpperCase();
    if (embeddedIdentifier.test(description)) throw invalidResponse();
    descriptions.add(description);
  }
  if (!descriptions.size) throw failure('patente_sin_datos', 404);
  if (descriptions.size !== 1) throw invalidResponse();
  const [description] = descriptions;
  const marca = description.match(brand)?.[0];
  if (!marca) throw invalidResponse();
  return {
    verificado: true, patente, marca, modelo: description.slice(marca.length).trim() || null,
    version: null, anio: null
  };
}
