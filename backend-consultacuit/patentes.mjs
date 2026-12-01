import escolar from '../otros-servicios/informacion-patentes/data/transporte-escolar.json' with {type: 'json'};
import ampliados from '../otros-servicios/informacion-patentes/data/vehiculos-ampliados.json' with {type: 'json'};
import regionales from '../otros-servicios/informacion-patentes/data/vehiculos-regionales.json' with {type: 'json'};
import {buscarEnPadrones, fields, normalizarPatente} from '../otros-servicios/informacion-patentes/js/padrones.mjs';
import {consultarFuente, fuentesHabilitadas} from '../backend-cloudflare/proveedores/datos-vehiculares.mjs';
import {argentinaQuotaWindow} from '../backend-cloudflare/cuotas.mjs';
import {json, makeLimiter, readJson} from './service.mjs';

const origin = 'https://dattaquest.github.io';
const sources = [...Object.values(ampliados.fuentes), ...Object.values(regionales.fuentes)];
const plates = new Set(Object.keys(escolar.registros));
for (const source of sources) for (const plate of Object.keys(source.registros)) plates.add(plate);
const coverage = {patentesUnicas: plates.size, fuentesAbiertas: sources.length + 1};
plates.clear();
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
    version: best.version || null, anio: Number(best.anio) || null, fuente: best.meta.nombre, coincidencias: matches, ...(aviso ? {aviso} : {})};
}
export function crearServicioPatentes({consultar = consultarFuente, reservarConsulta = reservar, limite = makeLimiter(Date.now)} = {}) {
  return async function handle(request, env) {
    const requestOrigin = request.headers.get('Origin');
    const cors = {Vary: 'Origin', ...(requestOrigin === origin ? {'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Datta-Client',
      'Access-Control-Expose-Headers': 'Retry-After', 'Access-Control-Max-Age': '600'} : {})};
    if (requestOrigin && requestOrigin !== origin) return json(403, {error: 'origen_no_permitido'}, cors);
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (new URL(request.url).pathname.endsWith('/status')) {
      if (request.method !== 'GET') return json(405, {error: 'metodo_no_permitido'}, cors, {Allow: 'GET, OPTIONS'});
      return json(200, {...coverage, proveedoresConfigurados: fuentesHabilitadas(env)}, cors);
    }
    if (request.method !== 'POST') return json(405, {error: 'metodo_no_permitido'}, cors, {Allow: 'POST, OPTIONS'});
    try {
      const input = await readJson(request), plate = normalizarPatente(input.patente);
      if (!plate) throw fail('dato_invalido', 400);
      if (!await limite(request)) throw fail('limite_consultas', 429);
      const matches = buscarEnPadrones(plate, escolar, ampliados, regionales);
      const best = matches[0], requestId = input.requestId || crypto.randomUUID();
      const providers = fuentesHabilitadas(env, plate);
      let problem;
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
            matches.push(item);
            // Ante igual cantidad de campos preferir la consulta nacional. Nunca unir filas discrepantes.
            const score = value => fields.filter(key => value[key]).length;
            matches.sort((a,b) => score(b) - score(a) || Number(b === item) - Number(a === item));
            return json(200, result(matches), cors);
          } catch (error) {
            if (error.code === 'solicitud_duplicada') {problem = error; break;}
            if (error.code !== 'patente_sin_datos') problem ??= error;
          }
        }
      }
      if (matches.length) return json(200, result(matches, problem && 'La consulta nacional no pudo completarse. Se muestran los datos del padrón público.'), cors);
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
export default crearServicioPatentes();
