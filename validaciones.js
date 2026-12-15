/* ============================================================================
   Archivo: js/validaciones.js
   Proyecto: Sistema de Gestión Ciudadana (COPACI · Granjas Guadalupe)
   Autor: Vanessa Aguilar (Grupo 502)
   Propósito: Validación de formularios, comunicación asíncrona (fetch) con los
              módulos PHP y MySQL, control de sesión por rol y manejo de modales.
   ============================================================================ */

/* 1. Rutas de los módulos backend en PHP */
const URL_AUTH = "php/login.php";
const URL_REPORTES = "php/reportes.php";

/* Íconos vectoriales reutilizados en botones de visibilidad de contraseña */
const ICONO_VER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICONO_OCULTAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8.1 2 12 2 12s3.6 7 10 7c1.1 0 2.1-.2 3-.5"/></svg>';

/* Estado de sesión y listas en memoria sincronizadas con MySQL */
const estadoPortal = {
  usuarioActivo: null,
  rolActivo: null,
  integrantes: []
};

/* 2. Utilidades de validación y comunicación con PHP */
function esCorreoValido(correo) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);
}

/* Centraliza las peticiones fetch enviando cookies de sesión PHP y validando JSON. */
async function enviarPeticion(url, metodo = "GET", cuerpo = null) {
  if (window.location.protocol === "file:") {
    alert("Abre el proyecto desde un servidor PHP (por ejemplo http://localhost/...) para conectarte a la base de datos.");
    return { error: true, mensaje: "Protocolo file:// no soporta PHP." };
  }

  const configuracion = {
    method: metodo,
    credentials: "same-origin",
    headers: {}
  };

  if (cuerpo !== null) {
    configuracion.headers["Content-Type"] = "application/json; charset=utf-8";
    configuracion.body = JSON.stringify(cuerpo);
  }

  try {
    const respuesta = await fetch(url, configuracion);
    const datos = await respuesta.json();
    return datos;
  } catch (error) {
    console.error("Error de comunicación con el servidor PHP:", error);
    return { error: true, mensaje: "No fue posible conectar con el servidor PHP." };
  }
}

/* 3. Control de ventanas modales y campos dinámicos */
function abrirModal(idModal) {
  const modal = document.getElementById(idModal);
  if (!modal) return;

  modal.classList.add("active");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";

  const primerCampo = modal.querySelector("input, select, textarea, button");
  if (primerCampo) primerCampo.focus();
}

function cerrarModal(idModal, idFormulario = null) {
  const modal = document.getElementById(idModal);
  if (!modal) return;

  modal.classList.remove("active");
  modal.setAttribute("aria-hidden", "true");

  if (idFormulario) {
    const formulario = document.getElementById(idFormulario);
    if (formulario) formulario.reset();
  }

  if (!document.querySelector(".modal-overlay.active")) {
    document.body.style.overflow = "";
  }
}

function adaptarFormularioReporte() {
  const tipoSeleccionado = document.getElementById("tipoReporte").value;
  document.getElementById("grupo-gravedad").classList.toggle("hidden", tipoSeleccionado !== "Bacheo");
  document.getElementById("grupo-entre-calles").classList.toggle("hidden", tipoSeleccionado !== "Luminaria");
}

function alternarVisibilidadClave(idCampo, boton) {
  const campo = document.getElementById(idCampo);
  const mostrarTexto = campo.type === "password";

  campo.type = mostrarTexto ? "text" : "password";
  boton.classList.toggle("is-visible", mostrarTexto);
  boton.setAttribute("aria-label", mostrarTexto ? "Ocultar contraseña" : "Mostrar contraseña");
  boton.setAttribute("aria-pressed", String(mostrarTexto));
  boton.innerHTML = mostrarTexto ? ICONO_OCULTAR : ICONO_VER;
}

