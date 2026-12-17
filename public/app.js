
/* ==========================================
   CONTROL DE VIATICOS - EL DAVID
   JAVASCRIPT PRINCIPAL
========================================== */

const API_URL = '/api/viaticos';

/* ==========================================
   COMUNICACION CON VERCEL
========================================== */

async function llamarAPI(action, datos = {}) {

    const respuesta = await fetch(API_URL, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            action: action,
            ...datos
        })
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok || !resultado.correcto) {
        throw new Error(
            resultado.mensaje || 'No se pudo completar la operación.'
        );
    }

    return resultado;
}

/* ==========================================
   MENSAJES
========================================== */

function mostrarMensaje(elemento, mensaje, tipo = 'error') {

    if (!elemento) return;

    elemento.textContent = mensaje;
    elemento.className = `login-message ${tipo}`;
    elemento.hidden = false;
}

function ocultarMensaje(elemento) {

    if (!elemento) return;

    elemento.hidden = true;
    elemento.textContent = '';
}

/* ==========================================
   INICIO DE SESION
========================================== */

function configurarLogin() {

    const formulario = document.getElementById('loginForm');

    if (!formulario) return;

    const botonesRol = document.querySelectorAll('.role-option');
    const campoRol = document.getElementById('loginRole');

    const campoPassword = document.getElementById('password');

    const boton = document.getElementById('loginButton');
    const textoBoton = document.getElementById('loginButtonText');

    const mensaje = document.getElementById('loginMessage');

    let rolSeleccionado = 'encargadas';

    // Selección del tipo de acceso
    botonesRol.forEach(botonRol => {

        botonRol.addEventListener('click', () => {

            rolSeleccionado = botonRol.dataset.role;

            campoRol.value = rolSeleccionado;

            botonesRol.forEach(b => {

                const activo = b === botonRol;

                b.classList.toggle('active', activo);

                b.setAttribute(
                    'aria-pressed',
                    activo ? 'true' : 'false'
                );

            });

            ocultarMensaje(mensaje);

        });

    });

    // Mostrar / ocultar contraseña
    const botonVer = document.getElementById('togglePassword');

    if (botonVer) {

        botonVer.addEventListener('click', () => {

            const visible = campoPassword.type === 'text';

            campoPassword.type = visible ? 'password' : 'text';

            botonVer.setAttribute(
                'aria-label',
                visible ? 'Mostrar contraseña' : 'Ocultar contraseña'
            );

        });

    }

    // Enviar credenciales
    formulario.addEventListener('submit', async event => {

        event.preventDefault();

        ocultarMensaje(mensaje);

        const password = campoPassword.value.trim();

        if (!password) {

            mostrarMensaje(
                mensaje,
                'Debes ingresar tu contraseña.'
            );

            return;
        }

        boton.disabled = true;
        textoBoton.textContent = 'Verificando acceso...';

        try {

            const resultado = await llamarAPI('login', {
                usuario: rolSeleccionado,
                password: password
            });

            if (resultado.rol === 'encargada') {

                window.location.href = '/login.html';

            } else if (resultado.rol === 'admin') {

                window.location.href = '/admin.html';

            } else {

                throw new Error('Tipo de acceso no reconocido.');

            }

        } catch (error) {

            mostrarMensaje(
                mensaje,
                error.message || 'No se pudo iniciar sesión.'
            );

            campoPassword.value = '';
            campoPassword.focus();

        } finally {

            boton.disabled = false;
            textoBoton.textContent = 'Ingresar al sistema';

        }

    });

}

/* ==========================================
   VERIFICAR SESION
========================================== */

async function verificarAcceso(rolPermitido) {

    try {

        const resultado = await llamarAPI('me');

        if (resultado.rol !== rolPermitido) {

            window.location.replace('/');

            return false;
        }

        return true;

    } catch (error) {

        window.location.replace('/');

        return false;
    }

}

/* ==========================================
   CERRAR SESION
========================================== */

function configurarCerrarSesion() {

    const boton = document.getElementById('logoutButton');

    if (!boton) return;

    boton.addEventListener('click', async () => {

        boton.disabled = true;

        try {

            await llamarAPI('logout');

            window.location.replace('/');

        } catch (error) {

            boton.disabled = false;

            alert('No se pudo cerrar la sesión. Inténtalo nuevamente.');

        }

    });

}

/* ==========================================
   CARGAR AGENTES
========================================== */

