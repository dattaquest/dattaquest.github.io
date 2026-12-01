import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import servicioPublicado, {crearServicioPatentes} from '../backend-consultacuit/patentes.mjs';
import {consultarFuente, fuentesHabilitadas} from '../backend-cloudflare/proveedores/datos-vehiculares.mjs';

const BASE = 'https://example.test/api/informacion-patentes';
const ORIGIN = 'https://dattaquest.github.io';
const request = (patente, id) => new Request(BASE, {method:'POST', headers:{Origin:ORIGIN, 'Content-Type':'application/json'},
  body:JSON.stringify({patente, requestId:id})});
const handle = crearServicioPatentes({limite: async()=>true});
test('API pública con padrones, moto e histórico; distingue ausencias y formatos inválidos', async () => {
  const status = await (await handle(new Request(BASE + '/status'), {})).json();
  assert.deepEqual(status, {patentesUnicas:113547, fuentesAbiertas:86, proveedoresConfigurados:[], fuentesEnLinea:[]});
  for (const [plate, make, model, year] of [['AC884SI','NISSAN','VERSA ADVANCE MT PURE DRIVE F2',2018],['cqk-929','RENAULT','MEGANE RT DT BIC',1999],['AA 071 XM','RENAULT','KANGOO PH3 CONFORT 1.6 DCI 5A',2016],['a302isv','HONDA','TRX 420FM',2026],['ICE-618','FORD','RANGER XL 4X2 3.0 TDI',2009],['817EAS','GUERRERO','110',null]]) {
    const response = await handle(request(plate), {});
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),ORIGIN);
    const body = await response.json();
    assert.equal(response.status,200);
    assert.deepEqual([body.marca,body.modelo,body.version,body.anio],[make,model,null,year]);
    assert.ok(body.coincidencias[0].meta.fecha);
    if (body.patente === 'CQK929') assert.deepEqual(body.coincidencias.map(f => f.id), ['registro-automotores-consulta', 'todoautopartes-consulta', 'autocentral-consulta']);
  }
  assert.equal((await handle(request('ZZ999ZZ'),{})).status,404);
  assert.equal((await handle(request('ZZ@999ZZ'),{})).status,400);
  assert.equal((await handle(new Request(BASE,{method:'OPTIONS',headers:{Origin:ORIGIN}}),{})).status,204);
});
const keys = {PATENTES_PROVIDER:'argenapi,chasis,verifik,clasificar',ARGENAPI_PATENTES_API_KEY:'fixture1',
  CHASIS_API_KEY:'fixture2',VERIFIK_TOKEN:'fixture3',CLASIFICAR_API_KEY:'fixture4'};
