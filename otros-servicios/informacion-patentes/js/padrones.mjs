export const validPlate=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/;
 export const carPlate=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/;
// Última cifra del bloque numérico de un dominio de automotor argentino.
export function segmentoAutomotor(plate) {
  if (!carPlate.test(plate)) return null;
  return Number(plate.length === 6 ? plate[5] : plate[4]);
}
 export const text=value=>typeof value==='string'&&value.trim().length<=200?value.trim():'';
 export const year=value=>(typeof value==='number'||typeof value==='string')&&/^\d{4}$/.test(String(value))&&Number(value)>=1886&&Number(value)<=new Date().getFullYear()+1?String(value):'';

 export const fields=['marca','modelo','version','anio'];
 const sourceMeta={
   'caba-escolares':{nombre:'Buenos Aires Data — Transporte de escolares (cobertura parcial)',fecha:'Descarga: 30/11/2026',kind:'escolar'},
   'cordoba-taxis':{nombre:'Córdoba — taxis (archivo histórico de enero de 2019)',fecha:'2019-01',kind:'standard',historico:true},
   'cordoba-remises':{nombre:'Córdoba — remises (archivo histórico de enero de 2019)',fecha:'2019-01',kind:'standard',historico:true},
   'caba-historico':{nombre:'Buenos Aires Data — Transporte escolar histórico',fecha:'Fecha individual no informada',kind:'historico',historico:true},
   'salta-amt':{nombre:'Salta — AMT, padrón público de taxis y remises',fecha:'Padrón: 05/10/2026',kind:'standard'},
   'caba-colectivos':{nombre:'CABA — Parque Móvil RUTAP',fecha:'Archivos de febrero a septiembre de 2026',kind:'chasis',historico:true}
 };
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export function validarBase(data, schema) {
  if (data?.schema !== schema) return false;
  if (schema === 1) return object(data.registros) && Array.isArray(data.fuentes);
  if (!object(data.fuentes)) return false;
  const ids = schema === 2 ? Object.keys(sourceMeta).filter(id => id !== 'caba-escolares') : Object.keys(data.fuentes);
  return ids.length > 0 && ids.every(id => object(data.fuentes[id]?.registros));
}
function match(plate, id, row, meta) {
  if (!meta || !Array.isArray(row) || row.length !== 4) return null;
  const [make, model, trim, modelYear] = row;
  const item = {patente: plate, id, meta, marca: text(make), modelo: text(model), version: text(trim), anio: year(modelYear)};
  return fields.some(key => item[key]) ? item : null;
}
export function buscarEnPadrones(plate, escolar, ...bases) {
  const matches = [];
  const entry = escolar?.registros[plate];
  if (entry?.fuente === 0) {
    const item = match(plate, 'caba-escolares', [entry.marca, entry.modelo, '', entry.anio], sourceMeta['caba-escolares']);
    if (item) matches.push(item);
  }
  for (const base of bases) {
    for (const [id, source] of Object.entries(base?.fuentes || {})) {
      if (!Object.hasOwn(source.registros, plate)) continue;
      const meta = sourceMeta[id] || {nombre: text(source.nombre), fecha: text(source.fecha), kind: 'standard', historico: source.historico === true,
        ...(source.tipoVersion === 'denominacion' ? {tipoVersion: 'denominacion'} : {}),
        ...(source.tipoAnio === 'fabricacion' ? {tipoAnio: 'fabricacion'} : {})};
      const item = match(plate, id, source.registros[plate], meta);
      if (item) matches.push(item);
    }
  }
  // Se presenta la fila más completa entera. Las discrepancias conservan sus fuentes.
  const score = item => fields.filter(k => item[k]).length * 10 + (item.meta.historico ? 0 : 1);
  return matches.sort((a, b) => score(b) - score(a));
}
export function normalizarPatente(value) {
  if (typeof value !== 'string' || value.length > 32 || !/^[A-Za-z0-9 .-]+$/.test(value)) return '';
  const plate = value.toUpperCase().replace(/[ .-]/g, '');
  return validPlate.test(plate) ? plate : '';
}