/* 4. Configuración de vistas según el rol autenticado */
async function configurarVistaPorRol(usuario) {
  estadoPortal.usuarioActivo = usuario;
  estadoPortal.rolActivo = usuario.rol;

  const esCiudadano = usuario.rol === "ciudadano";
  const esAdmin = usuario.rol === "admin";
  const esCopaci = usuario.rol === "copaci";

  document.body.classList.add("sesion-activa");
  document.getElementById("sesion-status").textContent = `${usuario.nombre} (${usuario.rol.toUpperCase()})`;
  document.getElementById("btn-cerrar-sesion").classList.remove("hidden");
  document.getElementById("contenedor-servicios").classList.toggle("hidden", !esCiudadano);
  document.getElementById("contenedor-tabla").classList.remove("hidden");
  document.getElementById("panel-integrantes").classList.toggle("hidden", !esAdmin);
  document.getElementById("zona-login-principal").classList.add("hidden");
  document.getElementById("navegacion-principal").classList.remove("hidden");
  document.getElementById("contenedor-comprobante").classList.add("hidden");

  const titulosPorRol = {
    ciudadano: "Mis reportes y trámites enviados",
    admin: "Supervisión de reportes y constancias",
    copaci: "Gestión de reportes y trámites"
  };
  document.getElementById("titulo-tabla-dinamico").textContent = titulosPorRol[usuario.rol];

  document.querySelector("#contenedor-tabla .table-hint").textContent = esCopaci
    ? "COPACI puede revisar y resolver las solicitudes."
    : esAdmin
      ? "Vista de consulta: el administrador supervisa, pero no modifica el estado de las solicitudes."
      : "Solo tú puedes consultar tus reportes y trámites enviados.";

  document.querySelectorAll("#navegacion-principal a").forEach(enlace => {
    const esEnlaceServicios = enlace.getAttribute("href") === "#contenedor-servicios";
    enlace.classList.toggle("hidden", esEnlaceServicios && !esCiudadano);
  });

  if (esAdmin) await cargarIntegrantes();
  await filtrarYMostrarTabla();
}

/* Restaura la sesión activa si el usuario recarga la página mientras sigue autenticado en PHP. */
async function verificarSesionActiva() {
  if (window.location.protocol === "file:") return;

  const respuesta = await enviarPeticion(`${URL_AUTH}?accion=sesion`, "GET");
  if (!respuesta.error && respuesta.autenticado && respuesta.usuario) {
    await configurarVistaPorRol(respuesta.usuario);
  }
}

/* 5. Registro, inicio y cierre de sesión conectados a php/login.php */
async function procesarRegistro(evento) {
  evento.preventDefault();
  const nombre = document.getElementById("regNombre").value.trim();
  const direccion = document.getElementById("regDireccion").value.trim();
  const correo = document.getElementById("regCorreo").value.trim().toLowerCase();
  const contrasena = document.getElementById("regContrasena").value;

  if (!nombre || !direccion || !esCorreoValido(correo) || !contrasena) {
    alert("Verifica que todos los campos tengan un formato válido.");
    return;
  }

  const respuesta = await enviarPeticion(URL_AUTH, "POST", {
    accion: "registro",
    nombre,
    direccion,
    correo,
    contrasena
  });

  alert(respuesta.mensaje || "No se pudo completar el registro.");
  if (!respuesta.error) cerrarModal("modalRegistro", "formRegistro");
}

async function procesarInicioSesion(evento) {
  evento.preventDefault();
  const correo = document.getElementById("loginUsuario").value.trim().toLowerCase();
  const contrasena = document.getElementById("loginContrasena").value;

  if (!esCorreoValido(correo) || !contrasena) {
    alert("Ingresa un correo electrónico y contraseña válidos.");
    return;
  }

  const respuesta = await enviarPeticion(URL_AUTH, "POST", {
    accion: "login",
    correo,
    contrasena
  });

  if (respuesta.error || !respuesta.usuario) {
    alert(respuesta.mensaje || "Credenciales incorrectas.");
    return;
  }

  await configurarVistaPorRol(respuesta.usuario);
  cerrarModal("modalLogin", "formLogin");
}