test('Los proveedores usan el endpoint y la identidad documentados y filtran la respuesta', async () => {
  const plate = 'AA999ZZ';
  const cases = [
    ['argenapi','https://www.argenapi.com/api/v1/patentes/consulta',{success:true,dominio:plate,data:{detalles:{patente:plate,marca:'M',modelo:'X',anio:2020},titular:{nombre:'privado'}},operaciones:{detalles:{ok:true}}}, {dominio:plate,detalles:true,titular:false,radicacion:false}],
    ['chasis','https://www.chasis.com.ar/api/v1/consultas',{object:'consulta',patente:plate,dominio:plate,marca:'M',modelo:'X',anio:'2020',registro:{direccion:'privado'}}, {patente:plate}],
    ['verifik','https://api.verifik.co/v3/ar/vehicle?plate=AA999ZZ',{data:{plate,brand:'M',model:'X',year:'2020',engineNumber:'privado'}},null]
  ];
  for (const [id, url, raw, body] of cases) {
    const result = await consultarFuente(id,plate,keys,{fetchImpl:async (u,i) => {
      assert.equal(u,url);assert.equal(i.redirect,'error');assert.deepEqual(i.body ? JSON.parse(i.body) : null, body);
      return Response.json(raw);
    }});
    assert.deepEqual([result.patente,result.marca,result.modelo,result.anio,result.version],[plate,'M','X',2020,null]);
    assert.doesNotMatch(JSON.stringify(result), /privado|fixture/);
    await assert.rejects(consultarFuente(id,'BB999ZZ',keys,{fetchImpl:async()=>Response.json(raw)}),{code:'respuesta_no_verificada'});
    await assert.rejects(consultarFuente(id,plate,keys,{fetchImpl:async()=>Response.json({...raw,sandbox:true})}),{code:'respuesta_no_verificada'});
  }
  assert.deepEqual(fuentesHabilitadas(keys,'A123BCD'),['chasis']);
  assert.deepEqual(fuentesHabilitadas({...keys,PATENTES_PROVIDER:'chasis,unknown,chasis'},plate),['chasis']);
});
test('busca en el siguiente proveedor cuando la primera ficha es parcial', async () => {
  const calls = [];
  const service = crearServicioPatentes({limite: async () => true, reservarConsulta: async () => {},
    consultar: async (provider, plate) => {
      calls.push(provider);
      return {verificado: true, patente: plate, marca: 'M', modelo: 'X', anio: 2020,
        version: provider === 'chasis' ? 'Sport' : null, fuente: provider};
    }});
  const body = await (await service(request('ZZ999ZZ'),keys)).json();
  assert.deepEqual(calls,['argenapi','chasis']);
  assert.equal(body.version,'Sport');
  assert.deepEqual(body.coincidencias.map(item => item.id),['chasis','argenapi']);
});
test('un fallo y una ausencia no ocultan padrones ni se confunden con una búsqueda sin resultados',async()=>{
  const failure = (code,status) => Object.assign(Error(code),{code,status});
  const service = crearServicioPatentes({limite:async()=>true,reservarConsulta:async()=>{},
    consultar:async id=>{throw id==='argenapi'?failure('servicio_no_disponible',503):failure('patente_sin_datos',404);}});
  const partial = await (await service(request('ICE618'),keys)).json();assert.equal(partial.marca,'FORD');assert.ok(partial.aviso);
  assert.equal((await service(request('ZZ999ZZ'),keys)).status,503);
  assert.equal((await service(request('ZZ999ZZ'),{...keys,PATENTES_PROVIDER:'chasis'})).status,404);
});
test('Motorstory exige dos claves y valida la identidad argentina y el nivel antes de mostrar campos técnicos', async () => {
  const plate = 'ZZZ999';
  const config = {PATENTES_PROVIDER: 'motorstory', MOTORSTORY_API_KEY: 'socio-prueba', MOTORSTORY_GATEWAY_KEY: 'gateway-prueba'};
  for (const missing of ['PATENTES_PROVIDER', 'MOTORSTORY_API_KEY', 'MOTORSTORY_GATEWAY_KEY']) {
    assert.deepEqual(fuentesHabilitadas({...config, [missing]: undefined}, plate), []);
  }
  assert.deepEqual(fuentesHabilitadas(config, plate), ['motorstory']);
  assert.deepEqual(fuentesHabilitadas(config, 'A123BCD'), []);
  const raw = {country: 'AR', plate, vehicle: {brand: 'M', model: 'X', year: 2020, version: 'sin usar'},
    coverage: {total: 3}, report_url: 'https://example.test/detalle', current_km: 123456};
  const query = (data, status = 200) => consultarFuente('motorstory', plate, config, {fetchImpl: async (url, init) => {
    assert.equal(url, 'https://qxrfzhwnvmzexcrmthea.supabase.co/functions/v1/plate-lookup');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.deepEqual(JSON.parse(init.body), {plate, country: 'AR'});
    const headers = new Headers(init.headers);
    assert.equal(headers.get('X-API-Key'), config.MOTORSTORY_API_KEY);
    assert.equal(headers.get('apikey'), config.MOTORSTORY_GATEWAY_KEY);
    assert.equal(headers.has('Authorization'), false);
    return Response.json(data, {status});
  }});
  for (const tier of ['summary', 'badge']) {
    assert.deepEqual(await query({...raw, tier}),
      {verificado: true, patente: plate, marca: 'M', modelo: 'X', version: null, anio: 2020, fuente: 'Motorstory'});
  }
  for (const reason of ['not_found', 'no_history']) {
    await assert.rejects(query({country: 'AR', plate, tier: 'no_data', reason}), {code: 'patente_sin_datos'});
  }
  for (const invalid of [{tier: 'other'}, {tier: 'badge', plate: 'YYY999'}, {tier: 'summary', country: 'UY'},
    {tier: 'badge', vehicle: {}}, {tier: 'no_data', reason: 'error'}, {tier: 'summary', sandbox: true}]) {
    await assert.rejects(query({...raw, ...invalid}), {code: 'respuesta_no_verificada'});
  }
  await assert.rejects(query({error: 'unauthorized'}, 401), {code: 'proveedor_no_autorizado'});
  await assert.rejects(query({error: 'rate_limited'}, 429), {code: 'limite_consultas'});
});
test('cuota duradera: un intento repetido y un segundo visitante no generan cargos extra', async () => {
  const db = new DatabaseSync(':memory:');
  function statement(sql, args = []) {
    return {bind:(...values)=>statement(sql, values),
      run:async()=>({meta:{changes:db.prepare(sql).run(...args).changes}}),first:async()=>db.prepare(sql).get(...args)};
  }
  let calls=0;
  const env={...keys,PATENTES_PROVIDER:'chasis',PATENTES_DAILY_LIMIT:'1',DB:{prepare:statement}};
  const service=crearServicioPatentes({limite:async()=>true,consultar:async(id,plate)=>{
    calls++;return {verificado:true,patente:plate,marca:'M',modelo:'X',version:'V',anio:2020,fuente:'Chasis'};
  }});
  try {
    const id=crypto.randomUUID();
    const results=await Promise.all([service(request('ZZ999ZZ',id),env),service(request('ZZ999ZZ',id),env)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const limit=await service(request('ZZ999ZY',crypto.randomUUID()),env); assert.equal(limit.status,429);assert.equal(calls,1);
    const hit=await service(request('ICE618',crypto.randomUUID()),env);assert.equal(hit.status,200);
    assert.equal((await hit.json()).marca,'FORD');
  } finally {db.close();}
});

test('el servicio publicado resuelve por Córdoba sin claves, sin red externa en la prueba', async t => {
  const mockFetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /justiciacordoba\.gob\.ar\/.*VehiculosSecuestrados\.aspx\/Search$/);
    const {dominio} = JSON.parse(options.body);
    assert.equal(dominio, 'ILT885');
    return Response.json({d: {IsSuccess: true, ObjectData: [{Dominio: dominio, Modelo: 'CHEVROLET CLASSIC SPIRIT 1.4'}]}});
  });
  const status = await (await servicioPublicado(new Request(BASE + '/status'), {})).json();
  assert.deepEqual(status.fuentesEnLinea, ['cordoba-tsj','cnrt-cargas']);
  assert.deepEqual(status.proveedoresConfigurados, []);
  const hit = await servicioPublicado(request('ILT-885'), {});
  assert.equal(hit.status, 200);
  const ficha = await hit.json();
  assert.deepEqual([ficha.patente, ficha.marca, ficha.modelo, ficha.anio, ficha.version],
    ['ILT885', 'CHEVROLET', 'CLASSIC SPIRIT 1.4', null, null]);
  assert.equal(ficha.coincidencias[0].id, 'cordoba-tsj');
  assert.equal((await servicioPublicado(request('CQK929'), {})).status, 200);
  assert.equal(mockFetch.mock.callCount(), 1);
});

