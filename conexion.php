<?php
// Parámetros de conexión a MySQL
$servidor = "localhost";
$usuario = "root";
$clave = "";
$base_datos = "portal_copaci";

// Crear instancia de conexión mysqli
$conexion = new mysqli($servidor, $usuario, $clave, $base_datos);

// Verificar si ocurrió un error al conectar
if ($conexion->connect_error) {
    http_response_code(500);
    die(json_encode(["ok" => false, "error" => "Conexión fallida: " . $conexion->connect_error]));
}

// Establecer codificación UTF-8 para acentos y caracteres especiales
$conexion->set_charset("utf8mb4");
?>