async function cargarAgentes() {

    const selector = document.getElementById('agentSelect');

    if (!selector) return;

    selector.disabled = true;

    try {

        const resultado = await llamarAPI('getAgents');

        selector.innerHTML =
            '<option value="">Selecciona un agente...</option>';

        resultado.agentes.forEach(agente => {

            const opcion = document.createElement('option');

            opcion.value = agente.id;
            opcion.textContent = agente.nombre;

            selector.appendChild(opcion);

        });

        if (resultado.agentes.length === 0) {
            throw new Error('No hay agentes activos registrados.');
        }

    } catch (error) {

        selector.innerHTML =
            '<option value="">No se pudieron cargar los agentes</option>';

        alert(error.message);

    } finally {

        selector.disabled = false;

    }

}

/* ==========================================
   SEMANA ACTUAL
========================================== */

function mostrarSemanaActual() {

    const elementoSemana = document.getElementById('currentWeek');
    const elementoNumero = document.getElementById('weekNumber');

    if (!elementoSemana || !elementoNumero) return;

    // Semana ISO según fecha local del navegador.
    // El servidor vuelve a calcularla al guardar.
    const ahora = new Date();

    const fecha = new Date(Date.UTC(
        ahora.getFullYear(),
        ahora.getMonth(),
        ahora.getDate()
    ));

    const dia = fecha.getUTCDay() || 7;

    fecha.setUTCDate(fecha.getUTCDate() + 4 - dia);

    const inicio = new Date(Date.UTC(fecha.getUTCFullYear(), 0, 1));

    const semana = Math.ceil(
        (((fecha - inicio) / 86400000) + 1) / 7
    );

    elementoSemana.textContent =
        `Semana ${semana} · ${fecha.getUTCFullYear()}`;

    elementoNumero.textContent = semana;

}

/* ==========================================
   REGISTRAR VIATICOS
========================================== */

function configurarFormularioViaticos() {

    const formulario = document.getElementById('viaticosForm');

    if (!formulario) return;

    const selector = document.getElementById('agentSelect');
    const monto = document.getElementById('amount');
    const observaciones = document.getElementById('observations');

    const boton = document.getElementById('registerButton');
    const textoBoton = document.getElementById('registerButtonText');

    const mensaje = document.getElementById('viaticosMessage');

    formulario.addEventListener('submit', async event => {

        event.preventDefault();

        mensaje.hidden = true;

        const agenteID = selector.value;
        const montoValor = Number(monto.value);

        if (!agenteID) {

            mostrarMensaje(
                mensaje,
                'Selecciona un agente de ventas.',
                'error'
            );

            mensaje.className = 'form-message error';

            return;
        }

        if (!Number.isFinite(montoValor) || montoValor <= 0) {

            mensaje.textContent = 'Ingresa un monto válido.';
            mensaje.className = 'form-message error';
            mensaje.hidden = false;

            return;
        }

        boton.disabled = true;
        textoBoton.textContent = 'Registrando...';

        try {

            const resultado = await llamarAPI('register', {
                data: {
                    agenteID: agenteID,
                    monto: montoValor,
                    observaciones: observaciones.value.trim()
                }
            });

            mensaje.textContent =
                `${resultado.mensaje} Semana ${resultado.semana} · ${resultado.anio}.`;

            mensaje.className = 'form-message success';
            mensaje.hidden = false;

            formulario.reset();

            await cargarAgentes();

        } catch (error) {

            mensaje.textContent = error.message;
            mensaje.className = 'form-message error';
            mensaje.hidden = false;

        } finally {

            boton.disabled = false;
            textoBoton.textContent = 'Registrar viáticos';

        }

    });

    // Contador de observaciones
    const contador = document.getElementById('characterCount');

    if (observaciones && contador) {

        observaciones.addEventListener('input', () => {

            contador.textContent =
                `${observaciones.value.length} / 500`;

        });

    }

    // Limpiar formulario
    const botonLimpiar = document.getElementById('clearFormButton');

    if (botonLimpiar) {

        botonLimpiar.addEventListener('click', () => {

            mensaje.hidden = true;

            if (contador) {
                contador.textContent = '0 / 500';
            }

        });

    }

}

/* ==========================================
   INICIALIZACION
========================================== */

document.addEventListener('DOMContentLoaded', async () => {

    configurarLogin();

    configurarCerrarSesion();

    const esRegistro = document.getElementById('viaticosForm');

    const esAdmin = document.body.classList.contains('admin-page');

    if (esRegistro) {

        const autorizado = await verificarAcceso('encargada');

        if (!autorizado) return;

        mostrarSemanaActual();

        await cargarAgentes();

        configurarFormularioViaticos();

    }

    if (esAdmin) {

        const autorizado = await verificarAcceso('admin');

        if (!autorizado) return;

    }

});
