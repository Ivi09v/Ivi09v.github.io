<?php
/**
 * ============================================================================
 * Archivo: php/login.php
 * Proyecto: Sistema de Gestión Ciudadana (COPACI · Granjas Guadalupe)
 * Autor: Vanessa Aguilar (Grupo 502)
 * Propósito: Gestionar registro de vecinos, validación de credenciales,
 *            sesiones PHP por rol y administración de cuentas COPACI en MySQL.
 * ============================================================================
 */

declare(strict_types=1);

session_start();
require_once __DIR__ . '/conexion.php';

/**
 * Lee el cuerpo de la petición soportando JSON (fetch) o formulario tradicional.
 */
function obtenerDatosEntrada(): array
{
    $contenido = file_get_contents('php://input');
    if ($contenido) {
        $decodificado = json_decode($contenido, true);
        if (is_array($decodificado)) {
            return $decodificado;
        }
    }
    return $_POST;
}

/**
 * Crea las cuentas administrativas iniciales si la tabla aún no tiene
 * personal registrado, permitiendo operar desde la primera ejecución.
 */
function asegurarCuentasBase(PDO $conexion): void
{
    $totalStaff = (int) $conexion
        ->query("SELECT COUNT(*) FROM usuarios WHERE rol IN ('admin', 'copaci')")
        ->fetchColumn();

    if ($totalStaff > 0) {
        return;
    }

    $insercion = $conexion->prepare(
        'INSERT IGNORE INTO usuarios (nombre, direccion, correo, contrasena_hash, rol)
         VALUES (:nombre, :direccion, :correo, :contrasena_hash, :rol)'
    );

    $cuentasIniciales = [
        [
            ':nombre' => 'Administrador General',
            ':direccion' => 'Oficina Central COPACI',
            ':correo' => 'admin@copaci.com',
            ':contrasena_hash' => password_hash('admin123', PASSWORD_DEFAULT),
            ':rol' => 'admin',
        ],
        [
            ':nombre' => 'Mesa Directiva COPACI',
            ':direccion' => 'Módulo Vecinal',
            ':correo' => 'comite@copaci.com',
            ':contrasena_hash' => password_hash('copaci2026', PASSWORD_DEFAULT),
            ':rol' => 'copaci',
        ],
    ];

    foreach ($cuentasIniciales as $cuenta) {
        $insercion->execute($cuenta);
    }
}

$conexion = obtenerConexion();
$metodo = $_SERVER['REQUEST_METHOD'];

/* Consultas GET: verificar sesión activa o listar integrantes para el administrador */
if ($metodo === 'GET') {
    $accionGet = trim($_GET['accion'] ?? 'sesion');

    if ($accionGet === 'sesion') {
        if (!isset($_SESSION['usuario_id'])) {
            responderJson(['error' => false, 'autenticado' => false]);
        }

        $consulta = $conexion->prepare(
            'SELECT id_usuario AS id, nombre, direccion, correo, rol
             FROM usuarios
             WHERE id_usuario = :id_usuario
             LIMIT 1'
        );
        $consulta->execute([':id_usuario' => (int) $_SESSION['usuario_id']]);
        $usuario = $consulta->fetch();

        if (!$usuario) {
            session_unset();
            session_destroy();
            responderJson(['error' => false, 'autenticado' => false]);
        }

        $usuario['id'] = (int) $usuario['id'];
        responderJson(['error' => false, 'autenticado' => true, 'usuario' => $usuario]);
    }

    if ($accionGet === 'integrantes') {
        if (($_SESSION['rol'] ?? '') !== 'admin') {
            responderJson(['error' => true, 'mensaje' => 'Acceso exclusivo para administrador.'], 403);
        }

        $consulta = $conexion->query(
            "SELECT id_usuario AS id, nombre, correo
             FROM usuarios
             WHERE rol = 'copaci'
             ORDER BY id_usuario ASC"
        );
        responderJson(['error' => false, 'integrantes' => $consulta->fetchAll()]);
    }

    responderJson(['error' => true, 'mensaje' => 'Acción GET no válida.'], 400);
}

if ($metodo !== 'POST') {
    responderJson(['error' => true, 'mensaje' => 'Método HTTP no permitido.'], 405);
}

$datos = obtenerDatosEntrada();
$accion = trim((string) ($datos['accion'] ?? 'login'));

/* Cierre de sesión seguro en el servidor */
if ($accion === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $parametrosCookie = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $parametrosCookie['path'],
            $parametrosCookie['domain'],
            $parametrosCookie['secure'],
            $parametrosCookie['httponly']
        );
    }
    session_destroy();
    responderJson(['error' => false, 'mensaje' => 'Sesión cerrada correctamente.']);
}

