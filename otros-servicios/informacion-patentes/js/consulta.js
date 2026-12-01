/* Consulta interna: base técnica abierta y conector autorizado opcional. */
(function(){
 'use strict';
 const form=document.getElementById('dqForm');
 const input=document.getElementById('dqValue');
 const button=form.querySelector('button[type=submit]');
 let busy=false, indexPromise;
 const route='informacion-patentes';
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
 const text=value=>typeof value==='string'?value.trim():'';
 const year=value=>(typeof value==='number'||typeof value==='string')&&/^\d{4}$/.test(String(value))&&Number(value)>=1886&&Number(value)<=new Date().getFullYear()+1?String(value):'';
 const display=value=>value||'No informado';
 function result(message,type){DattaUtil.result('dqResult',message[0],message[1],type);}
 async function localIndex(){
   if(!indexPromise){
     const controller=new AbortController();
     const timer=setTimeout(()=>controller.abort(),8000);
     indexPromise=(async()=>{
       const response=await fetch('./data/transporte-escolar.json?v=1',{signal:controller.signal,credentials:'same-origin'});
       if(!response.ok)throw Error('Base no disponible');
       const data=await response.json();
       if(data?.schema!==1||!data.registros||typeof data.registros!=='object'||Array.isArray(data.registros)||!Array.isArray(data.fuentes))throw Error('Base inválida');
       return data;
     })().catch(error=>{indexPromise=null;throw error;}).finally(()=>clearTimeout(timer));
   }
   return indexPromise;
 }
 async function localLookup(plate){
   const data=await localIndex();
   if(!Object.hasOwn(data.registros,plate))return null;
   const entry=data.registros[plate];
   if(!entry||entry.fuente!==0||![text(entry.marca),text(entry.modelo),year(entry.anio)].some(Boolean))return null;
   return {patente:plate,marca:text(entry.marca),modelo:text(entry.modelo),version:'',anio:year(entry.anio)};
 }
 function show(data,local){
   DattaUtil.fields('dqResult','Datos básicos del vehículo',[
     ['Patente',data.patente],
     [local?'Marca / descripción según fuente':'Marca',display(text(data.marca))],
     ['Modelo',local&&!text(data.modelo)?'No separado en la fuente':display(text(data.modelo))],
     ['Versión',display(text(data.version))],
     ['Año',display(year(data.anio))],
     ['Fuente',local?'Buenos Aires Data — Transporte de escolares (cobertura parcial)':'Proveedor vehicular autorizado']
   ],'success');
 }
 form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(busy)return;
   const raw=input.value.trim();
   const plate=/^[A-Za-z0-9 .-]+$/.test(raw)?raw.toUpperCase().replace(/[ .-]/g,''):'';
   if(!/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/.test(plate)){
     input.setAttribute('aria-invalid','true');
     result(['Patente no válida','Ingresá una patente argentina válida de auto o moto.'],'error');
     return;
   }
   input.setAttribute('aria-invalid','false');
   const isCar=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/.test(plate);
   busy=true;button.disabled=true;button.textContent='Consultando…';form.setAttribute('aria-busy','true');
   result(['Consultando patente','Buscando los datos básicos del vehículo...'],'info');
   try{
     let localFailed=false, local=null, apiError=null;
     const hasApi=isCar&&typeof DattaApi!=='undefined'&&DattaApi.enabled(route);
     if(hasApi){
       try{
         const data=await DattaApi.request(route,{patente:plate});
         if(!data||data.verificado!==true||data.patente!==plate||![text(data.marca),text(data.modelo),text(data.version),year(data.anio)].some(Boolean))throw Object.assign(Error(),{code:'respuesta_no_verificada'});
         show(data,false);return;
       }catch(error){apiError=error;}
     }
     if(isCar){try{local=await localLookup(plate);}catch(error){localFailed=true;}}
     if(local){show(local,true);return;}
     if(apiError&&apiError.code!=='patente_sin_datos'){result(messages[apiError.code]||messages.servicio_no_disponible,'error');return;}
     if(localFailed){result(['Base técnica temporalmente no disponible','No pudimos cargar la base abierta. Intentá nuevamente.'],'error');return;}
     result(['Sin datos en las fuentes disponibles',isCar?'La base abierta cubre transporte escolar de CABA. No encontrar una patente no indica que no exista.':'La base abierta actual no incluye motocicletas.'],'info');
   }finally{busy=false;button.disabled=false;button.textContent='Consultar patente';form.setAttribute('aria-busy','false');}
 });
})();