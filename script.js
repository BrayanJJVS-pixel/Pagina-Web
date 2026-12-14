const api = 'api.php';

// Envía peticiones GET o POST al servidor PHP y devuelve la respuesta JSON
async function pedir(accion, datos = null, params = '') {
    const url = `${api}?accion=${accion}${params}`;
    const opciones = datos
        ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(datos)
          }
        : { method: 'GET' };

    const resp = await fetch(url, opciones);
    return await resp.json();
}

// Genera un folio único con prefijo y número aleatorio
function crearFolio(prefijo, min, max) {
    return `${prefijo}-${Math.floor(min + Math.random() * max)}`;
}

// Alterna visibilidad de elementos DOM mediante ciclos
function mostrarSolo(mostrar, ocultar) {
    for (const el of mostrar) el?.classList.remove('oculto');
    for (const el of ocultar) el?.classList.add('oculto');
}

// Obtiene la sesión activa guardada en sessionStorage
function sesionActual() {
    return JSON.parse(sessionStorage.getItem('usuario_activo'));
}

document.addEventListener('DOMContentLoaded', () => {
    const sec_login = document.getElementById('sec_login');
    const sec_reg = document.getElementById('sec_registro');
    const sec_panel = document.getElementById('sec_panel');
    const barra = document.getElementById('barra_sesion');
    const form_login = document.getElementById('form_login');
    const form_reg = document.getElementById('form_registro');

    // Cambia entre pantallas de inicio de sesión y registro
    document.getElementById('ir_registro')?.addEventListener('click', (e) => {
        e.preventDefault();
        mostrarSolo([sec_reg], [sec_login]);
    });

    document.getElementById('ir_login')?.addEventListener('click', (e) => {
        e.preventDefault();
        mostrarSolo([sec_login], [sec_reg]);
    });

    // CREATE: Registra un nuevo ciudadano en MySQL
    form_reg?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nombre = document.getElementById('nombre_reg').value.trim();
        const direccion = document.getElementById('dir_reg').value.trim();
        const correo = document.getElementById('correo_reg').value.trim().toLowerCase();
        const clave = document.getElementById('clave_reg').value;

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            alert('Por favor, ingrese un formato de correo electrónico válido.');
            return;
        }

        const res = await pedir('crear_usuario', { nombre, direccion, correo, clave, rol: 'ciudadano' });
        if (!res.ok) {
            alert(res.error || 'No se pudo completar el registro.');
            return;
        }

        alert('¡Registro exitoso! Ahora puede iniciar sesión.');
        form_reg.reset();
        mostrarSolo([sec_login], [sec_reg]);
    });

    // READ: Valida credenciales contra la tabla usuarios
    form_login?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const correo = document.getElementById('correo_login').value.trim().toLowerCase();
        const clave = document.getElementById('clave_login').value;

        const res = await pedir('login', { correo, clave });
        if (!res.ok) {
            alert(res.error || 'Credenciales incorrectas.');
            return;
        }

        sessionStorage.setItem('usuario_activo', JSON.stringify(res.usuario));
        arrancarApp(res.usuario);
    });

    // Cierra sesión activa
    document.getElementById('btn_salir')?.addEventListener('click', () => {
        sessionStorage.removeItem('usuario_activo');
        mostrarSolo([sec_login], [sec_panel, barra]);
        form_login.reset();
    });

    configurarPestañas();
    configurarFormularios();

    const socio = sesionActual();
    if (socio) arrancarApp(socio);
});

