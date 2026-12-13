/* 1. Configuración de las cuentas administrativas de demostración */
const CORREO_ADMIN = "admin@copaci.com";
const CORREO_COPACI = "comite@copaci.com";
const CLAVE_ADMIN = "admin123";
const CLAVE_COPACI = "copaci2026";

/* Lee información guardada sin detener el sistema si el almacenamiento está dañado. */
function leerDatos(clave) {
  try {
    const datos = localStorage.getItem(clave);
    return datos ? JSON.parse(datos) : [];
  } catch (error) {
    console.error(`No se pudieron leer los datos: ${clave}`, error);
    return [];
  }
}

/* Guarda los datos del sistema en el navegador. */
function guardarDatos(clave, datos) {
  try {
    localStorage.setItem(clave, JSON.stringify(datos));
    return true;
  } catch (error) {
    console.error(`No se pudieron guardar los datos: ${clave}`, error);
    alert("No fue posible guardar la información en este navegador.");
    return false;
  }
}

/* 2. Lógica de registro e inicio de sesión */
class SistemaAutenticacion {
  constructor() {
    this.usuarioActivo = null;
    this.rolActivo = null;
    this.vecinos = leerDatos("vecinos_registrados");
    this.integrantes = leerDatos("integrantes_copaci");

    // Conserva la cuenta de demostración para proyectos ya existentes.
    if (localStorage.getItem("integrantes_copaci") === null) {
      this.integrantes = [{ id: "COPACI-01", nombre: "Mesa Directiva COPACI", correo: CORREO_COPACI, contrasena: CLAVE_COPACI }];
      guardarDatos("integrantes_copaci", this.integrantes);
    }
  }

  registrarVecino(nombre, direccion, correo, contrasena) {
    const correoNormalizado = correo.trim().toLowerCase();
    const existe = this.vecinos.some(vecino => vecino.correo === correoNormalizado);

    if (existe) {
      return { error: true, mensaje: "Este correo ya está registrado." };
    }

    this.vecinos.push({
      nombre: nombre.trim(),
      direccion: direccion.trim(),
      correo: correoNormalizado,
      contrasena
    });

    if (!guardarDatos("vecinos_registrados", this.vecinos)) {
      this.vecinos.pop();
      return { error: true, mensaje: "No se pudo guardar el registro." };
    }

    return { error: false, mensaje: "Registro exitoso." };
  }

  evaluarAcceso(correo, contrasena) {
    const email = correo.trim().toLowerCase();

    if (email === CORREO_ADMIN && contrasena === CLAVE_ADMIN) {
      this.usuarioActivo = { nombre: "Administrador General", id: "ADMIN-01", direccion: "Oficina Central COPACI" };
      this.rolActivo = "admin";
    } else {
      const integrante = this.integrantes.find(item => item.correo === email && item.contrasena === contrasena);
      if (integrante) {
        this.usuarioActivo = { nombre: integrante.nombre, id: integrante.id, direccion: "Módulo Vecinal" };
        this.rolActivo = "copaci";
      } else {
        const vecino = this.vecinos.find(item => item.correo === email && item.contrasena === contrasena);
        if (!vecino) {
          this.usuarioActivo = null;
          this.rolActivo = null;
          return null;
        }
        this.usuarioActivo = {
          nombre: vecino.nombre,
          id: `CIUD-${email.slice(0, 3).toUpperCase()}`,
          direccion: vecino.direccion
        };
        this.rolActivo = "ciudadano";
      }
    }

    document.getElementById("sesion-status").textContent =
      `${this.usuarioActivo.nombre} (${this.rolActivo.toUpperCase()})`;
    return this.rolActivo;
  }
}

/* 3. Administración de solicitudes y persistencia */
class SistemaSolicitudes {
  constructor() {
    this.solicitudes = leerDatos("solicitudes_copaci");
  }

  crearSolicitud(usuario, tipo, descripcion, direccion, detalles = "") {
    const solicitud = {
      idSolicitud: this.generarFolio(),
      usuarioId: usuario.id,
      ciudadano: usuario.nombre,
      tipo,
      descripcion: detalles ? `${descripcion} [${detalles}]` : descripcion,
      direccion,
      estado: "Pendiente",
      fecha: new Date().toLocaleDateString("es-MX")
    };

    this.solicitudes.push(solicitud);
    if (!guardarDatos("solicitudes_copaci", this.solicitudes)) {
      this.solicitudes.pop();
      return null;
    }
    return solicitud;
  }

  generarFolio() {
    let folio;
    do {
      folio = `REF-${Math.floor(1000 + Math.random() * 9000)}`;
    } while (this.solicitudes.some(item => item.idSolicitud === folio));
    return folio;
  }