test('la CNRT complementa a ENARGAS con el año modelo del chasis, sin sustituir la ficha técnica', async () => {
  const consultas = [];
  const servicio = crearServicioPatentes({limite:async () => true, consultarCargas:async ({patente}) => {
    consultas.push(patente);
    return {patente, marcaChasis:'SCANIA', anioModeloChasis:2020, permiso:'no exportar'};
  }});
  const resp = await servicio(request('AE351IV'), {});
  const ficha = await resp.json();
  assert.equal(resp.status,200);
  assert.equal(ficha.modelo,'R 410 A4X2');
  assert.equal(ficha.anio,null);
  const chasis = ficha.coincidencias.find(row => row.id === 'cnrt-cargas');
  assert.equal(chasis.anio,2020);
  assert.equal(chasis.meta.tipoAnio,'modelo-chasis');
  assert.equal(chasis.modelo,null);
  assert.doesNotMatch(JSON.stringify(ficha),/no exportar/);
  await servicio(request('NTB460'),{});
  await servicio(request('A112ABC'),{});
  assert.deepEqual(consultas,['AE351IV']);
});

test('la CNRT distingue una consulta vacía, una respuesta de otra patente y una caída', async () => {
  const consulta = async fn => crearServicioPatentes({limite:async () => true, consultarCargas:fn})(request('ZZ999ZZ'),{});
  assert.equal((await consulta(async () => null)).status,404);
  assert.equal((await consulta(async () => ({patente:'AA000BB',marcaChasis:'FORD',anioModeloChasis:2011}))).status,502);
  assert.equal((await consulta(async () => {throw Object.assign(Error(),{code:'servicio_no_disponible',status:503});})).status,503);
  const body = await (await consulta(async ({patente}) => ({patente,marcaChasis:'SCANIA',anioModeloChasis:2020}))).json();
  assert.equal(body.marca,'SCANIA'); assert.equal(body.anio,2020); assert.equal(body.tipoAnio,'modelo-chasis');
});