// Inicializa el panel principal según el rol del usuario
function arrancarApp(socio) {
    const etiquetas = {
        administrador: 'Administrador',
        copaci: 'COPACI',
        ciudadano: 'Ciudadano'
    };
    const rol_texto = etiquetas[socio.rol] || 'Ciudadano';

    mostrarSolo(
        [document.getElementById('sec_panel'), document.getElementById('barra_sesion')],
        [document.getElementById('sec_login'), document.getElementById('sec_registro')]
    );

    document.getElementById('nombre_activo').innerHTML = `Usuario: <strong>${socio.nombre}</strong>`;
    document.getElementById('rol_activo').textContent = rol_texto;
    document.getElementById('titulo_panel').textContent = `Panel de Gestión: ${socio.nombre}`;
    document.getElementById('desc_panel').textContent = `Acceso como ${rol_texto}. Gestione los trámites, servicios y reportes comunitarios.`;

    // Muestra u oculta tarjetas según permisos del rol
    for (const tarjeta of document.querySelectorAll('.tarjeta_modulo')) {
        const roles = tarjeta.getAttribute('data-rol') || '';
        tarjeta.classList.toggle('oculto', !roles.includes(socio.rol));
    }

    const vista_vecino = document.getElementById('vista_vecino');
    const vista_admin = document.getElementById('vista_admin');
    const caja_avisos = document.getElementById('caja_avisos');

    if (socio.rol === 'administrador' || socio.rol === 'copaci') {
        mostrarSolo([vista_admin], [vista_vecino, caja_avisos]);
        cargarTablaAdmin();
    } else {
        mostrarSolo([vista_vecino, caja_avisos], [vista_admin]);
        cargarAvisos();
        cargarHistorial();
    }

    enlazarModulos(socio);
}

// Conecta cada módulo con su acción CRUD correspondiente
function enlazarModulos(socio) {
    const grilla = document.getElementById('grilla_modulos');
    const servicios = document.getElementById('sec_servicios');

    document.getElementById('btn_volver')?.addEventListener('click', () => {
        mostrarSolo([grilla], [servicios]);
    });

    const acciones = {
        'Nuevos Registros': altaUsuario,
        'Actualizar Registros': editarUsuario,
        'Eliminar Registros': bajaUsuario,
        'Opiniones y Comentarios': () => gestionarOpiniones(socio),
        'Solicitud de Eventos': () => gestionarEventos(socio),
        'Avisos a la Comunidad': () => gestionarAvisos(socio),
        'Informe Trimestral': mostrarInforme,
        'Trámite de Documentos': () => abrirServicio('pest_constancia'),
        'Reportes Ciudadanos': () => abrirServicio('pest_luminaria'),
        'Visualización de Eventos': verCartelera,
        'Membresía y Anuncios': () => verMembresia(socio)
    };

    for (const tarjeta of document.querySelectorAll('.tarjeta_modulo')) {
        const titulo = tarjeta.querySelector('h3').textContent.trim();
        const btn_viejo = tarjeta.querySelector('button');
        const btn_nuevo = btn_viejo.cloneNode(true);
        btn_viejo.parentNode.replaceChild(btn_nuevo, btn_viejo);

        if (acciones[titulo]) {
            btn_nuevo.addEventListener('click', acciones[titulo]);
        }
    }
}

// Abre la vista interna de servicios y activa una pestaña
function abrirServicio(pest_id) {
    mostrarSolo([document.getElementById('sec_servicios')], [document.getElementById('grilla_modulos')]);
    activarPestania(pest_id);
}

// Activa una pestaña específica
function activarPestania(pest_id) {
    for (const b of document.querySelectorAll('.btn_pestania')) {
        b.classList.toggle('activo', b.dataset.meta === pest_id);
    }
    for (const c of document.querySelectorAll('.contenido_pestania')) {
        c.classList.toggle('activo', c.id === pest_id);
    }
    if (pest_id === 'pest_historial') cargarHistorial();
}

function configurarPestañas() {
    for (const btn of document.querySelectorAll('.btn_pestania')) {
        btn.addEventListener('click', () => activarPestania(btn.dataset.meta));
    }
}

//CRUD USUARIOS

// CREATE: Da de alta un usuario desde el panel administrador
async function altaUsuario() {
    const nombre = prompt('Nombre completo del nuevo usuario:');
    if (!nombre) return;
    const correo = prompt('Correo electrónico:');
    if (!correo) return;
    const direccion = prompt('Dirección / Calle y Número:');
    if (!direccion) return;
    const clave = prompt('Contraseña asignada:');
    if (!clave) return;
    const rol = prompt('Rol (administrador / copaci / ciudadano):', 'ciudadano');

    const res = await pedir('crear_usuario', { nombre, direccion, correo, clave, rol });
    alert(res.ok ? `Usuario ${nombre} registrado con éxito.` : res.error);
}

