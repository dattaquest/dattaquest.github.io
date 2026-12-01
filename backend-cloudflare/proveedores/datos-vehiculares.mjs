// Contratos de producción. Sólo se consultan los proveedores elegidos por el operador.
import {consultarRegCheck} from './regcheck-patentes.mjs';
import {consultarInformacionPatente} from './clasificar-patentes.mjs';
import {carPlate, validPlate, normalizarPatente, text, year} from '../../otros-servicios/informacion-patentes/js/padrones.mjs';

const fail = (code, status = 503) => Object.assign(new Error(code), {code, status});
const textField = value => typeof value === 'string' && !/[\u0000-\u001f\u007f]/.test(value) ? text(value) || null : null;
const technical = (plate, make, model, trim, modelYear) => {
  const vehicle = {verificado: true, patente: plate, marca: textField(make), modelo: textField(model),
    version: textField(trim), anio: Number(year(modelYear)) || null};
  if (!(vehicle.marca || vehicle.modelo || vehicle.version || vehicle.anio)) throw fail('respuesta_no_verificada', 502);
  return vehicle;
};
function checkPlates(expected, ...values) {
  const ids = values.filter(value => value != null);
  if (!ids.length || ids.some(value => normalizarPatente(value) !== expected)) throw fail('respuesta_no_verificada', 502);
}
async function fetchJson(url, {apiKey, fetchImpl, signal, body, authHeaders}, allow422 = false) {
  const headers = {'Accept': 'application/json', ...(authHeaders ?? {'Authorization': 'Bearer ' + apiKey})};
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetchImpl(url, {
    method: body ? 'POST' : 'GET', headers, signal, redirect: 'error', cache: 'no-store',
    ...(body ? {body: JSON.stringify(body)} : {})
  }).catch(() => {throw fail('servicio_no_disponible');});
  if (response.redirected) throw fail('respuesta_no_verificada', 502);
  if (response.status === 401 || response.status === 403) throw fail('proveedor_no_autorizado');
  if (response.status === 402) throw fail('cupo_agotado');
  if (response.status === 429) throw fail('limite_consultas', 429);
  if (response.status >= 500) throw fail('servicio_no_disponible');
  const readable = response.status === 200 || response.status === 404 || (allow422 && response.status === 422);
  if (!readable) throw fail('respuesta_no_verificada', 502);
  let data;
  try { data = await response.json(); } catch {throw fail('respuesta_no_verificada', 502);}
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.test === true || data.sandbox === true) throw fail('respuesta_no_verificada', 502);
  return {data, status: response.status};
}
async function argenapi(options) {
  const patente = options.patente;
  const {data, status} = await fetchJson('https://www.argenapi.com/api/v1/patentes/consulta',
    {...options, body: {dominio: patente, detalles: true, titular: false, radicacion: false}}, true);
  checkPlates(patente, data.dominio);
  const operation = data.operaciones?.detalles;
  if (data.success === true && operation?.ok === false && operation.error_code === 'NOT_FOUND') throw fail('patente_sin_datos', 404);
  if (operation?.error_code === 'UPSTREAM_ERROR') throw fail('servicio_no_disponible');
  const d = data.data?.detalles;
  if (status !== 200 || data.success !== true || !d || operation?.ok === false) throw fail('respuesta_no_verificada', 502);
  checkPlates(patente, d.patente);
  return technical(patente, d.marca, d.modelo, d.version, d.anio);
}
async function chasis(options) {
  const {data, status} = await fetchJson('https://www.chasis.com.ar/api/v1/consultas', {...options, body: {patente: options.patente}});
  if (status === 404 && data.error?.code === 'not_found') throw fail('patente_sin_datos', 404);
  if (status !== 200 || data.object !== 'consulta') throw fail('respuesta_no_verificada', 502);
  checkPlates(options.patente, data.patente, data.dominio);
  return technical(options.patente, data.marca, data.modelo, data.version, data.anio);
}
async function verifik(options) {
  const {data, status} = await fetchJson('https://api.verifik.co/v3/ar/vehicle?plate=' + encodeURIComponent(options.patente), options);
  if (status === 404 && data.code === 'NotFound') throw fail('patente_sin_datos', 404);
  const d = data.data;
  if (status !== 200 || !d) throw fail('respuesta_no_verificada', 502);
  checkPlates(options.patente, d.plate);
  return technical(options.patente, d.brand, d.model, d.version, d.year);
}
async function motorstory(options) {
  const {data, status} = await fetchJson('https://qxrfzhwnvmzexcrmthea.supabase.co/functions/v1/plate-lookup', {
    ...options,
    body: {plate: options.patente, country: 'AR'},
    authHeaders: {'X-API-Key': options.apiKey, apikey: options.gatewayKey}
  });
  if (status !== 200 || data.country !== 'AR') throw fail('respuesta_no_verificada', 502);
  checkPlates(options.patente, data.plate);
  if (data.tier === 'no_data' && ['not_found', 'no_history'].includes(data.reason)) throw fail('patente_sin_datos', 404);
  if (!['summary', 'badge'].includes(data.tier) || !data.vehicle) throw fail('respuesta_no_verificada', 502);
  return technical(options.patente, data.vehicle.brand, data.vehicle.model, null, data.vehicle.year);
}
const providers = {
  regcheck: {name: 'RegCheck', secret: 'REGCHECK_USERNAME', plates: carPlate, query: consultarRegCheck},
  clasificar: {name: 'Clasificar', secret: 'CLASIFICAR_API_KEY', plates: carPlate, query: consultarInformacionPatente},
  argenapi: {name: 'ArgenAPI', secret: 'ARGENAPI_PATENTES_API_KEY', plates: carPlate, query: argenapi},
  chasis: {name: 'Chasis', secret: 'CHASIS_API_KEY', plates: validPlate, query: chasis},
  verifik: {name: 'Verifik', secret: 'VERIFIK_TOKEN', plates: /^[A-Z]{2}\d{3}[A-Z]{2}$/, query: verifik},
  motorstory: {name: 'Motorstory', secret: 'MOTORSTORY_API_KEY', gatewaySecret: 'MOTORSTORY_GATEWAY_KEY', plates: carPlate, query: motorstory}
};
const configured = key => typeof key === 'string' && /^[\x21-\x7e]+$/.test(key.trim());
export function fuentesHabilitadas(env, plate) {
  const names = String(env.PATENTES_PROVIDER ?? 'clasificar').split(',').map(name => name.trim().toLowerCase());
  return [...new Set(names)].filter(id => {
    if (!Object.hasOwn(providers, id)) return false;
    const provider = providers[id];
    return configured(env[provider.secret]) && (!provider.gatewaySecret || configured(env[provider.gatewaySecret]))
      && (!plate || provider.plates.test(plate));
  });
}
export async function consultarFuente(id, patente, env, {fetchImpl = fetch, signal} = {}) {
  const {query, name, secret, gatewaySecret} = providers[id];
  const gatewayKey = gatewaySecret ? env[gatewaySecret].trim() : undefined;
  const result = await query({patente, apiKey: env[secret].trim(), gatewayKey, fetchImpl, signal});
  return {...result, fuente: name};
}
