(() => {
  'use strict';
  const endpoint = 'https://dattaquest-consultacuit.sizedhatch64.chatgpt.site/api/solicitudes';
  const services = {
    celularPersona: 'Averiguación de celular a partir de una persona',
    personas: 'Informe de Persona', guia: 'Titularidad de línea fija',
    celulares: 'Titularidad de celular', patentes: 'Identificación de patentes'
  };
  const key = 'dq:comprobante:';
  const draft = 'dq:celular';
  const ticketFormat = /^DQ[A-F0-9]{10}$/;
  const byId = id => document.getElementById(id);
  const read = k => {
    try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; }
  };

  function receipt() {
    const ticket = location.hash.slice(1);
    const order = ticketFormat.test(ticket) && read(key + ticket);
    if (!order || !Object.hasOwn(services, order.service)) return;
    const {name, email, carrier, concept, service} = order;
    const fields = [['Ticket',ticket],['Informe',services[service]],[service === 'celularPersona' ? 'DNI' : 'Concepto',concept],
      ['Nombre',name],['Tu Email',email],['Compañía',carrier]];
    for (const [label,value] of fields) {
      if (!value) continue;
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      byId('dq-datos').append(term,detail);
    }
    byId('dq-'+service).hidden = false;
    byId('dq-enviar').href += '?subject=' + encodeURIComponent('Comprobantes · '+ticket);
    byId('dq-imprimir').onclick = () => window.print();
    byId('dq-vacio').hidden = true;
    byId('dq-recibo').hidden = false;
  }
  if (byId('dq-recibo')) {
    receipt();
    window.addEventListener('hashchange', () => location.reload());
    return;
  }

  const form = document.querySelector('form[data-dq-servicio]');
  if (!form) return;
  const service = form.dataset.dqServicio;
  const navigate = url => window.DattaClick ? window.DattaClick.navigate(url) : location.assign(url);
  const button = form.querySelector('[type=submit]');
  const message = document.createElement('div');
  message.className = 'dq-aviso';
  message.setAttribute('role','status');
  button.parentElement.insertAdjacentElement('afterend', message);
  const notify = text => {
    message.textContent = text;
    message.scrollIntoView({block:'nearest'});
  };

  if (service === 'celulares' && byId('compañia')) {
    // Compatibilidad con la pantalla de revisión anterior.
    const params = new URLSearchParams(location.search);
    const data = params.has('numero') ? Object.fromEntries(params) : read(draft);
    if (!data?.numero || !data.area || !data.email) {
      button.disabled = true;
      notify('Volvé al inicio y completá los datos del celular.');
      return;
    }
    for (const name of ['area','numero','email','compania']) {
      form.elements.namedItem(name).value = String(data[name] || (name==='compania' && data.select) || '');
    }
    byId('numero').textContent = data.area+'-'+data.numero;
    byId('compañia').textContent = form.elements.namedItem('compania').value;
    byId('mail').textContent = data.email;
    if (params.has('numero')) {
      sessionStorage.setItem(draft,JSON.stringify(data));
      history.replaceState(null,'',location.pathname);
    }
  }

  function payload() {
    const data = new FormData(form);
    const field = name => String(data.get(name) || '').trim().replace(/\s+/g,' ');
    const digits = name => field(name).replace(/[ .()-]/g,'');
    const order = {service};
    if (service === 'personas' || service === 'celularPersona') {
      const mobile = service === 'celularPersona';
      order.name = field('nombre').normalize('NFC');
      order.concept = digits('dni');
      if (mobile) {
        if (!order.name && !order.concept) throw new Error('Ingresá nombre y apellido, DNI o ambos.');
        order.authorized = data.has('autorizacion');
        if (!order.authorized) throw new Error('Confirmá que tenés autorización para la búsqueda.');
      }
      if ((!mobile || order.name) && !/^\p{L}[\p{L}\p{M}.'’\-]*(?: \p{L}[\p{L}\p{M}.'’\-]*)+$/u.test(order.name))
        throw new Error('Ingresá el nombre y el apellido completos.');
      if ((!mobile || order.concept) && (!/^\d{6,8}$/.test(order.concept) || /^0+$/.test(order.concept)))
        throw new Error('Ingresá un DNI válido de 6 a 8 dígitos.');
    } else if (service === 'patentes') {
      order.concept = field('PHONE_number').replace(/[ -]/g,'').toUpperCase();
      if (!/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,7}$/.test(order.concept))
        throw new Error('Revisá la patente. Por ejemplo, ABC 123 o AB 123 CD.');
    } else {
      const cell = service === 'celulares';
      const area = digits(cell ? 'area' : 'PHONE_prefix');
      const number = digits(cell ? 'numero' : 'PHONE_number');
      if ((cell || area) && !/^0?\d{2,4}$/.test(area)) throw new Error('Revisá el código de área.');
      if (!(cell ? /^\d{6,10}$/ : /^\d{6,11}$/).test(number)) throw new Error('Revisá el número de teléfono.');
      order.concept = (area ? area+'-' : '') + number;
      if (cell) {
        const carrier = field('select') || field('compania');
        order.carrier = carrier === 'Identificar Proveedor Móvil' ? 'A identificar' : carrier;
      }
    }
    if (service === 'personas' || service === 'celularPersona' || service === 'celulares') {
      order.email = field('email');
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(order.email)) throw new Error('Revisá tu correo electrónico.');
    }
    return order;
  }

  let busy = false;
  const pending = 'dq:pendiente:'+service;
  const reset = () => {
    button.disabled = busy = false;
    message.textContent = '';
    form.removeAttribute('aria-busy');
  };
  window.addEventListener('pageshow', e => { if (e.persisted) reset(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    let order;
    try { order = payload(); } catch (err) { notify(err.message); return; }
    let id;
    try {
      if (form.dataset.dqAccion === 'preparacion') {
        const [area,numero] = order.concept.split('-');
        sessionStorage.setItem(draft,JSON.stringify({area,numero,compania:order.carrier,email:order.email}));
        navigate('./show_data.html');
        return;
      }
      const previous = read(pending);
      id = previous && JSON.stringify(previous.order) === JSON.stringify(order)
        ? previous.id : Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
      sessionStorage.setItem(pending,JSON.stringify({id,order}));
    } catch {
      notify('Habilitá el almacenamiento de la pestaña para guardar el comprobante.');
      return;
    }
    button.disabled = busy = true;
    form.setAttribute('aria-busy','true');
    message.textContent = 'Registrando tu solicitud…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let ticket;
    try {
      const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({...order,id}),credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'error',signal:controller.signal});
      if (response.ok) ticket = (await response.json()).ticket;
      if (!ticketFormat.test(ticket)) {
        reset();
        notify(response.status===400 ? 'Revisá los datos y volvé a intentarlo.' :
          'No pudimos confirmar el pedido. Esperá un momento y reintentá con los mismos datos.');
        return;
      }
      sessionStorage.setItem(key+ticket,JSON.stringify(order));
      sessionStorage.removeItem(pending);
      form.dispatchEvent(new CustomEvent('dq:pedido',{bubbles:true}));
      navigate('./comprobante.html#'+ticket);
    } catch {
      reset();
      notify(ticket ? 'Solicitud registrada. Guardá tu ticket '+ticket+' y contactá a DattaQuest.' :
        'No pudimos confirmar el pedido. Revisá la conexión y reintentá con los mismos datos.');
    } finally { clearTimeout(timer); }
  },true);
})();
