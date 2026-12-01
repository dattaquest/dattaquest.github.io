import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {crearServicioPatentes} from '../backend-consultacuit/patentes.mjs';
import {consultarFuente, fuentesHabilitadas} from '../backend-cloudflare/proveedores/datos-vehiculares.mjs';

const BASE = 'https://example.test/api/informacion-patentes';
const ORIGIN = 'https://dattaquest.github.io';
const request = (patente, id) => new Request(BASE, {method:'POST', headers:{Origin:ORIGIN, 'Content-Type':'application/json'},
  body:JSON.stringify({patente, requestId:id})});
const handle = crearServicioPatentes({limite: async()=>true});
test('API pública con padrones, moto e histórico; distingue ausencias y formatos inválidos', async () => {
  const status = await (await handle(new Request(BASE + '/status'), {})).json();
  assert.deepEqual(status, {patentesUnicas:17803, fuentesAbiertas:12, proveedoresConfigurados:[]});
  for (const [plate, make, model, year] of [['AA 071 XM','RENAULT','KANGOO PH3 CONFORT 1.6 DCI 5A',2016],['a302isv','HONDA','TRX 420FM',2026],['ICE-618','FORD','RANGER XL 4X2 3.0 TDI',2009],['817EAS','GUERRERO','110',null]]) {
    const response = await handle(request(plate), {});
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),ORIGIN);
    const body = await response.json();
    assert.equal(response.status,200);
    assert.deepEqual([body.marca,body.modelo,body.version,body.anio],[make,model,null,year]);
    assert.ok(body.coincidencias[0].meta.fecha);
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
test('un fallo y una ausencia no ocultan padrones ni se confunden con una búsqueda sin resultados',async()=>{
  const failure = (code,status) => Object.assign(Error(code),{code,status});
  const service = crearServicioPatentes({limite:async()=>true,reservarConsulta:async()=>{},
    consultar:async id=>{throw id==='argenapi'?failure('servicio_no_disponible',503):failure('patente_sin_datos',404);}});
  const partial = await (await service(request('ICE618'),keys)).json();assert.equal(partial.marca,'FORD');assert.ok(partial.aviso);
  assert.equal((await service(request('ZZ999ZZ'),keys)).status,503);
  assert.equal((await service(request('ZZ999ZZ'),{...keys,PATENTES_PROVIDER:'chasis'})).status,404);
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
