/* Importación local de texto visible, iniciada por el visitante.
 * No accede al portal oficial, no automatiza reCAPTCHA y no usa red ni almacenamiento. */
(function(root){
 'use strict';
 const pattern=/^(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3})$/;
 const plate=value=>typeof value==='string'&&/^[A-Za-z0-9 .-]+$/.test(value.trim())?value.trim().toUpperCase().replace(/[ .-]/g,''):'';
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
 const names={marca:'marca',modelo:'modelo',version:'version','ano modelo':'anio',ano:'anio',patente:'patente',dominio:'patente'};
 const label=/^(marca|modelo|versi[oó]n|a[nñ]o(?:\s+modelo)?|patente|dominio)(?:\s*[:=]\s*|\s+|$)(.*)$/i;
 const explicit=/^(marca|modelo|versi[oó]n|a[nñ]o(?:\s+modelo)?|patente|dominio)(?:\s*[:=]\s*.*)?$/i;
 const section=/^(?:detalles del veh[ií]culo|datos del veh[ií]culo|registro(?:\s+seccional)?(?:\s*[:=]|\s+|$))/i;
 const privateLabel=/^(?:solicitante|cuil|cuit|dni|documento|e-?mail|correo|titular|domicilio|direcci[oó]n|tel[eé]fono|chasis|motor)(?:\s*[:=]|\s+|$)/i;
 const fail=code=>Object.assign(Error(code),{code});
 function parse(text,expected){
  const p=plate(expected);
  if(!pattern.test(p))throw fail('patente_invalida');
  if(typeof text!=='string'||!text.trim()||text.length>4000)throw fail('texto_invalido');
  const lines=text.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').split('\n').map(s=>s.trim()).filter(Boolean);
  const data={};let pending='';
  function set(key,value){
   value=value.trim().replace(/\s+/g,' ');
   if(!value)return;
   if(data[key]&&data[key]!==value)throw fail('datos_ambiguos');
   data[key]=value;
  }
  for(const line of lines){
   const parts=line.split(/\t+/).map(x=>x.trim()).filter(Boolean);
   if(parts.some(x=>privateLabel.test(x)||/@/.test(x)))throw fail('datos_personales');
   if(section.test(line)){pending='';continue;}
   if(parts.length===2&&names[normalize(parts[0].replace(/:$/,''))]){
    pending='';set(names[normalize(parts[0].replace(/:$/,''))],parts[1]);continue;
   }
   const m=label.exec(line);
   if(pending&&!explicit.test(line)){set(pending,line);pending='';continue;}
   if(m){
    pending=names[normalize(m[1])]||'';
    if(m[2].trim()){set(pending,m[2]);pending='';}
    continue;
   }
  }
  if(data.patente&&plate(data.patente)!==p)throw fail('patente_distinta');
  const missing=v=>/^(?:no informado|sin informaci[oó]n|sin datos)$/i.test(v||'');
  const validText=v=>typeof v==='string'&&v.length>0&&v.length<=180&&/^[\p{L}\p{N}\s.,'’()\/+&%-]+$/u.test(v)&&!/^https?:/i.test(v)&&!privateLabel.test(v)&&!missing(v);
  if(!validText(data.marca)||!/\p{L}/u.test(data.marca)||!validText(data.modelo))throw fail('datos_incompletos');
  const y=data.anio||'';
  if(y&&!missing(y)&&(!/^\d{4}$/.test(y)||Number(y)<1886||Number(y)>new Date().getFullYear()+1))throw fail('anio_invalido');
  if(data.version&&!validText(data.version)&&!missing(data.version))throw fail('texto_invalido');
  return {patente:p,marca:data.marca,modelo:data.modelo,version:validText(data.version)?data.version:'No informado',anio:/^\d{4}$/.test(y)?y:'No informado'};
 }
 if(typeof module==='object'&&module.exports)module.exports={parse};
 if(!root.document)return;
 const doc=root.document,form=doc.getElementById('dqImportForm');
 if(!form)return;
 const field=doc.getElementById('dqImportedText'),confirm=doc.getElementById('dqConfirmVehicle'),input=doc.getElementById('dqValue'),result=doc.getElementById('dqImportResult');
 const messages={
  patente_invalida:'Ingresá una patente argentina válida en el campo superior.',
  texto_invalido:'Pegá únicamente los datos visibles del vehículo.',
  datos_ambiguos:'Hay campos repetidos con datos distintos. Copiá un único resultado.',
  datos_personales:'El texto contiene datos ajenos a la identificación básica. Copiá únicamente Detalles del Vehículo.',
  patente_distinta:'La patente del texto no coincide con la patente ingresada.',
  datos_incompletos:'No se reconocieron marca y modelo. Copiá el bloque completo de detalles.',
  anio_invalido:'No se pudo interpretar el año del vehículo.'
 };
 function clear(){result.textContent='';result.classList.remove('is-visible');confirm.checked=false;}
 input.addEventListener('input',clear);field.addEventListener('input',clear);
 form.addEventListener('submit',e=>{
  e.preventDefault();
  if(!confirm.checked){root.DattaUtil.result('dqImportResult','Confirmá la correspondencia','Verificá que los datos copiados correspondan a la patente de arriba.','info');return;}
  try{
   const d=parse(field.value,input.value);
   root.DattaUtil.fields('dqImportResult','Datos importados (no verificados por DattaQuest)',[
    ['Patente ingresada',d.patente],['Marca',d.marca],['Modelo',d.modelo],['Versión',d.version],['Año',d.anio]
   ],'info');
   field.value='';confirm.checked=false;
  }catch(error){root.DattaUtil.result('dqImportResult','No se pudo importar',messages[error.code]||messages.texto_invalido,'error');}
 });
})(typeof window==='object'?window:globalThis);