  cambiarEstado(id) {
    const solicitud = this.solicitudes.find(item => item.idSolicitud === id);
    if (!solicitud) return;

    solicitud.estado = solicitud.estado === "Pendiente" ? "Atendido" : "Pendiente";
    guardarDatos("solicitudes_copaci", this.solicitudes);
  }
}

const auth = new SistemaAutenticacion();
const operaciones = new SistemaSolicitudes();

/* 4. Funciones reutilizables para abrir, cerrar y limpiar ventanas */
function abrirModal(id) {
  const modal = document.getElementById(id);
  modal.classList.add("active");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  const primerCampo = modal.querySelector("input, select, textarea, button");
  if (primerCampo) primerCampo.focus();
}

function cerrarModal(id, idFormulario = null) {
  const modal = document.getElementById(id);
  modal.classList.remove("active");
  modal.setAttribute("aria-hidden", "true");
  if (idFormulario) document.getElementById(idFormulario).reset();
  if (!document.querySelector(".modal-overlay.active")) document.body.style.overflow = "";
}

function abrirModalLogin() { abrirModal("modalLogin"); }
function cerrarModalLogin() { cerrarModal("modalLogin", "formLogin"); }
function abrirModalRegistro() { abrirModal("modalRegistro"); }
function cerrarModalRegistro() { cerrarModal("modalRegistro", "formRegistro"); }
function abrirModalReporte() {
  abrirModal("modalReporte");
  adaptarFormularioReporte();
}
function cerrarModalReporte() { cerrarModal("modalReporte", "formSolicitud"); }
function cerrarModalConstanciaForm() { cerrarModal("modalConstancia", "formConstancia"); }
function cerrarComprobante() { document.getElementById("contenedor-comprobante").classList.add("hidden"); }

/* Cierra las ventanas al pulsar fuera del cuadro o la tecla Escape. */
document.querySelectorAll(".modal-overlay").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.classList.remove("active");
      modal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }
  });
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    const modal = document.querySelector(".modal-overlay.active");
    if (modal) {
      modal.classList.remove("active");
      modal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }
  }
});

/* 5. Comportamiento de los formularios */
function adaptarFormularioReporte() {
  const tipo = document.getElementById("tipoReporte").value;
  const grupoGravedad = document.getElementById("grupo-gravedad");
  const grupoCalles = document.getElementById("grupo-entre-calles");

  grupoGravedad.classList.toggle("hidden", tipo !== "Bacheo");
  grupoCalles.classList.toggle("hidden", tipo !== "Luminaria");
}

function alternarVisibilidadPassword(idInput, boton) {
  const campo = document.getElementById(idInput);
  const mostrar = campo.type === "password";
  campo.type = mostrar ? "text" : "password";
  boton.classList.toggle("is-visible", mostrar);
  boton.setAttribute("aria-label", mostrar ? "Ocultar contraseña" : "Mostrar contraseña");
  boton.setAttribute("aria-pressed", String(mostrar));
  boton.innerHTML = mostrar
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8.1 2 12 2 12s3.6 7 10 7c1.1 0 2.1-.2 3-.5"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
}

function procesarRegistro(event) {
  event.preventDefault();
  const nombre = document.getElementById("regNombre").value;
  const direccion = document.getElementById("regDireccion").value;
  const correo = document.getElementById("regCorreo").value;
  const contrasena = document.getElementById("regContrasena").value;
  const resultado = auth.registrarVecino(nombre, direccion, correo, contrasena);

  alert(resultado.mensaje);
  if (!resultado.error) cerrarModalRegistro();
}

function procesarLogin(event) {
  event.preventDefault();
  const correo = document.getElementById("loginUsuario").value;
  const contrasena = document.getElementById("loginContrasena").value;
  const rol = auth.evaluarAcceso(correo, contrasena);

  if (!rol) {
    alert("Credenciales incorrectas.");
    return;
  }

  configurarVistaPorRol(rol);
  cerrarModalLogin();
}

/* Muestra las secciones correspondientes al usuario que inició sesión. */
function configurarVistaPorRol(rol) {
  const esCiudadano = rol === "ciudadano";
  const esAdmin = rol === "admin";
  const esCopaci = rol === "copaci";

  document.getElementById("contenedor-servicios").classList.toggle("hidden", !esCiudadano);
  document.getElementById("contenedor-tabla").classList.remove("hidden");
  document.getElementById("panel-integrantes").classList.toggle("hidden", !esAdmin);
  document.getElementById("zona-login-principal").classList.add("hidden");
  document.getElementById("navegacion-principal").classList.remove("hidden");
  document.getElementById("contenedor-comprobante").classList.add("hidden");

  const titulos = {
    ciudadano: "Mis reportes y trámites enviados",
    admin: "Supervisión de reportes y constancias",
    copaci: "Gestión de reportes y trámites"
  };
  document.getElementById("titulo-tabla-dinamico").textContent = titulos[rol];
  document.querySelector("#contenedor-tabla .table-hint").textContent = esCopaci
    ? "COPACI puede revisar y resolver las solicitudes."
    : esAdmin
      ? "Vista de consulta: el administrador supervisa, pero no modifica el estado de las solicitudes."
      : "En pantallas pequeñas, desliza la tabla hacia los lados para consultar toda la información.";

  document.querySelectorAll("#navegacion-principal a").forEach(enlace => {
    const href = enlace.getAttribute("href");
    enlace.classList.toggle("hidden", (href === "#contenedor-servicios" && !esCiudadano));
  });

  if (esAdmin) mostrarIntegrantes();
  filtrarYMostrarTabla();
}

