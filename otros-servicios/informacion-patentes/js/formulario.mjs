import {buscarEnPadrones, validarBase, normalizarPatente, segmentoAutomotor, text, year, fields} from './padrones.mjs?v=4';

export function iniciarConsultaPatente({document, fetch, DattaApi, DattaUtil}) {
 const form=document.getElementById('dqForm'), input=document.getElementById('dqValue'), button=form.querySelector('button[type=submit]');
 const route='informacion-patentes', cache=new Map();
 const display=value=>value||'No informado';
 let busy=false;
 const messages={
   proveedor_sin_configurar:['Sin cobertura disponible','La fuente nacional todavía no está habilitada.'],
   proteccion_sin_configurar:['Fuente no disponible','La protección del conector no está configurada.'],
   proveedor_no_autorizado:['Fuente no disponible','La fuente no autorizó la consulta.'],
   patente_sin_datos:['Sin datos disponibles','No se encontró información para esta patente. Esto no significa que no exista.'],
   cupo_agotado:['Cupo de consultas agotado','Intentá en otro momento.'],
   limite_diario:['Cupo diario alcanzado','Volvé a consultar mañana.'],
   limite_consultas:['Límite de consultas alcanzado','Esperá unos minutos e intentá nuevamente.'],
   solicitud_duplicada:['Solicitud duplicada','Iniciá una nueva consulta.'],
   dato_invalido:['Patente no admitida por la fuente','Verificá el formato.'],
   respuesta_no_verificada:['Respuesta no confirmada','No se pudo confirmar la información de la fuente.'],
   servicio_no_disponible:['Consulta temporalmente no disponible','Intentá nuevamente más tarde.']
 };
 const result=(message,type)=>DattaUtil.result('dqResult',message[0],message[1],type);

 function load(url,schema){
   if(!cache.has(url)){
     const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
     const task=(async()=>{
       const response=await fetch(url,{signal:controller.signal,credentials:'same-origin'});
       if(!response.ok)throw Error('Base no disponible');
       const data=await response.json();
       if(!validarBase(data,schema))throw Error('Base técnica inválida');
       return data;
     })().catch(error=>{cache.delete(url);throw error;}).finally(()=>clearTimeout(timer));
     cache.set(url,task);
   }
   return cache.get(url);
 }
 async function localLookup(plate) {
   const shard = segmentoAutomotor(plate);
   const outcomes = await Promise.allSettled([
     load('./data/transporte-escolar.json?v=1', 1),
     load('./data/vehiculos-ampliados.json?v=1', 2),
     load('./data/vehiculos-regionales.json?v=1', 3),
     load('./data/vehiculos-arba.json?v=1', 3),
     load('./data/vehiculos-federales.json?v=1', 3),
     load('./data/vehiculos-entrerrianos.json?v=1', 3),
     load('./data/vehiculos-consultados.json?v=3', 3),
     load('./data/vehiculos-publicaciones.json?v=1', 3),
     load('./data/vehiculos-vpgn.json?v=1', 3),
     ...(shard === null ? [] : [load('./data/arba-historico/' + shard + '.json?v=1', 3)])
   ]);
   return {
     matches: buscarEnPadrones(plate, ...outcomes.map(value => value.value)),
     failed: outcomes.filter(value => value.status === 'rejected').length
   };
 }
 function showRemote(data){
   // El servidor usa los mismos padrones y conserva las coincidencias adicionales.
   if (Array.isArray(data.coincidencias) && data.coincidencias.length) {
     const matches = data.coincidencias.filter(item => item?.patente === data.patente && text(item.meta?.nombre) && fields.some(k => item[k]));
     if (matches.length) {showLocal({matches, failed: 0, aviso: text(data.aviso)});return;}
   }
   DattaUtil.fields('dqResult','Datos básicos del vehículo',[
     ['Patente',data.patente],['Marca',display(text(data.marca))],['Modelo',display(text(data.modelo))],['Versión',display(text(data.version))],['Año',display(year(data.anio))],['Fuente',text(data.fuente)||'Proveedor vehicular autorizado']
   ],'success');
 }
 function etiquetaAnio(meta){
   if(meta.tipoAnio === 'fabricacion') return 'Año de fabricación';
   if(meta.tipoAnio === 'modelo-chasis') return 'Año modelo del chasis';
   return 'Año';
 }
 function showLocal(found){
   const [data,...other]=found.matches,kind=data.meta.kind;
   const rows=[
     ['Patente',data.patente],
     [kind==='chasis'?'Marca del chasis':kind==='escolar'?'Marca / descripción según fuente':'Marca',display(data.marca)],
     [kind==='chasis'?'Modelo del chasis':'Modelo',kind==='escolar'&&!data.modelo?'No separado en la fuente':display(data.modelo)],
     [data.meta.tipoVersion === 'denominacion' ? 'Versión / detalle según ARBA' : 'Versión',display(data.version)],[etiquetaAnio(data.meta),display(data.anio)],
     ['Fuente',data.meta.nombre],['Referencia temporal',data.meta.fecha]
   ];
   const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
   for(const alt of other){
     if(alt.meta.tipoAnio === 'modelo-chasis' && !data.anio && alt.anio && norm(alt.marca) === norm(data.marca)){
       rows.push(['Año modelo del chasis',alt.anio + ' — ' + alt.meta.nombre + ' (' + alt.meta.fecha + ')']);
       continue;
     }
     const conflict=fields.some(k=>data[k]&&alt[k]&&norm(data[k])!==norm(alt[k]));
     const extra=fields.some(k=>!data[k]&&alt[k]);
     if(conflict||extra){
       const altYear = alt.anio && [etiquetaAnio(alt.meta), alt.anio].join(' ');
       const desc=[alt.marca,alt.modelo,alt.version,altYear].filter(Boolean).join(' · ');
       rows.push([conflict?'Otra fuente con diferencias':'Otra coincidencia',alt.meta.nombre+' — '+desc+' ('+alt.meta.fecha+')']);
     }else rows.push(['Coincidencia adicional',alt.meta.nombre+' ('+alt.meta.fecha+')']);
   }
   if(data.meta.historico)rows.push(['Alcance','Referencia histórica del vehículo.']);
   if(found.aviso)rows.push(['Aviso',found.aviso]);
   if(found.failed)rows.push(['Aviso','Una de las bases no pudo cargarse. El resultado mostrado corresponde a la fuente disponible.']);
   DattaUtil.fields('dqResult','Datos básicos del vehículo',rows,'success');
 }
 form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(busy)return;
   const plate=normalizarPatente(input.value);
   if(!plate){
     input.setAttribute('aria-invalid','true');
     result(['Patente no válida','Ingresá una patente argentina válida de auto o moto.'],'error');return;
   }
   input.setAttribute('aria-invalid','false');
   busy=true;button.disabled=true;button.textContent='Consultando…';form.setAttribute('aria-busy','true');
   result(['Consultando patente','Buscando los datos básicos del vehículo...'],'info');
   try{
     let apiError=null;
     const hasApi=typeof DattaApi!=='undefined'&&DattaApi.enabled(route);
     let local;
     const cargarLocal = () => local ??= localLookup(plate);
     if(hasApi){
       let pending = true;
       // Una respuesta rápida del servidor evita descargar los padrones al celular.
       const respaldo = setTimeout(() => {
         cargarLocal().then(found => {if (pending && found.matches.length) showLocal(found);}).catch(() => {});
       }, 450);
       try{
         const data=await DattaApi.request(route,{patente:plate});
         if(!data||data.verificado!==true||data.patente!==plate||![text(data.marca),text(data.modelo),text(data.version),year(data.anio)].some(Boolean))throw Object.assign(Error(),{code:'respuesta_no_verificada'});
         showRemote(data);return;
       }catch(error){apiError=error;}finally{pending=false;clearTimeout(respaldo);}
     }
     const found=await cargarLocal();
     if(found.matches.length){showLocal(found);return;}
     if(apiError&&apiError.code!=='patente_sin_datos'){result(messages[apiError.code]||messages.servicio_no_disponible,'error');return;}
     if(found.failed){result(['Base técnica temporalmente no disponible','No se pudieron revisar todas las fuentes. Intentá nuevamente.'],'error');return;}
     result(['Sin datos en las fuentes disponibles','Ninguna de las fuentes disponibles devolvió datos para esta patente. La cobertura de autos y motos es parcial.'],'info');
   }catch(error){result(messages.servicio_no_disponible,'error');}
   finally{busy=false;button.disabled=false;button.textContent='Consultar patente';form.setAttribute('aria-busy','false');}
 });
}