// READ auxiliar: Lista usuarios de MySQL para seleccionar uno
async function elegirUsuario(mensaje) {
    const res = await pedir('listar_usuarios');
    const lista = res.datos || [];
    const texto = lista.map((u, i) => `${i + 1}. ${u.nombre} (${u.correo}) - Rol: ${u.rol}`).join('\n');
    const idx = parseInt(prompt(`${mensaje}\n\n${texto}`), 10) - 1;
    return lista[idx];
}

// UPDATE: Modifica datos de un usuario en MySQL
async function editarUsuario() {
    const item = await elegirUsuario('Seleccione el número de usuario a modificar:');
    if (!item) return;

    const nombre = prompt('Nuevo nombre:', item.nombre) || item.nombre;
    const direccion = prompt('Nueva dirección:', item.direccion) || item.direccion;
    const rol = prompt('Nuevo rol (administrador / copaci / ciudadano):', item.rol) || item.rol;

    const res = await pedir('actualizar_usuario', { id: item.id, nombre, direccion, rol });
    if (res.ok) alert('Expediente de usuario actualizado.');
}

// DELETE: Elimina un usuario de MySQL
async function bajaUsuario() {
    const item = await elegirUsuario('Seleccione el número de usuario a DAR DE BAJA:');
    if (item && confirm(`¿Está seguro de eliminar a ${item.nombre}?`)) {
        const res = await pedir('eliminar_usuario', { id: item.id });
        if (res.ok) alert('Usuario eliminado correctamente.');
    }
}

//OPINIONES, EVENTOS Y AVISOS

async function gestionarOpiniones(socio) {
    if (socio.rol === 'administrador' || socio.rol === 'copaci') {
        const res = await pedir('listar_opiniones');
        const lista = res.datos || [];
        if (!lista.length) {
            alert('No hay comentarios u opiniones registradas por los ciudadanos.');
            return;
        }
        const lineas = lista.map((f, i) => `${i + 1}. [${f.fecha_opinion}] ${f.usuario}: "${f.comentario}"`);
        alert(`OPINIONES Y COMENTARIOS RECIBIDOS:\n\n${lineas.join('\n')}`);
    } else {
        const comentario = prompt('Escriba su opinión, propuesta o sugerencia para la comunidad:');
        if (comentario) {
            const res = await pedir('crear_opinion', { usuario_id: socio.id, comentario });
            if (res.ok) alert('Su comentario ha sido enviado a la Mesa Directiva COPACI.');
        }
    }
}

async function gestionarEventos(socio) {
    if (socio.rol === 'administrador' || socio.rol === 'copaci') {
        const res = await pedir('listar_eventos');
        const lineas = (res.datos || []).map(
            (ev, i) => `${i + 1}. ${ev.titulo} | Fecha: ${ev.fecha_evento} | Lugar: ${ev.lugar} | Estatus: ${ev.estatus}`
        );
        alert(`SOLICITUDES DE EVENTOS REGISTRADAS:\n\n${lineas.join('\n')}`);
    } else {
        const titulo = prompt('Nombre del Evento a realizar:');
        if (!titulo) return;
        const fecha_evento = prompt('Fecha estimada (AAAA-MM-DD):');
        const lugar = prompt('Espacio comunitario requerido:');
        const descripcion = prompt('Descripción breve de la actividad:');

        const res = await pedir('crear_evento', {
            solicitante_id: socio.id,
            titulo,
            fecha_evento,
            lugar,
            descripcion
        });
        if (res.ok) alert('Solicitud de evento enviada a revisión por la Mesa Directiva.');
    }
}

