/* Consulta interna: registros técnicos públicos, sin datos de titulares. */
(function(){
 'use strict';
 const form=document.getElementById('dqForm'), input=document.getElementById('dqValue'), button=form.querySelector('button[type=submit]');
 const route='informacion-patentes', cache=new Map();
 let busy=false;
 const validPlate=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/;
 const carPlate=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/;
 const text=value=>typeof value==='string'&&value.trim().length<=200?value.trim():'';
 const year=value=>(typeof value==='number'||typeof value==='string')&&/^\d{4}$/.test(String(value))&&Number(value)>=1886&&Number(value)<=new Date().getFullYear()+1?String(value):'';
 const display=value=>value||'No informado';
 const fields=['marca','modelo','version','anio'];
 const sourceMeta={
   'caba-escolares':{nombre:'Buenos Aires Data — Transporte de escolares (cobertura parcial)',fecha:'Descarga: 30/11/2026',kind:'escolar'},
   'cordoba-taxis':{nombre:'Córdoba — taxis (archivo histórico de enero de 2019)',fecha:'2019-01',kind:'standard',historico:true},
   'cordoba-remises':{nombre:'Córdoba — remises (archivo histórico de enero de 2019)',fecha:'2019-01',kind:'standard',historico:true},
   'caba-historico':{nombre:'Buenos Aires Data — Transporte escolar histórico',fecha:'Fecha individual no informada',kind:'historico',historico:true},
   'salta-amt':{nombre:'Salta — AMT, padrón público de taxis y remises',fecha:'Padrón: 05/10/2026',kind:'standard'},
   'caba-colectivos':{nombre:'CABA — Parque Móvil RUTAP',fecha:'Archivos de febrero a septiembre de 2026',kind:'chasis',historico:true}
 };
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
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 function load(url,schema){
   if(!cache.has(url)){
     const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
     const task=(async()=>{
       const response=await fetch(url,{signal:controller.signal,credentials:'same-origin'});
       if(!response.ok)throw Error('Base no disponible');
       const data=await response.json();
       if(data?.schema!==schema)throw Error('Base inválida');
       if(schema===1&&(!object(data.registros)||!Array.isArray(data.fuentes)))throw Error('Base escolar inválida');
       if(schema===2&&(!object(data.fuentes)||Object.keys(sourceMeta).filter(k=>k!=='caba-escolares').some(k=>!object(data.fuentes[k]?.registros))))throw Error('Base ampliada inválida');
       return data;
     })().catch(error=>{cache.delete(url);throw error;}).finally(()=>clearTimeout(timer));
     cache.set(url,task);
   }
   return cache.get(url);
 }
 function candidate(plate,id,values){
   const meta=sourceMeta[id];
   if(!meta||!Array.isArray(values)||values.length!==4)return null;
   const item={patente:plate,id,meta,marca:text(values[0]),modelo:text(values[1]),version:text(values[2]),anio:year(values[3])};
   return fields.some(k=>item[k])?item:null;
 }
 async function localLookup(plate){
   const outcomes=await Promise.allSettled([load('./data/transporte-escolar.json?v=1',1),load('./data/vehiculos-ampliados.json?v=1',2)]);
   const matches=[];
   const original=outcomes[0];
   if(original.status==='fulfilled'&&Object.hasOwn(original.value.registros,plate)){
     const entry=original.value.registros[plate];
     if(entry?.fuente===0){const x=candidate(plate,'caba-escolares',[entry.marca,entry.modelo,'',entry.anio]);if(x)matches.push(x);}
   }
   const expanded=outcomes[1];
   if(expanded.status==='fulfilled'){
     for(const id of Object.keys(sourceMeta)){
       if(id==='caba-escolares')continue;
       const records=expanded.value.fuentes[id].registros;
       if(Object.hasOwn(records,plate)){const x=candidate(plate,id,records[plate]);if(x)matches.push(x);}
     }
   }
   // Prefer an intact, more detailed record. Never fill an absent field using
   // an unrelated or incompatible record; other source values are shown separately.
   const score=x=>fields.reduce((n,k)=>n+(x[k]?1:0),0)*10+(x.meta.historico?0:1);
   matches.sort((a,b)=>score(b)-score(a));
   return {matches,failed:outcomes.filter(x=>x.status==='rejected').length};
 }
 function showRemote(data){
   DattaUtil.fields('dqResult','Datos básicos del vehículo',[
     ['Patente',data.patente],['Marca',display(text(data.marca))],['Modelo',display(text(data.modelo))],['Versión',display(text(data.version))],['Año',display(year(data.anio))],['Fuente','Proveedor vehicular autorizado']
   ],'success');
 }
 function showLocal(found){
   const [data,...other]=found.matches,kind=data.meta.kind;
   const rows=[
     ['Patente',data.patente],
     [kind==='chasis'?'Marca del chasis':kind==='escolar'?'Marca / descripción según fuente':'Marca',display(data.marca)],
     [kind==='chasis'?'Modelo del chasis':'Modelo',kind==='escolar'&&!data.modelo?'No separado en la fuente':display(data.modelo)],
     ['Versión',display(data.version)],['Año',display(data.anio)],
     ['Fuente',data.meta.nombre],['Referencia temporal',data.meta.fecha]
   ];
   const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
   for(const alt of other){
     const conflict=fields.some(k=>data[k]&&alt[k]&&norm(data[k])!==norm(alt[k]));
     const extra=fields.some(k=>!data[k]&&alt[k]);
     if(conflict||extra){
       const desc=[alt.marca,alt.modelo,alt.version,alt.anio].filter(Boolean).join(' · ');
       rows.push([conflict?'Otra fuente con diferencias':'Otra coincidencia',alt.meta.nombre+' — '+desc+' ('+alt.meta.fecha+')']);
     }else rows.push(['Coincidencia adicional',alt.meta.nombre+' ('+alt.meta.fecha+')']);
   }
   if(data.meta.historico)rows.push(['Alcance','Registro histórico; no acredita vigencia ni radicación actual.']);
   if(found.failed)rows.push(['Aviso','Una de las bases no pudo cargarse. El resultado mostrado corresponde a la fuente disponible.']);
   DattaUtil.fields('dqResult','Datos básicos del vehículo',rows,'success');
 }
 form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(busy)return;
   const raw=input.value.trim(),plate=/^[A-Za-z0-9 .-]+$/.test(raw)?raw.toUpperCase().replace(/[ .-]/g,''):'';
   if(!validPlate.test(plate)){
     input.setAttribute('aria-invalid','true');
     result(['Patente no válida','Ingresá una patente argentina válida de auto o moto.'],'error');return;
   }
   input.setAttribute('aria-invalid','false');
   busy=true;button.disabled=true;button.textContent='Consultando…';form.setAttribute('aria-busy','true');
   result(['Consultando patente','Buscando los datos básicos del vehículo...'],'info');
   try{
     let apiError=null;
     const hasApi=carPlate.test(plate)&&typeof DattaApi!=='undefined'&&DattaApi.enabled(route);
     if(hasApi){
       try{
         const data=await DattaApi.request(route,{patente:plate});
         if(!data||data.verificado!==true||data.patente!==plate||![text(data.marca),text(data.modelo),text(data.version),year(data.anio)].some(Boolean))throw Object.assign(Error(),{code:'respuesta_no_verificada'});
         showRemote(data);return;
       }catch(error){apiError=error;}
     }
     const found=await localLookup(plate);
     if(found.matches.length){showLocal(found);return;}
     if(apiError&&apiError.code!=='patente_sin_datos'){result(messages[apiError.code]||messages.servicio_no_disponible,'error');return;}
     if(found.failed){result(['Base técnica temporalmente no disponible','No se pudieron revisar todas las fuentes. Intentá nuevamente.'],'error');return;}
     result(['Sin datos en las fuentes disponibles',carPlate.test(plate)?'No encontramos esta patente en los registros disponibles de CABA, Córdoba y Salta. Esto no significa que no exista.':'La base actual no incluye motocicletas.'],'info');
   }catch(error){result(messages.servicio_no_disponible,'error');}
   finally{busy=false;button.disabled=false;button.textContent='Consultar patente';form.setAttribute('aria-busy','false');}
 });
})();