function procesarFormulario(event) {
  event.preventDefault();
  const tipo = document.getElementById("tipoReporte").value;
  const descripcion = document.getElementById("descReporte").value.trim();
  const direccion = document.getElementById("dirReporte").value.trim();
  let detalles = "";

  if (tipo === "Bacheo") {
    detalles = `Gravedad: ${document.getElementById("gravedadBacheo").value}`;
  } else if (tipo === "Luminaria") {
    detalles = `Entre calles: ${document.getElementById("entreCalles").value.trim()}`;
  }

  const solicitud = operaciones.crearSolicitud(auth.usuarioActivo, tipo, descripcion, direccion, detalles);
  if (!solicitud) return;
  filtrarYMostrarTabla();
  cerrarModalReporte();
  alert("Tu reporte se registró correctamente.");
}

function abrirModalConstancia() {
  abrirModal("modalConstancia");
  document.getElementById("constCalle").value = auth.usuarioActivo.direccion;
}

function procesarFormularioConstancia(event) {
  event.preventDefault();
  const direccion = document.getElementById("constCalle").value.trim();
  const motivo = document.getElementById("constMotivo").value;
  const folio = `CONST-${Math.floor(10000 + Math.random() * 90000)}`;
  const fecha = new Date().toLocaleDateString("es-MX");

  const solicitud = operaciones.crearSolicitud(
    auth.usuarioActivo,
    "Constancia Residencial",
    `Trámite de Constancia Domiciliaria. Motivo: ${motivo}`,
    direccion
  );
  if (!solicitud) return;

  document.getElementById("comp-folio").textContent = folio;
  document.getElementById("comp-nombre").textContent = auth.usuarioActivo.nombre;
  document.getElementById("comp-direccion").textContent = direccion;
  document.getElementById("comp-fecha").textContent = fecha;
  document.getElementById("comp-motivo").textContent = motivo;

  cerrarModalConstanciaForm();
  document.getElementById("contenedor-comprobante").classList.remove("hidden");
  filtrarYMostrarTabla();
  alert("¡Comprobante de constancia generado con éxito!");
}

/* 6. Actualización de estados y construcción segura de la tabla */
function administrarEstado(idFolio) {
  // Solo el personal COPACI puede resolver o reabrir solicitudes.
  if (auth.rolActivo !== "copaci") return;
  operaciones.cambiarEstado(idFolio);
  filtrarYMostrarTabla();
}

function crearCelda(valor) {
  const celda = document.createElement("td");
  celda.textContent = valor;
  return celda;
}

function filtrarYMostrarTabla() {
  const filtro = document.getElementById("filtroEstado").value;
  const tbody = document.getElementById("tabla-solicitudes-body");
  if (!tbody || !auth.usuarioActivo) return;

  tbody.replaceChildren();
  document.querySelectorAll(".col-accion-copaci").forEach(columna => {
    columna.classList.toggle("hidden", auth.rolActivo !== "copaci");
  });

  const solicitudes = operaciones.solicitudes.filter(solicitud => {
    const esDelUsuario = auth.rolActivo !== "ciudadano" || solicitud.usuarioId === auth.usuarioActivo.id;
    const coincideEstado = filtro === "Todos" || solicitud.estado === filtro;
    return esDelUsuario && coincideEstado;
  });

  if (solicitudes.length === 0) {
    const fila = document.createElement("tr");
    const celda = crearCelda("Todavía no hay solicitudes para mostrar.");
    celda.colSpan = auth.rolActivo === "copaci" ? 8 : 7;
    celda.className = "empty-row";
    fila.appendChild(celda);
    tbody.appendChild(fila);
    return;
  }

  solicitudes.forEach(solicitud => {
    const fila = document.createElement("tr");
    fila.append(
      crearCelda(solicitud.idSolicitud),
      crearCelda(solicitud.ciudadano),
      crearCelda(solicitud.tipo),
      crearCelda(solicitud.descripcion),
      crearCelda(solicitud.direccion)
    );

    const celdaEstado = document.createElement("td");
    const etiqueta = document.createElement("span");
    etiqueta.className = `badge ${solicitud.estado === "Pendiente" ? "badge-pendiente" : "badge-atendido"}`;
    etiqueta.textContent = solicitud.estado;
    celdaEstado.appendChild(etiqueta);
    fila.append(celdaEstado, crearCelda(solicitud.fecha));

    if (auth.rolActivo === "copaci") {
      const celdaAccion = document.createElement("td");
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "btn-action";
      boton.textContent = solicitud.estado === "Pendiente" ? "Resolver" : "Reabrir";
      boton.addEventListener("click", () => administrarEstado(solicitud.idSolicitud));
      celdaAccion.appendChild(boton);
      fila.appendChild(celdaAccion);
    }

    tbody.appendChild(fila);
  });
}


