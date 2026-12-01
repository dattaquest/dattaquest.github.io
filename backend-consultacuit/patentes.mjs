import escolar from '../otros-servicios/informacion-patentes/data/transporte-escolar.json' with {type: 'json'};
import ampliados from '../otros-servicios/informacion-patentes/data/vehiculos-ampliados.json' with {type: 'json'};
import regionales from '../otros-servicios/informacion-patentes/data/vehiculos-regionales.json' with {type: 'json'};
import arba from '../otros-servicios/informacion-patentes/data/vehiculos-arba.json' with {type: 'json'};
import federales from '../otros-servicios/informacion-patentes/data/vehiculos-federales.json' with {type: 'json'};
import entrerrianos from '../otros-servicios/informacion-patentes/data/vehiculos-entrerrianos.json' with {type: 'json'};
import consultados from '../otros-servicios/informacion-patentes/data/vehiculos-consultados.json' with {type: 'json'};
import publicaciones from '../otros-servicios/informacion-patentes/data/vehiculos-publicaciones.json' with {type: 'json'};
import vpgn from '../otros-servicios/informacion-patentes/data/vehiculos-vpgn.json' with {type: 'json'};
import {partesArba} from './arba-historico.mjs';
import {consultarCargasCNRT} from './cnrt-cargas.mjs';
import {buscarEnPadrones, fields, normalizarPatente, segmentoAutomotor} from '../otros-servicios/informacion-patentes/js/padrones.mjs';
import {consultarFuente, fuentesHabilitadas} from '../backend-cloudflare/proveedores/datos-vehiculares.mjs';
import {argentinaQuotaWindow} from '../backend-cloudflare/cuotas.mjs';
import {json, makeLimiter, readJson} from './service.mjs';
import {consultarCordoba} from './cordoba-vehiculos.mjs';

const origin = 'https://dattaquest.github.io';
const bases = [ampliados, regionales, arba, federales, entrerrianos, consultados, publicaciones, vpgn];
const todos = [...bases, ...partesArba];
const idsFuentes = new Set(todos.flatMap(base => Object.keys(base.fuentes)));
const plates = new Set(Object.keys(escolar.registros));
for (const base of todos) {
  for (const source of Object.values(base.fuentes)) {
    for (const plate of Object.keys(source.registros)) plates.add(plate);
  }
}
const coverage = {patentesUnicas: plates.size, fuentesAbiertas: idsFuentes.size + 1};
plates.clear();
const publicSource = {nombre: 'Poder Judicial de Córdoba — consulta pública de vehículos', kind: 'standard', fecha: 'Consulta en línea'};
const fuenteCargas = {nombre: 'CNRT — Transporte de cargas', kind: 'chasis', tipoAnio: 'modelo-chasis', fecha: 'Consulta en línea'};
const hasMakeAndModel = item => Boolean(item.marca && item.modelo);
const fail = (code, status) => Object.assign(new Error(code), {code, status});