async function gestionarAvisos(socio) {
    if (socio.rol === 'administrador' || socio.rol === 'copaci') {
        const mensaje = prompt('Escriba el aviso oficial que se publicará a los vecinos:');
        if (mensaje) {
            const res = await pedir('crear_aviso', { usuario_id: socio.id, mensaje });
            if (res.ok) {
                alert('Aviso publicado en el portal.');
                cargarAvisos();
            }
        }
    } else {
        const res = await pedir('listar_avisos');
        const lineas = (res.datos || []).map((a) => `📌 ${a.mensaje} (${a.fecha_publicacion})\n-----------------------------------`);
        alert(`AVISOS OFICIALES COMUNITARIOS:\n\n${lineas.join('\n')}`);
    }
}

async function cargarAvisos() {
    const contenedor = document.getElementById('lista_avisos');
    if (!contenedor) return;

    const res = await pedir('listar_avisos');
    const avisos = res.datos || [];
    contenedor.innerHTML = '';

    if (!avisos.length) {
        contenedor.innerHTML = '<p class="sin_datos">No hay avisos comunitarios recientes.</p>';
        return;
    }

    for (const aviso of avisos) {
        const fila = document.createElement('div');
        fila.className = 'item_aviso';
        fila.innerHTML = `<p>📌 <strong>${aviso.mensaje}</strong> <small>(${aviso.fecha_publicacion})</small></p>`;
        contenedor.appendChild(fila);
    }
}

function mostrarInforme() {
    alert('INFORME TRIMESTRAL DE ACTIVIDADES Y RECURSOS (COPACI 2026)\n\n• Avance en Bacheo: 85% de vialidades atendidas.\n• Reparación de Luminarias: 120 puntos recuperados.\n• Eventos Comunitarios: 14 jornadas culturales ejecutadas.');
}

async function verCartelera() {
    const res = await pedir('listar_eventos');
    const lineas = (res.datos || []).map(
        (e) => `📅 ${e.fecha_evento} - ${e.titulo}\n📍 Lugar: ${e.lugar}\nℹ️ ${e.descripcion}\n-----------------------------------`
    );
    alert(`CARTELERA DE ACTIVIDADES COMUNITARIAS:\n\n${lineas.join('\n')}`);
}

function verMembresia(socio) {
    alert(`ESTATUS DE MEMBRESÍA Y REGISTRO CIUDADANO\n\nTitular: ${socio.nombre}\nDirección: ${socio.direccion}\nEstatus de Cuenta: Activa\nDerecho a Voto y Participación: Vigente`);
}

//CRUD REGISTROS / TRÁMITES

function configurarFormularios() {
    const configs = [
        {
            id: 'form_constancia',
            alEnviar: async (socio, fecha) => {
                const motivo = document.getElementById('motivo_const').value.trim();
                const folio = crearFolio('COPACI-RES', 100000, 900000);

                const res = await pedir('crear_registro', {
                    folio,
                    usuario_id: socio.id,
                    tipo: 'Constancia de Residencia',
                    detalles: `Motivo: ${motivo} | Dir: ${socio.direccion}`,
                    estatus: 'Pendiente',
                    fecha
                });

                if (res.ok) {
                    document.getElementById('doc_folio').textContent = folio;
                    document.getElementById('doc_vecino').textContent = socio.nombre;
                    document.getElementById('doc_dir').textContent = socio.direccion;
                    document.getElementById('doc_motivo').textContent = motivo;
                    document.getElementById('doc_fecha').textContent = fecha;
                    document.getElementById('vista_doc').classList.remove('oculto');
                    alert(`Solicitud registrada. Folio: ${folio}`);
                }
            }
        },
        {
            id: 'form_luminaria',
            alEnviar: async (socio, fecha) => {
                const calle = document.getElementById('calle_lum').value.trim();
                const entre = document.getElementById('entre_lum').value.trim();
                const desc = document.getElementById('desc_lum').value.trim();
                const folio = crearFolio('LUM', 1000, 9000);

                const res = await pedir('crear_registro', {
                    folio,
                    usuario_id: socio.id,
                    tipo: 'Reporte Luminaria',
                    detalles: `Calle: ${calle} (Entre: ${entre}) | Obs: ${desc}`,
                    estatus: 'En Revisión',
                    fecha
                });
                if (res.ok) alert(`Reporte generado. Folio: ${folio}`);
            }
        },
        {
            id: 'form_bache',
            alEnviar: async (socio, fecha) => {
                const dir = document.getElementById('dir_bache').value.trim();
                const grav = document.getElementById('grav_bache').value;
                const desc = document.getElementById('desc_bache').value.trim();
                const folio = crearFolio('BACH', 1000, 9000);

                const res = await pedir('crear_registro', {
                    folio,
                    usuario_id: socio.id,
                    tipo: 'Reporte Bacheo',
                    detalles: `Ubicación: ${dir} | Gravedad: ${grav} | Obs: ${desc}`,
                    estatus: 'Registrado',
                    fecha
                });
                if (res.ok) alert(`Reporte registrado. Folio: ${folio}`);
            }
        },
        {
            id: 'form_aviso',
            alEnviar: async (socio) => {
                const campo = document.getElementById('texto_aviso');
                const res = await pedir('crear_aviso', { usuario_id: socio.id, mensaje: campo.value.trim() });
                if (res.ok) {
                    alert('Aviso publicado a la comunidad.');
                    cargarAvisos();
                }
            }
        }
    ];

    for (const cfg of configs) {
        const form = document.getElementById(cfg.id);
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await cfg.alEnviar(sesionActual(), new Date().toLocaleDateString());
            form.reset();
        });
    }

    document.getElementById('filtro_tipo')?.addEventListener('change', cargarTablaAdmin);
}

