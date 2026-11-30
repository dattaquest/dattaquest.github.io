/* Contrato público: https://clasific.ar/docs/v2/vehicles
 * Plan Free, sin módulos, búsquedas en vivo ni opciones pagas.
 * No se devuelve la respuesta cruda ni información de titulares.
 */
const endpoint='https://api.clasific.ar/v2/vehicles/';
const platePattern=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/;
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const clean=(value,max)=>typeof value==='string'&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim().slice(0,max)||null:null;
const year=value=>typeof value==='number'&&Number.isInteger(value)&&value>=1886&&value<=new Date().getFullYear()+1?value:null;
export async function consultarInformacionPatente({patente,apiKey,fetchImpl=fetch,signal}={}){
 if(typeof patente!=='string'||!platePattern.test(patente))throw fail('dato_invalido',400);
 if(typeof apiKey!=='string'||!/^[\x21-\x7e]+$/.test(apiKey.trim()))throw fail('proveedor_sin_configurar',503);
 let response;
 try{response=await fetchImpl(endpoint+encodeURIComponent(patente),{method:'GET',redirect:'error',cache:'no-store',headers:{'x-api-key':apiKey.trim(),Accept:'application/json'},signal});}
 catch{throw fail('servicio_no_disponible',503);}
 if(response.redirected)throw fail('respuesta_no_verificada',502);
 if(response.status===401||response.status===403)throw fail('proveedor_no_autorizado',503);
 if(response.status===402)throw fail('cupo_agotado',503);
 if(response.status===429)throw fail('limite_consultas',429);
 if(response.status===400||response.status===422)throw fail('dato_invalido',400);
 if(response.status>=500)throw fail('servicio_no_disponible',503);
 if(!response.ok||response.status!==200)throw fail('respuesta_no_verificada',502);
 let body;
 try{body=await response.json();}catch{throw fail('respuesta_no_verificada',502);}
 if(body?.success===true&&body.found===false&&body.data===null)throw fail('patente_sin_datos',404);
 const data=body?.data;
 if(body?.success!==true||body.found!==true||!data||typeof data!=='object'||Array.isArray(data)||data.plate!==patente)throw fail('respuesta_no_verificada',502);
 const result={verificado:true,patente,marca:clean(data.make,100),modelo:clean(data.model,200),version:clean(data.version,200),anio:year(data.year)};
 if(![result.marca,result.modelo,result.version,result.anio].some(Boolean))throw fail('respuesta_no_verificada',502);
 return result;
}