async function reservar(env, proveedor, requestId) {
  const limit = Number(env.PATENTES_DAILY_LIMIT ?? 6);
  if (!Number.isInteger(limit) || limit < 1 || limit > 6 || !env.DB) throw fail('proteccion_sin_configurar', 503);
  const {date} = argentinaQuotaWindow();
  // La inserción y el control de cupo se ejecutan en una sola sentencia en D1.
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS dq_patentes_cupo (dia TEXT, proveedor TEXT, intento TEXT, PRIMARY KEY(dia, proveedor, intento))').run();
  await env.DB.prepare('DELETE FROM dq_patentes_cupo WHERE dia < ?').bind(date).run();
  const inserted = await env.DB.prepare(
    'INSERT OR IGNORE INTO dq_patentes_cupo(dia,proveedor,intento) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM dq_patentes_cupo WHERE dia=? AND proveedor=?) < ?'
  ).bind(date, proveedor, requestId, date, proveedor, limit).run();
  if (inserted.meta?.changes === 1) return;
  const existing = await env.DB.prepare('SELECT 1 AS usado FROM dq_patentes_cupo WHERE dia=? AND proveedor=? AND intento=?')
    .bind(date, proveedor, requestId).first();
  throw existing ? fail('solicitud_duplicada', 409) : fail('limite_diario', 429);
}
function result(matches, aviso) {
  const [best] = matches;
  return {verificado: true, patente: best.patente, marca: best.marca || null, modelo: best.modelo || null,
    version: best.version || null, anio: Number(best.anio) || null, fuente: best.meta.nombre, ...(best.meta.tipoAnio ? {tipoAnio: best.meta.tipoAnio} : {}), ...(best.meta.tipoVersion ? {tipoVersion: best.meta.tipoVersion} : {}), coincidencias: matches, ...(aviso ? {aviso} : {})};
}
export function crearServicioPatentes({consultar = consultarFuente, consultarPublica = null, consultarCargas = null, reservarConsulta = reservar, limite = makeLimiter(Date.now)} = {}) {
  return async function handle(request, env) {
    const requestOrigin = request.headers.get('Origin');
    const cors = {Vary: 'Origin', ...(requestOrigin === origin ? {'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Datta-Client',
      'Access-Control-Expose-Headers': 'Retry-After', 'Access-Control-Max-Age': '600'} : {})};
    if (requestOrigin && requestOrigin !== origin) return json(403, {error: 'origen_no_permitido'}, cors);
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (new URL(request.url).pathname.endsWith('/status')) {
      if (request.method !== 'GET') return json(405, {error: 'metodo_no_permitido'}, cors, {Allow: 'GET, OPTIONS'});
      return json(200, {...coverage, proveedoresConfigurados: fuentesHabilitadas(env), fuentesEnLinea: [consultarPublica && 'cordoba-tsj', consultarCargas && 'cnrt-cargas'].filter(Boolean)}, cors);
    }
    if (request.method !== 'POST') return json(405, {error: 'metodo_no_permitido'}, cors, {Allow: 'POST, OPTIONS'});
    try {
      const input = await readJson(request), plate = normalizarPatente(input.patente);
      if (!plate) throw fail('dato_invalido', 400);
      if (!await limite(request)) throw fail('limite_consultas', 429);
      const shard = segmentoAutomotor(plate);
      const matches = buscarEnPadrones(plate, escolar, ...bases, partesArba[shard]);
      const best = matches[0], requestId = input.requestId || crypto.randomUUID();
      const providers = fuentesHabilitadas(env, plate);
      let problem;
      const live = new Set();
      let publicMatch;
      if (!best || !fields.every(key => best[key])) {
        const deadline = AbortSignal.timeout(13500);
        for (const provider of providers) {
          if (deadline.aborted || request.signal.aborted) {problem = fail('servicio_no_disponible', 503); break;}
          try {
            await reservarConsulta(env, provider, requestId.toLowerCase());
            const remote = await consultar(provider, plate, env, {
              signal: AbortSignal.any([deadline, request.signal, AbortSignal.timeout(6500)])
            });
            const item = {...remote, id: provider, meta: {nombre: remote.fuente, kind: 'standard', fecha: 'Consulta en línea'}};
            live.add(item);
            matches.push(item);
            if (fields.every(key => item[key])) break;
          } catch (error) {
            if (error.code === 'solicitud_duplicada') {problem = error; break;}
            if (error.code !== 'patente_sin_datos') problem ??= error;
          }
        }
        if (consultarPublica && !matches.some(hasMakeAndModel) && problem?.code !== 'solicitud_duplicada') {
          try {
            const signal = AbortSignal.any([request.signal, deadline, AbortSignal.timeout(5000)]);
            if (signal.aborted) throw fail('servicio_no_disponible', 503);
            const vehicle = await consultarPublica({patente: plate, signal});
            if (vehicle?.verificado !== true || vehicle.patente !== plate || !vehicle.marca) {
              throw fail('respuesta_no_verificada', 502);
            }
            publicMatch = {id: 'cordoba-tsj', meta: publicSource, patente: plate,
              marca: vehicle.marca, modelo: vehicle.modelo || null, version: null, anio: null};
            matches.push(publicMatch);
          } catch (error) {
            if (error.code !== 'patente_sin_datos') problem ??= error;
          }
        }
        // La CNRT publica el año modelo del chasis. Sirve para una patente desconocida
        // y para completar la referencia de los vehículos pesados de ENARGAS.
        const necesitaCargas = !matches.some(hasMakeAndModel)
          || (matches.some(item => item.id === 'enargas-vpgn') && !matches.some(item => item.anio));
        if (consultarCargas && shard !== null && necesitaCargas && problem?.code !== 'solicitud_duplicada') {
          try {
            const signal = AbortSignal.any([deadline, request.signal, AbortSignal.timeout(8000)]);
            if (signal.aborted) throw fail('servicio_no_disponible', 503);
            const chasis = await consultarCargas({patente: plate, signal});
            if (chasis !== null) {
              if (chasis?.patente !== plate || !chasis.marcaChasis || !Number.isInteger(chasis.anioModeloChasis)) {
                throw fail('respuesta_no_verificada', 502);
              }
              matches.push({id: 'cnrt-cargas', meta: fuenteCargas, patente: plate,
                marca: chasis.marcaChasis, modelo: null, version: null, anio: chasis.anioModeloChasis});
            }
          } catch (error) {
            if (error.code !== 'patente_sin_datos') problem ??= error;
          }
        }
      }
      if (matches.length) {
        // Córdoba sólo entra si ninguna otra coincidencia identifica marca y modelo juntos.
        const identifiesMissingVehicle = item => item === publicMatch && hasMakeAndModel(item);
        const score = item => fields.filter(key => item[key]).length;
        matches.sort((a, b) => Number(identifiesMissingVehicle(b)) - Number(identifiesMissingVehicle(a))
          || score(b) - score(a) || Number(live.has(b)) - Number(live.has(a)));
        const aviso = problem && !fields.every(key => matches[0][key]) && 'Una fuente no pudo completar la consulta. Se muestran las coincidencias disponibles.';
        return json(200, result(matches, aviso), cors);
      }
      if (problem) throw problem;
      return json(404, {error: 'patente_sin_datos'}, cors);
    } catch (error) {
      const code = /^[a-z_]+$/.test(error?.code || '') ? error.code : 'servicio_no_disponible';
      const status = [400, 404, 409, 413, 415, 422, 429, 502, 503].includes(error?.status) ? error.status : 503;
      const retryAfter = code === 'limite_diario' ? argentinaQuotaWindow().retryAfter : 60;
      return json(status, {error: code}, cors, status === 429 ? {'Retry-After': String(retryAfter)} : {});
    }
  };
}
export default crearServicioPatentes({consultarPublica: consultarCordoba, consultarCargas: consultarCargasCNRT});