/* 7. Administración de cuentas COPACI: acceso exclusivo del administrador. */
function prepararNuevoIntegrante() {
  if (auth.rolActivo !== "admin") return;
  document.getElementById("formIntegrante").reset();
  document.getElementById("integranteId").value = "";
  document.getElementById("integranteClave").required = true;
  document.getElementById("integrante-title").textContent = "Agregar integrante";
  abrirModal("modalIntegrante");
}

function editarIntegrante(id) {
  if (auth.rolActivo !== "admin") return;
  const persona = auth.integrantes.find(item => item.id === id);
  if (!persona) return;
  document.getElementById("formIntegrante").reset();
  document.getElementById("integranteId").value = persona.id;
  document.getElementById("integranteNombre").value = persona.nombre;
  document.getElementById("integranteCorreo").value = persona.correo;
  document.getElementById("integranteClave").value = "";
  document.getElementById("integranteClave").required = false;
  document.getElementById("integrante-title").textContent = "Editar integrante";
  abrirModal("modalIntegrante");
}

function guardarIntegrante(event) {
  event.preventDefault();
  if (auth.rolActivo !== "admin") return;

  const id = document.getElementById("integranteId").value;
  const nombre = document.getElementById("integranteNombre").value.trim();
  const correo = document.getElementById("integranteCorreo").value.trim().toLowerCase();
  const clave = document.getElementById("integranteClave").value;
  const duplicado = auth.integrantes.some(item => item.correo === correo && item.id !== id);

  if (correo === CORREO_ADMIN || auth.vecinos.some(item => item.correo === correo) || duplicado) {
    alert("Ese correo ya está registrado en el sistema.");
    return;
  }

  if (id) {
    const persona = auth.integrantes.find(item => item.id === id);
    if (!persona) return;
    persona.nombre = nombre;
    persona.correo = correo;
    if (clave) persona.contrasena = clave;
  } else {
    if (!clave) return;
    auth.integrantes.push({ id: `COPACI-${Date.now()}`, nombre, correo, contrasena: clave });
  }

  if (!guardarDatos("integrantes_copaci", auth.integrantes)) return;
  cerrarModalIntegrante();
  mostrarIntegrantes();
  alert("La cuenta de COPACI se guardó correctamente.");
}

function eliminarIntegrante(id) {
  if (auth.rolActivo !== "admin") return;
  const persona = auth.integrantes.find(item => item.id === id);
  if (!persona || !confirm(`¿Deseas dar de baja a ${persona.nombre}? Ya no podrá iniciar sesión.`)) return;
  auth.integrantes = auth.integrantes.filter(item => item.id !== id);
  if (!guardarDatos("integrantes_copaci", auth.integrantes)) return;
  mostrarIntegrantes();
}

function mostrarIntegrantes() {
  const tbody = document.getElementById("tabla-integrantes-body");
  if (!tbody) return;
  tbody.replaceChildren();

  if (auth.integrantes.length === 0) {
    const fila = document.createElement("tr");
    const celda = crearCelda("No hay integrantes registrados.");
    celda.colSpan = 3;
    fila.appendChild(celda);
    tbody.appendChild(fila);
    return;
  }

  auth.integrantes.forEach(persona => {
    const fila = document.createElement("tr");
    fila.append(crearCelda(persona.nombre), crearCelda(persona.correo));
    const acciones = document.createElement("td");
    const editar = document.createElement("button");
    editar.type = "button";
    editar.className = "btn-action";
    editar.textContent = "Editar";
    editar.addEventListener("click", () => editarIntegrante(persona.id));
    const eliminar = document.createElement("button");
    eliminar.type = "button";
    eliminar.className = "btn-action btn-danger";
    eliminar.textContent = "Dar de baja";
    eliminar.addEventListener("click", () => eliminarIntegrante(persona.id));
    acciones.append(editar, eliminar);
    fila.appendChild(acciones);
    tbody.appendChild(fila);
  });
}

function cerrarModalIntegrante() {
  cerrarModal("modalIntegrante", "formIntegrante");
}

/* 8. Estado inicial del formulario dinámico */
adaptarFormularioReporte();