// READ: Carga el historial de registros del ciudadano conectado
async function cargarHistorial() {
    const cuerpo = document.getElementById('cuerpo_historial');
    if (!cuerpo) return;

    const socio = sesionActual();
    const res = await pedir('listar_registros', null, `&usuario_id=${socio.id}`);
    const propios = res.datos || [];
    cuerpo.innerHTML = '';

    if (!propios.length) {
        cuerpo.innerHTML = '<tr><td colspan="4" class="centrado">No ha realizado solicitudes aún.</td></tr>';
        return;
    }

    for (const item of propios) {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td><strong>${item.folio}</strong></td>
            <td>${item.tipo}</td>
            <td>${item.detalles}</td>
            <td><span class="etiqueta">${item.estatus}</span></td>
        `;
        cuerpo.appendChild(fila);
    }
}

// READ: Carga todos los registros en la tabla administrativa
async function cargarTablaAdmin() {
    const cuerpo = document.getElementById('cuerpo_admin');
    if (!cuerpo) return;

    const tipo = document.getElementById('filtro_tipo')?.value || 'ALL';
    const res = await pedir('listar_registros', null, `&tipo=${encodeURIComponent(tipo)}`);
    const lista = res.datos || [];

    cuerpo.innerHTML = '';
    if (!lista.length) {
        cuerpo.innerHTML = '<tr><td colspan="6" class="centrado">No hay registros disponibles.</td></tr>';
        return;
    }

    const estados = ['Pendiente', 'En Proceso', 'Resuelto', 'Rechazado'];
    const opciones = estados.map((est) => `<option value="${est}">${est}</option>`).join('');

    for (const rec of lista) {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td><strong>${rec.tipo}</strong></td>
            <td>${rec.folio}</td>
            <td>${rec.ciudadano}</td>
            <td>${rec.detalles}</td>
            <td><span class="etiqueta">${rec.estatus}</span></td>
            <td>
                <select class="selector_estado" onchange="actualizarEstatus('${rec.folio}', this.value)">
                    <option value="" disabled selected>Cambiar Estatus</option>
                    ${opciones}
                </select>
            </td>
        `;
        cuerpo.appendChild(fila);
    }
}

// UPDATE: Cambia el estatus de un trámite/reporte en MySQL
window.actualizarEstatus = async function (folio, estatus) {
    const res = await pedir('actualizar_estatus', { folio, estatus });
    if (res.ok) {
        alert(`El estatus del folio ${folio} fue actualizado a: ${estatus}`);
        cargarTablaAdmin();
    }
};