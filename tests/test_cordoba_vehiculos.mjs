import assert from 'node:assert/strict';
import test from 'node:test';
import {consultarCordoba} from '../backend-consultacuit/cordoba-vehiculos.mjs';

const patente = 'ILT885';
const row = {Dominio: patente, Modelo: 'CHEVROLET CLASSIC SPIRIT 1.4'};
const expected = {verificado: true, patente, marca: 'CHEVROLET', modelo: 'CLASSIC SPIRIT 1.4', version: null, anio: null};
const envelope = rows => JSON.stringify({d: {IsSuccess: true, ObjectData: rows}});
const json = (body, type = 'application/json; charset=utf-8') => new Response(body, {headers: {'Content-Type': type}});
const query = response => consultarCordoba({patente, fetchImpl: async () => response});
const error = (code, status) => ({code, status});

test('POST con el filtro de dominio colocado; proyecta exclusivamente los campos técnicos', async () => {
  let count = 0;
  const signal = new AbortController().signal;
  const got = await consultarCordoba({patente, signal, fetchImpl: async (url, init) => {
    count++;
    assert.equal(url, 'https://www.justiciacordoba.gob.ar/justiciacordoba/Servicios/VehiculosSecuestrados.aspx/Search');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'manual');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.signal, signal);
    assert.deepEqual(JSON.parse(init.body), {idModelo: '', dominio: patente, dominioLey8550: '', pageSize: 10, pageIndex: 0, sortColumn: null, sortDirection: 'asc'});
    return json(envelope([{...row, DominioLey8550: 'ZZZ987', Destino: 'oculto', LegajoInterno: 'ignorado'}]));
  }});
  assert.equal(count, 1);
  assert.deepEqual(got, expected);
});

test('nunca atribuye el dominio Ley 8550 al vehículo solicitado', async () => {
  const foreign = {Dominio: 'ZZZ987', DominioLey8550: patente, Modelo: 'FIAT UNO'};
  await assert.rejects(query(json(envelope([foreign]))), error('patente_sin_datos', 404));
  assert.deepEqual(await query(json(envelope([foreign, row]))), expected);
  await assert.rejects(query(json(envelope([]))), error('patente_sin_datos', 404));
});

test('decodifica acentos Windows-1252 y tolera duplicados idénticos', async () => {
  const rows = [{...row, Modelo: 'CITROËN C4'}, {...row, Modelo: 'Citroën C4'}];
  const got = await query(json(Buffer.from(envelope(rows), 'latin1'), 'application/json; charset=Windows-1252'));
  assert.deepEqual(got, {...expected, marca:'CITROËN', modelo:'C4'});
});

test('ambigüedad, respuesta incompleta, descripciones inseguras o sin marca conocida', async () => {
  for (const rows of [
    [row, {...row, Modelo: 'FIAT UNO'}], [null], [row, {...row, Modelo: 'CHEVROLET TITULAR OTRO'}],
    [{...row, Modelo: 'CHEVROLET TIPO ABC123'}], [{...row, Modelo: 'MARCA INDETERMINADA'}], Array(10).fill(row)
  ]) await assert.rejects(query(json(envelope(rows))), error('respuesta_no_verificada', 502));
});

test('rechaza HTML, redirecciones, fuentes caídas y respuestas excesivas', async () => {
  for (const response of [new Response('dummy', {headers:{'Content-Type':'text/html'}}), new Response(null,{status:302}), json('{'), json('x'.repeat(65537)), json('{"d":{"IsSuccess":false,"ObjectData":[]}}')])
    await assert.rejects(query(response), error('respuesta_no_verificada', 502));
  await assert.rejects(query(new Response(null, {status: 503})), error('servicio_no_disponible', 503));
  await assert.rejects(query(new Response(null, {status: 429})), error('limite_consultas', 429));
});

test('rechaza entradas sin un dominio completo antes de consultar', async () => {
  let calls = 0;
  for (const value of ['', 'IL', 'ILT885/ABC123', 'ilt885']) {
    await assert.rejects(consultarCordoba({patente: value, fetchImpl: () => {calls++;}}), error('dato_invalido', 400));
  }
  assert.equal(calls, 0);
});
