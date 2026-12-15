<?php
/**
 * ============================================================================
 * Archivo: php/reportes.php
 * Proyecto: Sistema de Gestión Ciudadana (COPACI · Granjas Guadalupe)
 * Autor: Vanessa Aguilar (Grupo 502)
 * Propósito: Operaciones CRUD en MySQL para reportes ciudadanos (baches,
 *            luminarias, otros) y constancias domiciliarias con control de
 *            confidencialidad por usuario autenticado.
 * ============================================================================
 */

declare(strict_types=1);

session_start();
require_once __DIR__ . '/conexion.php';

if (!isset($_SESSION['usuario_id'], $_SESSION['rol'])) {
    responderJson(['error' => true, 'mensaje' => 'Debes iniciar sesión para continuar.'], 401);
}

/**
 * Genera un folio único verificando en MySQL que no exista previamente.
 */
function generarFolioUnico(PDO $conexion): string
{
    $consulta = $conexion->prepare('SELECT 1 FROM solicitudes WHERE folio = :folio LIMIT 1');
    do {
        $folio = 'REF-' . random_int(1000, 9999);
        $consulta->execute([':folio' => $folio]);
    } while ($consulta->fetch());

    return $folio;
}

/**
 * Lee datos en JSON (fetch) o en formulario tradicional ($_POST).
 */
function obtenerEntradaSolicitud(): array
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

$usuarioId = (int) $_SESSION['usuario_id'];
$rolActivo = $_SESSION['rol'];
$metodo = $_SERVER['REQUEST_METHOD'];
$conexion = obtenerConexion();

/* Consulta de solicitudes respetando la confidencialidad de cada ciudadano */
if ($metodo === 'GET') {
    $filtroEstado = $_GET['estado'] ?? 'Todos';
    $condiciones = [];
    $parametros = [];

    // Cada ciudadano solo puede consultar sus propios reportes y trámites.
    if ($rolActivo === 'ciudadano') {
        $condiciones[] = 's.usuario_id = :usuario_id';
        $parametros[':usuario_id'] = $usuarioId;
    }

    if (in_array($filtroEstado, ['Pendiente', 'Atendido'], true)) {
        $condiciones[] = 's.estado = :estado';
        $parametros[':estado'] = $filtroEstado;
    }

    $clausulaWhere = $condiciones ? 'WHERE ' . implode(' AND ', $condiciones) : '';
    $sql = "SELECT s.folio AS idSolicitud, u.nombre AS ciudadano, s.tipo,
                   s.descripcion, s.direccion, s.estado,
                   DATE_FORMAT(s.fecha_creacion, '%d/%m/%Y') AS fecha
            FROM solicitudes s
            INNER JOIN usuarios u ON u.id_usuario = s.usuario_id
            {$clausulaWhere}
            ORDER BY s.id_solicitud DESC";

    $consulta = $conexion->prepare($sql);
    $consulta->execute($parametros);

    responderJson(['error' => false, 'solicitudes' => $consulta->fetchAll()]);
}

/* Registro de nuevo reporte ciudadano o trámite de constancia domiciliaria */
if ($metodo === 'POST') {
    $entrada = obtenerEntradaSolicitud();
    $tipo = trim((string) ($entrada['tipo'] ?? ''));
    $descripcion = trim((string) ($entrada['descripcion'] ?? ''));
    $direccion = trim((string) ($entrada['direccion'] ?? ''));
    $detalles = trim((string) ($entrada['detalles'] ?? ''));

    $tiposPermitidos = ['Bacheo', 'Luminaria', 'Otros', 'Constancia Residencial'];
    if (!in_array($tipo, $tiposPermitidos, true) || $descripcion === '' || $direccion === '') {
        responderJson(['error' => true, 'mensaje' => 'Datos de la solicitud incompletos o inválidos.'], 400);
    }

    $descripcionCompleta = $detalles !== '' ? "{$descripcion} [{$detalles}]" : $descripcion;
    $folio = generarFolioUnico($conexion);

    $insercion = $conexion->prepare(
        "INSERT INTO solicitudes (folio, usuario_id, tipo, descripcion, direccion, estado)
         VALUES (:folio, :usuario_id, :tipo, :descripcion, :direccion, 'Pendiente')"
    );
    $insercion->execute([
        ':folio' => $folio,
        ':usuario_id' => $usuarioId,
        ':tipo' => $tipo,
        ':descripcion' => $descripcionCompleta,
        ':direccion' => $direccion,
    ]);

    responderJson([
        'error' => false,
        'mensaje' => 'Solicitud registrada correctamente.',
        'folio' => $folio,
        'fecha' => date('d/m/Y'),
    ], 201);
}

/* Actualización de estado (exclusivo del personal COPACI) */
if ($metodo === 'PATCH') {
    if ($rolActivo !== 'copaci') {
        responderJson(['error' => true, 'mensaje' => 'Solo COPACI puede actualizar estados.'], 403);
    }

    $entrada = obtenerEntradaSolicitud();
    $folio = trim((string) ($entrada['folio'] ?? ''));

    if ($folio === '') {
        responderJson(['error' => true, 'mensaje' => 'Folio requerido.'], 400);
    }

    $actualizacion = $conexion->prepare(
        "UPDATE solicitudes
         SET estado = IF(estado = 'Pendiente', 'Atendido', 'Pendiente')
         WHERE folio = :folio"
    );
    $actualizacion->execute([':folio' => $folio]);

    if ($actualizacion->rowCount() === 0) {
        responderJson(['error' => true, 'mensaje' => 'No se encontró el folio indicado.'], 404);
    }

    responderJson(['error' => false, 'mensaje' => 'Estado actualizado correctamente.']);
}

responderJson(['error' => true, 'mensaje' => 'Operación no soportada.'], 405);
