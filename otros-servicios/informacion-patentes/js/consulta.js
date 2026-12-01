/* Información de patentes: sólo datos básicos confirmados por la fuente. */
(function(){
 'use strict';
 const form = document.getElementById('dqForm');
 const input = document.getElementById('dqValue');
 const button = form.querySelector('button[type=submit]');
 let busy = false;
 const route = 'informacion-patentes';
 const unavailable = ['Consulta todavía no habilitada', 'La fuente automática todavía no está habilitada. Si ya consultaste el vehículo en DNRPA, podés importar el resultado con la opción de abajo.'];
 const messages = {
   proveedor_sin_configurar: unavailable, proteccion_sin_configurar: unavailable,
   proveedor_no_autorizado: ['Fuente no disponible', 'La fuente no autorizó la consulta.'],
   patente_sin_datos: ['Sin datos disponibles', 'La fuente consultada no encontró información para esta patente. Esto no significa que la patente no exista.'],
   cupo_agotado: ['Cupo de consultas agotado', 'El proveedor alcanzó su cupo. Intentá en otro momento.'],
   limite_diario: ['Cupo diario alcanzado', 'Volvé a consultar mañana.'],
   limite_consultas: ['Límite de consultas alcanzado', 'Esperá unos minutos e intentá nuevamente.'],
   solicitud_duplicada: ['Solicitud duplicada', 'Iniciá una nueva consulta.'],
   dato_invalido: ['Patente no admitida por la fuente', 'Verificá el formato de la patente.'],
   respuesta_no_verificada: ['Respuesta no confirmada', 'No se pudo confirmar la información devuelta por la fuente.'],
   servicio_no_disponible: ['Consulta temporalmente no disponible', 'Intentá nuevamente más tarde.']
 };
 const text = value => typeof value === 'string' ? value.trim() : '';
 const year = value => (typeof value === 'number' || typeof value === 'string') && /^\d{4}$/.test(String(value)) && Number(value)>=1886 && Number(value)<=new Date().getFullYear()+1 ? String(value) : '';
 function result(message,type){ DattaUtil.result('dqResult', message[0], message[1], type); }
 form.addEventListener('submit', async event => {
   event.preventDefault();
   if (busy) return;
   const raw = input.value.trim();
   const plate = /^[A-Za-z0-9 .-]+$/.test(raw) ? raw.toUpperCase().replace(/[ .-]/g,'') : '';
   if (!/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/.test(plate)) {
     input.setAttribute('aria-invalid','true');
     result(['Patente no válida','Ingresá una patente argentina válida de auto o moto.'],'error');
     return;
   }
   input.setAttribute('aria-invalid','false');
   if (!/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/.test(plate)) {
     result(['Formato de moto sin cobertura confirmada','La fuente integrada documenta formatos de autos. Para consultar una moto, utilizá la alternativa indicada.'],'info');
     return;
   }
   if (!DattaApi.enabled(route)) {result(unavailable,'info');const assisted=document.getElementById('dqAssisted');if(assisted)assisted.open=true;return;}
   busy=true;button.disabled=true;button.textContent='Consultando…';form.setAttribute('aria-busy','true');
   result(['Consultando patente','Buscando los datos básicos del vehículo...'],'info');
   try {
     const data=await DattaApi.request(route,{patente:plate});
     if (!data || data.verificado!==true || data.patente!==plate || ![text(data.marca),text(data.modelo),text(data.version),year(data.anio)].some(Boolean)) throw Object.assign(Error(),{code:'respuesta_no_verificada'});
     const display=value=>value||'No informado';
     DattaUtil.fields('dqResult','Datos básicos del vehículo',[
       ['Patente',plate],['Marca',display(text(data.marca))],['Modelo',display(text(data.modelo))],
       ['Versión',display(text(data.version))],['Año',display(year(data.anio))]
     ],'success');
   } catch(error){result(messages[error?.code]||messages.servicio_no_disponible,'error');}
   finally {busy=false;button.disabled=false;button.textContent='Consultar patente';form.setAttribute('aria-busy','false');}
 });
})();