/* Administración de integrantes COPACI (crear o editar desde el panel admin) */
if ($accion === 'guardar_integrante') {
    if (($_SESSION['rol'] ?? '') !== 'admin') {
        responderJson(['error' => true, 'mensaje' => 'Acceso exclusivo para administrador.'], 403);
    }

    $idIntegrante = (int) ($datos['id'] ?? 0);
    $nombre = trim((string) ($datos['nombre'] ?? ''));
    $correo = strtolower(trim((string) ($datos['correo'] ?? '')));
    $contrasena = (string) ($datos['contrasena'] ?? '');

    if ($nombre === '' || !filter_var($correo, FILTER_VALIDATE_EMAIL)) {
        responderJson(['error' => true, 'mensaje' => 'Ingresa un nombre y correo electrónico válidos.'], 400);
    }

    $consultaDuplicado = $conexion->prepare(
        'SELECT id_usuario FROM usuarios WHERE correo = :correo AND id_usuario != :id_usuario LIMIT 1'
    );
    $consultaDuplicado->execute([
        ':correo' => $correo,
        ':id_usuario' => $idIntegrante,
    ]);

    if ($consultaDuplicado->fetch()) {
        responderJson(['error' => true, 'mensaje' => 'Ese correo ya está registrado en el sistema.'], 409);
    }

    if ($idIntegrante > 0) {
        if ($contrasena !== '') {
            $actualizacion = $conexion->prepare(
                "UPDATE usuarios
                 SET nombre = :nombre, correo = :correo, contrasena_hash = :hash
                 WHERE id_usuario = :id_usuario AND rol = 'copaci'"
            );
            $actualizacion->execute([
                ':nombre' => $nombre,
                ':correo' => $correo,
                ':hash' => password_hash($contrasena, PASSWORD_DEFAULT),
                ':id_usuario' => $idIntegrante,
            ]);
        } else {
            $actualizacion = $conexion->prepare(
                "UPDATE usuarios
                 SET nombre = :nombre, correo = :correo
                 WHERE id_usuario = :id_usuario AND rol = 'copaci'"
            );
            $actualizacion->execute([
                ':nombre' => $nombre,
                ':correo' => $correo,
                ':id_usuario' => $idIntegrante,
            ]);
        }
    } else {
        if ($contrasena === '') {
            responderJson(['error' => true, 'mensaje' => 'La contraseña es obligatoria al crear la cuenta.'], 400);
        }

        $insercion = $conexion->prepare(
            "INSERT INTO usuarios (nombre, direccion, correo, contrasena_hash, rol)
             VALUES (:nombre, 'Módulo Vecinal', :correo, :hash, 'copaci')"
        );
        $insercion->execute([
            ':nombre' => $nombre,
            ':correo' => $correo,
            ':hash' => password_hash($contrasena, PASSWORD_DEFAULT),
        ]);
    }

    responderJson(['error' => false, 'mensaje' => 'La cuenta de COPACI se guardó correctamente.']);
}

/* Baja de integrantes COPACI desde el panel administrador */
if ($accion === 'eliminar_integrante') {
    if (($_SESSION['rol'] ?? '') !== 'admin') {
        responderJson(['error' => true, 'mensaje' => 'Acceso exclusivo para administrador.'], 403);
    }

    $idIntegrante = (int) ($datos['id'] ?? 0);
    if ($idIntegrante <= 0) {
        responderJson(['error' => true, 'mensaje' => 'Integrante no válido.'], 400);
    }

    $eliminacion = $conexion->prepare(
        "DELETE FROM usuarios WHERE id_usuario = :id_usuario AND rol = 'copaci'"
    );
    $eliminacion->execute([':id_usuario' => $idIntegrante]);

    responderJson(['error' => false, 'mensaje' => 'Integrante dado de baja correctamente.']);
}

$correo = strtolower(trim((string) ($datos['correo'] ?? '')));
$contrasena = (string) ($datos['contrasena'] ?? '');

if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || $contrasena === '') {
    responderJson(['error' => true, 'mensaje' => 'Correo o contraseña con formato inválido.'], 400);
}

/* Registro de nuevo vecino con cifrado de contraseña */
if ($accion === 'registro') {
    $nombre = trim((string) ($datos['nombre'] ?? ''));
    $direccion = trim((string) ($datos['direccion'] ?? ''));

    if ($nombre === '' || $direccion === '') {
        responderJson(['error' => true, 'mensaje' => 'Todos los campos son obligatorios.'], 400);
    }

    asegurarCuentasBase($conexion);

    $consultaDuplicado = $conexion->prepare('SELECT id_usuario FROM usuarios WHERE correo = :correo LIMIT 1');
    $consultaDuplicado->execute([':correo' => $correo]);

    if ($consultaDuplicado->fetch()) {
        responderJson(['error' => true, 'mensaje' => 'Este correo ya está registrado.'], 409);
    }

    $insercion = $conexion->prepare(
        "INSERT INTO usuarios (nombre, direccion, correo, contrasena_hash, rol)
         VALUES (:nombre, :direccion, :correo, :contrasena_hash, 'ciudadano')"
    );
    $insercion->execute([
        ':nombre' => $nombre,
        ':direccion' => $direccion,
        ':correo' => $correo,
        ':contrasena_hash' => password_hash($contrasena, PASSWORD_DEFAULT),
    ]);

    responderJson(['error' => false, 'mensaje' => 'Registro exitoso.'], 201);
}

/* Validación de credenciales para inicio de sesión y carga de rol en sesión */
asegurarCuentasBase($conexion);

$consultaUsuario = $conexion->prepare(
    'SELECT id_usuario, nombre, direccion, correo, contrasena_hash, rol
     FROM usuarios
     WHERE correo = :correo
     LIMIT 1'
);
$consultaUsuario->execute([':correo' => $correo]);
$usuario = $consultaUsuario->fetch();

if (!$usuario || !password_verify($contrasena, $usuario['contrasena_hash'])) {
    responderJson(['error' => true, 'mensaje' => 'Credenciales incorrectas.'], 401);
}

// Regenera el identificador de sesión para evitar secuestro de sesión.
session_regenerate_id(true);
$_SESSION['usuario_id'] = (int) $usuario['id_usuario'];
$_SESSION['nombre'] = $usuario['nombre'];
$_SESSION['correo'] = $usuario['correo'];
$_SESSION['rol'] = $usuario['rol'];

responderJson([
    'error' => false,
    'usuario' => [
        'id' => (int) $usuario['id_usuario'],
        'nombre' => $usuario['nombre'],
        'direccion' => $usuario['direccion'],
        'correo' => $usuario['correo'],
        'rol' => $usuario['rol'],
    ],
]);
