-- ============================================================================
-- Archivo: php/base_datos.sql
-- Proyecto: Sistema de Gestión Ciudadana (COPACI · Granjas Guadalupe)
-- Autor: Vanessa Aguilar (Grupo 502)
-- Propósito: Crear la base de datos y las tablas necesarias para almacenar
--            cuentas de usuarios y solicitudes ciudadanas en MySQL.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS copaci_granjas_guadalupe
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE copaci_granjas_guadalupe;

-- Tabla de cuentas registradas (ciudadanos, integrantes COPACI y administrador)
CREATE TABLE IF NOT EXISTS usuarios (
  id_usuario INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  direccion VARCHAR(200) NOT NULL,
  correo VARCHAR(150) NOT NULL UNIQUE,
  contrasena_hash VARCHAR(255) NOT NULL,
  rol ENUM('ciudadano', 'copaci', 'admin') NOT NULL DEFAULT 'ciudadano',
  fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de reportes ciudadanos y solicitudes de constancia domiciliaria
CREATE TABLE IF NOT EXISTS solicitudes (
  id_solicitud INT AUTO_INCREMENT PRIMARY KEY,
  folio VARCHAR(20) NOT NULL UNIQUE,
  usuario_id INT NOT NULL,
  tipo VARCHAR(60) NOT NULL,
  descripcion TEXT NOT NULL,
  direccion VARCHAR(200) NOT NULL,
  estado ENUM('Pendiente', 'Atendido') NOT NULL DEFAULT 'Pendiente',
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_solicitudes_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id_usuario)
    ON DELETE CASCADE
);
