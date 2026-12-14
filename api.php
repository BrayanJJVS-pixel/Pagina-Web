<?php
header("Content-Type: application/json; charset=UTF-8");
require_once "conexion.php";

// Leer cuerpo JSON enviado por fetch() y acción solicitada
$entrada = json_decode(file_get_contents("php://input"), true) ?? [];
$accion = $_GET["accion"] ?? ($entrada["accion"] ?? "");

// Helper para responder en JSON y finalizar ejecución
function responder($datos, $codigo = 200) {
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

switch ($accion) {

    //AUTENTICACIÓN
    case "login":
        $correo = strtolower(trim($entrada["correo"] ?? ""));
        $clave = $entrada["clave"] ?? "";

        $stmt = $conexion->prepare("SELECT id, nombre, direccion, correo, rol FROM usuarios WHERE correo = ? AND contrasena = ?");
        $stmt->bind_param("ss", $correo, $clave);
        $stmt->execute();
        $usuario = $stmt->get_result()->fetch_assoc();

        if (!$usuario) {
            responder(["ok" => false, "error" => "Credenciales incorrectas."], 401);
        }
        responder(["ok" => true, "usuario" => $usuario]);
        break;

    //CRUD USUARIOS
    case "crear_usuario":
        $nombre = trim($entrada["nombre"] ?? "");
        $dir = trim($entrada["direccion"] ?? "");
        $correo = strtolower(trim($entrada["correo"] ?? ""));
        $clave = $entrada["clave"] ?? "";
        $rol = $entrada["rol"] ?? "ciudadano";

        // Verificar correo duplicado
        $check = $conexion->prepare("SELECT id FROM usuarios WHERE correo = ?");
        $check->bind_param("s", $correo);
        $check->execute();
        if ($check->get_result()->num_rows > 0) {
            responder(["ok" => false, "error" => "El correo electrónico ya está registrado."], 409);
        }

        $stmt = $conexion->prepare("INSERT INTO usuarios (nombre, direccion, correo, contrasena, rol) VALUES (?, ?, ?, ?, ?)");
        $stmt->bind_param("sssss", $nombre, $dir, $correo, $clave, $rol);
        $ok = $stmt->execute();
        responder(["ok" => $ok, "id" => $conexion->insert_id]);
        break;

    case "listar_usuarios":
        $res = $conexion->query("SELECT id, nombre, direccion, correo, rol FROM usuarios ORDER BY id ASC");
        responder(["ok" => true, "datos" => $res->fetch_all(MYSQLI_ASSOC)]);
        break;

    case "actualizar_usuario":
        $id = intval($entrada["id"] ?? 0);
        $nombre = trim($entrada["nombre"] ?? "");
        $dir = trim($entrada["direccion"] ?? "");
        $rol = $entrada["rol"] ?? "ciudadano";

        $stmt = $conexion->prepare("UPDATE usuarios SET nombre = ?, direccion = ?, rol = ? WHERE id = ?");
        $stmt->bind_param("sssi", $nombre, $dir, $rol, $id);
        responder(["ok" => $stmt->execute()]);
        break;

    case "eliminar_usuario":
        $id = intval($entrada["id"] ?? 0);
        $stmt = $conexion->prepare("DELETE FROM usuarios WHERE id = ?");
        $stmt->bind_param("i", $id);
        responder(["ok" => $stmt->execute()]);
        break;

    //CRUD REGISTROS/TRÁMITES
    case "crear_registro":
        $folio = $entrada["folio"] ?? "";
        $uid = intval($entrada["usuario_id"] ?? 0);
        $tipo = $entrada["tipo"] ?? "";
        $detalles = $entrada["detalles"] ?? "";
        $estatus = $entrada["estatus"] ?? "Pendiente";
        $fecha = $entrada["fecha"] ?? date("d/m/Y");

        $stmt = $conexion->prepare("INSERT INTO registros (folio, usuario_id, tipo, detalles, estatus, fecha_registro) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("sissss", $folio, $uid, $tipo, $detalles, $estatus, $fecha);
        responder(["ok" => $stmt->execute()]);
        break;

    case "listar_registros":
        $uid = intval($_GET["usuario_id"] ?? 0);
        $tipo = $_GET["tipo"] ?? "ALL";

        $sql = "SELECT r.id, r.folio, r.tipo, r.detalles, r.estatus, r.fecha_registro, u.nombre AS ciudadano, u.correo
                FROM registros r
                INNER JOIN usuarios u ON r.usuario_id = u.id
                WHERE 1=1";
        $params = [];
        $tipos = "";

        if ($uid > 0) {
            $sql .= " AND r.usuario_id = ?";
            $params[] = $uid;
            $tipos .= "i";
        }
        if ($tipo !== "ALL") {
            $sql .= " AND r.tipo = ?";
            $params[] = $tipo;
            $tipos .= "s";
        }
        $sql .= " ORDER BY r.id DESC";

        $stmt = $conexion->prepare($sql);
        if ($tipos !== "") {
            $stmt->bind_param($tipos, ...$params);
        }
        $stmt->execute();
        responder(["ok" => true, "datos" => $stmt->get_result()->fetch_all(MYSQLI_ASSOC)]);
        break;

    case "actualizar_estatus":
        $folio = $entrada["folio"] ?? "";
        $estatus = $entrada["estatus"] ?? "";

        $stmt = $conexion->prepare("UPDATE registros SET estatus = ? WHERE folio = ?");
        $stmt->bind_param("ss", $estatus, $folio);
        responder(["ok" => $stmt->execute()]);
        break;

    //AVISOS
    case "listar_avisos":
        $res = $conexion->query("SELECT id, mensaje, fecha_publicacion FROM avisos ORDER BY id DESC");
        responder(["ok" => true, "datos" => $res->fetch_all(MYSQLI_ASSOC)]);
        break;

    case "crear_aviso":
        $uid = intval($entrada["usuario_id"] ?? 0);
        $mensaje = trim($entrada["mensaje"] ?? "");
        $fecha = date("d/m/Y");

        $stmt = $conexion->prepare("INSERT INTO avisos (usuario_id, mensaje, fecha_publicacion) VALUES (?, ?, ?)");
        $stmt->bind_param("iss", $uid, $mensaje, $fecha);
        responder(["ok" => $stmt->execute()]);
        break;

    //EVENTOS
    case "listar_eventos":
        $res = $conexion->query("SELECT id, titulo, fecha_evento, lugar, descripcion, estatus FROM eventos ORDER BY fecha_evento ASC");
        responder(["ok" => true, "datos" => $res->fetch_all(MYSQLI_ASSOC)]);
        break;

    case "crear_evento":
        $uid = intval($entrada["solicitante_id"] ?? 0);
        $titulo = trim($entrada["titulo"] ?? "");
        $fecha = $entrada["fecha_evento"] ?? date("Y-m-d");
        $lugar = trim($entrada["lugar"] ?? "");
        $desc = trim($entrada["descripcion"] ?? "");

        $stmt = $conexion->prepare("INSERT INTO eventos (solicitante_id, titulo, fecha_evento, lugar, descripcion, estatus) VALUES (?, ?, ?, ?, ?, 'En Revisión')");
        $stmt->bind_param("issss", $uid, $titulo, $fecha, $lugar, $desc);
        responder(["ok" => $stmt->execute()]);
        break;

    //OPINIONES
    case "listar_opiniones":
        $sql = "SELECT o.id, o.comentario, o.fecha_opinion, u.nombre AS usuario
                FROM opiniones o
                INNER JOIN usuarios u ON o.usuario_id = u.id
                ORDER BY o.id DESC";
        $res = $conexion->query($sql);
        responder(["ok" => true, "datos" => $res->fetch_all(MYSQLI_ASSOC)]);
        break;

    case "crear_opinion":
        $uid = intval($entrada["usuario_id"] ?? 0);
        $comentario = trim($entrada["comentario"] ?? "");
        $fecha = date("d/m/Y");

        $stmt = $conexion->prepare("INSERT INTO opiniones (usuario_id, comentario, fecha_opinion) VALUES (?, ?, ?)");
        $stmt->bind_param("iss", $uid, $comentario, $fecha);
        responder(["ok" => $stmt->execute()]);
        break;

    default:
        responder(["ok" => false, "error" => "Acción no válida."], 400);
}
?>