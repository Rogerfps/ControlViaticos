
const crypto = require('crypto');

const COOKIE_NAME = 'viaticos_session';
const SESSION_HOURS = 8;

/* =========================================
   FUNCIONES DE SEGURIDAD
========================================= */

function crearFirma(payload) {
    return crypto
        .createHmac('sha256', process.env.SESSION_SECRET)
        .update(payload)
        .digest('base64url');
}

function crearSesion(rol) {
    const datos = {
        rol,
        exp: Date.now() + SESSION_HOURS * 60 * 60 * 1000
    };

    const payload = Buffer
        .from(JSON.stringify(datos))
        .toString('base64url');

    return payload + '.' + crearFirma(payload);
}

function verificarSesion(req) {
    const cookies = (req.headers.cookie || '')
        .split(';')
        .map(c => c.trim());

    const cookie = cookies.find(c =>
        c.startsWith(COOKIE_NAME + '=')
    );

    if (!cookie) return null;

    try {
        const token = cookie.substring(
            COOKIE_NAME.length + 1
        );

        const partes = token.split('.');

        if (partes.length !== 2) return null;

        const [payload, firma] = partes;

        const firmaEsperada = crearFirma(payload);

        const a = Buffer.from(firma);
        const b = Buffer.from(firmaEsperada);

        if (
            a.length !== b.length ||
            !crypto.timingSafeEqual(a, b)
        ) {
            return null;
        }

        const datos = JSON.parse(
            Buffer.from(payload, 'base64url').toString()
        );

        if (datos.exp < Date.now()) return null;

        return datos;

    } catch {
        return null;
    }
}

function establecerCookie(res, token) {
    res.setHeader('Set-Cookie',
        `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_HOURS * 3600}`
    );
}

function eliminarCookie(res) {
    res.setHeader('Set-Cookie',
        `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`
    );
}

/* =========================================
   CONEXION CON GOOGLE APPS SCRIPT
========================================= */


async function llamarGoogle(action, data = {}) {

    const url = process.env.GOOGLE_SCRIPT_URL;
    const secret = process.env.GOOGLE_SCRIPT_SECRET;

    if (!url || !secret) {
        throw new Error(
            'Falta configurar GOOGLE_SCRIPT_URL o GOOGLE_SCRIPT_SECRET en Vercel.'
        );
    }

    let respuesta;

    try {
        respuesta = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify({
                secret: secret,
                action: action,
                data: data
            }),
            redirect: 'follow'
        });
    } catch (error) {
        console.error('Fallo de conexión con Google:', error);

        throw new Error(
            'Vercel no pudo conectarse con Google Apps Script. Revisa la URL de la aplicación web.'
        );
    }

    const contenido = await respuesta.text();

console.log('DIAGNOSTICO GOOGLE:', {
    status: respuesta.status,
    contentType: respuesta.headers.get('content-type'),
    urlFinal: respuesta.url,
    respuesta: contenido.substring(0, 1500)
});

    if (!respuesta.ok) {
        throw new Error(
            `Google Apps Script respondió con HTTP ${respuesta.status}. Revisa los permisos y la URL de implementación.`
        );
    }

    let resultado;

    try {
        resultado = JSON.parse(contenido);
    } catch (error) {
        console.error(
            'Google no devolvió JSON válido:',
            contenido.substring(0, 500)
        );

        throw new Error(
            'Google Apps Script no devolvió JSON válido. Revisa el despliegue de la aplicación web.'
        );
    }

    if (!resultado.correcto) {
        throw new Error(
            resultado.mensaje ||
            'Google recibió la solicitud, pero no pudo completar la operación.'
        );
    }

    return resultado;
}


/* =========================================
   CONTROLADOR PRINCIPAL
========================================= */

module.exports = async function (req, res) {

    if (req.method !== 'POST') {
        return res.status(405).json({
            correcto: false,
            mensaje: 'Método no permitido.'
        });
    }

    try {

        const body = req.body || {};
        const action = body.action;

        /* ---------------------------------
           INICIAR SESION
        --------------------------------- */

        if (action === 'login') {

            const usuario = body.usuario;
            const password = body.password;

            let rol = null;

            if (
                usuario === 'encargadas' &&
                password === process.env.ENCARGADAS_PASSWORD
            ) {
                rol = 'encargada';
            }

            if (
                usuario === 'karla' &&
                password === process.env.KARLA_PASSWORD
            ) {
                rol = 'admin';
            }

            if (!rol) {
                return res.status(401).json({
                    correcto: false,
                    mensaje: 'Usuario o contraseña incorrectos.'
                });
            }

            const token = crearSesion(rol);

            establecerCookie(res, token);

            return res.status(200).json({
                correcto: true,
                rol: rol,
                mensaje: 'Sesión iniciada correctamente.'
            });
        }

        /* ---------------------------------
           CERRAR SESION
        --------------------------------- */

        if (action === 'logout') {

            eliminarCookie(res);

            return res.status(200).json({
                correcto: true,
                mensaje: 'Sesión cerrada.'
            });
        }

        /* ---------------------------------
           VERIFICAR SESION
        --------------------------------- */

        const sesion = verificarSesion(req);

        if (!sesion) {
            return res.status(401).json({
                correcto: false,
                mensaje: 'La sesión ha expirado o no es válida.'
            });
        }

        if (action === 'me') {
            return res.status(200).json({
                correcto: true,
                rol: sesion.rol
            });
        }

        /* ---------------------------------
           CONSULTAR AGENTES
        --------------------------------- */

        if (action === 'getAgents') {

            const resultado = await llamarGoogle('getAgents');

            return res.status(200).json(resultado);
        }

        /* ---------------------------------
           REGISTRAR VIATICOS
        --------------------------------- */

        if (action === 'register') {

            if (sesion.rol !== 'encargada') {
                return res.status(403).json({
                    correcto: false,
                    mensaje: 'No tienes permiso para registrar viáticos.'
                });
            }

            const resultado = await llamarGoogle(
                'register',
                body.data || {}
            );

            return res.status(200).json(resultado);
        }

        return res.status(400).json({
            correcto: false,
            mensaje: 'Acción desconocida.'
        });

    } catch (error) {

        console.error('Error API viáticos:', error);

        return res.status(500).json({
            correcto: false,
            mensaje: error.message || 'Error interno del servidor.'
        });
    }
};
