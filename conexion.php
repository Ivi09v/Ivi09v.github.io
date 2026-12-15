<?php
/**
 * ============================================================================
 * Archivo: php/conexion.php
 * Proyecto: Sistema de Gestión Ciudadana (COPACI · Granjas Guadalupe)
 * Autor: Vanessa Aguilar (Grupo 502)
 * Propósito: Centralizar la conexión segura a MySQL mediante PDO, gestionar
 *            errores de conexión y estandarizar las respuestas JSON.
 * ============================================================================
 */

declare(strict_types=1);

/* Parámetros de configuración para la base de datos */
const DB_HOST = 'localhost';
const DB_NAME = 'copaci_granjas_guadalupe';
const DB_USER = 'root';
const DB_PASS = '';
const DB_CHARSET = 'utf8mb4';

/**
 * Envía una respuesta JSON uniforme con el código de estado HTTP indicado.
 */
function responderJson(array $respuesta, int $codigoHttp = 200): void
{
    http_response_code($codigoHttp);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($respuesta, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Crea y devuelve una instancia PDO configurada con consultas preparadas reales
 * y captura cualquier fallo sin exponer credenciales al cliente.
 */
function obtenerConexion(): PDO
{
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_NAME,
        DB_CHARSET
    );

    $opcionesPdo = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    try {
        return new PDO($dsn, DB_USER, DB_PASS, $opcionesPdo);
    } catch (PDOException $excepcion) {
        // Registra el detalle técnico en el log del servidor y oculta datos sensibles.
        error_log('Error de conexión a la base de datos: ' . $excepcion->getMessage());
        responderJson([
            'error' => true,
            'mensaje' => 'No fue posible establecer conexión con la base de datos.',
        ], 500);
    }
}
