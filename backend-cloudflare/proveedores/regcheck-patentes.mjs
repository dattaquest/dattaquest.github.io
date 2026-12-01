import {carPlate, normalizarPatente, text} from '../../otros-servicios/informacion-patentes/js/padrones.mjs';

const endpoint = 'https://www.regcheck.org.uk/api/reg.asmx/CheckArgentina';
const failure = (code, status) => Object.assign(new Error(code), {code, status});
const invalid = () => failure('respuesta_no_verificada', 502);
const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};

function readVehicle(xml) {
  // El método HTTP POST de ASMX envuelve vehicleJson en Vehicle, a diferencia de SOAP.
  const match = /^\s*(?:<\?xml[^?]*\?>\s*)?<Vehicle\s+xmlns=["']http:\/\/regcheck\.org\.uk["']\s*>\s*<vehicleJson>([^<]*)<\/vehicleJson>\s*(?:<vehicleData(?:\s*\/\s*>|>[\s\S]*<\/vehicleData>)\s*)?<\/Vehicle>\s*$/.exec(xml);
  if (!match || xml.includes('<!')) throw invalid();
  const json = match[1].replace(/&([^;]*);/g, (_, ref) => {
    if (Object.hasOwn(entities, ref)) return entities[ref];
    const hex = /^#x[\da-f]+$/i.test(ref);
    if (!hex && !/^#\d+$/.test(ref)) throw invalid();
    const n = Number.parseInt(ref.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isSafeInteger(n) || n > 0x10ffff || n < 1 || (n >= 0xd800 && n <= 0xdfff)) throw invalid();
    return String.fromCodePoint(n);
  });
  let vehicle;
  try { vehicle = JSON.parse(json); } catch { throw invalid(); }
  if (!vehicle || typeof vehicle !== 'object' || Array.isArray(vehicle)) throw invalid();
  return vehicle;
}

function description(value) {
  const raw = typeof value === 'string' ? value : value?.CurrentTextValue;
  return typeof raw === 'string' && !/[\u0000-\u001f\u007f]/.test(raw) ? text(raw) || null : null;
}

export async function consultarRegCheck({patente, apiKey, fetchImpl = fetch, signal} = {}) {
  if (typeof patente !== 'string' || !carPlate.test(patente)) throw failure('dato_invalido', 400);
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]+$/.test(apiKey.trim())) throw failure('proveedor_sin_configurar', 503);
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST', headers: {Accept: 'text/xml', 'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({RegistrationNumber: patente, username: apiKey.trim()}),
      signal, redirect: 'error', cache: 'no-store'
    });
  } catch { throw failure('servicio_no_disponible', 503); }
  if (response.redirected) throw invalid();
  if ([401, 403].includes(response.status)) throw failure('proveedor_no_autorizado', 503);
  if (response.status === 402) throw failure('cupo_agotado', 503);
  if (response.status === 429) throw failure('limite_consultas', 429);
  if (response.status >= 500) throw failure('servicio_no_disponible', 503);
  const type = response.headers.get('Content-Type') || '';
  if (response.status !== 200 || !/^(?:text|application)\/xml\b/i.test(type)) throw invalid();
  let xml;
  try { xml = await response.text(); } catch { throw failure('servicio_no_disponible', 503); }
  const vehicle = readVehicle(xml);
  // La ficha oficial es la respuesta sincrónica a un único dominio y normalmente no lo repite.
  for (const key of ['RegistrationNumber', 'registrationNumber', 'Plate', 'plate']) {
    if (Object.hasOwn(vehicle, key) && normalizarPatente(vehicle[key]) !== patente) throw invalid();
  }
  const marca = description(vehicle.CarMake) || description(vehicle.MakeDescription);
  const modelo = description(vehicle.CarModel) || description(vehicle.ModelDescription);
  if (!marca || !modelo) throw invalid();
  // RegistrationYear es año de primera inscripción. La API argentina tampoco separa la versión.
  return {verificado: true, patente, marca, modelo, version: null, anio: null};
}