async function cerrarSesion() {
  await enviarPeticion(URL_AUTH, "POST", { accion: "logout" });

  estadoPortal.usuarioActivo = null;
  estadoPortal.rolActivo = null;
  estadoPortal.integrantes = [];

  document.body.classList.remove("sesion-activa");
  document.getElementById("sesion-status").textContent = "Invitado";
  document.getElementById("btn-cerrar-sesion").classList.add("hidden");
  document.getElementById("navegacion-principal").classList.add("hidden");
  document.getElementById("zona-login-principal").classList.remove("hidden");
  document.getElementById("contenedor-servicios").classList.add("hidden");
  document.getElementById("contenedor-comprobante").classList.add("hidden");
  document.getElementById("panel-integrantes").classList.add("hidden");
  document.getElementById("contenedor-tabla").classList.add("hidden");
  document.getElementById("filtroEstado").value = "Todos";
  document.getElementById("tabla-solicitudes-body").replaceChildren();
  document.getElementById("tabla-integrantes-body").replaceChildren();

  document.querySelectorAll(".modal-overlay.active").forEach(modal => cerrarModal(modal.id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* 6. Envío de reportes ciudadanos y constancias hacia php/reportes.php */
async function procesarEnvioReporte(evento) {
  evento.preventDefault();
  const tipo = document.getElementById("tipoReporte").value;
  const descripcion = document.getElementById("descReporte").value.trim();
  const direccion = document.getElementById("dirReporte").value.trim();

  if (!descripcion || !direccion) {
    alert("Completa la descripción y la ubicación exacta del reporte.");
    return;
  }

  let detalles = "";
  if (tipo === "Bacheo") {
    detalles = `Gravedad: ${document.getElementById("gravedadBacheo").value}`;
  } else if (tipo === "Luminaria") {
    const entreCalles = document.getElementById("entreCalles").value.trim();
    if (entreCalles) detalles = `Entre calles: ${entreCalles}`;
  }

  const respuesta = await enviarPeticion(URL_REPORTES, "POST", {
    tipo,
    descripcion,
    direccion,
    detalles
  });

  if (respuesta.error) {
    alert(respuesta.mensaje || "No se pudo registrar el reporte.");
    return;
  }

  await filtrarYMostrarTabla();
  cerrarModal("modalReporte", "formSolicitud");
  alert("Tu reporte se registró correctamente.");
}

function abrirFormularioConstancia() {
  if (!estadoPortal.usuarioActivo) return;
  abrirModal("modalConstancia");
  document.getElementById("constCalle").value = estadoPortal.usuarioActivo.direccion || "";
}

async function procesarSolicitudConstancia(evento) {
  evento.preventDefault();
  const direccion = document.getElementById("constCalle").value.trim();
  const motivo = document.getElementById("constMotivo").value;

  if (!direccion) {
    alert("Ingresa una dirección válida para generar tu constancia.");
    return;
  }

  const respuesta = await enviarPeticion(URL_REPORTES, "POST", {
    tipo: "Constancia Residencial",
    descripcion: `Trámite de Constancia Domiciliaria. Motivo: ${motivo}`,
    direccion,
    detalles: ""
  });

  if (respuesta.error) {
    alert(respuesta.mensaje || "No se pudo generar la constancia.");
    return;
  }

  const folioComprobante = `CONST-${Math.floor(10000 + Math.random() * 90000)}`;
  document.getElementById("comp-folio").textContent = folioComprobante;
  document.getElementById("comp-nombre").textContent = estadoPortal.usuarioActivo.nombre;
  document.getElementById("comp-direccion").textContent = direccion;
  document.getElementById("comp-fecha").textContent = respuesta.fecha || new Date().toLocaleDateString("es-MX");
  document.getElementById("comp-motivo").textContent = motivo;

  cerrarModal("modalConstancia", "formConstancia");
  document.getElementById("contenedor-comprobante").classList.remove("hidden");
  await filtrarYMostrarTabla();
  alert("¡Comprobante de constancia generado con éxito!");
}

/* 7. Consulta segura y renderizado de la tabla de solicitudes */
function crearCeldaTexto(texto) {
  const celda = document.createElement("td");
  celda.textContent = texto;
  return celda;
}

async function administrarEstadoSolicitud(idFolio) {
  if (estadoPortal.rolActivo !== "copaci") return;

  const respuesta = await enviarPeticion(URL_REPORTES, "PATCH", { folio: idFolio });
  if (respuesta.error) {
    alert(respuesta.mensaje || "No se pudo actualizar el estado.");
    return;
  }

  await filtrarYMostrarTabla();
}

/* Obtiene del backend únicamente las solicitudes permitidas según el rol autenticado. */
async function filtrarYMostrarTabla() {
  const cuerpoTabla = document.getElementById("tabla-solicitudes-body");
  if (!cuerpoTabla || !estadoPortal.usuarioActivo) return;

  const filtroEstado = encodeURIComponent(document.getElementById("filtroEstado").value);
  const respuesta = await enviarPeticion(`${URL_REPORTES}?estado=${filtroEstado}`, "GET");

  cuerpoTabla.replaceChildren();
  document.querySelectorAll(".col-accion-copaci").forEach(columna => {
    columna.classList.toggle("hidden", estadoPortal.rolActivo !== "copaci");
  });

  if (respuesta.error) {
    const filaError = document.createElement("tr");
    const celdaError = crearCeldaTexto(respuesta.mensaje || "Error al consultar solicitudes.");
    celdaError.colSpan = estadoPortal.rolActivo === "copaci" ? 8 : 7;
    celdaError.className = "empty-row";
    filaError.appendChild(celdaError);
    cuerpoTabla.appendChild(filaError);
    return;
  }

  const solicitudesVisibles = respuesta.solicitudes || [];
  if (solicitudesVisibles.length === 0) {
    const filaVacia = document.createElement("tr");
    const celdaVacia = crearCeldaTexto("Todavía no hay solicitudes para mostrar.");
    celdaVacia.colSpan = estadoPortal.rolActivo === "copaci" ? 8 : 7;
    celdaVacia.className = "empty-row";
    filaVacia.appendChild(celdaVacia);
    cuerpoTabla.appendChild(filaVacia);
    return;
  }

  solicitudesVisibles.forEach(solicitud => {
    const fila = document.createElement("tr");
    fila.append(
      crearCeldaTexto(solicitud.idSolicitud),
      crearCeldaTexto(solicitud.ciudadano),
      crearCeldaTexto(solicitud.tipo),
      crearCeldaTexto(solicitud.descripcion),
      crearCeldaTexto(solicitud.direccion)
    );

    const celdaEstado = document.createElement("td");
    const etiquetaEstado = document.createElement("span");
    etiquetaEstado.className = `badge ${solicitud.estado === "Pendiente" ? "badge-pendiente" : "badge-atendido"}`;
    etiquetaEstado.textContent = solicitud.estado;
    celdaEstado.appendChild(etiquetaEstado);
    fila.append(celdaEstado, crearCeldaTexto(solicitud.fecha));

    if (estadoPortal.rolActivo === "copaci") {
      const celdaAccion = document.createElement("td");
      const botonEstado = document.createElement("button");
      botonEstado.type = "button";
      botonEstado.className = "btn-action";
      botonEstado.textContent = solicitud.estado === "Pendiente" ? "Resolver" : "Reabrir";
      botonEstado.addEventListener("click", () => administrarEstadoSolicitud(solicitud.idSolicitud));
      celdaAccion.appendChild(botonEstado);
      fila.appendChild(celdaAccion);
    }

    cuerpoTabla.appendChild(fila);
  });
}

/* 8. Administración de cuentas del comité COPACI (acceso exclusivo de administrador) */
function prepararNuevoIntegrante() {
  if (estadoPortal.rolActivo !== "admin") return;
  document.getElementById("formIntegrante").reset();
  document.getElementById("integranteId").value = "";
  document.getElementById("integranteClave").required = true;
  document.getElementById("integrante-title").textContent = "Agregar integrante";
  abrirModal("modalIntegrante");
}

function editarIntegrante(idIntegrante) {
  if (estadoPortal.rolActivo !== "admin") return;
  const integrante = estadoPortal.integrantes.find(miembro => Number(miembro.id) === Number(idIntegrante));
  if (!integrante) return;

  document.getElementById("formIntegrante").reset();
  document.getElementById("integranteId").value = integrante.id;
  document.getElementById("integranteNombre").value = integrante.nombre;
  document.getElementById("integranteCorreo").value = integrante.correo;
  document.getElementById("integranteClave").value = "";
  document.getElementById("integranteClave").required = false;
  document.getElementById("integrante-title").textContent = "Editar integrante";
  abrirModal("modalIntegrante");
}

async function guardarIntegrante(evento) {
  evento.preventDefault();
  if (estadoPortal.rolActivo !== "admin") return;

  const idIntegrante = document.getElementById("integranteId").value;
  const nombre = document.getElementById("integranteNombre").value.trim();
  const correo = document.getElementById("integranteCorreo").value.trim().toLowerCase();
  const contrasena = document.getElementById("integranteClave").value;

  if (!nombre || !esCorreoValido(correo)) {
    alert("Ingresa un nombre y correo electrónico válidos.");
    return;
  }

  const respuesta = await enviarPeticion(URL_AUTH, "POST", {
    accion: "guardar_integrante",
    id: idIntegrante ? Number(idIntegrante) : 0,
    nombre,
    correo,
    contrasena
  });

  if (respuesta.error) {
    alert(respuesta.mensaje || "No se pudo guardar la cuenta.");
    return;
  }

  cerrarModal("modalIntegrante", "formIntegrante");
  await cargarIntegrantes();
  alert("La cuenta de COPACI se guardó correctamente.");
}

async function eliminarIntegrante(idIntegrante) {
  if (estadoPortal.rolActivo !== "admin") return;
  const integrante = estadoPortal.integrantes.find(miembro => Number(miembro.id) === Number(idIntegrante));
  if (!integrante || !confirm(`¿Deseas dar de baja a ${integrante.nombre}? Ya no podrá iniciar sesión.`)) return;

  const respuesta = await enviarPeticion(URL_AUTH, "POST", {
    accion: "eliminar_integrante",
    id: Number(idIntegrante)
  });

  if (respuesta.error) {
    alert(respuesta.mensaje || "No se pudo dar de baja al integrante.");
    return;
  }

  await cargarIntegrantes();
}

async function cargarIntegrantes() {
  const cuerpoTabla = document.getElementById("tabla-integrantes-body");
  if (!cuerpoTabla) return;

  const respuesta = await enviarPeticion(`${URL_AUTH}?accion=integrantes`, "GET");
  estadoPortal.integrantes = respuesta.integrantes || [];
  cuerpoTabla.replaceChildren();

  if (estadoPortal.integrantes.length === 0) {
    const filaVacia = document.createElement("tr");
    const celdaVacia = crearCeldaTexto("No hay integrantes registrados.");
    celdaVacia.colSpan = 3;
    celdaVacia.className = "empty-row";
    filaVacia.appendChild(celdaVacia);
    cuerpoTabla.appendChild(filaVacia);
    return;
  }

  estadoPortal.integrantes.forEach(integrante => {
    const fila = document.createElement("tr");
    fila.append(crearCeldaTexto(integrante.nombre), crearCeldaTexto(integrante.correo));

    const celdaAcciones = document.createElement("td");
    const botonEditar = document.createElement("button");
    botonEditar.type = "button";
    botonEditar.className = "btn-action";
    botonEditar.textContent = "Editar";
    botonEditar.addEventListener("click", () => editarIntegrante(integrante.id));

    const botonEliminar = document.createElement("button");
    botonEliminar.type = "button";
    botonEliminar.className = "btn-action btn-danger";
    botonEliminar.textContent = "Dar de baja";
    botonEliminar.addEventListener("click", () => eliminarIntegrante(integrante.id));

    celdaAcciones.append(botonEditar, botonEliminar);
    fila.appendChild(celdaAcciones);
    cuerpoTabla.appendChild(fila);
  });
}

/* 9. Registro centralizado de eventos al cargar la aplicación */
function iniciarAplicacion() {
  const logotipo = document.querySelector(".logo-img");
  if (logotipo) {
    if (logotipo.complete && logotipo.naturalWidth === 0) logotipo.hidden = true;
    logotipo.addEventListener("error", () => { logotipo.hidden = true; });
  }

  document.querySelectorAll("[data-toggle-pass]").forEach(boton => {
    boton.innerHTML = ICONO_VER;
    boton.addEventListener("click", () => alternarVisibilidadClave(boton.dataset.togglePass, boton));
  });

  document.getElementById("btn-cerrar-sesion").addEventListener("click", cerrarSesion);
  document.getElementById("btn-portal-ingreso").addEventListener("click", () => abrirModal("modalLogin"));
  document.getElementById("btn-portal-registro").addEventListener("click", () => abrirModal("modalRegistro"));
  document.getElementById("btn-abrir-constancia").addEventListener("click", abrirFormularioConstancia);
  document.getElementById("btn-abrir-reporte").addEventListener("click", () => {
    abrirModal("modalReporte");
    adaptarFormularioReporte();
  });
  document.getElementById("btn-cerrar-comprobante").addEventListener("click", () => {
    document.getElementById("contenedor-comprobante").classList.add("hidden");
  });
  document.getElementById("btn-nuevo-integrante").addEventListener("click", prepararNuevoIntegrante);

  document.querySelectorAll("[data-close-modal]").forEach(boton => {
    boton.addEventListener("click", () => cerrarModal(boton.dataset.closeModal, boton.dataset.resetForm));
  });

  document.querySelectorAll(".modal-overlay").forEach(modal => {
    modal.addEventListener("click", evento => {
      if (evento.target === modal) cerrarModal(modal.id);
    });
  });

  document.addEventListener("keydown", evento => {
    if (evento.key !== "Escape") return;
    const modalActivo = document.querySelector(".modal-overlay.active");
    if (modalActivo) cerrarModal(modalActivo.id);
  });

  document.getElementById("formRegistro").addEventListener("submit", procesarRegistro);
  document.getElementById("formLogin").addEventListener("submit", procesarInicioSesion);
  document.getElementById("formSolicitud").addEventListener("submit", procesarEnvioReporte);
  document.getElementById("formConstancia").addEventListener("submit", procesarSolicitudConstancia);
  document.getElementById("formIntegrante").addEventListener("submit", guardarIntegrante);
  document.getElementById("tipoReporte").addEventListener("change", adaptarFormularioReporte);
  document.getElementById("filtroEstado").addEventListener("change", filtrarYMostrarTabla);

  adaptarFormularioReporte();
  verificarSesionActiva();
}

iniciarAplicacion();
