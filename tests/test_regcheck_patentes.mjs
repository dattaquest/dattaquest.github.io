import {test} from 'node:test';
import assert from 'node:assert/strict';
import {consultarRegCheck} from '../backend-cloudflare/proveedores/regcheck-patentes.mjs';

const patente = 'NOD441';
const sample = {CarMake: {CurrentTextValue: 'FIAT'}, CarModel: {CurrentTextValue: 'PALIO ATTRACTIVE 1.4 5 P '}, RegistrationYear: '2014', Region: 'Ciudad de Buenos Aires'};
const wrap = data => '<?xml version="1.0" encoding="utf-8"?><Vehicle xmlns="http://regcheck.org.uk"><vehicleJson>' +
  JSON.stringify(data).replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</vehicleJson><vehicleData /></Vehicle>';
const xml = value => new Response(value, {headers: {'Content-Type': 'text/xml; charset=utf-8'}});
const run = (fetchImpl, extra) => consultarRegCheck({patente, apiKey: 'test-user', fetchImpl, ...extra});
const code = (name) => error => error.code === name;

test('RegCheck envía la patente y el usuario en un POST y sólo devuelve datos del vehículo', async () => {
  const result = await run(async (url, options) => {
    assert.equal(url, 'https://www.regcheck.org.uk/api/reg.asmx/CheckArgentina');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(Object.fromEntries(options.body), {RegistrationNumber: patente, username: 'test-user'});
    return xml(wrap(sample));
  });
  assert.deepEqual(result, {verificado: true, patente, marca: 'FIAT', modelo: 'PALIO ATTRACTIVE 1.4 5 P', version: null, anio: null});
});
test('RegCheck interpreta entidades XML exactamente una vez y respeta una matrícula explícita', async () => {
  const body = wrap({MakeDescription: {CurrentTextValue: 'A & B'}, ModelDescription: 'MÉGANE', RegistrationNumber: 'NOD 441'}).replace('É','&#201;');
  const got = await run(() => xml(body));
  assert.deepEqual([got.marca,got.modelo],['A & B','MÉGANE']);
});
test('RegCheck rechaza una respuesta inconclusa, de otra patente o en un formato inesperado', async () => {
  for (const payload of [wrap({...sample, plate: 'ABC123'}), wrap({Year: 2020}), wrap(null), '<html>ok</html>', '<Vehicle><vehicleJson>no-json</vehicleJson></Vehicle>', wrap(sample).replace('FIAT', '&other;')]) {
    await assert.rejects(run(() => xml(payload)),code('respuesta_no_verificada'));
  }
});
test('RegCheck conserva fallos del proveedor y descarta resultados con tipo incorrecto', async () => {
  for (const [status, errorCode] of [[401,'proveedor_no_autorizado'],[402,'cupo_agotado'],[429,'limite_consultas'],[500,'servicio_no_disponible'],[404,'respuesta_no_verificada'],[200,'respuesta_no_verificada']]) {
    await assert.rejects(run(() => new Response(wrap(sample), {status})),code(errorCode));
  }
  await assert.rejects(run(() => {throw Error('red');}),code('servicio_no_disponible'));
  await assert.rejects(run(() => {throw Error('no llamar');}, {patente:'A123ABC'}),code('dato_invalido'));
});