test('Córdoba se consulta sólo si todos los resultados previos carecen de marca o modelo, sin reservar cuota pública', async t => {
  const calls = [];
  let comercialConMarca = false;
  const originalTimeout = AbortSignal.timeout.bind(AbortSignal);
  const timers = t.mock.method(AbortSignal, 'timeout', ms => originalTimeout(ms));
  const service = crearServicioPatentes({
    limite: async () => true,
    reservarConsulta: async (_env, id) => calls.push('reserva:' + id),
    consultar: async (id, plate) => {
      calls.push(id);
      return {verificado:true, patente:plate, marca:comercialConMarca ? 'CHEVROLET' : null,
        modelo:'CLASSIC', anio:2013, version:'SPIRIT', fuente:id};
    },
    consultarPublica: async ({patente, signal}) => {
      calls.push('cordoba-tsj');
      assert.equal(signal.aborted, false);
      return {verificado:true, patente, marca:'CHEVROLET', modelo:'CLASSIC SPIRIT 1.4', legajo:'omitir'};
    }
  });
  const env = {...keys, PATENTES_PROVIDER:'argenapi,chasis'};
  const partial = await (await service(request('ZZ999ZZ'), env)).json();
  assert.deepEqual(calls, ['reserva:argenapi','argenapi','reserva:chasis','chasis','cordoba-tsj']);
  assert.ok(timers.mock.calls.some(({arguments: args}) => args[0] === 5000));
  assert.deepEqual(partial.coincidencias.map(x=>x.id), ['cordoba-tsj','argenapi','chasis']);
  assert.equal(partial.modelo, 'CLASSIC SPIRIT 1.4');
  assert.equal(partial.anio, null);
  assert.doesNotMatch(JSON.stringify(partial), /legajo|omitir/);
  comercialConMarca = true;
  calls.length = 0;
  const complete = await (await service(request('ZZ999ZZ'), env)).json();
  assert.equal(complete.marca, 'CHEVROLET');
  assert.deepEqual(calls, ['reserva:argenapi','argenapi']);
});

test('un fallo público conserva la ficha local y sólo una ausencia comprobada devuelve 404', async () => {
  const error = (code, status) => Object.assign(new Error(code), {code, status});
  const offline = error('servicio_no_disponible', 503);
  const absent = error('patente_sin_datos', 404);
  let publicProblem = offline;
  const service = crearServicioPatentes({
    limite: async () => true, reservarConsulta: async () => {},
    consultarPublica: async () => {throw publicProblem;},
    consultar: async () => {throw offline;}
  });
  const local = await service(request('DLU821'), {});
  assert.equal(local.status, 200);
  const body = await local.json();
  assert.equal(body.marca, 'CHEVROLET');
  assert.ok(body.aviso);
  assert.equal((await service(request('ZZ999ZZ'), {})).status, 503);
  publicProblem = absent;
  assert.equal((await service(request('ZZ999ZZ'), {})).status, 404);
  assert.equal((await service(request('ZZ999ZZ'), {...keys,PATENTES_PROVIDER:'chasis'})).status, 503);
});
