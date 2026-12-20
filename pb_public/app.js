/* BrewCRM front-end: vanilla JS + PocketBase SDK, hash routing. */
"use strict";

// Keep the SDK session in this document only. Broadcast invalidation, never credentials.
localStorage.removeItem("pocketbase_auth");
const logoutSignal = "brewcrm.logout";
const session = {
  token:"", record:null, listeners:new Set(),
  get isValid() {
    if (!this.token) return false;
    const payload=this.token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
    return JSON.parse(atob(payload)).exp > Date.now()/1000;
  },
  save(token,record) {
    this.token=token;
    this.record=record;
    for (const callback of this.listeners) callback(token,record);
  },
  clear() {
    this.save("",null);
    localStorage.setItem(logoutSignal,crypto.randomUUID());
  },
  onChange(callback) { this.listeners.add(callback); },
};
const pb = new PocketBase(window.location.origin,session);
window.addEventListener("storage",event=>{
  if (event.key===logoutSignal && session.token) {
    session.save("",null);
    // A network reload can fail offline. Detach every old form and dialog
    // immediately, including any targets of in-flight route handlers.
    const notice = document.createElement("main");
    notice.innerHTML = '<p role="alert">Signed out / Sesión cerrada</p><a class="btn" href="/?signin=1">Sign in / Iniciar sesión</a>';
    document.body.replaceChildren(notice);
    notice.querySelector("a").focus();
  }
});
window.addEventListener("pageshow",event=>{ if (event.persisted) location.reload(); });
pb.autoCancellation(false);

let spanish = localStorage.getItem("brewcrm.language") === "es";
let locale = spanish ? "es-CR" : "en-CR";
const messages = {
  "Volume equivalents (approx.)": "Equivalencias de volumen (aprox.)",
  "Back": "Volver",
  "Returned": "Devuelto",
  "In custody": "En custodia",
  "commit": "confirmar",
  "deliver": "entregar",
  "cancel": "cancelar",
  "refund": "reembolsar",
  "return": "devolver",
  "Wholesale orders": "Pedidos mayoristas",
  "Order quote": "Cotización del pedido",
  "No quotes for this account.": "No hay cotizaciones para esta cuenta.",
  "Wholesale orders are disabled.": "Los pedidos mayoristas están desactivados.",
  "Order action": "Acción del pedido",
  "Commit order": "Confirmar pedido",
  "Record delivery": "Registrar entrega",
  "Cancel remaining units": "Cancelar unidades pendientes",
  "Record refund": "Registrar reembolso",
  "Record keg return": "Registrar devolución de barril",
  "Keg ID": "ID del barril",
  "Return due date": "Fecha límite de devolución",
  "Requested delivery date": "Fecha de entrega solicitada",
  "Set delivery date": "Establecer fecha de entrega",
  "Deposit amount": "Importe del depósito",
  "Refund amount": "Importe del reembolso",
  "Outstanding units": "Unidades pendientes",
  "Deposit balance": "Saldo de depósitos",
  "Refunds": "Reembolsos",
  "Overdue kegs": "Barriles vencidos",
  "Order history": "Historial del pedido",
  "Retry pending order event": "Reintentar evento pendiente",
  "Confirm receipt in Loyverse before recording a delivery or refund.": "Confirma el recibo en Loyverse antes de registrar una entrega o reembolso.",
  "Order event recorded": "Evento del pedido registrado",
  "Order event pending. Retry with the same key.": "Evento pendiente. Reintenta con la misma clave.",
  "Manager access required": "Se requiere acceso de gerente",
  "Encrypted drafts on this device": "Borradores cifrados en este dispositivo",
  "Use only on a private device. Choose a separate passphrase of at least 12 characters.": "Úsalo solo en un dispositivo privado. Elige una frase de al menos 12 caracteres.",
  "Offline passphrase": "Frase de acceso sin conexión",
  "Enable or unlock encrypted drafts": "Activar o desbloquear borradores cifrados",
  "Remove encrypted drafts": "Eliminar borradores cifrados",
  "Encrypted storage unlocked": "Almacenamiento cifrado desbloqueado",
  "Encrypted storage locked": "Almacenamiento cifrado bloqueado",
  "Memory only": "Solo memoria",
  "Could not unlock or save encrypted drafts. Check the passphrase and use one tab.": "No se pudieron desbloquear o guardar los borradores. Verifica la frase y usa una sola pestaña.",
  "Remove the encrypted draft copy? Unsynced saved drafts may be lost.": "¿Eliminar la copia cifrada? Se pueden perder borradores sin sincronizar.",
  "Too many pending visits": "Demasiadas visitas pendientes",
  "Monthly package estimate": "Estimación mensual por presentación",
  "Units per month": "Unidades por mes",
  "Unit selling price": "Precio de venta unitario",
  "12 oz cans": "Latas de 12 oz",
  "16 oz cans": "Latas de 16 oz",
  "Sixtel (1/6 bbl)": "Barril de 1/6 bbl",
  "Half barrel (1/2 bbl)": "Barril de 1/2 bbl",
  "Calculate from package quantities": "Calcular según cantidades por presentación",
  "Existing manual estimate. Enable package calculation to replace it.": "Estimación manual existente. Activa el cálculo por presentación para reemplazarla.",
  "Enter quantities and prices in the selected currency. Totals are calculated automatically.": "Ingresa las cantidades y los precios en la moneda seleccionada. Los totales se calculan automáticamente.",
  "Monthly package totals": "Totales mensuales por presentación",
  "Changing currency does not convert prices.": "Cambiar la moneda no convierte los precios.",
  "Encrypted drafts on this device": "Borradores cifrados en este dispositivo",
  "Use only on a private device. Choose a separate passphrase of at least 12 characters.": "Úsalo solo en un dispositivo privado. Elige una frase de al menos 12 caracteres.",
  "Offline passphrase": "Frase de acceso sin conexión",
  "Enable or unlock encrypted drafts": "Activar o desbloquear borradores cifrados",
  "Remove encrypted drafts": "Eliminar borradores cifrados",
  "Encrypted storage unlocked": "Almacenamiento cifrado desbloqueado",
  "Encrypted storage locked": "Almacenamiento cifrado bloqueado",
  "Memory only": "Solo memoria",
  "Could not unlock or save encrypted drafts. Check the passphrase and use one tab.": "No se pudieron desbloquear o guardar los borradores. Verifica la frase y usa una sola pestaña.",
  "Remove the encrypted draft copy? Unsynced saved drafts may be lost.": "¿Eliminar la copia cifrada? Se pueden perder borradores sin sincronizar.",
  "Too many pending visits": "Demasiadas visitas pendientes",
  "Search near my location": "Buscar cerca de mi ubicación",
  "Uses approximate device location for this search only. Google receives the approximate coordinates.": "Usa la ubicación aproximada del dispositivo solo para esta búsqueda. Google recibe las coordenadas aproximadas.",
  "Location unavailable. Enter an area instead.": "Ubicación no disponible. Escribe una zona.",
  "Location ready for this search.": "Ubicación lista para esta búsqueda.",
  "Clear location": "Borrar ubicación",
  "Offline visits": "Visitas sin conexión",
  "Keep this page open. Drafts stay in memory only and are lost if you close or reload the app.": "Mantén esta página abierta. Los borradores solo están en memoria y se pierden al cerrar o recargar.",
  "Queue visit": "Guardar visita pendiente",
  "Retry sync": "Reintentar sincronización",
  "Online": "En línea",
  "Offline": "Sin conexión",
  "pending visits": "visitas pendientes",
  "Pending": "Pendiente",
  "Discard": "Descartar",
  "Field visits": "Visitas de campo",
  "Area filter": "Filtrar por zona",
  "All areas": "Todas las zonas",
  "Approximate positions, not road navigation. Select stops in visit order.": "Posiciones aproximadas, no navegación vial. Selecciona las paradas en orden de visita.",
  "Visit route": "Ruta de visitas",
  "Open driving directions": "Abrir indicaciones de manejo",
  "Account and lead positions": "Ubicación de cuentas y prospectos",
  "No mapped stops": "Sin paradas geolocalizadas",
  "stops with coordinates": "paradas con coordenadas",
  "No coordinates": "Sin coordenadas",
  "Lead": "Prospecto",
  "Remove": "Quitar",
  "Wholesale": "Venta mayorista",
  "Potential": "Potencial",
  "Committed": "Confirmado",
  "Fulfilled": "Entregado",
  "Cancelled": "Cancelado",
  "Receipt": "Recibo",
  "Refresh": "Actualizar",
  "Capacity": "Capacidad",
  "Schedule": "Programa",
  "Availability": "Disponibilidad",
  "Import CSV": "Importar CSV",
  "Export CSV": "Exportar CSV",
  "Preview": "Vista previa",
  "Import": "Importar",
  "Column mapping": "Asignar columnas",
  "Invalid rows": "Filas inválidas",
  "Merge accounts": "Combinar cuentas",
  "Keep": "Conservar",
  "Remove duplicate": "Quitar duplicado",
  "Merge": "Combinar",
  "Move related records and delete the duplicate?": "¿Mover los registros relacionados y eliminar el duplicado?",
  "Previous": "Anterior",
  "Next": "Siguiente",
  "Mine": "Mis cuentas",
  "Unassigned": "Sin asignar",
  "Owner": "Responsable",
  "Products": "Productos",
  "Add product": "Agregar producto",
  "Product history": "Historial de productos",
  "Active": "Activo",
  "Inactive": "Inactivo",
  "Package": "Presentación",
  "Source": "Origen",
  "Brewed": "Elaborado",
  "Resold": "Reventa",
  "Quote": "Cotización",
  "Quantity": "Cantidad",
  "Currency": "Moneda",
  "Tap on": "Conectar barril",
  "Tap off": "Retirar barril",
  "Personal mailbox": "Buzón personal",
  "Link my mailbox": "Vincular mi buzón",
  "Import activity": "Importar actividad",
  "Remove my connection": "Eliminar mi conexión",
  "Manual import records email dates and direction for contacts on your accounts in the shared timeline. No subjects or message bodies.": "La importación manual registra fechas y dirección de correos de contactos de tus cuentas en el historial compartido. No incluye asuntos ni mensajes.",
  "Email reminders": "Recordatorios por correo",
  "Daily summary": "Resumen diario",
  "Delivery hour": "Hora de envío",
  "Time zone": "Zona horaria",
  "Save preferences": "Guardar preferencias",
  "Complete": "Completar",
  "Reschedule": "Reprogramar",
  "Save": "Guardar",
  "About": "Acerca de",
  "Email": "Correo electrónico",
  "Password": "Contraseña",
  "Sign in": "Iniciar sesión",
  "Sign in with the account your admin created.": "Inicia sesión con la cuenta creada por tu administrador.",
  "Forgot password?": "¿Olvidaste tu contraseña?",
  "New password": "Nueva contraseña",
  "Confirm new password": "Confirmar nueva contraseña",
  "The passwords don't match.": "Las contraseñas no coinciden.",
  "Choose your password": "Elige tu contraseña",
  "Temporary password": "Contraseña temporal",
  "Save password": "Guardar contraseña",
  "Sign out": "Cerrar sesión",
  "Forgot password": "Recuperar contraseña",
  "Back to sign in": "Volver al inicio de sesión",
  "Email me a reset link": "Enviar enlace de recuperación",
  "Check your email": "Revisa tu correo",
  "Choose a new password": "Elige una contraseña nueva",
  "Save new password": "Guardar nueva contraseña",
  "Password saved": "Contraseña guardada",
  "Sign in with your new password.": "Inicia sesión con tu nueva contraseña.",
  "Sales dashboard": "Panel de ventas",
  "Account filter": "Filtrar por cuenta",
  "All accounts": "Todas las cuentas",
  "POS from": "Ventas desde",
  "POS through": "Ventas hasta",
  "Monthly POS sales after refunds": "Ventas mensuales netas del punto de venta",
  "Net purchases": "Compras netas",
  "Follow up today or overdue": "Seguimientos de hoy y vencidos",
  "Dormant accounts": "Cuentas inactivas",
  "Estimated monthly pipeline": "Estimación mensual de oportunidades",
  "Current stage · value · average age": "Etapa actual · valor · antigüedad media",
  "Pipeline": "Oportunidades",
  "Show lost": "Mostrar perdidas",
  "New deal": "Nueva oportunidad",
  "No deals here.": "Sin oportunidades.",
  "Follow-ups": "Seguimientos",
  "Due now and over the next 7 days.": "Pendientes y próximos 7 días.",
  "Call": "Llamar",
  "Log activity": "Registrar actividad",
  "Going quiet": "Sin actividad reciente",
  "No activity logged in 3 weeks.": "Sin actividad registrada en 3 semanas.",
  "Every account has recent activity.": "Todas las cuentas tienen actividad reciente.",
  "Accounts": "Cuentas",
  "New account": "Nueva cuenta",
  "All types": "Todos los tipos",
  "Edit": "Editar",
  "Details": "Detalles",
  "Address": "Dirección",
  "Map": "Mapa",
  "Phone": "Teléfono",
  "Website": "Sitio web",
  "Orders (12 mo)": "Pedidos (12 meses)",
  "Unlink": "Desvincular",
  "Link customer": "Vincular cliente",
  "Contacts": "Contactos",
  "Add contact": "Agregar contacto",
  "Deals": "Oportunidades",
  "Add deal": "Agregar oportunidad",
  "No deals yet.": "Aún no hay oportunidades.",
  "Activity": "Actividad",
  "Open in Gmail": "Abrir en Gmail",
  "Delete": "Eliminar",
  "No activity yet. Log your first visit, call or tasting.": "Registra tu primera visita, llamada o degustación.",
  "Account": "Cuenta",
  "Type": "Tipo",
  "Direction": "Dirección",
  "We reached out": "Iniciamos el contacto",
  "They reached out": "Nos contactaron",
  "When": "Cuándo",
  "Contact": "Contacto",
  "Deal": "Oportunidad",
  "What happened": "Qué pasó",
  "Next follow-up": "Próximo seguimiento",
  "Cancel": "Cancelar",
  "Save activity": "Guardar actividad",
  "Name": "Nombre",
  "Area (canton / town)": "Zona (cantón o localidad)",
  "Notes": "Notas",
  "Delete account": "Eliminar cuenta",
  "Role": "Cargo",
  "WhatsApp (if different)": "WhatsApp (si es distinto)",
  "Main contact": "Contacto principal",
  "Save contact": "Guardar contacto",
  "Title": "Título",
  "Stage": "Etapa",
  "Est. liters per month": "Litros estimados por mes",
  "Next step": "Próximo paso",
  "Lost reason": "Motivo de pérdida",
  "Save deal": "Guardar oportunidad",
  "Link Loyverse customer": "Vincular cliente de Loyverse",
  "Search": "Buscar",
  "Search to see matches.": "Busca para ver coincidencias.",
  "Link": "Vincular",
  "Leads": "Prospectos",
  "What": "Qué",
  "Where": "Dónde",
  "Search Google Maps": "Buscar en Google Maps",
  "Load 20 more": "Cargar 20 más",
  "Open account": "Abrir cuenta",
  "Get phone": "Obtener teléfono",
  "Dismiss": "Descartar",
  "Add as account": "Agregar como cuenta",
  "Restore": "Restaurar",
  "Settings": "Configuración",
  "Sync now": "Sincronizar ahora",
  "Disconnect": "Desconectar",
  "Connect Gmail": "Conectar Gmail",
  "Google Maps lead search": "Búsqueda de prospectos en Google Maps",
  "Configured.": "Configurado.",
  "Your password": "Tu contraseña",
  "Current password": "Contraseña actual",
  "Change password": "Cambiar contraseña",
  "Password reset emails": "Correos de recuperación",
  "Users and backups": "Usuarios y copias de seguridad",
  "Loading…": "Cargando…",
  "Could not load this page": "No se pudo cargar la página",
  "Back to pipeline": "Volver a oportunidades",
  "Close": "Cerrar",
  "Copy details": "Copiar detalles",
  "Report a problem": "Informar de un problema",
  "Show": "Mostrar",
  "Hide": "Ocultar",
  "Filter pipeline": "Filtrar oportunidades",
  "Filter by account or area": "Filtrar por cuenta o zona",
  "Search accounts": "Buscar cuentas",
  "Search name, area, address": "Buscar nombre, zona o dirección",
  "Filter leads": "Filtrar prospectos",
  "Filter by name, area or type": "Filtrar por nombre, zona o tipo",
  "Prospect": "Prospecto",
  "Contacted": "Contactado",
  "Sampling": "Degustación",
  "Proposal": "Propuesta",
  "First order": "Primer pedido",
  "Recurring": "Recurrente",
  "Dormant": "Inactivo",
  "Lost": "Perdida",
  "Visit": "Visita",
  "Tasting": "Degustación",
  "Event": "Evento",
  "Order": "Pedido",
  "Other": "Otro",
  "Account created": "Cuenta creada",
  "Account deleted": "Cuenta eliminada",
  "Activity deleted": "Actividad eliminada",
  "Activity saved": "Actividad guardada",
  "Contact deleted": "Contacto eliminado",
  "Contact saved": "Contacto guardado",
  "Deal saved": "Oportunidad guardada",
  "Deal deleted": "Oportunidad eliminada",
  "Password changed": "Contraseña cambiada",
  "A letter": "Una letra",
  "A number": "Un número",
  "Doesn't contain your email name": "No contiene el nombre de tu correo",
  "No POS sales in this period.": "Sin ventas en este período.",
  "No purchases": "Sin compras",
  "Nothing due": "Nada pendiente",
  "None": "Ninguna",
  "Choose a start date on or before the end date.": "Elige una fecha inicial anterior o igual a la final.",
  "Edit account": "Editar cuenta",
  "Save changes": "Guardar cambios",
  "Create account": "Crear cuenta",
  "Account saved": "Cuenta guardada",
  "Edit deal": "Editar oportunidad",
  "Edit contact": "Editar contacto",
  "Delete this deal?": "¿Eliminar esta oportunidad?",
  "Delete this activity?": "¿Eliminar esta actividad?",
  "Delete this contact?": "¿Eliminar este contacto?",
  "Disconnect Gmail?": "¿Desconectar Gmail?",
  "Add an account first.": "Agrega una cuenta primero.",
  "Too many sign-in attempts. Wait a minute and try again.": "Demasiados intentos. Espera un minuto y vuelve a intentarlo.",
  "This reset link has expired or was already used. Request a new one.": "El enlace caducó o ya se usó. Solicita otro.",
  "Change your temporary password first.": "Primero cambia la contraseña temporal.",
  "Administrator access required.": "Se requiere acceso de administrador.",
  "Wrong email or password. The admin account from PB_ADMIN_EMAIL works here and at": "Correo o contraseña incorrectos. La cuenta de PB_ADMIN_EMAIL funciona aquí y en",
  "Password reset emails aren't set up on this BrewCRM yet. Ask your admin to set a temporary password for you in the admin dashboard. You'll choose your own when you sign in.": "El correo de recuperación no está configurado. Pide una contraseña temporal al administrador y cámbiala al iniciar sesión.",
  "Enter your email. If it belongs to a BrewCRM account, we'll send a link to choose a new password.": "Escribe tu correo. Si existe la cuenta, enviaremos un enlace para cambiar la contraseña.",
  "No accounts match. Add one, or convert a lead from the Leads page.": "No hay coincidencias. Agrega una cuenta o convierte un prospecto.",
  "Conversion": "Conversión",
  "Win rate": "Tasa de éxito",
  "Moved to": "Se movió a",
  "unknown": "sin datos",
  " days": " días",
  " · completed visits: ": " · visitas completadas: ",
  "order": "pedido",
  "orders": "pedidos",
  "Password needs: ": "La contraseña requiere: ",
  "In 2 days": "En 2 días",
  "In a week": "En una semana",
  "In 2 weeks": "En 2 semanas",
  "In a month": "En un mes",
  "Not set up.": "Sin configurar.",
  "Sign in to see build and server details.": "Inicia sesión para ver detalles de la versión y el servidor.",
  "You signed in with a temporary password from your admin. Pick your own to continue.": "Ingresaste con una contraseña temporal. Elige una nueva para continuar.",
  "Drag a card to move it, or change its stage on the card.": "Arrastra una tarjeta o cambia la etapa en la tarjeta.",
  "Follow up": "Seguimiento",
  "Next:": "Siguiente:",
  "Nothing due this week. Log an activity with a follow-up date to schedule one.": "No hay vencimientos esta semana. Registra una actividad con una fecha de seguimiento.",
  "Last activity": "Última actividad",
  "Bars, restaurants, hotels and shops you sell to or want to.": "Bares, restaurantes, hoteles y tiendas actuales y potenciales.",
  "Add a contact with an email address so Gmail threads are logged here automatically.": "Agrega un contacto con correo electrónico para registrar aquí los mensajes de Gmail.",
  "Lost:": "Motivo:",
  "Follow-up set for": "Seguimiento programado para",
  "Value per month": "Valor por mes",
  "Receipts in Loyverse with this customer attached will update order history and move the deal stage.": "Los recibos de este cliente en Loyverse actualizarán el historial de pedidos y la etapa.",
  "No matching customers. Add the customer in Loyverse Back Office → Customers first.": "No hay coincidencias. Agrega el cliente en Loyverse Back Office → Clientes.",
  "Find bars, restaurants and shops near you on Google Maps, then turn the good ones into accounts.": "Busca negocios cercanos en Google Maps y convierte los prospectos en cuentas.",
  "Signed in as": "Sesión iniciada como",
  "Last sync:": "Última sincronización:",
  "Configured. Receipts for linked accounts sync every hour.": "Configurado. Los recibos de las cuentas vinculadas se sincronizan cada hora.",
  "Searches this month:": "Búsquedas este mes:",
  "Phone lookups this month:": "Consultas telefónicas este mes:",
  "Caps stay below Google's free monthly allowance. Change them in .env.": "Los límites respetan la cuota gratuita mensual de Google. Se cambian en .env.",
  "On. \"Forgot password?\" emails a reset link from": "Activo. Los enlaces de recuperación se envían desde",
  "Or set up mail in the": "También puedes configurar el correo en el",
  "admin dashboard": "panel de administración",
  "Add sales users, export data and schedule backups in the": "Agrega vendedores, exporta datos y programa copias de seguridad en el",
  "Build details copied": "Detalles de versión copiados",
  "Couldn't copy. Select the text instead.": "No se pudo copiar. Selecciona el texto.",
  "Why was it lost? (optional)": "¿Por qué se perdió? (opcional)",
  "Loyverse customer unlinked": "Cliente de Loyverse desvinculado",
  "Loyverse customer linked. Importing receipts…": "Cliente vinculado. Importando recibos…",
  "Contact details added": "Datos de contacto agregados",
  "Google has no phone or website for this place": "Google no tiene teléfono ni sitio web para este lugar",
  "Gmail connected": "Gmail conectado",
  "No activity yet": "Aún sin actividad",
  "Due": "Pendiente",
  "Scheduled": "Programado",
  "New": "Nuevo",
  "Converted": "Convertido",
  "Dismissed": "Descartado",
  "No new leads. Search above to find places in your area.": "Sin prospectos nuevos. Busca negocios en tu zona.",
  "Nothing here yet.": "Aún no hay datos.",
  "never": "nunca",
  "Not connected. Connect to log emails with your contacts automatically (read-only access).": "Sin conexión. Conecta tu cuenta para registrar correos automáticamente con acceso de solo lectura.",
  "Connected as": "Conectado como",
  "log emails with your contacts": "registrar correos de tus contactos",
  "pull order history": "importar pedidos",
  "search Google Maps for leads": "buscar prospectos en Google Maps",
  "email password-reset links": "enviar enlaces de recuperación",
  "Invalid product": "Producto inválido",
  "Invalid price": "Precio inválido",
  "Invalid product event": "Operación de producto inválida",
  "Receipt required": "Se requiere el recibo",
  "Invalid reminder settings": "Configuración de recordatorios inválida",
  "Manager required": "Se requiere un gerente",
  "Unexpected CSV quote": "Comillas inesperadas en el CSV",
  "Map the name column": "Asigna la columna de nombre",
  "Duplicate headers": "Encabezados repetidos",
  "Conflicting external links": "Los identificadores externos no coinciden",
  "Choose two accounts": "Elige dos cuentas distintas",
  "Mapped house beer required": "Se requiere una cerveza propia vinculada",
  "Mailbox sync failed. Reconnect Gmail and retry.": "No se pudo sincronizar el buzón. Vuelve a conectar Gmail.",
  "Query too short.": "Escribe una búsqueda más larga.",
  "Invalid demand state": "Estado de demanda inválido",
  "No activity yet.": "Aún no hay actividad.",
  "Amount out of range": "Monto fuera de rango",
  "Each one is marked below.": "Se indican a continuación.",
  "Emails to and from your contacts are logged every 15 minutes.": "Los correos de tus contactos se registran cada 15 minutos.",
  "Until then, reset a password by setting a temporary one for the user in the admin dashboard.": "Mientras tanto, asigna una contraseña temporal en el panel de administración.",
  "has a BrewCRM account, a reset link is on its way. It works for 30 minutes.": "tiene una cuenta de BrewCRM, recibirá un enlace válido por 30 minutos.",
  "restaurant": "restaurante",
  "cafe": "cafetería",
  "retail": "tienda",
  "supermarket": "supermercado",
  "event": "evento",
  "distributor": "distribuidor",
  "other": "otro",
  "from them": "entrante",
  "from us": "saliente",
  "deal": "oportunidad",
  "deals": "oportunidades",
  "Linked": "Vinculado",
  "Lead status": "Estado del prospecto",
  "Met the owner, left samples of the IPA, wants a quote for 2 taps": "Conocí al dueño, dejé muestras de IPA y pidió cotización para dos grifos",
  "Owner, bar manager…": "Propietario, gerente…",
  "2 taps, seasonal rotation": "Dos grifos, rotación de temporada",
  "Search by name, email, phone or code": "Buscar por nombre, correo, teléfono o código",
  "bar": "bar",
  "hotel": "hotel",
  "draft": "barril",
  "can": "lata",
  "sixtel": "sexto de barril",
  "brewed": "elaborado",
  "resold": "reventa",
  "quote": "cotización",
  "tap_on": "conexión",
  "tap_off": "retiro",
  "potential": "potencial",
  "committed": "confirmado",
  "fulfilled": "entregado",
  "cancelled": "cancelado",
  "disabled": "desactivado",
  "unconfigured": "sin configurar",
  "unavailable": "no disponible",
  "stale": "datos vencidos",
  "stale-pos": "ventas sin actualizar",
  "rejected": "rechazado",
  "invalid": "respuesta inválida",
  "Last activity ": "Última actividad ",
  "Next: ": "Siguiente: ",
  "None recorded": "Sin registros",
  "No matching customers.": "No hay clientes coincidentes.",
  "Gmail is not connected.": "Gmail no está conectado.",
  "Could not reach Loyverse": "No se pudo contactar con Loyverse",
  "Loyverse rejected the access token (401). Check LOYVERSE_ACCESS_TOKEN.": "Loyverse rechazó el token (401). Revisa LOYVERSE_ACCESS_TOKEN.",
  "Loyverse API requires an active subscription/Integrations add-on (402).": "La API de Loyverse requiere una suscripción activa de integraciones (402).",
  "Loyverse rate limit: try again in a few minutes.": "Se alcanzó el límite de Loyverse. Vuelve a intentar en unos minutos."
};
const tr = key => spanish && Object.hasOwn(messages, key) ? messages[key] : key;
document.documentElement.lang = locale;
const navigationLabels = Array.from(document.querySelectorAll("#nav a, #quickLog, #topbar [data-about]"),item=>[item,item.textContent]);
for (const [item,label] of navigationLabels) item.textContent = tr(label);
const lang = document.getElementById("language");
lang.value = spanish ? "es" : "en";
lang.onchange = () => {
  localStorage.setItem("brewcrm.language", lang.value);
  spanish=lang.value==="es";
  document.documentElement.lang=locale=spanish?"es-CR":"en-CR";
  for (const [item,label] of navigationLabels) item.textContent=tr(label);
  translateOptions();
  render();
};

const STAGES = [
  ["prospect", "Prospect"], ["contacted", "Contacted"], ["sampling", "Sampling"], ["proposal", "Proposal"],
  ["first_order", "First order"], ["recurring", "Recurring"], ["dormant", "Dormant"], ["lost", "Lost"],
];
const DARK_STAGES = new Set(["first_order", "recurring", "proposal"]);
const STAGE_LABEL = Object.fromEntries(STAGES);
const TOUCH_TYPES = [
  ["visit", "Visit"], ["call", "Call"], ["whatsapp", "WhatsApp"], ["email", "Email"],
  ["tasting", "Tasting"], ["event", "Event"], ["order", "Order"], ["other", "Other"],
];
const TOUCH_LABEL = Object.fromEntries(TOUCH_TYPES);
const originalLabels=[...STAGES,...TOUCH_TYPES].map(row=>[row,row[1]]);
function translateOptions() {
  for (const [row,label] of originalLabels) row[1]=tr(label);
  Object.assign(STAGE_LABEL,Object.fromEntries(STAGES));
  Object.assign(TOUCH_LABEL,Object.fromEntries(TOUCH_TYPES));
}
translateOptions();
const ACCOUNT_TYPES = ["bar", "restaurant", "hotel", "cafe", "retail", "supermarket", "event", "distributor", "other"];
const LEAD_PRESETS = ["bar", "restaurante", "hotel", "licorera", "cervecería artesanal", "pub", "gastropub", "minisúper"];

let STATUS = { currency: "CRC" };
const app = document.getElementById("app");

// ---------------------------------------------------------------- utils
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const toDate = (s) => (s ? new Date(String(s).replace(" ", "T")) : null);
const fmtDate = (s) => { const d = toDate(s); return d ? d.toLocaleDateString(locale, { day: "numeric", month: "short", year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined }) : ""; };
const fmtDateTime = (s) => { const d = toDate(s); return d ? d.toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; };
const fmtMoney = (n, currency = STATUS.currency || "CRC") => {
  if (n === null || n === undefined || n === "") return "";
  try { return new Intl.NumberFormat(locale, { style: "currency", currencyDisplay: "code", currency, maximumFractionDigits: 2 }).format(n); }
  catch (_) { return String(n); }
};
const isOverdue = (s) => { const d = toDate(s); if (!d) return false; const end = new Date(); end.setHours(23, 59, 59, 999); return d <= end; };
// local datetime-input value <-> PocketBase UTC string
const toLocalInput = (s) => { const d = s ? toDate(s) : new Date(); const off = d.getTimezoneOffset() * 60000; return new Date(d - off).toISOString().slice(0, 16); };
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : "");
const stageStyle = (s) => `--stage: var(--s-${s}); --stage-ink: ${DARK_STAGES.has(s) || s === "recurring" ? "#fff" : "var(--ink)"}`;
const waLink = (n) => "https://wa.me/" + String(n).replace(/[^\d]/g, "").replace(/^(?=\d{8}$)/, "506");

function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show" + (err ? " err" : "");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = "toast"), err ? 6000 : 2600);
}

function errMsg(e) {
  const d = e?.response?.data;
  if (d && typeof d === "object" && Object.keys(d).length) {
    return Object.entries(d).map(([k, v]) => `${k}: ${v.message || v}`).join("; ");
  }
  return tr(e?.response?.message || e?.message || String(e));
}

async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { toast(errMsg(e), true); throw e; } finally { if (btn) btn.disabled = false; }
}

const api = (path, opts = {}) => pb.send("/api/crm" + path, opts);

function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === "checkbox") o[el.name] = el.checked;
    else if (el.type === "datetime-local") o[el.name] = fromLocalInput(el.value);
    else if (el.type === "number") o[el.name] = el.value === "" ? null : Number(el.value);
    else o[el.name] = el.value.trim();
  }
  return o;
}

const options = (pairs, sel) => pairs.map(([v, l]) => `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(l)}</option>`).join("");

// Missing .env setting: same red callout everywhere
function envWarning(vars, purpose) {
  const names = vars.map((v) => `<code>${esc(v)}</code>`).join(vars.length === 2 ? (spanish ? " y " : " and ") : ", ");
  return `<div class="env-warn" role="alert"><strong>${tr("Not set up.")}</strong> ${spanish ? "Agrega" : "Add"} ${names} ${spanish ? "a" : "to"} <code>.env</code> ${spanish ? "y reinicia el contenedor para" : "and restart the container to"} ${esc(purpose)}.</div>`;
}

// ---------------------------------------------------------------- dialog
function openDialog(html, onSubmit) {
  const dlg = $("#dlg");
  dlg.innerHTML = html;
  const form = $("form", dlg);
  $$("[data-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
  if (form && onSubmit) {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const btn = $("button[type=submit]", form);
      try { await busy(btn, () => onSubmit(formData(form), form)); dlg.close(); } catch (_) {}
    });
  }
  const heading = $("h1,h2,h3",dlg);
  if (heading) {
    heading.id ||= "dialog-title";
    dlg.setAttribute("aria-labelledby",heading.id);
  } else dlg.removeAttribute("aria-labelledby");
  dlg.showModal();
  const first = $("input:not([type=hidden]):enabled, select:enabled, textarea:enabled", dlg);
  if (first) first.focus();
  return dlg;
}

// ---------------------------------------------------------------- routing
const routes = {};
function route(name, fn) { routes[name] = fn; }

async function render() {
  const [path, query] = (location.hash.replace(/^#\/?/, "") || "pipeline").split("?");
  const [name, id] = path.split("/");
  // Pages that work without signing in
  if (name === "forgot") { $("#topbar").hidden = true; return renderForgot(); }
  if (name === "reset") { $("#topbar").hidden = true; return renderReset(id); }
  if (!pb.authStore.isValid) { $("#topbar").hidden = true; return renderLogin(); }
  // A temporary password (set by the admin) must be replaced before anything else
  if (pb.authStore.record?.must_change_password) { $("#topbar").hidden = true; return renderForcedChange(); }
  $("#topbar").hidden = false;
  $$("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === name));
  const fn = routes[name] || routes.pipeline;
  app.innerHTML = `<p class="muted">${tr("Loading…")}</p>`;
  try { await fn(id, new URLSearchParams(query || "")); }
  catch (e) {
    if (e?.status === 401) { pb.authStore.clear(); return render(); }
    app.innerHTML = `<div class="panel"><h2>${tr("Could not load this page")}</h2><p>${esc(errMsg(e))}</p><a class="btn" href="#/pipeline">${tr("Back to pipeline")}</a></div>`;
  }
}
window.addEventListener("hashchange", render);

// ---------------------------------------------------------------- login
// ---------------------------------------------------------------- build version
const REPO_URL = "https://github.com/dwightmulcahy/brewcrm";
let BUILD = null;
const buildLabel = (b) => (b.version === "dev" ? "dev" : "v" + b.version) + (b.commit && b.version === "dev" ? " " + b.commit : "");
function showBuildVersion() {
  if (!BUILD) return;
  for (const el of $$("[data-build-version]")) {
    el.textContent = buildLabel(BUILD);
    el.hidden = false;
    el.title = "What's new";
    el.setAttribute("aria-label", `Version ${buildLabel(BUILD)}: what's new`);
  }
  for (const el of $$("[data-about]")) el.hidden = false;
}
// the version label opens "What's new" (whats-new.js); build details live behind "About"
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-about]")) openAbout(); });

// About dialog: public version/commit for everyone; build + server details once signed in
async function openAbout() {
  const signedIn = pb.authStore.isValid;
  let info = { ...BUILD };
  if (signedIn) { try { info = { ...info, ...(await api("/build")) }; } catch (_) { /* show what we have */ } }
  const rows = [
    ["Version", info.version === "dev" ? "dev (local build)" : "v" + info.version],
    ["Commit", info.commit],
    ["Edition", { web: "Web (Docker / server)", offline: "Offline (single computer)" }[info.edition] || info.edition],
    ["PocketBase", info.pocketbase && "v" + info.pocketbase],
    ["Built", info.built_at && fmtDateTime(info.built_at)],
    ["Server up since", info.started_at && fmtDateTime(info.started_at)],
    ["Signed in as", pb.authStore.record?.email],
  ].filter(([, v]) => v);
  const text = ["BrewCRM", ...rows.map(([k, v]) => `${k}: ${v}`), `Browser: ${navigator.userAgent}`].join("\n");
  const notes = info.version === "dev" ? `${REPO_URL}/commits/main` : `${REPO_URL}/releases/tag/v${encodeURIComponent(info.version)}`;
  const dlg = openDialog(`
    <div class="about">
      <h2><img src="logo-mark.svg" alt="" width="28" height="35"> BrewCRM</h2>
      <dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${k === "Commit" ? `<a href="${REPO_URL}/commit/${esc(v)}" target="_blank" rel="noopener"><code>${esc(v)}</code></a>` : esc(v)}</dd>`).join("")}</dl>
      ${signedIn ? "" : `<p class="muted small">${tr("Sign in to see build and server details.")}</p>`}
      <p class="about-links"><a href="${notes}" target="_blank" rel="noopener">${info.version === "dev" ? "Recent changes" : "Release notes"}</a> · <a href="${REPO_URL}/issues/new" target="_blank" rel="noopener">${tr("Report a problem")}</a></p>
      <div class="dlg-actions">
        <button type="button" class="btn" data-copy>${tr("Copy details")}</button>
        <button type="button" class="btn btn-primary" data-close>${tr("Close")}</button>
      </div>
    </div>`);
  $("[data-copy]", dlg).addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); toast(tr("Build details copied")); } catch (_) { toast(tr("Couldn't copy. Select the text instead."), true); }
  });
}
fetch("version.json", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((b) => { if (b && typeof b.version === "string") { BUILD = b; showBuildVersion(); } })
  .catch(() => {});

function renderLogin() {
  app.innerHTML = `
    <form class="login form" id="loginForm">
      <h1>BrewCRM <button type="button" class="build-version" data-build-version data-whats-new hidden></button> <button type="button" class="whats-new-link" data-about hidden>${tr("About")}</button></h1>
      <p class="muted">${tr("Sign in with the account your admin created.")}</p>
      <label>${tr("Email")}<input name="email" type="email" autocomplete="username" required></label>
      <label>${tr("Password")}<input name="password" type="password" autocomplete="current-password" required></label>
      <p id="loginErr" class="due small" hidden style="margin:0">${tr("Wrong email or password. The admin account from PB_ADMIN_EMAIL works here and at")} <a href="/_/">/_/</a>.</p>
      <button class="btn btn-primary" type="submit">${tr("Sign in")}</button>
      <a class="small" href="#/forgot">${tr("Forgot password?")}</a>
    </form>`;
  showBuildVersion();
  $("#loginForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = formData(ev.target);
    try {
      await busy($("button", ev.target), () => pb.collection("users").authWithPassword(f.email.toLowerCase(), f.password));
    } catch (e) {
      const err = $("#loginErr");
      if (e?.status === 429) err.textContent = tr("Too many sign-in attempts. Wait a minute and try again.");
      err.hidden = false;
      return;
    }
    await loadStatus();
    render();
  });
}

// ---------------------------------------------------------------- passwords
// Same rules as pb_hooks/lib/crm.js passwordProblems (the server enforces them).
let PUBLIC = { password_reset: false, password_min: 12, password_long: 16 };
const publicConfig = fetch("/api/crm/public-config", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null)).then((c) => { if (c) PUBLIC = c; }).catch(() => {});

function passwordChecks(pw, email) {
  const n = Array.from(pw).length;
  const local = String(email || "").toLowerCase().split("@")[0];
  return [
    [spanish ? `Al menos ${PUBLIC.password_min} caracteres` : `At least ${PUBLIC.password_min} characters`, n >= PUBLIC.password_min],
    [tr("A letter"), /[A-Za-z\u00C0-\u024F]/.test(pw)],
    [tr("A number"), /[0-9]/.test(pw)],
    [spanish ? `Un símbolo o ${PUBLIC.password_long} caracteres o más` : `A symbol, or ${PUBLIC.password_long}+ characters`, n >= PUBLIC.password_long || /[^A-Za-z0-9\u00C0-\u024F\s]/.test(pw)],
    [tr("Doesn't contain your email name"), !(local.length >= 4 && pw.toLowerCase().includes(local))],
  ];
}

// New + confirm inputs with a live checklist; returns a validator for submit
function newPasswordFields(form, email) {
  const html = `
    <label>${tr("New password")}<input name="password" type="password" autocomplete="new-password" required data-pw-new></label>
    <ul class="pw-rules" data-pw-rules aria-live="polite"></ul>
    <label>${tr("Confirm new password")}<input name="passwordConfirm" type="password" autocomplete="new-password" required data-pw-confirm></label>
    <p class="due small" data-pw-mismatch hidden style="margin:0">${tr("The passwords don't match.")}</p>`;
  const wire = () => {
    const pw = $("[data-pw-new]", form), confirm = $("[data-pw-confirm]", form), list = $("[data-pw-rules]", form), mismatch = $("[data-pw-mismatch]", form);
    const draw = () => {
      list.innerHTML = passwordChecks(pw.value, email).map(([label, ok]) => `<li class="${ok ? "ok" : ""}">${ok ? "✓" : "•"} ${esc(label)}</li>`).join("");
      mismatch.hidden = !confirm.value || confirm.value === pw.value;
    };
    pw.addEventListener("input", draw); confirm.addEventListener("input", draw); draw();
    return () => {
      const failed = passwordChecks(pw.value, email).filter(([, ok]) => !ok);
      if (failed.length) { toast(tr("Password needs: ") + failed.map(([l]) => l.toLowerCase()).join(", "), true); pw.focus(); return false; }
      if (pw.value !== confirm.value) { mismatch.hidden = false; confirm.focus(); return false; }
      return true;
    };
  };
  return { html, wire };
}

// Change own password, then sign in again (PocketBase invalidates old sessions on change)
async function changeOwnPassword(oldPassword, password) {
  const me = pb.authStore.record;
  await pb.collection("users").update(me.id, { oldPassword, password, passwordConfirm: password });
  // PocketBase invalidates the previous token after a password update. Do not send
  // that invalid token in the subsequent authentication request (v0.43+ rejects it).
  pb.authStore.clear();
  await pb.collection("users").authWithPassword(me.email, password);
}

function renderForcedChange() {
  const email = pb.authStore.record?.email || "";
  const fields = newPasswordFields(null, email);
  app.innerHTML = `
    <form class="login form" id="forceForm">
      <h1>${tr("Choose your password")}</h1>
      <p class="muted">${tr("You signed in with a temporary password from your admin. Pick your own to continue.")}</p>
      <label>${tr("Temporary password")}<input name="oldPassword" type="password" autocomplete="current-password" required></label>
      ${fields.html}
      <button class="btn btn-primary" type="submit">${tr("Save password")}</button>
      <button class="btn" type="button" id="forceOut">${tr("Sign out")}</button>
    </form>`;
  const form = $("#forceForm");
  const valid = newPasswordFields(form, email).wire();
  $("#forceOut").addEventListener("click", () => { pb.authStore.clear(); location.hash = ""; render(); });
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!valid()) return;
    const f = formData(form);
    try { await busy($("button[type=submit]", form), () => changeOwnPassword(f.oldPassword, f.password)); } catch (_) { return; }
    toast(tr("Password saved"));
    await loadStatus();
    location.hash = "#/pipeline";
    render();
  });
}

async function renderForgot() {
  await publicConfig;
  if (!PUBLIC.password_reset) {
    app.innerHTML = `
      <div class="login form">
        <h1>${tr("Forgot password")}</h1>
        <p>${tr("Password reset emails aren't set up on this BrewCRM yet. Ask your admin to set a temporary password for you in the admin dashboard. You'll choose your own when you sign in.")}</p>
        <a class="btn" href="#/">${tr("Back to sign in")}</a>
      </div>`;
    return;
  }
  app.innerHTML = `
    <form class="login form" id="forgotForm">
      <h1>${tr("Forgot password")}</h1>
      <p class="muted">${tr("Enter your email. If it belongs to a BrewCRM account, we'll send a link to choose a new password.")}</p>
      <label>${tr("Email")}<input name="email" type="email" autocomplete="username" required></label>
      <button class="btn btn-primary" type="submit">${tr("Email me a reset link")}</button>
      <a class="small" href="#/">${tr("Back to sign in")}</a>
    </form>`;
  $("#forgotForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = formData(ev.target);
    try {
      await busy($("button", ev.target), () => pb.collection("users").requestPasswordReset(f.email.toLowerCase()));
    } catch (e) { if (e?.status !== 429) return; }
    app.innerHTML = `
      <div class="login form">
        <h1>${tr("Check your email")}</h1>
        <p>${spanish ? "Si" : "If"} <strong>${esc(f.email)}</strong> ${tr("has a BrewCRM account, a reset link is on its way. It works for 30 minutes.")}</p>
        <a class="btn" href="#/">${tr("Back to sign in")}</a>
      </div>`;
  });
}

function renderReset(token) {
  if (!token) { location.hash = "#/forgot"; return; }
  let email = "";
  try { email = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""; } catch (_) {}
  const fields = newPasswordFields(null, email);
  app.innerHTML = `
    <form class="login form" id="resetForm">
      <h1>${tr("Choose a new password")}</h1>
      ${email ? `<p class="muted">For ${esc(email)}</p>` : ""}
      ${fields.html}
      <button class="btn btn-primary" type="submit">${tr("Save new password")}</button>
    </form>`;
  const form = $("#resetForm");
  const valid = newPasswordFields(form, email).wire();
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!valid()) return;
    const f = formData(form);
    try {
      await busy($("button", form), () => pb.collection("users").confirmPasswordReset(token, f.password, f.passwordConfirm));
    } catch (e) {
      if (/token/i.test(errMsg(e))) toast(tr("This reset link has expired or was already used. Request a new one."), true);
      return;
    }
    pb.authStore.clear();
    app.innerHTML = `
      <div class="login form">
        <h1>${tr("Password saved")}</h1>
        <p>${tr("Sign in with your new password.")}</p>
        <a class="btn btn-primary" href="#/">${tr("Sign in")}</a>
      </div>`;
  });
}

async function loadStatus() {
  try { STATUS = await api("/status"); } catch (_) {}
}

// ---------------------------------------------------------------- pipeline
function estimates(deals) {
  const totals = new Map();
  for (const d of deals) {
    const code = d.currency || STATUS.currency || "CRC";
    totals.set(code, (totals.get(code) || 0) + Math.round(d.value * 100));
  }
  return [...totals].map(([code, cents]) => code+" "+(cents/100).toFixed(2)).join(" · ");
}

function downloadCsv(filename,csv) {
    const link = document.createElement("a");
    link.download = filename;
    link.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

async function salesSnapshot() {
  try {
    const {pos} = await api("/status",{requestKey:null});
    if (pos.pendingGlobal || !pos.last_sync || (pos.job && pos.job.state!=="complete")) return null;
    return JSON.stringify([pos.last_sync,pos.job?.id]);
  } catch (_) { return null; }
}

// One possible next purchase per account. Never add these estimates to commitments.
function expectedOrder(receipts,cadence,mappings,windowDays) {
  const days=new Map();
  const latest=new Set([...new Set(receipts.filter(r=>r.amount>0).map(r=>purchaseDay(r.occurred_at)))].sort().slice(-6));
  for (const r of receipts) {
    if (!(r.amount>0)) continue;
    const day=purchaseDay(r.occurred_at);
    if (!latest.has(day)) {days.set(day,null);continue;}
    const order=days.get(day)||{cents:0,liters:0,partial:false};
    order.cents+=Math.round(100*r.amount);
    let lines;
    try {lines=JSON.parse(r.pos_lines);} catch (_) {lines=null;}
    if (!Array.isArray(lines)||!lines.length) order.partial=true;
    for (const line of Array.isArray(lines)?lines:[]) {
      const mapped=mappings.find(line?.variant,day);
      if (!mapped || !Number.isFinite(line.quantity)) order.partial=true;
      else order.liters+=mapped.milliliters*line.quantity/1000;
    }
    days.set(day,order);
  }
  const dates=[...days.keys()].sort();
  const recent=dates.slice(-6).map(key=>days.get(key));
  const median=values=>{
    const sorted=values.sort((a,b)=>a-b);
    return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
  };
  const intervals=dates.slice(1).map((key,i)=>(Date.parse(key)-Date.parse(dates[i]))/86400000);
  const remaining=intervals.filter(n=>n>=cadence.elapsed);
  return {cents:Math.round(median(recent.map(d=>d.cents))),
    liters:recent.some(d=>d.partial)?null:median(recent.map(d=>d.liters)),
    examples:remaining.length,within:remaining.filter(n=>n<=cadence.elapsed+windowDays).length};
}

function reorderEvidence(receipts,cadence,mappings,horizon) {
  const rows=receipts.filter(r=>r.amount>0 && Date.parse(r.occurred_at)<=Date.now());
  const order=expectedOrder(rows,cadence,mappings,horizon);
  const days=[...new Set(rows.map(r=>purchaseDay(r.occurred_at)))].sort().slice(-6);
  const products=new Map();
  for (const r of rows) {
    const day=purchaseDay(r.occurred_at);
    if (!days.includes(day)) continue;
    let lines;
    try {lines=JSON.parse(r.pos_lines);} catch (_) {continue;}
    for (const line of Array.isArray(lines)?lines:[]) {
      const m=mappings.find(line?.variant,day);
      if (!m?.milliliters || !Number.isFinite(line.quantity) || line.quantity<=0) continue;
      const key=JSON.stringify([m.product,m.pack,m.milliliters]);
      const item=products.get(key)||{mapping:m,counts:new Map()};
      item.counts.set(day,(item.counts.get(day)||0)+line.quantity);
      products.set(key,item);
    }
  }
  const likely=[...products.values()].filter(p=>p.counts.size>days.length/2).map(p=>{
    const counts=[...p.counts.values()].sort((a,b)=>a-b);
    return {mapping:p.mapping,quantity:counts[Math.floor((counts.length-1)/2)],frequency:counts.length,days:days.length};
  });
  return {order,likely};
}

function salesOverview(rows,contacts,id,format,consistent) {
  const current=purchaseDay(new Date().toISOString()).slice(0,7);
  const d=new Date(current+"-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth()-1);
  const prior=d.toISOString().slice(0,7);
  const included=rows.filter(r=>!id||r.account===id);
  const net=key=>included.reduce((sum,r)=>sum+(r.months.get(key)?.net||0),0);
  const buyers=included.filter(r=>r.months.get(current)?.orders);
  const liters=included.reduce((sum,r)=>sum+(r.months.get(current)?.liters||0),0);
  const partial=included.some(r=>r.months.get(current)?.unknown);
  const open=contacts.filter(c=>!id||c.a.id===id);
  const windows=[7,14,30].map(n=>{
    const due=open.filter(c=>!c.p.seasonal && c.p.typical-c.p.elapsed<=n && c.p.elapsed<=2*c.p.typical);
    const volume=due.reduce((sum,c)=>sum+(c.order.liters||0),0);
    return `<p>${n} days · ${due.length} accounts · ${volume.toFixed(1)} L${due.some(c=>c.order.liters===null)?" (partial)":""} · ${format(due.reduce((sum,c)=>sum+c.order.cents,0))}</p>`;
  });
  return `<section class="panel" id="salesOverview"><h2>Month to date</h2>
    <p>${current} · ${format(net(current))} net · ${liters.toFixed(1)} L${partial?" (partial)":""} · ${buyers.length} active customers</p>
    <p>Previous month · ${prior} · ${format(net(prior))} net</p>
    ${consistent?`<details><summary>Potential reorders · next 7, 14 and 30 days</summary>
      <p>One next order per eligible account, based on recent purchase days. Windows overlap. Excludes pending deliveries and accounts inactive beyond twice their typical interval.</p>
      ${windows.join("")}
      ${pb.authStore.record.role==="administrator"?'<button class="btn" data-reorder-stock>Compare recurring products with stock</button><div role="status"></div>':""}</details>`:""}</section>`;
}

function paceRows(accounts,deals,overview,day,currency) {
  const month=day.slice(0,7),groups=new Map();
  const actual=new Map(overview.map(row=>[row.account,row.months.get(month)]));
  for (const d of deals) {
    if (!groups.has(d.account)) groups.set(d.account,[]);
    groups.get(d.account).push(d);
  }
  function values(metric,scale) {
    if (!metric) return ["","","","","","unavailable"];
    const ratio=metric.value/metric.expected;
    const status=Number(day.slice(-2))<8?"early":ratio<0.7?"below":ratio>1.3?"above":"on-pace";
    return [metric.goal,metric.value,metric.expected,metric.remaining].map(n=>(n/scale).toFixed(2)).concat(metric.achieved.toFixed(1),status);
  }
  const rows=[];
  for (const a of accounts) {
    const p=monthPace(groups.get(a.id)||[],actual.get(a.id),currency,day);
    if (!p.active.length) continue;
    rows.push([day,a.id,a.owner,/^[A-Z]{3}$/.test(currency)?currency:"",...values(p.volume,1),...values(p.revenue,100)]);
  }
  return rows;
}

function backtestRows(orders,accounts,from,through,now=Date.now()) {
  const days=new Map(),out=[];
  for (const r of orders) {
    if (r.amount<=0 || Date.parse(r.occurred_at)>now || !r.external_id.startsWith("loyverse:")) continue;
    if (!days.has(r.account)) days.set(r.account,new Set());
    days.get(r.account).add(purchaseDay(r.occurred_at));
  }
  for (const a of accounts) {
    const dates=[...(days.get(a.id)||[])].sort();
    const gaps=[],errors=[0,0,0];
    let count=0,sum=0,previous=0;
    for(let i=1;i<dates.length;i++) {
      const gap=(Date.parse(dates[i])-Date.parse(dates[i-1]))/86400000;
      if (gaps.length>=3 && (!from || dates[i]>=from) && (!through || dates[i]<=through)) {
        const center=(gaps[Math.floor((gaps.length-1)/2)]+gaps[Math.floor(gaps.length/2)])/2;
        [center,previous,sum/gaps.length].forEach((value,j)=>errors[j]+=Math.abs(Math.round(value)-gap));
        count++;
      }
      previous=gap;
      sum+=gap;
      let lo=0,hi=gaps.length;
      while (lo<hi) {
        const mid=(lo+hi)>>1;
        if (gaps[mid]<gap) lo=mid+1;
        else hi=mid;
      }
      gaps.splice(lo,0,gap);
    }
    if (count) out.push([a.id,a.owner,count,...errors.map(n=>(n/count).toFixed(2))]);
  }
  return out;
}

function accountSignals(receipts,mappings,deals,cadence,currency,now=Date.now()) {
  const day=purchaseDay(new Date(now).toISOString());
  const current=[],previous=[];
  for (const r of receipts) {
    const age=(Date.parse(day)-Date.parse(purchaseDay(r.occurred_at)))/86400000;
    if (age>=0 && age<180 && Date.parse(r.occurred_at)<=now) (age<90?current:previous).push(r);
  }
  const recent=observedPurchases(current,mappings,now),past=observedPurchases(previous,mappings,now);
  const a=recent.windows.at(-1),b=past.windows.at(-1);
  const reasons=[];
  if (cadence.seasonal) reasons.push("Possible seasonal closure. Verify opening dates before proposing an order.");
  if (cadence.drift) reasons.push("Typical interval changed by at least 50% across the last two groups of three gaps. Confirm the ordering schedule.");
  if (cadence.elapsed>=90 && cadence.elapsed>=3*cadence.typical)
    reasons.push("Reactivation · confirm the business is open before proposing a restock.");
  if (b.orders>=3 && a.orders<=0.7*b.orders)
    reasons.push("Frequency fell from "+b.orders+" to "+a.orders+" orders over consecutive 90-day periods. Ask about ordering frequency.");
  if (b.liters>0 && !b.unknown && !a.unknown && a.liters<=0.7*b.liters)
    reasons.push("Mapped volume fell from "+b.liters.toFixed(1)+" to "+a.liters.toFixed(1)+" L over consecutive 90-day periods. Review package size.");
  const targets=monthPace(deals,recent.months.get(day.slice(0,7)),currency,day);
  if (Number(day.slice(-2))>=8 && targets.volume && targets.volume.value<targets.volume.expected*0.7)
    reasons.push("Below monthly pace · "+targets.volume.value.toFixed(1)+" L versus "+targets.volume.expected.toFixed(1)+" L expected. Review the estimate.");
  if (a.orders && !a.unknown && !b.unknown) {
    const dropped=past.preferences.find(p=>p.receipts.size>=2 && !recent.preferences.some(r=>r.product===p.product && r.receipts.size));
    if (dropped) reasons.push("No "+dropped.name+" in the last 90 days after "+dropped.receipts.size+" receipts. Ask about substitutions.");
  }
  return reasons;
}

function reorderContacts(accounts,orders,events,deals,mappings) {
  const user=pb.authStore.record;
  const manager=["administrator","manager"].includes(user.role);
  const byAccount=new Map(),latest=new Map(),terms=new Map();
  for(const d of deals){
    if (!terms.has(d.account)) terms.set(d.account,[]);
    terms.get(d.account).push(d);
  }
  for (const r of orders) {
    if (!r.external_id.startsWith("loyverse:") || Date.parse(r.occurred_at)>Date.now()) continue;
    if (!byAccount.has(r.account)) byAccount.set(r.account,[]);
    byAccount.get(r.account).push(r);
  }
  for (const event of events) {
    const key=event.account+":"+event.cycle;
    if (!latest.has(key)) latest.set(key,event);
  }
  const inactive=new Set(deals.filter(d=>["lost","dormant"].includes(d.stage)).map(d=>d.account));
  for (const d of deals) if (!["lost","dormant"].includes(d.stage)) inactive.delete(d.account);
  const contacts=[];
  for (const a of accounts) {
    if ((!manager && a.owner!==user.id) || inactive.has(a.id)) continue;
    const all=byAccount.get(a.id)||[],receipts=all.filter(r=>r.amount>0),p=purchaseCadence(receipts);
    if (!p || p.typical-p.elapsed>30) continue;
    const cycle="reorder:"+receipts.map(r=>purchaseDay(r.occurred_at)).sort().at(-1);
    const last=latest.get(a.id+":"+cycle);
    if (last && (["resolve","dismiss","stock-lost"].includes(last.action) || last.until>Date.now())) continue;
    const reasons=accountSignals(all,mappings,terms.get(a.id)||[],p,STATUS.currency);
    const health=customerHealth(all,p,STATUS.health_weights,Date.now(),{mappings,deals:terms.get(a.id)||[]});
    contacts.push({a,p,cycle,last,reasons,health,order:expectedOrder(receipts,p,mappings,7)});
  }
  const ranked=contacts.map(c=>c.order.cents).sort((a,b)=>a-b);
  for (const c of contacts) {
    if (ranked.length>=5 && c.p.overdue && c.order.cents>ranked[Math.floor(ranked.length/2)] && c.order.cents>=ranked[Math.floor(ranked.length*.8)])
      c.reasons.push("High-value reorder · typical sale in the top fifth of eligible accounts. Confirm the next delivery.");
  }
  return contacts.sort((x,y)=>Number(!!y.p.overdue)-Number(!!x.p.overdue) ||
    Number(y.health?.label==="At risk")-Number(x.health?.label==="At risk") ||
    y.p.overdue-x.p.overdue || y.order.cents-x.order.cents || x.p.expected.localeCompare(y.p.expected));
}

function recommended(c) {
  return c.reasons.length || c.p.typical-c.p.elapsed<=7 || ["At risk","Needs attention"].includes(c.health?.label);
}

function dailySummary(customers,due,contacts,commitments,consistent,link,money) {
  const ids=new Set(customers.map(a=>a.id));
  const open=contacts.filter(c=>ids.has(c.a.id) && recommended(c));
  const balances=commitments.filter(c=>ids.has(c.account));
  const attention=new Set([...due.map(a=>a.id),...open.map(c=>c.a.id),...balances.map(c=>c.account)]);
  const risk=open.filter(c=>["At risk","Needs attention","Dormant"].includes(c.health?.label));
  const active=open.filter(c=>!c.p.seasonal && c.p.elapsed<=2*c.p.typical);
  return `<section class="panel" id="todaySummary"><h2>Today · ${attention.size} ${attention.size===1?"account":"accounts"} to review</h2>
    ${consistent?`<p>${open.length} reorder opportunities · ${open.filter(c=>c.p.overdue).length} overdue · ${money(active.reduce((n,c)=>n+c.order.cents,0))} potential from active cycles</p>`:""}
    ${risk.length?`<p>Health alerts · ${risk.map(c=>link(c.a)+" ("+esc(c.health.label)+")").join(" · ")}</p>`:""}
    ${due.length?`<p>Follow up today or overdue · ${due.map(link).join(" · ")}</p>`:""}
    </section>`;
}

function contactPanel(contacts,events,account) {
  const items=contacts.filter(c=>(!account || c.a.id===account) && recommended(c));
  const history=events.filter(e=>!account || e.account===account);
  if (!items.length && !history.length) return "";
  return `<section class="panel" id="dailyContacts"><h2>Reorder follow-ups</h2>
    <p class="small">Current recommendations use all imported sales. Check supply and open orders before contacting.</p>
    ${items.map(({a,p,cycle,last,order,reasons,health})=>`<article class="item"><div><a href="#/account/${a.id}">${esc(a.name)}</a>
      <p>${p.overdue?"High priority · "+p.overdue+" days overdue":"Upcoming · "+p.expected} · ${p.confidence} confidence</p>
      <p>Last purchase ${p.elapsed} days ago · typical interval ${p.typical} days. Confirm the next order.</p>
      <p>Follow up ${p.overdue||reasons.length?"today":p.expected} · ${a.owner===pb.authStore.record.id?"Assigned to you":esc(a.owner||"Unassigned")} · ${esc(health?.label||"Insufficient data")}</p>
      ${reasons.map(reason=>`<p>${esc(reason)}</p>`).join("")}
      <p>Typical purchase · ${esc(fmtMoney(order.cents/100))}${order.liters===null?"":" · "+order.liters.toFixed(1)+" L"}
      ${order.examples>=5?" · "+order.within+" of "+order.examples+" comparable intervals ended within the next week":""}</p>
      <div class="toolbar">${[["accept","Accept"],["snooze","Snooze 7 days"],["dismiss","Dismiss"],["resolve","Resolve"],["stock-delay","Stock delay · 7 days"],["stock-lost","Lost to shortage"]].map(([action,label])=>
        `<button data-follow="${action}" data-account="${a.id}" data-cycle="${cycle}" data-sequence="${last?.sequence||0}" ${action==="accept" && last?.action==="accept"?"disabled":""}>${label}</button>`).join("")}</div></div></article>`).join("")}
    ${history.length?`<details><summary>Decision history</summary>${history.sort((a,b)=>b.at.localeCompare(a.at)).map(e=>`<p>${esc(e.at)} · <a href="#/account/${esc(e.account)}">${esc(e.account)}</a> · ${esc(e.action)} · ${esc(e.actor)}</p>`).join("")}</details>`:""}</section>`;
}

async function reorderSupply(button,contacts,orders,mappings,account) {
  const output=button.nextElementSibling;
  output.textContent="Checking supply…";
  const today=purchaseDay(new Date().toISOString()),ideas=[],ids=[];
  const grouped=new Map();
  for (const r of orders) {
    if (!grouped.has(r.account)) grouped.set(r.account,[]);
    grouped.get(r.account).push(r);
  }
  for (const c of contacts) {
    if ((account && c.a.id!==account) || c.p.seasonal || c.p.elapsed>c.p.typical*2) continue;
    for (const item of reorderEvidence(grouped.get(c.a.id),c.p,mappings,30).likely) {
      const m=item.mapping;
      if (m.origin_kind!=="brewed" || !["draft","sixtel","can12","can16"].includes(m.pack) || mappings.find(m.variant,today)?.id!==m.id) continue;
      if (!ids.includes(m.id)) ids.push(m.id);
      ideas.push({customer:c.a,index:ids.indexOf(m.id),ml:Math.round(item.quantity*m.milliliters)});
    }
  }
  if (!ideas.length || ids.length>100) {
    output.textContent="Choose an account with a recurring, currently mapped house beer.";return;
  }
  const response=await api("/v1/wholesale",{method:"POST",body:{probes:ids}}).catch(()=>null);
  const data=response?.data;
  if (response?.status!=="ok" || !data?.allocation) {
    output.textContent="Supply unverified. Check stock before contacting customers.";return;
  }
  const byPool=new Map();
  for (const idea of ideas) {
    const d=data.demand.find(r=>r.event_id==="sample-"+idea.index && r.state==="potential" && r.committed_ml===0);
    const pools=data.allocation.filter(p=>p.beer_id===d?.beer_id);
    const pool=(d?.package==="can" && pools.find(p=>p.stock_type==="can"))||pools.find(p=>p.stock_type==="draft");
    if (!pool || pool.available_ml===null) {output.textContent="Stock counts incomplete. Verify manually.";return;}
    const group=byPool.get(pool)||{ml:0,customers:new Map()};
    group.ml+=idea.ml;
    group.customers.set(idea.customer.id,idea.customer.name);
    byPool.set(pool,group);
  }
  output.innerHTML="<p>Next 30 days · recurring formats only. These estimates reserve no stock. Checked "+esc(data.generated_at)+"</p>"+
    [...byPool].map(([pool,group])=>{
      const gap=group.ml-pool.available_ml;
      const alternative=data.allocation.find(p=>p.beer_id!==pool.beer_id && p.stock_type===pool.stock_type && p.available_ml>=group.ml && !byPool.has(p));
      const next=data.schedule.find(b=>b.beer_id===pool.beer_id && b.ready_date>=today && b[pool.stock_type+"_ml"]>0);
      const advice=gap>0?"Projected shortage "+gap+" ml. Check the production plan.":"Confirm preferences before quoting.";
      return `<p>${esc(pool.name)} · ${esc(pool.stock_type)} · estimated ${group.ml} ml · available ${pool.available_ml} ml · ${advice}
        ${gap<=0 && pool.restored_at?"Available again · confirm interest with the accounts below.":""}
        ${gap>0 && next?"Planned "+esc(next.ready_date)+" · "+esc(next.status||"unconfirmed")+". Recheck before booking.":""}
        ${alternative?"Discuss "+esc(alternative.name)+" if packaging and preferences fit.":""}
        ${[...group.customers].map(([id,name])=>`<a href="#/account/${esc(id)}">${esc(name)}</a>`).join(", ")}</p>`;
    }).join("");
}

async function checkSupply(button,commitments) {
  const output=button.nextElementSibling;
  output.textContent="Checking BrewForecast…";
  const result=await api("/v1/wholesale",{method:"POST",body:{}}).catch(()=>null);
  const data=result?.data;
  if (result?.status!=="ok" || !data?.allocation) {
    output.textContent="Supply unverified. Confirm stock and receipt freshness before promising delivery.";
    return;
  }
  const pools=data.allocation;
  const lines=[];
  for (const row of commitments) {
    const demand=data.demand.find(d=>d.event_id===row.quote && d.committed_ml>0);
    const kind=demand?.package==="can" && pools.some(p=>p.beer_id===demand.beer_id && p.stock_type==="can")?"can":"draft";
    const pool=pools.find(p=>p.beer_id===demand?.beer_id && p.stock_type===kind);
    let advice="Stock unverified";
    if (pool && pool.available_ml!==null) {
      advice="Physical "+pool.volume_ml+" ml · reserved "+pool.reserved_ml+" ml · available "+pool.available_ml+" ml";
      if (pool.shortfall_ml>0) {
        advice+=" · Shared pool short by "+pool.shortfall_ml+" ml. Confirm timing";
        const next=data.schedule.find(b=>b.beer_id===pool.beer_id && b.ready_date>=purchaseDay(new Date().toISOString()) && b[kind+"_ml"]>0);
        if (next) advice+=" · planned "+next.ready_date+" (unconfirmed)";
        const alt=pools.find(p=>p.beer_id!==pool.beer_id && p.stock_type===kind && p.available_ml>=demand.committed_ml);
        if (alt && demand.package!=="can") advice+=" · ask about substituting "+alt.name+" after checking packaging";
      }
    }
    lines.push(`<p><a href="#/orders/${esc(row.account)}">${esc(row.product)}</a> · ${esc(advice)}</p>`);
  }
  output.innerHTML="<p>Shared totals across all customers. Do not add repeated pools. Checked "+esc(data.generated_at)+"</p>"+lines.join("");
}

function wholesalePanel(items,customers,allowSupply=false) {
  const names=new Map(customers.map(a=>[a.id,a.name]));
  const rows=items.filter(r=>names.has(r.account));
  if (!rows.length) return "";
  const manager=["administrator","manager"].includes(pb.authStore.record.role);
  return `<section class="panel" id="wholesaleAttention"><h2>Deliveries and balances</h2>
    ${pb.authStore.record.role==="administrator" && allowSupply && rows.some(r=>r.remaining)?'<button type="button" class="btn" data-supply>Check delivery stock</button><div role="status"></div>':""}
    ${rows.map(r=>{
      const detail=[r.remaining && r.remaining+" "+r.pack+" outstanding",
        r.due && "Payment due "+fmtMoney(r.due/100,r.currency),
        r.collect && "Deposit to collect "+fmtMoney(r.collect/100,r.currency),
        r.held && "Deposit held "+fmtMoney(r.held/100,r.currency),
        r.release && "Deposit to return "+fmtMoney(r.release/100,r.currency),
        r.overdue && r.overdue+" overdue returns"].filter(Boolean);
      return `<p><a href="#/${manager?"orders":"account"}/${r.account}">${esc(names.get(r.account))}</a> · ${esc(r.product)} · ${esc(detail.join(" · "))}</p>`;
    }).join("")}</section>`;
}

// Load historical headers for cadence and charts. Keep detail only for the
// comparison periods and the six most recent positive days per account.
async function dashboardReceipts(collection,now=Date.now()) {
  const boundary=purchaseDay(new Date(now-180*86400000).toISOString())+" 06:00:00.000Z";
  const fields="id,account,external_id,occurred_at,amount";
  const base="source = 'loyverse' && type = 'order' && occurred_at ";
  const [recent,older]=await Promise.all([">=","<"].map(op=>collection.getFullList({
    filter:base+op+" '"+boundary+"'",fields:fields+(op===">="? ",pos_lines":""),sort:"-occurred_at,id",requestKey:null
  })));
  const days=new Map(),missing=[];
  for (const r of [...recent,...older]) {
    if (r.amount<=0 || !r.external_id.startsWith("loyverse:") || Date.parse(r.occurred_at)>now) continue;
    const day=purchaseDay(r.occurred_at);
    const seen=days.get(r.account)||new Set();
    if (seen.size===6 && !seen.has(day)) continue;
    seen.add(day);
    days.set(r.account,seen);
    if (r.pos_lines===undefined) missing.push(r);
  }
  for (let i=0;i<missing.length;i+=40) {
    const batch=missing.slice(i,i+40);
    const details=await collection.getFullList({filter:batch.map(r=>"id='"+r.id+"'").join(" || "),fields:"id,pos_lines",requestKey:null});
    const byId=new Map(details.map(r=>[r.id,r.pos_lines]));
    for (const row of batch) row.pos_lines=byId.get(row.id);
  }
  return [...recent,...older];
}

route("sales", async () => {
  const before = await salesSnapshot();
  const [accounts, deals, orders, decisions, balances, mappings] = await Promise.all([
    pb.collection("accounts").getFullList({ sort: "name", fields: "id,name,owner,last_order_at,next_followup_at" }),
    pb.collection("deals").getFullList({ fields: "account,stage,value,currency,est_liters_month,stage_changed_at,stage_history,next_followup_at" }),
    dashboardReceipts(pb.collection("touches")),
    api("/opportunities",{method:"POST",body:{action:"list"}}),
    api("/v1/orders",{method:"POST",body:{kind:"attention"}}),
    variantLookup(),
  ]);
  const consistent = before && before===await salesSnapshot();
  const commitments=balances.items||[];
  const pending=new Set(commitments.filter(c=>c.remaining>0).map(c=>c.account));
  const contacts=consistent?reorderContacts(accounts.filter(a=>!pending.has(a.id)),orders,decisions,deals,mappings):[];
  const grouped=new Map(),cutoff=Date.now()-65*86400000;
  for(const receipt of orders) {
    if (Date.parse(receipt.occurred_at)<cutoff) continue;
    if (!receipt.external_id.startsWith("loyverse:")) continue;
    if (!grouped.has(receipt.account)) grouped.set(receipt.account,[]);
    grouped.get(receipt.account).push(receipt);
  }
  const overview=Array.from(grouped,([account,receipts])=>({account,months:observedPurchases(receipts,mappings).months}));
  app.innerHTML = `<h1>${tr("Sales dashboard")}</h1>
    ${consistent ? "" : '<p role="alert">POS totals may be incomplete. Check <a href="#/settings">sync status</a> and reload after a successful sync.</p>'}
    <div class="sales-grid">
    <label>${tr("Account filter")}<select id="customer"><option value="">${tr("All accounts")}</option>${accounts.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>
    <label>${tr("POS from")}<input id="since" type="date"></label><label>${tr("POS through")}<input id="until" type="date"></label>
    </div><details id="salesReports"><summary>Reports and CSV exports</summary>
    <div class="sales-grid">
    ${consistent?'<button class="btn" id="accuracyCsv">Reorder accuracy CSV</button>':""}
    ${consistent?'<button class="btn" id="paceCsv">Current deal pace CSV</button>':""}
    <button class="btn" id="salesCsv">Monthly sales CSV</button>
    <button class="btn" id="outcomeCsv">Opportunity outcomes CSV</button>
    ${["administrator","manager"].includes(pb.authStore.record.role)&&commitments.length?'<button class="btn" id="balancesCsv">Current wholesale balances CSV</button>':""}
    </div><details><summary>Product volume CSV</summary>
      <p>Uses the account and date filters above. Unclassified receipts may include wholesale sales.</p>
      <label>Current owner ID<input id="volumeOwner"></label>
      <label>Mapped beer<select id="volumeProduct"><option value="">All products</option>${options([...new Map(mappings.history.filter(m=>m.product).map(m=>[m.product,m.product_name]))])}</select></label>
      <label>Package filter<select id="volumePack"><option value="">All formats</option>${options(Object.entries(formats).filter(([k])=>!["excluded","nonbeer"].includes(k)))}</select></label>
      <label>Receipt channel<select id="volumeChannel"><option value="">All receipts</option><option value="wholesale-linked">Wholesale-linked</option><option value="unclassified">Unclassified</option></select></label>
      <button class="btn" id="volumeCsv">Export volume</button></details></details><div id="metrics" aria-live="polite"></div>`;
  $("#volumeCsv").onclick=()=>busy($("#volumeCsv"),async()=>{
    const body={action:"sales-export",report:"volume",account:$("#customer").value,from:$("#since").value,through:$("#until").value,
      salesperson:$("#volumeOwner").value.trim(),product:$("#volumeProduct").value,pack:$("#volumePack").value,channel:$("#volumeChannel").value};
    const {csv}=await api("/accounts/transfer",{method:"POST",body});
    downloadCsv("product-volume.csv",csv);
  });
  if ($("#balancesCsv")) $("#balancesCsv").onclick=()=>busy($("#balancesCsv"),async()=>{
    const {csv}=await api("/accounts/transfer",{method:"POST",body:{action:"balance-export",account:$("#customer").value}});
    downloadCsv("wholesale-balances.csv",csv);
  });
  $("#outcomeCsv").onclick=()=>busy($("#outcomeCsv"),async()=>{
    const body={action:"sales-export",report:"outcomes",account:$("#customer").value,from:$("#since").value,through:$("#until").value};
    const {csv}=await api("/accounts/transfer",{method:"POST",body});
    downloadCsv("opportunity-outcomes.csv",csv);
  });
  $("#salesCsv").onclick=()=>busy($("#salesCsv"),async()=>{
    const body={action:"sales-export",account:$("#customer").value,from:$("#since").value,through:$("#until").value};
    const {csv}=await api("/accounts/transfer",{method:"POST",body});
    downloadCsv("monthly-sales.csv",csv);
  });
  if ($("#paceCsv")) $("#paceCsv").onclick=()=>{
    const id=$("#customer").value;
    const rows=paceRows(accounts.filter(a=>!id||a.id===id),deals,overview,purchaseDay(new Date().toISOString()),STATUS.currency);
    const header="as_of,account_id,current_owner,currency,target_l,actual_l,expected_l,remaining_l,volume_pct,volume_pace,target_revenue,actual_revenue,expected_revenue,remaining_revenue,revenue_pct,revenue_pace";
    downloadCsv("current-deal-pace.csv",[header,...rows.map(r=>r.join(","))].join("\r\n"));
  };
  if ($("#accuracyCsv")) $("#accuracyCsv").onclick=()=>{
    const id=$("#customer").value,from=$("#since").value,through=$("#until").value;
    if (from && through && from>through) return toast(tr("Choose a start date on or before the end date."));
    const rows=backtestRows(orders,accounts.filter(a=>!id || a.id===id),from,through);
    downloadCsv("reorder-accuracy.csv",["account_id,current_owner_id,held_out_dates,median_mae_days,last_gap_mae_days,mean_mae_days",...rows.map(r=>r.join(","))].join("\r\n"));
  };
  const money = cents => (cents / 100).toLocaleString(locale, {minimumFractionDigits: 2, maximumFractionDigits: 2}) + " " + esc(STATUS.currency);
  const link = a => `<a href="#/account/${a.id}">${esc(a.name)}</a>`;
  const draw = () => {
    const id = $("#customer").value, from = $("#since").value, end = $("#until").value;
    const view = $("#metrics");
    if (from && end && from > end) {
      view.textContent = tr("Choose a start date on or before the end date.");
      return;
    }
    const customers = accounts.filter(a => !id || a.id === id);
    const pipeline = deals.filter(d => !id || d.account === id);
    const wins = pipeline.filter(d => ["first_order", "recurring", "dormant"].includes(d.stage)).length;
    const closed = wins + pipeline.filter(d => d.stage === "lost").length;
    const months = new Map(), buyers = new Map();
    for (const o of orders) {
      if (!o.external_id.startsWith("loyverse:") || (id && o.account !== id)) continue;
      const day = purchaseDay(o.occurred_at);
      if ((from && day < from) || (end && day > end)) continue;
      const month = day.slice(0, 7), cents = Math.round(o.amount * 100);
      const row = months.get(month) || { count: 0, net: 0 };
      row.net += cents;
      if (cents > 0) row.count++;
      months.set(month, row);
      buyers.set(o.account, (buyers.get(o.account) || 0) + cents);
    }
    const peak = Math.max(1, ...Array.from(months.values(), r => Math.abs(r.net)));
    const bars = [...months.keys()].sort().map(month => {
      const { net, count } = months.get(month);
      const label = `${month} · ${count} ${count === 1 ? tr("order") : tr("orders")} · ${money(net)}`;
      return `<div class="sale-bar" tabindex="0" title="${label}">${label}<div><i style="width:${100 * Math.abs(net) / peak}%;background:${net < 0 ? "#b34737" : "#16766a"}"></i></div></div>`;
    });
    const history = pipeline.flatMap(d => JSON.parse(d.stage_history || "[]"));
    const stages = STAGES.map(([key, label]) => {
      const group = pipeline.filter(d => d.stage === key);
      const days = group.filter(d => d.stage_changed_at).map(d => Math.max(0, Math.floor((Date.now() - toDate(d.stage_changed_at)) / 86400000)));
      const avg = days.length ? Math.round(days.reduce((a,b) => a+b, 0) / days.length) + tr(" days") : tr("unknown");
      const past = history.filter(h => h.stage === key && h.entered);
      const elapsed = past.reduce((n,h) => n + (toDate(h.exited) - toDate(h.entered)), 0);
      const duration = past.length ? tr(" · completed visits: ") + (elapsed / past.length / 86400000).toFixed(1) + tr(" days") : "";
      return `<p>${label} (${group.length}) · ${esc(estimates(group))} · ${avg}${duration}</p>`;
    });
    const dueDeals=new Set(pipeline.filter(d=>d.stage!=="lost" && isOverdue(d.next_followup_at)).map(d=>d.account));
    const due=customers.filter(a=>isOverdue(a.next_followup_at)||dueDeals.has(a.id));
    const dormant = customers.filter(a => a.last_order_at && Date.now() - toDate(a.last_order_at) >= STATUS.dormant_days * 86400000);
    view.innerHTML = `${dailySummary(customers,due,contacts,commitments,consistent,link,money)}${salesOverview(overview,contacts,id,money,consistent)}${contactPanel(contacts,decisions,id)}${wholesalePanel(commitments,customers,true)}<section class="panel"><h2>${tr("Monthly POS sales after refunds")}</h2>${bars.join("") || tr("No POS sales in this period.")}</section>
      <div class="sales-grid"><section class="panel"><h2>${tr("Net purchases")}</h2>${customers.filter(a => buyers.has(a.id)).map(a => `<p>${link(a)} · ${money(buyers.get(a.id))}</p>`).join("") || tr("No purchases")}</section>
      <section class="panel"><h2>${tr("Dormant accounts")}</h2>${dormant.map(link).join("<br>") || tr("None")}</section>
      <section class="panel"><h2>${tr("Estimated monthly pipeline")}</h2><p>${tr("Conversion")} ${pipeline.length ? Math.round(100*wins/pipeline.length)+"%" : "—"} · ${tr("Win rate")} ${closed ? Math.round(100*wins/closed)+"%" : "—"}</p>
      <p>${tr("Current stage · value · average age")}</p>${stages.join("")}</section></div>`;
  };
  $("#metrics").onclick=async e=>{
    const compare=e.target.closest("[data-reorder-stock]");
    if (compare) return busy(compare,()=>reorderSupply(compare,contacts,orders,mappings,$("#customer").value));
    const supply=e.target.closest("[data-supply]");
    if (supply) return busy(supply,()=>checkSupply(supply,commitments.filter(r=>r.remaining && (!$("#customer").value || r.account===$("#customer").value))));
    const button=e.target.closest("[data-follow]");
    if (!button) return;
    const {follow,account,cycle,sequence}=button.dataset;
    await busy(button,()=>api("/opportunities",{method:"POST",body:{action:follow,account,cycle,sequence:Number(sequence)}}));
    await render();
  };
  for (const el of $$(".sales-grid select, .sales-grid input")) el.onchange = draw;
  draw();
});

route("field", async () => {
  const [accounts, leads] = await Promise.all([
    pb.collection("accounts").getFullList({ sort: "name", fields: "id,name,area,lat,lng,address" }),
    pb.collection("leads").getFullList({ filter: "status = 'new'", sort: "name", fields: "id,name,area,lat,lng,address" }),
  ]);
  const rows = accounts.map(a => ({ ...a, kind: "account" })).concat(leads.map(a => ({ ...a, kind: "lead" })));
  const mapped = rows.filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lng) && Math.abs(a.lat) <= 90 && Math.abs(a.lng) <= 180 && (a.lat !== 0 || a.lng !== 0));
  const areas = [...new Set(rows.map(a => a.area).filter(Boolean))].sort();
  const selected = [];
  const key = a => a.kind + ":" + a.id;
  app.innerHTML = `<div class="page-head"><h1>${tr("Field visits")}</h1></div>
    <section class="panel"><label>${tr("Area filter")}<select id="fieldArea"><option value="">${tr("All areas")}</option>${options(areas.map(a => [a,a]))}</select></label>
    <p class="muted">${tr("Approximate positions, not road navigation. Select stops in visit order.")}</p>
    <div id="fieldMap"></div><p id="fieldStatus" role="status"></p><div id="fieldStops"></div>
    <h2>${tr("Visit route")}</h2><ol id="fieldRoute"></ol><a id="fieldDirections" class="btn" target="_blank" rel="noopener noreferrer" hidden>${tr("Open driving directions")}</a></section>`;
  const draw = () => {
    const area = $("#fieldArea").value;
    const visible = rows.filter(a => !area || a.area === area);
    const points = mapped.filter(a => !area || a.area === area);
    const minX = Math.min(...points.map(a=>a.lng)), maxX = Math.max(...points.map(a=>a.lng));
    const minY = Math.min(...points.map(a=>a.lat)), maxY = Math.max(...points.map(a=>a.lat));
    const x = a => 20 + 560 * (a.lng - minX) / Math.max(maxX-minX, 0.00001);
    const y = a => 260 - 240 * (a.lat - minY) / Math.max(maxY-minY, 0.00001);
    $("#fieldMap").innerHTML = points.length ? `<svg viewBox="0 0 600 280" role="img" aria-label="${tr("Account and lead positions")}"><rect width="600" height="280" rx="8" fill="#edf0ea"/>${points.map(a=>`<circle cx="${x(a)}" cy="${y(a)}" r="7" fill="${a.kind==="account"?"#2f5d46":"#c47f17"}"><title>${esc(a.name)}</title></circle>`).join("")}</svg>` : `<p>${tr("No mapped stops")}</p>`;
    $("#fieldStatus").textContent = `${points.length} / ${visible.length} ${tr("stops with coordinates")}`;
    $("#fieldStops").innerHTML = visible.map(a => `<div class="field-stop"><label><input type="checkbox" data-stop="${esc(key(a))}" ${selected.includes(key(a))?"checked":""} ${mapped.includes(a)?"":"disabled"}> ${esc(a.name)} (${tr(a.kind === "account"?"Account":"Lead")})</label><span class="muted">${esc(a.area || a.address)}${mapped.includes(a)?"":" · "+tr("No coordinates")}</span></div>`).join("");
    for (const input of $$("[data-stop]")) input.onchange = () => {
      if (input.checked) selected.push(input.dataset.stop);
      else selected.splice(selected.indexOf(input.dataset.stop),1);
      draw();
    };
    const stops = selected.map(k=>mapped.find(a=>key(a)===k));
    $("#fieldRoute").innerHTML = stops.map(a=>`<li>${esc(a.name)} <button class="btn" data-remove="${esc(key(a))}">${tr("Remove")}</button></li>`).join("");
    for (const btn of $$("[data-remove]")) btn.onclick = () => { selected.splice(selected.indexOf(btn.dataset.remove),1); draw(); };
    const link = $("#fieldDirections");
    link.hidden = !stops.length;
    if (stops.length) {
      const coord = a => a.lat + "," + a.lng;
      const params = new URLSearchParams({api:"1", destination:coord(stops.at(-1)), travelmode:"driving"});
      if (stops.length > 1) params.set("waypoints", stops.slice(0,-1).map(coord).join("|"));
      link.href = "https://www.google.com/maps/dir/?" + params.toString();
    } else link.removeAttribute("href");
  };
  $("#fieldArea").onchange = draw;
  draw();
});

const visitQueue = [];
let syncingVisits = false, visitVault = null;
const vaultKey = user => "brewcrm.offline-vault." + user;
const vaultHex = bytes => Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const vaultBytes = hex => Uint8Array.from(hex.match(/../g) || [],v=>parseInt(v,16));
const vaultError = () => tr("Could not unlock or save encrypted drafts. Check the passphrase and use one tab.");
async function vaultDerive(passphrase,salt) {
  const material = await crypto.subtle.importKey("raw",new TextEncoder().encode(passphrase),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:600000},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function vaultSave(user,rows) {
  const v = visitVault;
  if (!v || v.user !== user) return;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(user)},v.key,new TextEncoder().encode(JSON.stringify(rows.filter(row=>row.user===user))));
  const record = JSON.stringify({version:1,salt:vaultHex(v.salt),iv:vaultHex(iv),payload:vaultHex(payload)});
  await navigator.locks.request(vaultKey(user), () => {
    if (visitVault !== v || pb.authStore.record?.id !== user || localStorage.getItem(vaultKey(user)) !== v.raw) throw Error(vaultError());
    localStorage.setItem(vaultKey(user),record);
    v.raw = record;
  });
}
async function vaultUnlock(user,passphrase) {
  const raw = localStorage.getItem(vaultKey(user));
  const stored = raw ? JSON.parse(raw) : null;
  if (stored && (stored.version !== 1 || !/^[a-f0-9]{32}$/.test(stored.salt) || !/^[a-f0-9]{24}$/.test(stored.iv) || !/^[a-f0-9]+$/.test(stored.payload) || stored.payload.length > 3000000)) throw Error(vaultError());
  const salt = stored ? vaultBytes(stored.salt) : crypto.getRandomValues(new Uint8Array(16));
  const key = await vaultDerive(passphrase,salt);
  const rows = stored ? JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:vaultBytes(stored.iv),additionalData:new TextEncoder().encode(user)},key,vaultBytes(stored.payload)))) : [];
  if (!Array.isArray(rows) || rows.some(v=>v.user!==user || !v.body?.key)) throw Error(vaultError());
  const merged = visitQueue.concat(rows.filter(v=>!visitQueue.some(q=>q.user===user && q.body.key===v.body.key)));
  if (merged.filter(v=>v.user===user).length>50 || pb.authStore.record?.id !== user) throw Error(vaultError());
  const prior = visitVault;
  visitVault = {user,key,salt,raw};
  try { await vaultSave(user,merged); } catch(e) { if (visitVault?.key===key) visitVault=prior; throw e; }
  visitQueue.splice(0,visitQueue.length,...merged);
}
let visitOwner = pb.authStore.record?.id;
pb.authStore.onChange((_,record)=>{
  if (visitOwner && visitOwner !== record?.id && $("#offlineVisit")) {
    app.replaceChildren();
    window.ononline=window.onoffline=null;
    queueMicrotask(()=>{ if (app.isConnected) render(); });
  }
  visitOwner=record?.id;
  if (visitVault && visitVault.user !== record?.id) visitVault=null;
  for(let i=visitQueue.length-1;i>=0;i--) if(visitQueue[i].user !== record?.id) visitQueue.splice(i,1);
});
route("offline-visits", async () => {
  const user = pb.authStore.record;
  const accounts = await pb.collection("accounts").getFullList({sort:"name",fields:"id,name,owner"});
  if (pb.authStore.record?.id !== user.id) return;
  const allowed = accounts.filter(a => ["administrator","manager"].includes(user.role) || a.owner === user.id);
  app.innerHTML = `<h1>${tr("Offline visits")}</h1><section class="panel">
    <p>${tr("Keep this page open. Drafts stay in memory only and are lost if you close or reload the app.")}</p>
    <form id="offlineVisit" class="form">
      <label>${tr("Account")}<select name="account" aria-label="${tr("Account")}" required>${options(allowed.map(a=>[a.id,a.name]))}</select></label>
      <label>${tr("What happened")}<textarea name="summary" maxlength="2000" required></textarea></label>
      <button class="btn btn-primary" type="submit">${tr("Queue visit")}</button>
    </form><p>Private offline code / Código privado <output id="visitCode"></output></p><p id="visitSyncStatus" role="status" aria-live="polite"></p>
    <button class="btn" id="retryVisits">${tr("Retry sync")}</button><ul id="queuedVisits"></ul></section>
    <section class="panel"><h2>${tr("Encrypted drafts on this device")}</h2><p>${tr("Use only on a private device. Choose a separate passphrase of at least 12 characters.")}</p>
    <form id="visitVault" class="form"><label>${tr("Offline passphrase")}<input name="passphrase" type="password" minlength="12" required autocomplete="new-password"></label>
    <button class="btn" type="submit">${tr("Enable or unlock encrypted drafts")}</button></form>
    <p id="vaultStatus" role="status"></p><button class="btn" id="removeVault">${tr("Remove encrypted drafts")}</button></section>`;
  const picker=$("#offlineVisit select");
  picker.onchange=()=>{ $("#visitCode").textContent=picker.value ? user.id+"."+picker.value : ""; };
  const status = () => {
    if (!$("#visitSyncStatus") || pb.authStore.record?.id !== user.id) return;
    picker.onchange();
    const mine = visitQueue.filter(v=>v.user===user.id);
    $("#vaultStatus").textContent = tr(visitVault?.user===user.id ? "Encrypted storage unlocked" : localStorage.getItem(vaultKey(user.id)) ? "Encrypted storage locked" : "Memory only");
    $("#visitSyncStatus").textContent = (navigator.onLine ? tr("Online") : tr("Offline")) + " · " + mine.length + " " + tr("pending visits");
    $("#queuedVisits").innerHTML = mine.map(v=>`<li>${esc(allowed.find(a=>a.id===v.body.account)?.name || v.body.account)} · ${esc(v.error || tr("Pending"))} <button class="btn" data-discard="${esc(v.body.key)}">${tr("Discard")}</button></li>`).join("");
    for (const btn of $$("[data-discard]")) btn.onclick = async () => {
      if (syncingVisits) return;
      syncingVisits=true;
      const row=visitQueue.find(v=>v.user===user.id && v.body.key===btn.dataset.discard);
      try { await vaultSave(user.id,visitQueue.filter(v=>v!==row)); visitQueue.splice(visitQueue.indexOf(row),1); } catch (_) { toast(vaultError(),true); }
      finally { syncingVisits=false; status(); }
    };
  };
  const flush = async () => {
    if (syncingVisits || !navigator.onLine || pb.authStore.record?.id !== user.id) return;
    syncingVisits = true;
    try {
      for (const v of visitQueue.filter(v=>v.user===user.id)) {
        if (pb.authStore.record?.id !== user.id) break;
        try {
          await api("/field/visit",{method:"POST",body:v.body});
          await vaultSave(user.id,visitQueue.filter(row=>row!==v));
          if (visitQueue.includes(v)) visitQueue.splice(visitQueue.indexOf(v),1);
        } catch(e) { v.error = errMsg(e); }
      }
    } finally { syncingVisits = false; if ($("#visitSyncStatus")) status(); }
  };
  $("#offlineVisit").onsubmit = async e => {
    e.preventDefault();
    const form = e.currentTarget, body = formData(form);
    if (syncingVisits) return;
    if (visitQueue.filter(v=>v.user===user.id).length>=50) return toast(tr("Too many pending visits"),true);
    syncingVisits=true;
    const row={user:user.id,body:{...body,key:crypto.randomUUID(),occurred_at:new Date().toISOString()}};
    try {
      await vaultSave(user.id,visitQueue.concat([row]));
      visitQueue.push(row); form.reset();
    } catch (_) { toast(vaultError(),true); }
    finally { syncingVisits=false; status(); }
    await flush();
  };
  $("#visitVault").onsubmit = async e => {
    e.preventDefault();
    if (syncingVisits) return;
    syncingVisits=true;
    const form=e.currentTarget;
    try { await vaultUnlock(user.id,form.elements.passphrase.value); form.reset(); }
    catch (_) { toast(vaultError(),true); }
    finally { syncingVisits=false; status(); }
    await flush();
  };
  $("#removeVault").onclick = async () => {
    if (syncingVisits || !confirm(tr("Remove the encrypted draft copy? Unsynced saved drafts may be lost."))) return;
    syncingVisits=true;
    try {
      await navigator.locks.request(vaultKey(user.id), () => {
        if (pb.authStore.record?.id !== user.id || visitVault?.user !== user.id ||
            localStorage.getItem(vaultKey(user.id)) !== visitVault.raw) throw Error(vaultError());
        localStorage.removeItem(vaultKey(user.id));
        visitVault=null;
      });
    } catch (_) { toast(vaultError(),true); }
    finally { syncingVisits=false; status(); }
  };
  $("#retryVisits").onclick = flush;
  window.ononline = () => { if ($("#visitSyncStatus")) { status(); flush(); } };
  window.onoffline = () => { if ($("#visitSyncStatus")) status(); };
  status(); await flush();
});

route("pipeline", async () => {
  const deals = await pb.collection("deals").getFullList({ expand: "account", sort: "next_followup_at,-updated" });
  app.innerHTML = `
    <div class="page-head">
      <div><h1>${tr("Pipeline")}</h1><p>${tr("Drag a card to move it, or change its stage on the card.")}</p></div>
      <div class="row">
        <input id="pf" type="search" placeholder="${tr("Filter by account or area")}" aria-label="${tr("Filter pipeline")}" style="width:240px">
        <label class="row small" style="display:flex"><input type="checkbox" id="showLost" style="width:auto;min-height:0"> ${tr("Show lost")}</label>
        <button class="btn" id="newDeal" type="button">${tr("New deal")}</button>
      </div>
    </div>
    <div class="board-wrap"><div class="board" id="board"></div></div>`;

  const board = $("#board");
  const draw = () => {
    const q = $("#pf").value.toLowerCase();
    const showLost = $("#showLost").checked;
    board.innerHTML = STAGES.filter(([s]) => showLost || s !== "lost").map(([s, label]) => {
      const items = deals.filter((d) => d.stage === s && (!q || `${d.expand?.account?.name} ${d.expand?.account?.area} ${d.title}`.toLowerCase().includes(q)));
      const total = estimates(items);
      const liters = items.reduce((n, d) => n + (Number(d.est_liters_month) || 0), 0);
      return `
        <section class="col" data-stage="${s}" style="${stageStyle(s)}" aria-label="${label}">
          <header class="col-head">
            <h3>${label}</h3>
            <div class="meta">${items.length} ${items.length === 1 ? tr("deal") : tr("deals")}${total ? " · " + esc(total) : ""}${liters ? " · " + liters + " L/mo" : ""}</div>
          </header>
          <div class="col-body">
            ${items.map((d) => `
              <article class="deal" data-id="${d.id}" style="${stageStyle(s)}">
                <a class="name" href="#/account/${d.account}" draggable="false">${esc(d.expand?.account?.name || "—")}</a>
                <div class="sub">${esc(d.title || "")}${d.expand?.account?.area ? " · " + esc(d.expand.account.area) : ""}</div>
                ${d.value || d.est_liters_month ? `<div class="sub">${d.value ? esc(fmtMoney(d.value, d.currency || STATUS.currency)) : ""}${d.value && d.est_liters_month ? " · " : ""}${d.est_liters_month ? d.est_liters_month + " L/mo" : ""}</div>` : ""}
                ${d.next_followup_at ? `<div class="sub ${isOverdue(d.next_followup_at) ? "due" : ""}">${tr("Follow up")} ${esc(fmtDate(d.next_followup_at))}</div>` : ""}
                ${d.next_step ? `<div class="sub">${tr("Next:")} ${esc(d.next_step)}</div>` : ""}
                <select aria-label="Stage for ${esc(d.expand?.account?.name || "")}" data-stage-select="${d.id}">${options(STAGES, d.stage)}</select>
              </article>`).join("") || `<p class="muted small" style="padding:4px">${tr("No deals here.")}</p>`}
          </div>
        </section>`;
    }).join("");
  };

  const move = async (id, stage) => {
    const d = deals.find((x) => x.id === id);
    if (!d || d.stage === stage) return;
    let extra = {};
    if (stage === "lost") {
      const reason = prompt(tr("Why was it lost? (optional)"));
      if (reason === null) return draw();
      extra.lost_reason = reason;
    }
    const prev = d.stage;
    d.stage = stage; draw();
    try { await pb.collection("deals").update(id, { stage, ...extra }); toast(`${tr("Moved to")} ${STAGE_LABEL[stage]}`); }
    catch (e) { d.stage = prev; draw(); toast(errMsg(e), true); }
  };

  board.addEventListener("change", (ev) => { const id = ev.target.dataset.stageSelect; if (id) move(id, ev.target.value); });
  // Drag cards between columns with pointer events (mouse, touch, pen). HTML5 drag-and-drop
  // doesn't work on phones/tablets. Touch needs a short press first so swipes still scroll.
  let drag = null, eatClick = false;
  const colAt = (x, y) => document.elementFromPoint(x, y)?.closest(".col");
  const highlight = (col) => { $$(".col", board).forEach((c) => c.classList.toggle("drop", c === col)); };
  const onKey = (ev) => { if (ev.key === "Escape") endDrag(null); };
  const endDrag = (ev) => {
    const d = drag; if (!d) return;
    drag = null; clearTimeout(d.timer); d.ghost?.remove(); d.card.classList.remove("dragging");
    document.body.classList.remove("dragging"); highlight(null); window.removeEventListener("keydown", onKey);
    if (!d.active) return;
    eatClick = true; setTimeout(() => { eatClick = false; }, 0);
    const col = ev && colAt(ev.clientX, ev.clientY);
    if (col) move(d.card.dataset.id, col.dataset.stage);
  };
  board.addEventListener("dragstart", (ev) => ev.preventDefault()); // no native link/text drags
  board.addEventListener("pointerdown", (ev) => {
    const card = ev.target.closest(".deal");
    if (!card || drag || ev.button !== 0 || ev.target.closest("select, button, input")) return;
    const touch = ev.pointerType === "touch";
    drag = { card, id: ev.pointerId, x: ev.clientX, y: ev.clientY, armed: !touch, active: false, touch };
    if (touch) drag.timer = setTimeout(() => { if (drag) { drag.armed = true; card.classList.add("dragging"); navigator.vibrate?.(15); } }, 250);
  });
  board.addEventListener("pointermove", (ev) => {
    if (!drag || ev.pointerId !== drag.id) return;
    const dist = Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y);
    if (!drag.armed) { if (dist > 8) endDrag(null); return; } // a swipe: let it scroll
    if (!drag.active) {
      if (!drag.touch && dist < 5) return;
      const r = drag.card.getBoundingClientRect();
      drag.active = true; drag.dx = drag.x - r.left; drag.dy = drag.y - r.top;
      drag.ghost = Object.assign(drag.card.cloneNode(true), { className: "deal drag-ghost" });
      drag.ghost.style.width = `${r.width}px`; drag.ghost.setAttribute("aria-hidden", "true");
      document.body.append(drag.ghost); drag.card.classList.add("dragging"); document.body.classList.add("dragging");
      board.setPointerCapture?.(ev.pointerId); window.addEventListener("keydown", onKey);
    }
    ev.preventDefault();
    drag.ghost.style.left = `${ev.clientX - drag.dx}px`; drag.ghost.style.top = `${ev.clientY - drag.dy}px`;
    highlight(colAt(ev.clientX, ev.clientY));
  });
  board.addEventListener("pointerup", (ev) => { if (drag && ev.pointerId === drag.id) endDrag(ev); });
  board.addEventListener("pointercancel", () => endDrag(null));
  board.addEventListener("touchmove", (ev) => { if (drag?.armed) ev.preventDefault(); }, { passive: false });
  board.addEventListener("contextmenu", (ev) => { if (drag?.touch) ev.preventDefault(); });
  board.addEventListener("click", (ev) => { if (eatClick) { ev.preventDefault(); ev.stopPropagation(); } }, true);
  $("#pf").addEventListener("input", draw);
  $("#showLost").addEventListener("change", draw);
  $("#newDeal").addEventListener("click", () => dealDialog(null, null, render));
  draw();
});

// ---------------------------------------------------------------- follow-ups
route("followups", async () => {
  const horizon = new Date(); horizon.setDate(horizon.getDate() + 7); horizon.setHours(23, 59, 59);
  const h = horizon.toISOString().replace("T", " ");
  const [accts, deals] = await Promise.all([
    pb.collection("accounts").getFullList({ filter: pb.filter("next_followup_at != '' && next_followup_at <= {:h}", { h }), sort: "next_followup_at" }),
    pb.collection("deals").getFullList({ filter: pb.filter("next_followup_at != '' && next_followup_at <= {:h} && stage != 'lost'", { h }), sort: "next_followup_at", expand: "account" }),
  ]);
  // merge by account, earliest date wins
  const map = new Map();
  for (const a of accts) map.set(a.id, { account: a, at: a.next_followup_at, deal: null });
  for (const d of deals) {
    const cur = map.get(d.account);
    if (!cur || toDate(d.next_followup_at) < toDate(cur.at)) map.set(d.account, { account: d.expand.account, at: d.next_followup_at, deal: d });
    else if (!cur.deal) cur.deal = d;
  }
  const rows = [...map.values()].sort((a, b) => toDate(a.at) - toDate(b.at));
  const stale = await pb.collection("accounts").getList(1, 15, {
    filter: pb.filter("last_touch_at != '' && last_touch_at < {:c}", { c: new Date(Date.now() - 21 * 86400000).toISOString().replace("T", " ") }),
    sort: "last_touch_at",
  });

  app.innerHTML = `
    <button class="btn" id="reminders">${tr("Email reminders")}</button>
    <div class="page-head"><div><h1>${tr("Follow-ups")}</h1><p>${tr("Due now and over the next 7 days.")}</p></div></div>
    <div class="list">
      ${rows.map((r) => `
        <div class="item">
          <div>
            <a class="title" href="#/account/${r.account.id}">${esc(r.account.name)}</a>
            <div class="small ${isOverdue(r.at) ? "due" : "muted"}">${isOverdue(r.at) ? tr("Due") : tr("Scheduled")} ${esc(fmtDateTime(r.at))}</div>
            ${r.deal ? `<div class="small"><span class="stage-pill" style="${stageStyle(r.deal.stage)}">${STAGE_LABEL[r.deal.stage]}</span> ${esc(r.deal.next_step || r.deal.title || "")}</div>` : ""}
          </div>
          <div class="actions">
            ${r.account.phone ? `<a class="btn btn-sm" href="tel:${esc(r.account.phone)}">${tr("Call")}</a>` : ""}
            <button class="btn btn-sm" data-finish="${rows.indexOf(r)}">${tr("Complete")}</button>
            <button class="btn btn-sm" data-move="${rows.indexOf(r)}">${tr("Reschedule")}</button>
            <button class="btn btn-sm btn-primary" data-log="${r.account.id}">${tr("Log activity")}</button>
          </div>
        </div>`).join("") || `<div class="empty">${tr("Nothing due this week. Log an activity with a follow-up date to schedule one.")}</div>`}
    </div>
    <h2 style="margin:28px 0 10px">${tr("Going quiet")}</h2>
    <p class="muted" style="margin-top:-6px">${tr("No activity logged in 3 weeks.")}</p>
    <div class="list">
      ${stale.items.map((a) => `
        <div class="item">
          <div><a class="title" href="#/account/${a.id}">${esc(a.name)}</a><div class="small muted">${tr("Last activity")} ${esc(fmtDate(a.last_touch_at))}${a.area ? " · " + esc(a.area) : ""}</div></div>
          <div class="actions"><button class="btn btn-sm" data-log="${a.id}">${tr("Log activity")}</button></div>
        </div>`).join("") || `<div class="empty">${tr("Every account has recent activity.")}</div>`}
    </div>`;
  const change = async (row, at) => {
    await pb.collection(row.deal ? "deals" : "accounts").update((row.deal || row.account).id, { next_followup_at: at });
    await render();
  };
  for (const button of $$("[data-finish]")) button.onclick = () => busy(button, () => change(rows[button.dataset.finish], ""));
  for (const button of $$("[data-move]")) button.onclick = () => {
    const row = rows[button.dataset.move];
    openDialog(`<form class="form"><label>${tr("Next follow-up")}<input required type="datetime-local" name="at" value="${toLocalInput(row.at)}"></label>
      <button class="btn" type="button" data-close>${tr("Cancel")}</button><button class="btn btn-primary" type="submit">${tr("Save")}</button></form>`,
      data => change(row, data.at));
  };
  $("#reminders").onclick = () => busy($("#reminders"), async () => {
    const pref = await api("/reminders");
    openDialog(`<form class="form"><h2>${tr("Email reminders")}</h2>
      <label><input type="checkbox" name="enabled" ${pref.enabled ? "checked" : ""}>${tr("Daily summary")}</label>
      <label>${tr("Delivery hour")}<input required type="number" name="hour" min="0" max="23" value="${pref.hour}"></label>
      <label>${tr("Time zone")}<select name="zone">${options([["America/Costa_Rica","Costa Rica"],["UTC","UTC"]], pref.zone)}</select></label>
      <button class="btn" type="button" data-close>${tr("Cancel")}</button>
      <button class="btn btn-primary" type="submit">${tr("Save preferences")}</button></form>`,
      data => api("/reminders", { method: "POST", body: { ...data, language: spanish ? "es" : "en" } }));
  });
  $$("[data-log]").forEach((b) => b.addEventListener("click", () => touchDialog(b.dataset.log, render)));
});

// ---------------------------------------------------------------- accounts list
route("accounts", async (_, qs) => {
  const manager = ["administrator","manager"].includes(pb.authStore.record.role);
  let page = 1, generation = 0;
  app.innerHTML = `
    <div class="page-head">
      <div><h1>${tr("Accounts")}</h1><p>${tr("Bars, restaurants, hotels and shops you sell to or want to.")}</p></div>
      <button class="btn btn-primary" id="newAcc" type="button">${tr("New account")}</button>
    </div>
    <div class="toolbar">
      <button id="exportCsv" class="btn">${tr("Export CSV")}</button>
      ${manager ? `<button id="posDirectory" class="btn">Loyverse Customers</button><button id="importCsv" class="btn">${tr("Import CSV")}</button><button id="duplicates" class="btn">${tr("Merge accounts")}</button>` : ""}
      <select id="ownerFilter" aria-label="${tr("Owner")}"><option value="">${tr("All accounts")}</option><option value="mine">${tr("Mine")}</option><option value="none">${tr("Unassigned")}</option></select>
      <input id="aq" type="search" placeholder="${tr("Search name, area, address")}" value="${esc(qs.get("q") || "")}" aria-label="${tr("Search accounts")}">
      <select id="at" aria-label="${tr("Type")}"><option value="">${tr("All types")}</option>${ACCOUNT_TYPES.map((t) => `<option value="${t}">${tr(t)}</option>`).join("")}</select>
    </div>
    <div class="list" id="alist"></div>
    <div class="row"><button id="prevPage">${tr("Previous")}</button><span id="pages" aria-live="polite"></span><button id="nextPage">${tr("Next")}</button></div>`;
  const load = async () => {
    const q = $("#aq").value.trim();
    const t = $("#at").value;
    const parts = [];
    if (q) parts.push(pb.filter("(name ~ {:q} || area ~ {:q} || address ~ {:q})", { q }));
    if (t) parts.push(pb.filter("type = {:t}", { t }));
    const owner = $("#ownerFilter").value;
    if (owner) parts.push(pb.filter("owner = {:id}",{id:owner === "mine" ? pb.authStore.record.id : ""}));
    const request = ++generation;
    const res = await pb.collection("accounts").getList(page,50,{filter:parts.join(" && "),sort:"name,id"});
    if (request !== generation || !$("#alist")) return;
    $("#prevPage").disabled = page <= 1;
    $("#nextPage").disabled = page >= res.totalPages;
    $("#pages").textContent = page+" / "+Math.max(1,res.totalPages)+" · "+res.totalItems;
    $("#alist").innerHTML = res.items.map((a) => `
      <div class="item">
        <div>
          <a class="title" href="#/account/${a.id}">${esc(a.name)}</a>
          <div class="small muted">${esc([a.type, a.area].filter(Boolean).join(" · "))}</div>
          <div class="small muted">${a.last_touch_at ? tr("Last activity ") + esc(fmtDate(a.last_touch_at)) : tr("No activity yet")}${a.order_count ? ` · ${a.order_count} orders, last ${esc(fmtDate(a.last_order_at))}` : ""}</div>
        </div>
        <div class="actions"><button class="btn btn-sm" data-log="${a.id}">${tr("Log activity")}</button></div>
      </div>`).join("") || `<div class="empty">${tr("No accounts match. Add one, or convert a lead from the Leads page.")}</div>`;
    $$("[data-log]", $("#alist")).forEach((b) => b.addEventListener("click", () => touchDialog(b.dataset.log, load)));
  };
  if (manager) $("#posDirectory").onclick=customersView;
  const transfer = body => api("/accounts/transfer",{method:"POST",body});
  $("#exportCsv").onclick = () => busy($("#exportCsv"),async()=>{
    const result = await transfer({action:"export"});
    downloadCsv("accounts.csv",result.csv);
  });
  if (manager) $("#importCsv").onclick = () => {
    const columns = ["name","area","address","phone","contact","email","contact_phone"];
    const dlg = openDialog(`<form class="form"><h2>${tr("Import CSV")}</h2>
      <input type="file" accept=".csv" required aria-label="CSV">
      <details><summary>${tr("Column mapping")}</summary>${columns.map(k=>`<label>${k}<input name="${k}" value="${k}"></label>`).join("")}</details>
      <button type="button" id="preview">${tr("Preview")}</button><pre id="sample" aria-live="polite"></pre>
      <button type="button" data-close>${tr("Cancel")}</button><button type="submit" disabled>${tr("Import")}</button></form>`,async()=>{
      await transfer({...pending,action:"import"});
      await load();
    });
    let pending;
    const submit = $("button[type=submit]",dlg);
    const form = $("form",dlg);
    let version = 0;
    form.oninput = () => { version++; submit.disabled = true; $("#sample",dlg).textContent = ""; };
    $("#preview",dlg).onclick = () => busy($("#preview",dlg),async()=>{
      if (!form.reportValidity()) return;
      const current = version;
      const csv = await $("input[type=file]",dlg).files[0].text();
      const data = {csv,mapping:formData(form)};
      const result = await transfer({...data,action:"preview"});
      if (version !== current) return;
      pending = data;
      $("#sample",dlg).textContent = result.errors.length ? tr("Invalid rows")+" "+result.errors.join(", ") :
        result.preview.map(r=>[r.create?"+":"=",r.name,r.add?"+":"=",r.contact].join(" ")).join("\n");
      submit.disabled = !!result.errors.length;
    });
  };
  if (manager) $("#duplicates").onclick = () => busy($("#duplicates"),async()=>{
    const list = await pb.collection("accounts").getFullList({fields:"id,name,area,phone",sort:"name,id"});
    const choices = list.map(a=>[a.id,[a.name,a.area,a.phone,a.id].filter(Boolean).join(" · ")]);
    const seen = new Map(), suggested = [];
    for (const a of list) {
      const key = a.name.trim().toLowerCase();
      if (seen.has(key)) suggested.push(a.name+" · "+seen.get(key)+" / "+a.id);
      seen.set(key,a.id);
    }
    openDialog(`<form class="form"><h2>${tr("Merge accounts")}</h2>
      <p>${esc(suggested.join(", "))}</p>
      <label>${tr("Keep")}<select name="into">${options(choices)}</select></label>
      <label>${tr("Remove duplicate")}<select name="from">${options(choices)}</select></label>
      <button type="button" data-close>${tr("Cancel")}</button><button type="submit">${tr("Merge")}</button></form>`,async data=>{
      if (!confirm(tr("Move related records and delete the duplicate?"))) return;
      await transfer({...data,action:"merge"});
      await load();
    });
  });
  $("#prevPage").onclick = () => { page--; load(); };
  $("#nextPage").onclick = () => { page++; load(); };
  const reset = () => { page = 1; load(); };
  $("#ownerFilter").onchange = reset;
  let t;
  $("#aq").addEventListener("input", () => { clearTimeout(t); generation++; $("#prevPage").disabled = $("#nextPage").disabled = true; t = setTimeout(reset, 250); });
  $("#at").addEventListener("change", reset);
  $("#newAcc").addEventListener("click", () => accountDialog(null, (rec) => (location.hash = "#/account/" + rec.id)));
  await load();
});

// ---------------------------------------------------------------- account detail
const formats = {draft:"Draft",can12:"12 oz can",can16:"16 oz can",sixtel:"Sixtel",half:"Half barrel",custom:"Custom",nonbeer:"Non-beer",excluded:"Excluded"};
const purchaseDay = timestamp=>new Date(Date.parse(timestamp)-21600000).toISOString().slice(0,10);
async function variantLookup() {
  const history = await pb.collection("variant_history").getFullList({sort:"-effective"});
  const index = new Map();
  for (const row of history) {
    if (!index.has(row.variant)) index.set(row.variant,[]);
    index.get(row.variant).push(row);
  }
  return {history,find:(variant,day)=>index.get(variant)?.find(m=>m.effective<=day)};
}

async function reviewVariants(products) {
  const {history,find}=await variantLookup();
  const missing=new Map();
  let result;
  for (let page=1; !result || page<=result.totalPages; page++) {
    result=await pb.collection("touches").getList(page,250,{filter:"source = 'loyverse' && type = 'order' && pos_lines != ''",fields:"occurred_at,pos_lines",sort:"occurred_at,id"});
    for (const receipt of result.items) {
      const day=purchaseDay(receipt.occurred_at);
      const lines=JSON.parse(receipt.pos_lines);
      for (const line of lines) {
        if (line.variant && !find(line.variant,day) && !missing.has(line.variant))
          missing.set(line.variant,{variant:line.variant,effective:day,name:line.name});
      }
    }
  }
  const rows=[...missing.values(),...history];
  app.innerHTML=`<div class="page-head"><h1>POS package history</h1><button id="backCatalog">Products</button></div>
    <p>Effective dates use Costa Rica time. Only receipts with a variant ID can be mapped.</p>
    <button id="newMapping">Add effective date</button><h2>Unmapped variants · ${missing.size}</h2>
    ${rows.map((r,i)=>`${i===missing.size?"<h2>Saved mappings</h2>":""}
    <div class="panel"><strong>${esc(r.variant)}</strong> · ${esc(r.name||r.product_name)} · ${esc(r.effective)} · ${esc(formats[r.pack]||"Unmapped")}
    <button data-map="${i}">${r.id?"Correct":"Map"}</button></div>`).join("")}`;
  $("#backCatalog").onclick=render;
  const edit=r=>openDialog(`<form class="form"><h2>Map variant</h2>
    <label>Variant ID<input required name="variant" value="${esc(r.variant)}" ${r.id?"readonly":""}></label>
    <label>Effective from<input type="date" required name="effective" value="${esc(r.effective)}" ${r.id?"readonly":""}></label>
    <label>Catalog product<select name="product">${options([["","None"],...products.map(p=>[p.id,p.name])],r.product)}</select></label>
    <label>Sales format<select name="pack">${options(Object.entries(formats),r.pack)}</select></label>
    <label>Milliliters for draft or custom<input name="milliliters" type="number" step="any" value="${esc(r.milliliters)}"></label>
    <button type="button" data-close>Cancel</button><button type="submit">Save mapping</button></form>`,async data=>{
      await api("/variant-history",{method:"POST",body:{...data,id:r.id,updated:r.updated}});
      await reviewVariants(products);
    });
  $("#newMapping").onclick=()=>edit({});
  for(const button of $$("[data-map]")) button.onclick=()=>edit(rows[button.dataset.map]);
}

route("products", async () => {
  const products = await pb.collection("products").getFullList({sort:"name"});
  const manage = ["manager","administrator"].includes(pb.authStore.record.role);
  app.innerHTML = `<div class="page-head"><h1>${tr("Products")}</h1>
    ${pb.authStore.record.role==="administrator" ? '<button id="variantReview">POS mappings</button>' : ""}
    ${manage ? `<button class="btn" id="addProduct">${tr("Add product")}</button>` : ""}</div>
    <div class="sales-grid">${products.map(p => `<section class="panel"><h2>${esc(p.name)}</h2>
      <p>${esc(tr(p.pack))} · ${esc(tr(p.origin_kind))} · ${p.active ? tr("Active") : tr("Inactive")}</p>
      <p>CRC ${(p.crc_minor/100).toFixed(2)} · USD ${(p.usd_minor/100).toFixed(2)}</p>
      ${manage ? `<button class="btn" data-product="${p.id}">${tr("Edit")}</button>` : ""}</section>`).join("")}</div>`;
  if ($("#variantReview")) $("#variantReview").onclick=()=>busy($("#variantReview"),()=>reviewVariants(products));
  const edit = p => openDialog(`<form class="form">
    <label>${tr("Name")}<input required name="name" value="${esc(p.name)}"></label>
    <label>${tr("Package")}<select name="pack">${options(["draft","sixtel","can"].map(v=>[v,tr(v)]),p.pack)}</select></label>
    <label>${tr("Source")}<select name="origin_kind">${options([["brewed",tr("Brewed")],["resold",tr("Resold")]],p.origin_kind)}</select></label>
    <label>Loyverse item ID<input name="item_key" value="${esc(p.item_key)}"></label>
    <label>Loyverse variant ID<input name="variant_key" value="${esc(p.variant_key)}"></label>
    ${["crc","usd"].map(c=>`<label>${c.toUpperCase()}<input required type="number" step="0.01" min="0" name="${c}" value="${p.id ? (p[c+"_minor"]/100).toFixed(2) : ""}"></label>`).join("")}
    <label><input type="checkbox" name="active" ${p.active !== false ? "checked" : ""}>${tr("Active")}</label>
    <button type="button" data-close>${tr("Cancel")}</button><button class="btn" type="submit">${tr("Save")}</button></form>`, async data => {
      await api("/products", {method:"POST",body:{...data,id:p.id}});
      await render();
    });
  if (manage) {
    $("#addProduct").onclick = () => edit({});
    for (const el of $$("[data-product]")) el.onclick = () => edit(products.find(p=>p.id===el.dataset.product));
  }
});

// Group same-day purchases in Costa Rica (UTC-6), regardless of device zone.
function purchaseCadence(receipts,now=Date.now()) {
  const day = ms=>Math.floor((ms-21600000)/86400000);
  const today = day(now);
  const days = [...new Set(receipts.filter(r=>r.amount>0 && Date.parse(r.occurred_at)<=now)
    .map(r=>day(Date.parse(r.occurred_at))))].sort((a,b)=>a-b);
  const gaps = days.slice(1).map((d,i)=>d-days[i]);
  if (gaps.length<3) return null;
  const mean = values=>values.reduce((a,b)=>a+b,0)/values.length;
  const median = values=>{
    const sorted = values.slice().sort((a,b)=>a-b);
    return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
  };
  const typical = median(gaps);
  const variability = mean(gaps.map(n=>Math.abs(n-typical)));
  const elapsed = today-days.at(-1);
  const due = days.at(-1)+Math.round(typical);
  const calendar=new Date(today*86400000);
  const thisMonth=calendar.getUTCMonth(),year=calendar.getUTCFullYear();
  const observed=new Set(days.map(n=>new Date(n*86400000).toISOString().slice(0,7)));
  const monthKey=(y,offset)=>new Date(Date.UTC(y,thisMonth+offset,1)).toISOString().slice(0,7);
  const seasonal=typical<=31 && !observed.has(monthKey(year,0)) && [year-1,year-2].every(y=>
    !observed.has(monthKey(y,0)) && observed.has(monthKey(y,-1)) && observed.has(monthKey(y,1)));
  const drift=gaps.length>=6 && Math.abs(median(gaps.slice(-3))/median(gaps.slice(-6,-3))-1)>=0.5;
  const confidence = !seasonal && !drift && gaps.length>=6 && variability<=typical/3 && elapsed<=typical*2 ? "Moderate" : "Low";
  return {seasonal,drift,typical,average:mean(gaps),variability,elapsed,confidence,overdue:Math.max(0,today-due),
    expected:new Date(due*86400000).toISOString().slice(0,10),count:days.length};
}

function observedPurchases(receipts,mappings,now=Date.now()) {
  const today=Date.parse(purchaseDay(new Date(now).toISOString()));
  const periods=[30,60,90,365,Infinity];
  const blank=()=>({saleLiters:0,orders:0,net:0,gross:0,refunds:0,liters:0,unknown:0,items:[]});
  const windows=periods.map(blank),months=new Map(),preferences=new Map();
  for (const r of receipts) {
    const day=purchaseDay(r.occurred_at),age=(today-Date.parse(day))/86400000;
    if (Date.parse(r.occurred_at)>now) continue;
    const month=day.slice(0,7);
    if (!months.has(month)) months.set(month,blank());
    const cents=Math.round(r.amount*100);
    let lines;
    try { lines=JSON.parse(r.pos_lines); } catch (_) { lines=[]; }
    let liters=0, unknown=!Array.isArray(lines)||!lines.length;
    for (const line of Array.isArray(lines)?lines:[]) {
      const mapping=mappings.find(line?.variant,day);
      if (!mapping || !Number.isFinite(line.quantity)) { unknown=true; continue; }
      if (!mapping.milliliters) continue;
      const volume=mapping.milliliters*line.quantity/1000;
      liters+=volume;
      const key=JSON.stringify([mapping.product,mapping.pack]);
      const pref=preferences.get(key)||{product:mapping.product,name:mapping.product_name,pack:mapping.pack,liters:0,receipts:new Set()};
      pref.liters+=volume;
      if (volume>0) pref.receipts.add(r.id);
      preferences.set(key,pref);
    }
    const monthly=months.get(month);
    monthly.items.push({day,cents,ref:r.external_id||r.id,liters,unknown});
    for (const row of [monthly,...windows.filter((_,i)=>age<periods[i])]) {
      row.orders+=Number(cents>0);
      if (cents>0) row.saleLiters+=liters;
      row.net+=cents;
      row.gross+=Math.max(0,cents);
      row.refunds+=Math.max(0,-cents);
      row.liters+=liters;
      row.unknown+=Number(unknown);
    }
  }
  return {windows,months,preferences:[...preferences.values()].sort((a,b)=>b.receipts.size-a.receipts.size||b.liters-a.liters)};
}

function customerHealth(receipts,cadence,config,now=Date.now(),context) {
  if (!cadence) return null;
  const weights=String(config).split(",").map(Number);
  const [recency,orders,revenue,volume,pace]=[3,5].includes(weights.length) && weights.every(n=>Number.isFinite(n)&&n>=0&&n<=100) && weights.some(Boolean)
    ? weights : [50,25,25];
  const current={orders:0,net:0},prior={orders:0,net:0};
  const today=Date.parse(purchaseDay(new Date(now).toISOString()));
  for (const r of receipts) {
    const age=(today-Date.parse(purchaseDay(r.occurred_at)))/86400000;
    if (Date.parse(r.occurred_at)>now || age>=180) continue;
    const row=age<90?current:prior;
    row.orders+=Number(r.amount>0);
    row.net+=Math.round(r.amount*100);
  }
  const factors=[];
  const add=(name,value,weight)=>{if(weight) factors.push({name,value,weight});};
  const late=cadence.elapsed/cadence.typical;
  add("Recency",Math.min(100,Math.max(0,130-50*late)),recency);
  for (const [key,name,weight] of [["orders","Frequency",orders],["net","Net revenue",revenue]]) {
    if (prior[key]>0) add(name,Math.max(0,Math.min(100,75*current[key]/prior[key])),weight);
  }
  if (context && (volume || pace)) {
    const groups=[[],[]];
    for (const r of receipts) {
      const age=(today-Date.parse(purchaseDay(r.occurred_at)))/86400000;
      if (age>=0 && age<180 && Date.parse(r.occurred_at)<=now) groups[age<90?0:1].push(r);
    }
    const [recent,previous]=groups.map(rows=>observedPurchases(rows,context.mappings,now));
    const a=recent.windows.at(-1),b=previous.windows.at(-1);
    if (!a.unknown && !b.unknown && b.liters>0) add("Volume trend",Math.max(0,Math.min(100,75*a.liters/b.liters)),volume);
    const date=purchaseDay(new Date(now).toISOString());
    const target=monthPace(context.deals,recent.months.get(date.slice(0,7)),"",date).volume;
    if (target && Number(date.slice(-2))>=8) add("Estimated volume pace",Math.max(0,Math.min(100,75*target.value/target.expected)),pace);
  }
  if (!factors.length) return null;
  const sum=factors.reduce((n,f)=>n+f.weight,0);
  const score=Math.round(factors.reduce((n,f)=>n+f.value*f.weight,0)/sum);
  const growing=prior.net>0 && current.net>1.15*prior.net && current.orders>=prior.orders;
  const label=late>=3 && cadence.elapsed>=90?"Dormant":score<35?"At risk":score<60?"Needs attention":
    score>=80 && growing?"Growing":score>=75?"Healthy":"Stable";
  return {score,label,factors,confidence:cadence.confidence,date:purchaseDay(new Date(now).toISOString())};
}

function healthReport(health) {
  if (!health) return '<p class="small">Customer health · Insufficient data</p>';
  return `<details id="customerHealth"><summary>Customer health · ${health.label} · ${health.score}/100</summary>
    <p>${health.date} · ${health.confidence} confidence · Based on imported sales</p>
    <p>Recency compares days since purchase with the typical interval. Trends compare consecutive 90-day periods. Volume pace uses the elapsed share of the current month after the first week.</p>
    ${health.factors.map(f=>`<p>${f.name} · ${Math.round(f.value)}/100 · weight ${f.weight}</p>`).join("")}
    <p class="small">Check seasonality, closures and open orders before acting. Manual status stays unchanged.</p></details>`;
}

function monthPace(deals,actual,currency,day) {
  const [year,month,date]=day.split("-").map(Number);
  const elapsed=date/new Date(Date.UTC(year,month,0)).getUTCDate();
  const active=deals.filter(d=>!["lost","dormant"].includes(d.stage));
  const volume=active.reduce((sum,d)=>sum+d.est_liters_month,0);
  const target=active.reduce((sum,d)=>sum+Math.round(d.value*100),0);
  const mixed=active.some(d=>d.value && d.currency && d.currency!==currency);
  function metric(goal,value) {
    if (!(goal>0)) return null;
    return {goal,value,achieved:value/goal*100,expected:goal*elapsed,remaining:Math.max(0,goal-value)};
  }
  return {elapsed,active,mixed,revenue:mixed?null:metric(target,actual?.net||0),
    volume:actual?.unknown?null:metric(volume,actual?.liters||0)};
}

function historicalPace(deals,months,today,currency) {
  const histories=deals.map(d=>JSON.parse(d.estimate_history||"[]").reverse());
  const result=[];
  for (const [month,actual] of months) {
    if (month>=today.slice(0,7)) continue;
    const targets=histories.map(rows=>rows.find(r=>r.day<month+"-01"));
    if (targets.some((t,i)=>!t || t.account!==deals[i].account)) continue;
    const {volume,revenue}=monthPace(targets,actual,currency,month+"-01");
    if (volume || revenue) result.push({month,volume,revenue});
  }
  return result;
}
function paceReport(deals,months) {
  const day=purchaseDay(new Date().toISOString());
  const actual=months.get(day.slice(0,7));
  const {elapsed,active,mixed,revenue,volume}=monthPace(deals,actual,STATUS.currency,day);
  const metric=(label,m,format)=>m?`<p><strong>${label}</strong> · ${format(m.value)} of ${format(m.goal)} (${m.achieved.toFixed(0)}%)
    <br>Expected through today ${format(m.expected)} · remaining ${format(m.remaining)}</p>`:"";
  const past=historicalPace(deals,months,day,STATUS.currency);
  const delta=m=>m?(m.achieved-100).toFixed(0)+"%":"—";
  return `<details id="monthPace"><summary>Month to date · ${day.slice(0,7)} · ${(elapsed*100).toFixed(0)}% of days</summary>
    <p class="small">Current estimates for all deals except dormant and lost. Pace assumes even daily demand. Actuals use imported POS sales after refunds.</p>
    ${metric("Volume",volume,n=>n.toFixed(2)+" L")}
    ${metric("Revenue",revenue,n=>esc(STATUS.currency)+" "+(n/100).toFixed(2))}
    ${mixed?"<p>Revenue comparison unavailable across different currencies.</p>":""}
    ${actual?.unknown?"<p>Volume comparison unavailable until receipt mapping is complete.</p>":""}
    ${past.length?`<h3>Completed months · variance from opening estimates</h3>
      ${past.map(r=>`<p>${r.month} · Volume ${delta(r.volume)} · Revenue ${delta(r.revenue)}</p>`).join("")}`:""}
    ${active.map(d=>`<p>${esc(d.title)} · ${esc(fmtMoney(d.value,d.currency||STATUS.currency))} · ${d.est_liters_month} L</p>`).join("")}
  </details>`;
}

function seasonalSales(months,summary) {
  const current=purchaseDay(new Date().toISOString()).slice(0,7);
  const groups=new Map();
  for (const [key,row] of months) {
    if (key>=current) continue;
    const month=key.slice(-2);
    if (!groups.has(month)) groups.set(month,[]);
    groups.get(month).push(row);
  }
  const repeated=[...groups.keys()].sort().filter(month=>groups.get(month).length>=2);
  if (!repeated.length) return '<p>Seasonality requires the same calendar month in two completed years of observations.</p>';
  return '<details id="seasonalSales"><summary>Seasonality by calendar month</summary><p>Average per observed month. Missing months are omitted. Check import coverage before comparing.</p>'+
    repeated.map(month=>{
      const rows=groups.get(month);
      const mean=field=>rows.reduce((sum,r)=>sum+r[field],0)/rows.length;
      const label=new Date("2000-"+month+"-01T12:00:00Z").toLocaleString("en",{month:"long",timeZone:"UTC"});
      return `<p>${label} · ${rows.length} years · ${summary({net:Math.round(mean("net")),liters:mean("liters"),unknown:mean("unknown")})}</p>`;
    }).join("")+"</details>";
}

function purchaseReport(receipts,mappings,deals) {
  const {windows,months,preferences}=observedPurchases(receipts,mappings);
  const money=c=>esc(STATUS.currency)+" "+(c/100).toFixed(2);
  const summary=r=>`${money(r.net)} net · ${r.liters.toFixed(2)} L${r.unknown?" (partial)":""}`;
  const total=windows.at(-1);
  const peak=Math.max(1,...Array.from(months.values(),r=>Math.abs(r.net)));
  return `${paceReport(deals,months)}<details id="purchaseReport"><summary>Purchase totals and monthly receipts</summary>
    <p class="small">Imported POS history only. Revenue includes refunds. Volume covers mapped beer only. Commitments and quotes are separate.</p>
    ${windows.map((r,i)=>`<p><strong>${["30 days","60 days","90 days","365 days","All imported"][i]}</strong> · ${summary(r)} · ${r.orders} ${r.orders===1?"order":"orders"}</p>`).join("")}
    <p>Refunds · ${money(total.refunds)} · Average sale before refunds · ${total.orders?money(Math.round(total.gross/total.orders)):"—"}</p>
    ${preferences.slice(0,5).map(p=>`<p>${esc(p.name)} · ${esc(formats[p.pack])} · ${p.receipts.size} purchase receipts · ${p.liters.toFixed(2)} L net</p>`).join("")}
    ${[...months.keys()].sort().reverse().map(key=>{
      const r=months.get(key);
      return `<details><summary>${key} · ${summary(r)}</summary>
        ${r.items.map(x=>`<p>${x.day} · ${esc(x.ref)} · ${money(x.cents)} · ${x.liters.toFixed(2)} L${x.unknown?" (partial)":""}</p>`).join("")}</details>
        <div class="sale-bar" aria-hidden="true"><div><i style="width:${Math.abs(r.net)/peak*100}%;background:${r.net<0?"#b34737":"#16766a"}"></i></div></div>`;
    }).join("")}
    <p>Average volume per sale before refunds · ${total.orders&&!total.unknown?(total.saleLiters/total.orders).toFixed(2)+" L":"Unavailable"}</p>
    ${seasonalSales(months,summary)}</details>`;
}

function visitBrief(account,receipts,mappings,cadence,balances,consistent) {
  const sales=receipts.filter(r=>r.amount>0 && Date.parse(r.occurred_at)<=Date.now());
  const orders=balances?.items?.filter(r=>r.account===account);
  const blocked=!orders || orders.some(r=>r.remaining>0);
  const recent=sales.slice(0,6);
  const favorite=observedPurchases(recent,mappings).preferences.find(p=>p.receipts.size>=2);
  const estimate=cadence && !cadence.seasonal && consistent && !blocked ? expectedOrder(sales,cadence,mappings,7):null;
  return `<details id="visitBrief"><summary>Prepare for visit</summary>
    ${orders?wholesalePanel(orders,[{id:account,name:"Review order"}]):"<p>Check open commitments with a manager.</p>"}
    <p>${blocked?"Confirm outstanding deliveries before offering additional stock.":estimate?
      "Confirm the next order around "+cadence.expected+" · "+cadence.confidence+" confidence"+(estimate.liters===null?"":" · typical "+estimate.liters.toFixed(1)+" L"):
      "Ask about current stock and the next delivery date."}</p>
    ${favorite?`<p>Ask about ${esc(favorite.name)} · ${esc(formats[favorite.pack])} on ${favorite.receipts.size} of the last ${recent.length} sales. Confirm availability before quoting.</p>`:""}
    ${recent.slice(0,3).map(r=>`<p>${purchaseDay(r.occurred_at)} · ${esc(fmtMoney(r.amount))}</p>`).join("")}
    <p>Use Log activity to record the outcome and next follow-up.</p></details>`;
}

async function productHistory(account) {
  const snapshot=await salesSnapshot();
  const filter = pb.filter("account = {:account}",{account});
  const [products, events, receipts, mappings, deals, balances] = await Promise.all([
    pb.collection("products").getFullList({sort:"name"}),
    pb.collection("product_events").getFullList({filter,sort:"-created"}),
    pb.collection("touches").getFullList({filter:filter+" && source = 'loyverse' && type = 'order'",sort:"-occurred_at",fields:"id,external_id,pos_lines,occurred_at,amount"}),
    variantLookup(),
    pb.collection("deals").getFullList({filter,fields:"account,title,stage,currency,value,est_liters_month,estimate_history"}),
    api("/v1/orders",{method:"POST",body:{kind:"attention",account}}).catch(()=>null),
  ]);
  const eligible = products.filter(p=>p.active);
  const admin = pb.authStore.record.role === "administrator";
  const quotes = events.filter(e=>e.kind==="quote");
  const purchases = receipts.flatMap(r=>{
    let lines;
    try { lines = JSON.parse(r.pos_lines); } catch (_) { return []; }
    return Array.isArray(lines) ? lines.filter(Boolean).map(line=>{
      const mapped=mappings.find(line.variant,purchaseDay(r.occurred_at));
      const format=mapped ? formats[mapped.pack] : "Unmapped";
      const liters=mapped?.milliliters && Number.isFinite(line.quantity) ? " · "+(mapped.milliliters*line.quantity/1000).toFixed(3)+" L" : "";
      return `<p>${esc(fmtDate(r.occurred_at))} · ${esc(line.quantity)} × ${esc(line.name)} · ${esc(line.currency)} ${esc(line.unit ?? "—")} ${esc(format+liters)}</p>`;
    }) : [];
  });
  const consistent=snapshot && snapshot===await salesSnapshot();
  const cadence = purchaseCadence(receipts);
  const dlg = openDialog(`<h2>${tr("Product history")}</h2>
    ${consistent?"":'<p role="alert">Sync incomplete or unverified. Treat purchase estimates as provisional.</p>'}
    ${visitBrief(account,receipts,mappings,cadence,balances,consistent)}
    ${healthReport(customerHealth(receipts,cadence,STATUS.health_weights,Date.now(),{mappings,deals}))}
    ${purchaseReport(receipts,mappings,deals)}
    <section aria-label="Purchase frequency"><h3>Observed POS purchases</h3>
    ${cadence ? `<p>Typical interval ${cadence.typical} days · last purchase ${cadence.elapsed} days ago · ${cadence.confidence} confidence</p>
    ${cadence.seasonal?"<p>Possible seasonal closure. The same month had no orders in both prior years despite adjacent purchases. Excluded from projected reorder totals.</p>":""}
    ${cadence.drift?"<p>Ordering interval changed by at least 50%. Confirm the ordering schedule.</p>":""}
    <p>Estimated reorder around ${cadence.expected}${cadence.overdue ? " · "+cadence.overdue+" days overdue" : ""}</p>
    <p class="small muted">${cadence.count} purchase days · average interval ${cadence.average.toFixed(1)} days · mean deviation from median ${cadence.variability.toFixed(1)} days. Check open orders and stock before contacting.</p>` :
    "At least four distinct purchase days are needed to estimate an interval."}
    ${cadence?`<label>Reorder window<select id="reorderWindow">${options([7,14,21,30,60].map(n=>[String(n),n+" days"]))}</select></label><div id="reorderEvidence" aria-live="polite"></div>`:""}</section>
    ${admin && quotes.length ? `<details id="wholesale"><summary>${tr("Wholesale")}</summary>
      <select aria-label="${tr("Quote")}" id="whQuote">${options(quotes.map(q=>[q.id,q.product_name+" × "+q.quantity+" · "+q.id]))}</select>
      <select id="whState">${options([["potential",tr("Potential")],["committed",tr("Committed")],["fulfilled",tr("Fulfilled")],["cancelled",tr("Cancelled")]])}</select>
      <label>${tr("Receipt")}<input id="whReceipt" maxlength="100"></label>
      <button type="button" id="whSave">${tr("Save")}</button><button type="button" id="whRefresh">${tr("Refresh")}</button>
      <div id="whStatus" role="status"></div></details>` : ""}
    ${events.map(e=>`<p>${esc(fmtDate(e.created))} · ${esc(tr(e.kind))} · ${e.quantity} × ${esc(e.product_name)} (${esc(tr(e.pack))}) · ${esc(e.currency)} ${(e.total_minor/100).toFixed(2)}</p>`).join("")}
    ${purchases.join("")}
    <form class="form"><label>${tr("Products")}<select required name="product">${options(eligible.map(p=>[p.id,p.name+" · "+tr(p.pack)]))}</select></label>
    <label>${tr("Type")}<select name="kind">${options([["quote",tr("Quote")],["tap_on",tr("Tap on")],["tap_off",tr("Tap off")]])}</select></label>
    <label>${tr("Quantity")}<input required type="number" min="1" step="1" name="quantity" value="1"></label>
    <label>${tr("Currency")}<select name="currency"><option>CRC</option><option>USD</option></select></label>
    <button type="button" data-close>${tr("Close")}</button><button type="submit" class="btn" ${eligible.length ? "" : "disabled"}>${tr("Save")}</button></form>`, async data=>{
      const result = await api("/product-events",{method:"POST",body:{...data,account}});
      toast(data.currency+" "+(result.total_minor/100).toFixed(2));
    });
  if (cadence) {
    const select=$("#reorderWindow",dlg);
    select.onchange=()=>{
      const {order,likely}=reorderEvidence(receipts,cadence,mappings,Number(select.value));
      $("#reorderEvidence",dlg).innerHTML=`<p>${order.examples>=5?order.within+" of "+order.examples+" comparable intervals ended within this window.":"Too few comparable intervals to estimate likelihood."}</p>
        ${likely.map(p=>`<p>${esc(p.mapping.product_name)} · ${p.quantity} × ${esc(formats[p.mapping.pack])} · ${p.frequency} of ${p.days} recent purchase days</p>`).join("")}
        <p class="small">Historical patterns only. Check substitutions, closures, commitments and supply.</p>`;
    };
    select.onchange();
  }
  for (const button of $$("#wholesale button",dlg)) button.onclick = () => busy(button,async()=>{
    const id = $("#whQuote",dlg).value;
    const body = button.id === "whSave" ? {id,state:$("#whState",dlg).value,receipt:$("#whReceipt",dlg).value} : {};
    const result = await api("/v1/wholesale",{method:"POST",body});
    const status = $("#whStatus",dlg);
    status.textContent = "BrewForecast · "+tr(result.status);
    if (!result.data) return;
    const data = result.data;
    const demand = data.demand.find(row=>row.event_id===id);
    const rows = [
      ...(data.allocation||[]).map(s=>s.name+" · "+s.stock_type+
        " · Physical "+(s.volume_ml ?? "unknown")+" ml · Reserved "+s.reserved_ml+" ml · "+
        (s.available_ml===null?"Availability unverified":s.shortfall_ml?"Shortfall "+s.shortfall_ml+" ml":"Available "+s.available_ml+" ml")),
      ...(!data.allocation?["Allocation unavailable. Check stock mappings and commitments."]:[]),
      ...data.schedule.map(b=>tr("Schedule")+" · #"+b.beer_id+" · "+b.ready_date),
      ...data.capacity.map(c=>tr("Capacity")+" · "+c.kind+" · "+c.capacity_ml+" ml"),
    ];
    if (demand) rows.unshift(tr(demand.state)+" · "+demand.committed_ml+" ml");
    for (const line of rows) {
      const p = document.createElement("p");
      p.textContent = line;
      status.append(p);
    }
  });
}

// ---------------------------------------------------------------- wholesale order management
route("orders", async account => {
  const user=pb.authStore.record;
  if (!["administrator","manager"].includes(user.role)) {
    app.innerHTML=`<h1>${tr("Wholesale orders")}</h1><p role="alert">${tr("Manager access required")}</p>`;return;
  }
  const quotes=await pb.collection("product_events").getFullList({filter:pb.filter("account = {:account} && kind = 'quote'",{account}),sort:"-created"});
  app.innerHTML=`<div class="page-head"><h1>${tr("Wholesale orders")}</h1><a href="#/account/${esc(account)}" class="btn">${tr("Back")}</a></div>
    <section class="panel">${quotes.length ? `<label>${tr("Order quote")}<select id="orderQuote" aria-label="${tr("Order quote")}">${options(quotes.map(q=>[q.id,q.product_name+" × "+q.quantity+" · "+q.currency+" "+(q.total_minor/100).toFixed(2)]))}</select></label><div id="orderView"></div>` : `<p>${tr("No quotes for this account.")}</p>`}</section>`;
  if (!quotes.length) return;
  let pending=null;
  const send=body=>api("/v1/orders",{method:"POST",body});
  const draw=async()=>{
    const q=quotes.find(q=>q.id===$("#orderQuote").value);
    const s=await send({quote:q.id,kind:"status"});
    const view=$("#orderView");
    if(s.status==="disabled") {view.innerHTML=`<p role="status">${tr("Wholesale orders are disabled.")}</p>`;return;}
    const money=n=>esc(q.currency)+" "+(n/100).toFixed(2);
    view.innerHTML=`<div role="status" class="panel">
      <p>${tr("Committed")}: ${s.committed} · ${tr("Fulfilled")}: ${s.delivered} · ${tr("Cancelled")}: ${s.cancelled} · ${tr("Outstanding units")}: ${s.remaining}</p>
      <p>${tr("Requested delivery date")}: ${esc(s.delivery_date||"—")}</p>
      <p>${tr("Deposit balance")}: ${money(s.deposit_minor)} · ${tr("Refunds")}: ${money(s.refunded_minor)}</p>
      <p>Paid / Pagado: ${money(s.paid_minor)} · Due / Por cobrar: ${money(s.due_minor)} · Held / En garantía: ${money(s.held_minor)}</p>
      <p>${tr("Overdue kegs")}: ${esc(s.overdue.join(", ") || "—")}</p>
      <ul>${s.assets.map(x=>`<li>${esc(x.id)} · ${esc(x.due)} · ${money(x.deposit_minor)} · ${x.returned?tr("Returned"):tr("In custody")}</li>`).join("")}</ul></div>
      <p>${tr("Confirm receipt in Loyverse before recording a delivery or refund.")}</p>
      <form id="orderEvent" class="form">
        <label>${tr("Order action")}<select name="kind" aria-label="${tr("Order action")}">${options(s.committed ? [...s.conflicts.map(id=>["replace:"+id,"Reconcile / Conciliar "+id]),...(s.remaining>0?[["delivery_date",tr("Set delivery date")]]:[]),["deliver",tr("Record delivery")],["cancel",tr("Cancel remaining units")],["refund",tr("Record refund")],["return",tr("Record keg return")],["payment","Payment / Pago"],["collect","Collect deposit / Cobrar depósito"],["release","Refund deposit / Devolver depósito"]] : [["commit",tr("Commit order")]])}</select></label>
        <label>${tr("Quantity")}<input name="quantity" type="number" min="1" step="1" value="${s.committed?1:q.quantity}"></label>
        <label>${tr("Receipt")}<input name="receipt" maxlength="100"></label>
        <label>${tr("Keg ID")}<input name="asset" maxlength="80"></label>
        <label>${tr("Requested delivery date")}<input name="delivery_date" type="date" value="${esc(s.delivery_date||"")}"></label>
        <label>${tr("Return due date")}<input name="due" type="date"></label>
        <label>${tr("Deposit amount")} (${esc(q.currency)})<input name="deposit" type="number" min="0" step=".01"></label>
        <label>Settlement reference / Referencia de pago<input name="reference" maxlength="80"></label>
        <label>Settlement amount / Importe (${esc(q.currency)})<input name="settlement" type="number" min="0" step=".01"></label>
        <label>${tr("Refund amount")} (${esc(q.currency)})<input name="refund" type="number" min="0" step=".01"></label>
        <button type="submit" class="btn btn-primary">${tr("Save")}</button>
      </form><button id="orderRetry" class="btn" hidden>${tr("Retry pending order event")}</button><p id="orderPending" role="status"></p>
      <h2>${tr("Order history")}</h2><ol>${s.history.map(e=>`<li>${esc(tr(e.kind))} · ${esc(e.quantity)} · ${esc(e.previous||"")} ${esc(e.receipt)} ${esc(e.asset)} ${esc(e.delivery_date||"")} · ${money(e.amount_minor)} · ${esc(e.actor)}</li>`).join("")}</ol>`;
    const transmit=async()=>{
      const form=$("#orderEvent");
      for(const el of form.elements) el.disabled=true;
      $("#orderQuote").disabled=true;$("#orderRetry").disabled=true;
      try {await send(pending);pending=null;$("#orderQuote").disabled=false;toast(tr("Order event recorded"));await draw();}
      catch (_) {$("#orderPending").textContent=tr("Order event pending. Retry with the same key.");$("#orderRetry").hidden=false;$("#orderRetry").disabled=false;}
    };
    $("#orderEvent").onsubmit=async e=>{
      e.preventDefault();
      const data=formData(e.currentTarget);
      const body={quote:q.id,key:crypto.randomUUID(),kind:data.kind};
      if(data.kind.startsWith("replace:")) {
        Object.assign(body,{kind:"reconcile",previous:data.kind.slice(8),receipt:data.receipt});
      }
      if(["commit","deliver","cancel"].includes(data.kind)) body.quantity=data.quantity;
      if(["commit","delivery_date"].includes(data.kind)) body.delivery_date=data.delivery_date;
      if(["deliver","refund"].includes(data.kind)) body.receipt=data.receipt;
      if(data.kind==="deliver" && q.pack==="sixtel") Object.assign(body,{asset:data.asset,due:data.due,deposit_minor:Math.round((data.deposit||0)*100)});
      if(data.kind==="return") body.asset=data.asset;
      if(["payment","collect","release"].includes(data.kind)) {
        body.receipt=data.reference;
        body.amount_minor=Math.round((data.settlement||0)*100);
        if(data.kind!=="payment") body.asset=data.asset;
      }
      if(data.kind==="refund") body.amount_minor=Math.round((data.refund||0)*100);
      pending=body;await transmit();
    };
    $("#orderRetry").onclick=transmit;
  };
  $("#orderQuote").onchange=draw;
  await draw();
});

route("account", async (id) => {
  const [a, contacts, deals, touches] = await Promise.all([
    pb.collection("accounts").getOne(id),
    pb.collection("contacts").getFullList({ filter: pb.filter("account = {:id}", { id }), sort: "-is_primary,name" }),
    pb.collection("deals").getFullList({ filter: pb.filter("account = {:id}", { id }), sort: "-updated" }),
    pb.collection("touches").getList(1, 100, { filter: pb.filter("account = {:id}", { id }), sort: "-occurred_at", expand: "contact,user" }),
  ]);

  app.innerHTML = `
    <div class="page-head">
      <div>
        <h1>${esc(a.name)}</h1>
        <p>${esc([a.type, a.area].filter(Boolean).join(" · "))}${a.next_followup_at ? ` · <span class="${isOverdue(a.next_followup_at) ? "due" : ""}">${tr("Follow up")} ${esc(fmtDateTime(a.next_followup_at))}</span>` : ""}</p>
      </div>
      <div class="row">
        <button class="btn" id="history">${tr("Product history")}</button>
        ${["administrator","manager"].includes(pb.authStore.record.role) ? `<a class="btn" href="#/orders/${esc(a.id)}">${tr("Wholesale orders")}</a>` : ""}
        <button class="btn" id="editAcc">${tr("Edit")}</button>
        <button class="btn btn-primary" id="logHere">${tr("Log activity")}</button>
      </div>
    </div>
    <div class="detail">
      <aside>
        <section class="panel">
          <h3>${tr("Details")}</h3>
          <dl class="kv">
            ${a.address ? `<dt>${tr("Address")}</dt><dd>${esc(a.address)}${a.maps_url ? ` <a href="${esc(a.maps_url)}" target="_blank" rel="noopener">${tr("Map")}</a>` : ""}</dd>` : ""}
            ${a.phone ? `<dt>${tr("Phone")}</dt><dd><a href="tel:${esc(a.phone)}">${esc(a.phone)}</a> · <a href="${esc(waLink(a.phone))}" target="_blank" rel="noopener">WhatsApp</a></dd>` : ""}
            ${a.website ? `<dt>${tr("Website")}</dt><dd><a href="${esc(a.website)}" target="_blank" rel="noopener">${esc(a.website.replace(/^https?:\/\//, ""))}</a></dd>` : ""}
            <dt>${tr("Orders (12 mo)")}</dt><dd>${a.order_count ? `${a.order_count} · ${esc(fmtMoney(a.order_total))} · last ${esc(fmtDate(a.last_order_at))}` : tr("None recorded")}</dd>
            <dt>Loyverse</dt><dd>${a.pos_customer_id ? `${tr("Linked")} <button class="btn btn-sm" id="posRefresh">Refresh receipts</button> <button class="btn btn-sm" id="unlinkSq">${tr("Unlink")}</button>` : `<button class="btn btn-sm" id="linkSq">${tr("Link customer")}</button>`}</dd>
          </dl>
          ${a.notes ? `<p style="white-space:pre-wrap;margin:12px 0 0">${esc(a.notes)}</p>` : ""}
        </section>
        <section class="panel">
          <div class="row" style="justify-content:space-between"><h3>${tr("Contacts")}</h3><button class="btn btn-sm" id="addContact">${tr("Add contact")}</button></div>
          ${contacts.map((c) => `
            <div class="contact">
              <div class="row" style="justify-content:space-between">
                <strong>${esc(c.name)}${c.is_primary ? " ★" : ""}</strong>
                <span class="row"><button class="btn btn-sm" data-edit-contact="${c.id}">${tr("Edit")}</button></span>
              </div>
              ${c.role ? `<div class="small muted">${esc(c.role)}</div>` : ""}
              <div class="small">
                ${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a><br>` : ""}
                ${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a> ` : ""}
                ${c.whatsapp || c.phone ? `<a href="${esc(waLink(c.whatsapp || c.phone))}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
              </div>
            </div>`).join("") || `<p class="muted small">${tr("Add a contact with an email address so Gmail threads are logged here automatically.")}</p>`}
        </section>
        <section class="panel">
          <div class="row" style="justify-content:space-between"><h3>${tr("Deals")}</h3><button class="btn btn-sm" id="addDeal">${tr("Add deal")}</button></div>
          ${deals.map((d) => `
            <div class="contact">
              <div class="row" style="justify-content:space-between">
                <span><span class="stage-pill" style="${stageStyle(d.stage)}">${STAGE_LABEL[d.stage]}</span> ${esc(d.title || "")}</span>
                <button class="btn btn-sm" data-edit-deal="${d.id}">${tr("Edit")}</button>
              </div>
              <div class="small muted">${[d.value ? fmtMoney(d.value, d.currency || STATUS.currency) : "", d.est_liters_month ? d.est_liters_month + " L/mo" : "", d.next_step ? tr("Next: ") + d.next_step : ""].filter(Boolean).map(esc).join(" · ")}</div>
              ${d.stage === "lost" && d.lost_reason ? `<div class="small muted">${tr("Lost:")} ${esc(d.lost_reason)}</div>` : ""}
            </div>`).join("") || `<p class="muted small">${tr("No deals yet.")}</p>`}
        </section>
      </aside>
      <section class="panel">
        <h3>${tr("Activity")}</h3>
        <ul class="timeline">
          ${touches.items.map((t) => `
            <li>
              <div class="t-type">${esc(TOUCH_LABEL[t.type] || t.type)}<span class="dir">${t.direction === "in" ? tr("from them") : t.direction === "out" ? tr("from us") : ""}${t.source && t.source !== "manual" ? " · " + esc(t.source) : ""}</span></div>
              <div>
                <div class="t-when">${esc(fmtDateTime(t.occurred_at))}${t.expand?.contact ? " · " + esc(t.expand.contact.name) : ""}${t.expand?.user ? " · " + esc(t.expand.user.name || t.expand.user.email) : ""}</div>
                <div style="white-space:pre-wrap">${t.type === "order" && t.amount ? "<strong>" + esc(fmtMoney(t.amount)) + "</strong> " : ""}${esc(t.summary || "")}</div>
                ${t.next_followup_at ? `<div class="small muted">${tr("Follow-up set for")} ${esc(fmtDateTime(t.next_followup_at))}</div>` : ""}
                <div class="row small">
                  ${t.link ? `<a href="${esc(t.link)}" target="_blank" rel="noopener">${tr("Open in Gmail")}</a>` : ""}
                  ${t.source === "manual" ? `<button class="btn btn-sm btn-danger" data-del-touch="${t.id}">${tr("Delete")}</button>` : ""}
                </div>
              </div>
            </li>`).join("") || `<li><div></div><div class="muted">${tr("No activity yet. Log your first visit, call or tasting.")}</div></li>`}
        </ul>
      </section>
    </div>`;

  const reload = () => render();
  $("#logHere").addEventListener("click", () => touchDialog(id, reload));
  $("#history").onclick = () => busy($("#history"), () => productHistory(id));
  $("#editAcc").addEventListener("click", () => accountDialog(a, reload));
  $("#addContact").addEventListener("click", () => contactDialog(id, null, reload));
  $$("[data-edit-contact]").forEach((b) => b.addEventListener("click", () => contactDialog(id, contacts.find((c) => c.id === b.dataset.editContact), reload)));
  $("#addDeal").addEventListener("click", () => dealDialog(id, null, reload));
  $$("[data-edit-deal]").forEach((b) => b.addEventListener("click", () => dealDialog(id, deals.find((d) => d.id === b.dataset.editDeal), reload)));
  $$("[data-del-touch]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm(tr("Delete this activity?"))) return;
    await busy(b, () => pb.collection("touches").delete(b.dataset.delTouch));
    toast(tr("Activity deleted")); reload();
  }));
  const link = $("#linkSq");
  if (link) link.addEventListener("click", () => posLinkDialog(a, reload));
  const unlink = $("#unlinkSq");
  if ($("#posRefresh")) $("#posRefresh").onclick=async()=>{await busy($("#posRefresh"),()=>api("/sync/pos",{method:"POST",body:{account:id}}));reload();};
  if (unlink) unlink.addEventListener("click", async () => { await busy(unlink, () => posDirectory([{id:a.pos_customer_id,owner:id,action:"unlink"}])); toast(tr("Loyverse customer unlinked")); reload(); });
});

// ---------------------------------------------------------------- dialogs
async function touchDialog(accountId, done) {
  let accountPicker = "";
  let contacts = [], deals = [];
  if (!accountId) {
    const accts = await pb.collection("accounts").getFullList({ sort: "name", fields: "id,name,area" });
    if (!accts.length) return toast(tr("Add an account first."), true);
    accountPicker = `<label>${tr("Account")}<select name="account" id="tAcc" required>${accts.map((a) => `<option value="${a.id}">${esc(a.name)}${a.area ? " — " + esc(a.area) : ""}</option>`).join("")}</select></label>`;
    accountId = accts[0].id;
  }
  const loadRefs = async (aid) => {
    [contacts, deals] = await Promise.all([
      pb.collection("contacts").getFullList({ filter: pb.filter("account = {:a}", { a: aid }), sort: "-is_primary,name" }),
      pb.collection("deals").getFullList({ filter: pb.filter("account = {:a} && stage != 'lost'", { a: aid }), sort: "-updated" }),
    ]);
  };
  await loadRefs(accountId);
  const refOpts = () => ({
    c: `<option value="">—</option>` + contacts.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(""),
    d: `<option value="">—</option>` + deals.map((d, i) => `<option value="${d.id}" ${i === 0 ? "selected" : ""}>${esc(STAGE_LABEL[d.stage])}: ${esc(d.title || "deal")}</option>`).join(""),
  });
  const o = refOpts();
  const dlg = openDialog(`
    <form class="form">
      <h2>${tr("Log activity")}</h2>
      ${accountPicker}
      <div class="grid-3">
        <label>${tr("Type")}<select name="type">${options(TOUCH_TYPES, "visit")}</select></label>
        <label>${tr("Direction")}<select name="direction"><option value="out">${tr("We reached out")}</option><option value="in">${tr("They reached out")}</option></select></label>
        <label>${tr("When")}<input type="datetime-local" name="occurred_at" value="${toLocalInput()}"></label>
      </div>
      <div class="grid-2">
        <label>${tr("Contact")}<select name="contact" id="tContact">${o.c}</select></label>
        <label>${tr("Deal")}<select name="deal" id="tDeal">${o.d}</select></label>
      </div>
      <label>${tr("What happened")}<textarea name="summary" placeholder="${tr("Met the owner, left samples of the IPA, wants a quote for 2 taps")}"></textarea></label>
      <label>${tr("Next follow-up")}<input type="datetime-local" name="next_followup_at"></label>
      <div class="chips" aria-label="Quick follow-up">
        ${[[2, tr("In 2 days")], [7, tr("In a week")], [14, tr("In 2 weeks")], [30, tr("In a month")]].map(([n, l]) => `<button type="button" class="chip" data-fu="${n}">${l}</button>`).join("")}
      </div>
      <div class="dlg-actions"><button type="button" class="btn" data-close>${tr("Cancel")}</button><button class="btn btn-primary" type="submit">${tr("Save activity")}</button></div>
    </form>`, async (data) => {
    if (!accountPicker) data.account = accountId;
    for (const k of ["contact", "deal", "next_followup_at"]) if (!data[k]) delete data[k];
    await pb.collection("touches").create(data);
    toast(tr("Activity saved"));
    done && done();
  });
  $$("[data-fu]", dlg).forEach((b) => b.addEventListener("click", () => {
    const d = new Date(); d.setDate(d.getDate() + Number(b.dataset.fu)); d.setHours(10, 0, 0, 0);
    $("[name=next_followup_at]", dlg).value = toLocalInput(d.toISOString());
  }));
  const sel = $("#tAcc", dlg);
  if (sel) sel.addEventListener("change", async () => {
    await loadRefs(sel.value);
    const o2 = refOpts();
    $("#tContact", dlg).innerHTML = o2.c;
    $("#tDeal", dlg).innerHTML = o2.d;
  });
}

function accountDialog(a, done) {
  a = a || {};
  openDialog(`
    <form class="form">
      <h2>${a.id ? tr("Edit account") : tr("New account")}</h2>
      <label>${tr("Name")}<input name="name" required value="${esc(a.name)}"></label>
      <div class="grid-2">
        <label>${tr("Type")}<select name="type">${options(ACCOUNT_TYPES.map((t) => [t, tr(t)]), a.type || "bar")}</select></label>
        <label>${tr("Area (canton / town)")}<input name="area" value="${esc(a.area)}"></label>
      </div>
      <label>${tr("Address")}<input name="address" value="${esc(a.address)}"></label>
      <div class="grid-2">
        <label>${tr("Phone")}<input name="phone" type="tel" value="${esc(a.phone)}"></label>
        <label>${tr("Website")}<input name="website" value="${esc(a.website)}"></label>
      </div>
      <label>${tr("Notes")}<textarea name="notes">${esc(a.notes)}</textarea></label>
      <div class="dlg-actions">
        ${a.id ? `<button type="button" class="btn btn-danger" id="delAcc" style="margin-right:auto">${tr("Delete account")}</button>` : ""}
        <button type="button" class="btn" data-close>${tr("Cancel")}</button>
        <button class="btn btn-primary" type="submit">${a.id ? tr("Save changes") : tr("Create account")}</button>
      </div>
    </form>`, async (data) => {
    const rec = a.id ? await pb.collection("accounts").update(a.id, data) : await pb.collection("accounts").create(data);
    if (!a.id) await pb.collection("deals").create({ account: rec.id, title: "Draft placement", stage: "prospect" });
    toast(a.id ? tr("Account saved") : tr("Account created"));
    done && done(rec);
  });
  const del = $("#delAcc");
  if (del) del.addEventListener("click", async () => {
    if (!confirm(spanish ? `¿Eliminar ${a.name} y sus contactos, oportunidades y actividad? No se puede deshacer.` : `Delete ${a.name} with its contacts, deals and activity? This cannot be undone.`)) return;
    await busy(del, () => pb.collection("accounts").delete(a.id));
    $("#dlg").close(); toast(tr("Account deleted")); location.hash = "#/accounts";
  });
}

function contactDialog(accountId, c, done) {
  c = c || {};
  openDialog(`
    <form class="form">
      <h2>${c.id ? tr("Edit contact") : tr("Add contact")}</h2>
      <div class="grid-2">
        <label>${tr("Name")}<input name="name" required value="${esc(c.name)}"></label>
        <label>${tr("Role")}<input name="role" placeholder="${tr("Owner, bar manager…")}" value="${esc(c.role)}"></label>
      </div>
      <label>${tr("Email")}<input name="email" type="email" value="${esc(c.email)}"></label>
      <div class="grid-2">
        <label>${tr("Phone")}<input name="phone" type="tel" value="${esc(c.phone)}"></label>
        <label>${tr("WhatsApp (if different)")}<input name="whatsapp" type="tel" value="${esc(c.whatsapp)}"></label>
      </div>
      <label class="row" style="display:flex"><input type="checkbox" name="is_primary" ${c.is_primary ? "checked" : ""} style="width:auto;min-height:0"> ${tr("Main contact")}</label>
      <div class="dlg-actions">
        ${c.id ? `<button type="button" class="btn btn-danger" id="delC" style="margin-right:auto">${tr("Delete")}</button>` : ""}
        <button type="button" class="btn" data-close>${tr("Cancel")}</button>
        <button class="btn btn-primary" type="submit">${tr("Save contact")}</button>
      </div>
    </form>`, async (data) => {
    data.account = accountId;
    if (c.id) await pb.collection("contacts").update(c.id, data); else await pb.collection("contacts").create(data);
    toast(tr("Contact saved")); done && done();
  });
  const del = $("#delC");
  if (del) del.addEventListener("click", async () => {
    if (!confirm(tr("Delete this contact?"))) return;
    await busy(del, () => pb.collection("contacts").delete(c.id));
    $("#dlg").close(); toast(tr("Contact deleted")); done && done();
  });
}

// Package sizes use US fluid ounces and US beer barrels; prices are in the selected currency.
const DEAL_PACKS=[["can12","12 oz cans",0.35488235475],["can16","16 oz cans",0.473176473],["sixtel","Sixtel (1/6 bbl)",19.557960884],["half_bbl","Half barrel (1/2 bbl)",58.673882652]];
async function dealDialog(accountId, d, done) {
  d = d || {};
  const saved=d.package_estimate ? JSON.parse(d.package_estimate) : {};
  const legacy=!!d.id && !d.package_estimate;
  let picker = "";
  if (!accountId) {
    const accts = await pb.collection("accounts").getFullList({ sort: "name", fields: "id,name" });
    if (!accts.length) return toast(tr("Add an account first."), true);
    picker = `<label>${tr("Account")}<select name="account">${accts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>`;
  }
  const dlg=openDialog(`
    <form class="form">
      <h2>${d.id ? tr("Edit deal") : tr("New deal")}</h2>
      ${picker}
      <div class="grid-2">
        <label>${tr("Title")}<input name="title" placeholder="${tr("2 taps, seasonal rotation")}" value="${esc(d.title)}"></label>
        <label>${tr("Stage")}<select name="stage">${options(STAGES, d.stage || "prospect")}</select></label>
      </div>
      <div class="grid-2">
        <label>${tr("Currency")}<select name="currency">${options([["CRC","CRC"],["USD","USD"]],d.currency || STATUS.currency)}</select></label>
      </div>
      ${legacy ? `<label class="row"><input id="dealUsePackages" type="checkbox" style="width:auto"> ${tr("Calculate from package quantities")}</label><p class="muted small">${tr("Existing manual estimate. Enable package calculation to replace it.")}</p>` : ""}
      <fieldset id="dealPackages" class="deal-packages" ${legacy?"disabled":""}>
        <legend>${tr("Monthly package estimate")}</legend>
        <p class="small muted">${tr("Enter quantities and prices in the selected currency. Totals are calculated automatically.")} ${tr("Changing currency does not convert prices.")}</p>
        <div class="deal-package-grid"><span>${tr("Package")}</span><span>${tr("Units per month")}</span><span>${tr("Unit selling price")}</span>
        ${DEAL_PACKS.map(([key,label])=>`<span>${tr(label)}</span><input type="number" min="0" max="1000000" step="1" id="qty_${key}" aria-label="${tr(label)} · ${tr("Units per month")}" value="${saved[key]?.quantity ?? 0}"><input type="number" min="0" max="10000000" step=".01" id="price_${key}" aria-label="${tr(label)} · ${tr("Unit selling price")}" value="${(saved[key]?.unit_minor ?? 0)/100}">`).join("")}</div>
        <div id="customFormats"></div>
        <button type="button" id="addFormat">Add custom package</button>
      </fieldset>
      <div class="grid-2" role="group" aria-label="${tr("Monthly package totals")}" aria-live="polite">
        <div>
          <label>${tr("Est. liters per month")}<input name="est_liters_month" type="number" min="0" step="any" value="${d.est_liters_month ?? ""}" ${legacy?"":"readonly"}></label>
          <p class="small muted" id="dealVolumeEquivalents" style="margin:6px 0 0"></p>
        </div>
        <label>${tr("Value per month")}<input name="value" type="number" min="0" step="any" value="${d.value ?? ""}" ${legacy?"":"readonly"}></label>
      </div>
      <label>${tr("Next step")}<input name="next_step" value="${esc(d.next_step)}"></label>
      <label>${tr("Next follow-up")}<input type="datetime-local" name="next_followup_at" value="${d.next_followup_at ? toLocalInput(d.next_followup_at) : ""}"></label>
      <label>${tr("Lost reason")}<input name="lost_reason" value="${esc(d.lost_reason)}"></label>
      <div class="dlg-actions">
        ${d.id ? `<button type="button" class="btn btn-danger" id="delD" style="margin-right:auto">${tr("Delete")}</button>` : ""}
        <button type="button" class="btn" data-close>${tr("Cancel")}</button>
        <button class="btn btn-primary" type="submit">${tr("Save deal")}</button>
      </div>
    </form>`, async (data) => {
    if (!$("#dealPackages").disabled) data.package_estimate=JSON.stringify(packageRows());
    if (accountId) data.account = accountId;
    if (d.id) await pb.collection("deals").update(d.id, data); else await pb.collection("deals").create(data);
    toast(tr("Deal saved")); done && done();
  });
  const form=$("form",dlg);
  const packField=$("#dealPackages",dlg);
  const custom=$("#customFormats",dlg), add=$("#addFormat",dlg);
  const appendFormat=(row={})=>{
    const box=document.createElement("fieldset");
    box.innerHTML=`<legend>Custom package</legend>
      <label>Beer and package<input required maxlength="60" data-label value="${esc(row.label)}"></label>
      <label>Milliliters per unit<input required type="number" min="1" max="1000000" data-ml value="${row.ml??""}"></label>
      <label>Monthly units<input required type="number" min="0" max="1000000" data-qty value="${row.quantity??0}"></label>
      <label>Price per unit<input required type="number" min="0" max="10000000" step=".01" data-price value="${(row.unit_minor??0)/100}"></label>
      <button type="button">Remove package</button>`;
    $("button",box).onclick=()=>{box.remove();add.disabled=false;refreshTotals();};
    custom.append(box);
    add.disabled=custom.children.length>=6;
    return box;
  };
  for(const row of saved.custom||[]) appendFormat(row);
  add.onclick=()=>$("input",appendFormat()).focus();
  const packageRows=()=>{
    const rows=Object.fromEntries(DEAL_PACKS.map(([key])=>[key,{
    quantity:Number($("#qty_"+key,dlg).value),
    unit_minor:Math.round(Number($("#price_"+key,dlg).value)*100),
  }]));
    if (custom.children.length) rows.custom=Array.from(custom.children,box=>({
      label:$("[data-label]",box).value.trim(),ml:Number($("[data-ml]",box).value),
      quantity:Number($("[data-qty]",box).value),unit_minor:Math.round(Number($("[data-price]",box).value)*100)
    }));
    return rows;
  };
  const refreshEquivalents=()=>{
    const liters=Math.max(0,Number(form.elements.est_liters_month.value)||0);
    $("#dealVolumeEquivalents",dlg).textContent=tr("Volume equivalents (approx.)")+": "+DEAL_PACKS.slice(0,3).map(([,label,volume],i)=> (liters/volume).toFixed(i===2?2:0)+" "+tr(label)).join(" · ");
  };
  const refreshTotals=()=>{
    if (packField.disabled) { refreshEquivalents(); return; }
    const rows=packageRows();
    const liters=DEAL_PACKS.reduce((sum,[key,,volume])=>sum+rows[key].quantity*volume,0)+(rows.custom||[]).reduce((sum,row)=>sum+row.quantity*row.ml/1000,0);
    const minor=Object.values(rows).flat().reduce((sum,row)=>sum+row.quantity*row.unit_minor,0);
    form.elements.est_liters_month.value=(Math.round(liters*100)/100).toFixed(2);
    form.elements.value.value=(minor/100).toFixed(2);
    refreshEquivalents();
  };
  packField.addEventListener("input",refreshTotals);
  form.elements.est_liters_month.addEventListener("input",refreshEquivalents);
  const toggle=$("#dealUsePackages",dlg);
  if (toggle) toggle.addEventListener("change",()=>{
    packField.disabled=!toggle.checked;
    form.elements.value.readOnly=toggle.checked;
    form.elements.est_liters_month.readOnly=toggle.checked;
    if (toggle.checked) refreshTotals();
    else { form.elements.value.value=d.value ?? ""; form.elements.est_liters_month.value=d.est_liters_month ?? ""; refreshEquivalents(); }
  });
  refreshTotals();
  const del = $("#delD");
  if (del) del.addEventListener("click", async () => {
    if (!confirm(tr("Delete this deal?"))) return;
    await busy(del, () => pb.collection("deals").delete(d.id));
    $("#dlg").close(); toast(tr("Deal deleted")); done && done();
  });
}

const posDirectory = (changes,refresh=false) => api("/pos/directory",{method:"POST",body:changes ? {changes} : {refresh}});
// Scope derived customer data to this review. Never persist it on shared devices.
function customerLookup(rows,names) {
  const text = new Map(rows.map(c=>[c,[c.label,c.email,c.phone,c.code,c.id,names.get(c.owner)].join(" ").toLowerCase()]));
  const orders = new Map();
  let previous, result;
  return (query,status,sort)=>{
    const key = JSON.stringify([query,status,sort]);
    if (key===previous) return result;
    if (!orders.has(sort)) {
      const compare = sort==="total_visits" ? (a,b)=>b.total_visits-a.total_visits
        : sort==="label" ? (a,b)=>a.label.localeCompare(b.label)
        : (a,b)=>b.last_visit.localeCompare(a.last_visit);
      orders.set(sort,rows.slice().sort(compare));
    }
    result = orders.get(sort).filter(c=>(status==="All" || status===c.status) && text.get(c).includes(query));
    previous = key;
    return result;
  };
}

async function customersView(refresh=false) {
  const {rows,accounts} = await busy($("#posDirectory")||$("#refreshCustomers"),()=>posDirectory(null,refresh===true));
  const names = new Map(accounts.map(a=>[a.id,a.name]));
  const lookup = customerLookup(rows,names);
  const selected = new Set();
  let page = 0;
  app.innerHTML = `<div class="page-head"><h1>Loyverse Customers</h1><button id="refreshCustomers" class="btn">Refresh from Loyverse</button><button class="btn" id="backAccounts">${tr("Accounts")}</button></div>
    <div class="toolbar"><input type="search" id="posSearch" aria-label="Search customers" placeholder="Name, email, phone, code">
    <select id="posStatus" aria-label="Status">${["All","Unlinked","Linked","Excluded","Potential duplicate"].map(x=>`<option>${x}</option>`).join("")}</select>
    <select id="posSort" aria-label="Sort"><option value="label">Name</option><option value="total_visits">Most visits</option><option value="last_visit">Latest visit</option></select></div>
    <div class="toolbar"><label><input type="checkbox" id="selectPage"> Select page</label><select id="posAction" aria-label="Action">
    <option value="import">Import as new</option><option value="link">Link or reassign</option><option value="exclude">Exclude</option><option value="restore">Reconsider</option></select>
    <select id="posTarget" aria-label="Destination account"><option value="">Choose account</option>${accounts.filter(a=>!a.customer).map(a=>`<option value="${a.id}">${esc(a.name)} · ${a.id}</option>`).join("")}</select>
    <button class="btn btn-primary" id="posPreview">Preview</button></div>
    <div id="posRows" class="list"></div><div class="row"><button id="posPrev">${tr("Previous")}</button><span id="posCount" aria-live="polite"></span><button id="posNext">${tr("Next")}</button></div>`;
  $("#refreshCustomers").onclick=()=>customersView(true);
  $("#backAccounts").onclick = render;
  function draw() {
    const query = $("#posSearch").value.toLowerCase(), status = $("#posStatus").value, sort = $("#posSort").value;
    const list = lookup(query,status,sort);
    const visible = list.slice(page*25,page*25+25);
    $("#posRows").innerHTML = visible.map(c=>`<label class="item"><input type="checkbox" data-pos="${esc(c.id)}" ${selected.has(c)?"checked":""}>
      <span><strong>${esc(c.label)}</strong> · ${c.status}<br>${esc([c.email,c.phone,c.code].filter(Boolean).join(" · "))}
      ${c.peers.length?"<br>Other Loyverse customers · "+esc(c.peers.join(", ")):""}
      <br>${c.matches.map(m=>esc(names.get(m.id)+" ("+m.id+") · "+m.confidence+" · "+m.reasons.join(", "))).join("<br>")}</span>
      <span>${esc(c.total_visits)} visits<br>${esc(c.last_visit || "No visit")}</span></label>`).join("");
    $("#posPrev").disabled = !page;
    $("#posNext").disabled = (page+1)*25>=list.length;
    $("#posCount").textContent = (page+1)+" / "+Math.max(1,Math.ceil(list.length/25))+" · "+list.length+" customers · "+selected.size+" selected";
    $("#selectPage").checked = !!visible.length && visible.every(c=>selected.has(c));
    const toggle = (c,on)=>on ? selected.add(c) : selected.delete(c);
    $("#selectPage").onchange = e=>{visible.forEach(c=>toggle(c,e.target.checked));draw();};
    $$("[data-pos]").forEach((box,i)=>box.onchange=()=>{toggle(visible[i],box.checked);draw();});
    const link = $("#posAction").value==="link";
    $("#posTarget").hidden = !link;
    $("#posPreview").disabled = !selected.size || (link && (selected.size!==1 || !$("#posTarget").value));
  }
  for (const id of ["posSearch","posStatus","posSort","posAction","posTarget"]) $("#"+id).oninput=()=>{page=0;draw();};
  $("#posPrev").onclick=()=>{page--;draw();};
  $("#posNext").onclick=()=>{page++;draw();};
  $("#posPreview").onclick=()=>{
    const action=$("#posAction").value,target=$("#posTarget").value;
    const changes=Array.from(selected,c=>({id:c.id,owner:c.owner,action,target,snapshot:JSON.stringify([c.label,c.email,c.phone,c.code,c.status,c.matches.map(m=>[m.id,m.reasons]),c.peers]),confirm:!!(c.matches.length||c.peers.length)}));
    openDialog(`<form class="form"><h2>${esc($("#posAction").selectedOptions[0].textContent)}</h2>
      ${Array.from(selected,c=>`<p>${esc(c.label)} · ${c.status} · ${esc(c.email)} ${esc(c.phone)}
        ${action==="link" ? esc((names.get(c.owner)||"Unlinked")+" → "+names.get(target)+" (move receipt history)") : ""}
        ${action==="import" && (c.matches.length||c.peers.length) ? '<label><input type="checkbox" required> Confirm separate account despite match</label>' : ""}</p>`).join("")}
      <div class="dlg-actions"><button type="button" data-close>${tr("Cancel")}</button><button type="submit" class="btn btn-primary">Confirm</button></div></form>`,
      async()=>{await posDirectory(changes);await customersView();});
  };
  draw();
}

function posLinkDialog(a, done) {
  const dlg = openDialog(`
    <form class="form">
      <h2>${tr("Link Loyverse customer")}</h2>
      <p class="muted" style="margin:0">${tr("Receipts in Loyverse with this customer attached will update order history and move the deal stage.")}</p>
      <div class="row"><input id="sqq" placeholder="${tr("Search by name, email, phone or code")}" value="${esc(a.name)}" style="flex:1"><button type="button" class="btn" id="sqgo">${tr("Search")}</button></div>
      <div class="list" id="sqres"><div class="empty">${tr("Search to see matches.")}</div></div>
      <div class="dlg-actions"><button type="button" class="btn" data-close>${tr("Close")}</button></div>
    </form>`);
  const go = async () => {
    const res = await busy($("#sqgo", dlg), () => api("/pos/customers?q=" + encodeURIComponent($("#sqq", dlg).value)));
    const match = c => c.label.trim().toLowerCase() === a.name.trim().toLowerCase() || (a.phone.replace(/\D/g,"").length >= 7 && c.phone.replace(/\D/g,"").endsWith(a.phone.replace(/\D/g,"")));
    res.sort((x,y) => Number(!!match(y)) - Number(!!match(x)));
    $("#sqres", dlg).innerHTML = res.map((c) => `
      <div class="item"><div><strong>${esc(c.label)}</strong> ${match(c) ? "✓" : ""}<div class="small muted">${esc([c.code, c.email, c.phone, c.total_visits ? c.total_visits + " visits" : ""].filter(Boolean).join(" · "))}</div></div>
      <div class="actions"><button type="button" class="btn btn-sm btn-primary" data-sq="${esc(c.id)}">${tr("Link")}</button></div></div>`).join("") || `<div class="empty">${tr("No matching customers. Add the customer in Loyverse Back Office → Customers first.")}</div>`;
    $$("[data-sq]", dlg).forEach((b) => b.addEventListener("click", async () => {
      await busy(b, () => posDirectory([{id:b.dataset.sq,action:"link",target:a.id}]));
      dlg.close(); toast(tr("Loyverse customer linked. Importing receipts…"));
      try { await api("/sync/pos", { method: "POST" }); } catch (e) { toast(errMsg(e), true); }
      done && done();
    }));
  };
  $("#sqgo", dlg).addEventListener("click", go);
  $("form", dlg).addEventListener("submit", (ev) => { ev.preventDefault(); go(); });
}

// ---------------------------------------------------------------- leads
route("leads", async (_, qs) => {
  await loadStatus();
  const p = STATUS.places || {};
  const status = qs.get("status") || "new";
  app.innerHTML = `
    <div class="page-head">
      <div><h1>${tr("Leads")}</h1><p>${tr("Find bars, restaurants and shops near you on Google Maps, then turn the good ones into accounts.")}</p></div>
    </div>
    <section class="panel" style="margin-bottom:16px">
      ${p.configured ? "" : envWarning(["GOOGLE_PLACES_API_KEY"], tr("search Google Maps for leads"))}
      <form id="lsForm" class="form">
        <div class="grid-2">
          <label>${tr("What")}<input id="lsWhat" placeholder="bar, restaurante, licorera…" required></label>
          <label>${tr("Where")}<input id="lsWhere" placeholder="Escazú, Heredia, Tamarindo…"></label>
        </div>
        <p id="biasNotice">${spanish?"La próxima búsqueda y sus páginas enviarán tu ubicación aproximada a Google Places.":"The next search and its pages will share your approximate location with Google Places."}</p>
        <div class="row"><button aria-describedby="biasNotice" class="btn" type="button" id="lsLocate">${tr("Search near my location")}</button><button class="btn" type="button" id="lsClearLocation" hidden>${tr("Clear location")}</button></div>
        <p class="small muted">${tr("Uses approximate device location for this search only. Google receives the approximate coordinates.")}</p><p id="lsLocationStatus" role="status"></p>
        <div class="chips">${LEAD_PRESETS.map((t) => `<button type="button" class="chip" data-preset="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        <div class="row">
          <button class="btn btn-primary" type="submit">${tr("Search Google Maps")}</button>
          <button class="btn" type="button" id="lsMore" hidden>${tr("Load 20 more")}</button>
          <span class="small muted" id="lsUsage" style="margin-left:auto">${p.search_used ?? 0} of ${p.search_limit ?? "—"} searches used in ${esc(p.month || "")}</span>
        </div>
        <div class="meter" aria-hidden="true"><span id="lsMeter" style="width:${Math.min(100, ((p.search_used || 0) / (p.search_limit || 1)) * 100)}%"></span></div>
      </form>
    </section>
    <div class="toolbar">
      <select id="lStatus" aria-label="${tr("Lead status")}">${options([["new", tr("New")], ["converted", tr("Converted")], ["dismissed", tr("Dismissed")]], status)}</select>
      <input id="lFilter" type="search" placeholder="${tr("Filter by name, area or type")}" aria-label="${tr("Filter leads")}">
    </div>
    <div class="list" id="llist"></div>`;

  let nextToken = "", lastQuery = "", bias = null, lastBias = null;
  let consent = 0;
  const control = $("#lsLocate");
  const current = attempt => attempt === consent && control === $("#lsLocate");
  const clearLocation = () => { consent++; bias = null; lastBias = null; nextToken = ""; $("#lsMore").hidden = true; $("#lsClearLocation").hidden = true; $("#lsLocationStatus").textContent = ""; };
  $("#lsClearLocation").onclick = clearLocation;
  $("#lsLocate").onclick = () => {
    clearLocation();
    const attempt = consent;
    $("#lsClearLocation").hidden = false;
    const unavailable = () => { if (current(attempt)) $("#lsLocationStatus").textContent = tr("Location unavailable. Enter an area instead."); };
    if (!navigator.geolocation) return unavailable();
    navigator.geolocation.getCurrentPosition(pos => {
      if (!current(attempt)) return;
      bias = {lat: Math.round(pos.coords.latitude * 100) / 100, lng: Math.round(pos.coords.longitude * 100) / 100};
      $("#lsLocationStatus").textContent = tr("Location ready for this search.");
      $("#lsClearLocation").hidden = false;
    }, unavailable, {enableHighAccuracy:false, timeout:10000, maximumAge:0});
  };
  const load = async () => {
    const st = $("#lStatus").value;
    const q = $("#lFilter").value.trim();
    const parts = [pb.filter("status = {:s}", { s: st })];
    if (q) parts.push(pb.filter("(name ~ {:q} || area ~ {:q} || primary_type ~ {:q} || address ~ {:q})", { q }));
    const res = await pb.collection("leads").getList(1, 200, { filter: parts.join(" && "), sort: "-created" });
    $("#llist").innerHTML = res.items.map((l) => `
      <div class="item">
        <div>
          <strong>${esc(l.name)}</strong> <span class="small muted">${esc((l.primary_type || "").replace(/_/g, " "))}</span>
          <div class="small muted">${esc(l.address)}</div>
          <div class="small row">
            ${l.maps_url ? `<a href="${esc(l.maps_url)}" target="_blank" rel="noopener">${tr("Map")}</a>` : ""}
            ${l.phone ? `<a href="tel:${esc(l.phone)}">${esc(l.phone)}</a> <a href="${esc(waLink(l.phone))}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
            ${l.website ? `<a href="${esc(l.website)}" target="_blank" rel="noopener">${tr("Website")}</a>` : ""}
            ${l.account ? `<a href="#/account/${l.account}">${tr("Open account")}</a>` : ""}
          </div>
        </div>
        <div class="actions">
          ${l.status === "new" ? `
            ${!l.phone && !l.website ? `<button class="btn btn-sm" data-enrich="${l.id}" title="Uses 1 of ${p.details_limit} monthly detail lookups">${tr("Get phone")}</button>` : ""}
            <button class="btn btn-sm" data-dismiss="${l.id}">${tr("Dismiss")}</button>
            <button class="btn btn-sm btn-primary" data-convert="${l.id}">${tr("Add as account")}</button>` : ""}
          ${l.status === "dismissed" ? `<button class="btn btn-sm" data-restore="${l.id}">${tr("Restore")}</button>` : ""}
        </div>
      </div>`).join("") || `<div class="empty">${st === "new" ? tr("No new leads. Search above to find places in your area.") : tr("Nothing here yet.")}</div>`;
  };

  const search = async (pageToken) => {
    const what = $("#lsWhat").value.trim();
    const where = $("#lsWhere").value.trim();
    const query = pageToken ? lastQuery : [what, where].filter(Boolean).join(" en ");
    const btn = pageToken ? $("#lsMore") : $("#lsForm button[type=submit]");
    const attempt = ++consent;
    const locationBias = pageToken ? lastBias : bias;
    const res = await busy(btn, () => api("/leads/search", { method: "POST", body: { query, pageToken: pageToken || "", ...(locationBias ? { locationBias } : {}) } }));
    if (!current(attempt)) return;
    lastBias = locationBias; bias = null;
    lastQuery = query; nextToken = res.nextPageToken;
    $("#lsLocationStatus").textContent = ""; $("#lsClearLocation").hidden = !lastBias;
    $("#lsMore").hidden = !nextToken;
    toast(spanish ? `${res.created} prospectos nuevos · ${res.skipped || 0} omitidos` : `${res.created} new ${res.created === 1 ? "lead" : "leads"}${res.skipped ? `, ${res.skipped} already known or closed` : ""}`);
    $("#lStatus").value = "new";
    await load();
    await loadStatus();
    const u = STATUS.places || {};
    $("#lsUsage").textContent = `${u.search_used} of ${u.search_limit} searches used in ${u.month}`;
    $("#lsMeter").style.width = Math.min(100, (u.search_used / (u.search_limit || 1)) * 100) + "%";
  };

  $("#lsForm").addEventListener("submit", (ev) => { ev.preventDefault(); search(); });
  $("#lsMore").addEventListener("click", () => nextToken && search(nextToken));
  $$("[data-preset]").forEach((b) => b.addEventListener("click", () => { $("#lsWhat").value = b.dataset.preset; $("#lsWhere").focus(); }));
  $("#lStatus").addEventListener("change", load);
  let t; $("#lFilter").addEventListener("input", () => { clearTimeout(t); t = setTimeout(load, 250); });
  $("#llist").addEventListener("click", async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.convert) {
      const r = await busy(b, () => api(`/leads/${b.dataset.convert}/convert`, { method: "POST" }));
      toast(tr("Account created")); location.hash = "#/account/" + r.account;
    } else if (b.dataset.dismiss) {
      await busy(b, () => pb.collection("leads").update(b.dataset.dismiss, { status: "dismissed" })); load();
    } else if (b.dataset.restore) {
      await busy(b, () => pb.collection("leads").update(b.dataset.restore, { status: "new" })); load();
    } else if (b.dataset.enrich) {
      const r = await busy(b, () => api(`/leads/${b.dataset.enrich}/enrich`, { method: "POST" }));
      toast(r.phone || r.website ? tr("Contact details added") : tr("Google has no phone or website for this place")); load();
    }
  });
  await load();
});

// ---------------------------------------------------------------- settings
route("settings", async (_, qs) => {
  await loadStatus();
  const s = STATUS;
  const mailbox = action => api("/mailbox", { method: "POST", body: { action } });
  const nextSync = new Date();
  nextSync.setUTCMinutes(7,0,0);
  if (nextSync.getTime()<=Date.now()) nextSync.setUTCHours(nextSync.getUTCHours()+1);
  const personal = await mailbox("status").catch(() => null);
  const g = qs.get("google");
  if (g) { toast(g === "connected" ? tr("Gmail connected") : "Gmail: " + g, g !== "connected"); history.replaceState(null, "", "#/settings"); }
  const ago = (ms) => (ms ? new Date(ms).toLocaleString(locale) : tr("never"));
  const missing = [
    !s.google?.configured && "Gmail",
    !s.pos?.configured && "Loyverse POS",
    !s.places?.configured && "Google Maps lead search",
    !s.mail?.configured && "Password reset emails",
  ].filter(Boolean);
  const setupClass = (ok) => (ok ? "panel" : "panel needs-setup");
  app.innerHTML = `
    <div class="page-head"><div><h1>${tr("Settings")}</h1><p>${tr("Signed in as")} ${esc(pb.authStore.record?.email || "")}</p></div>
      <button class="btn" id="logout">${tr("Sign out")}</button></div>
    ${missing.length ? `<div class="env-warn env-warn-summary" role="alert"><strong>${missing.length} ${spanish ? "integraciones por configurar" : missing.length === 1 ? "integration needs setup" : "integrations need setup"}:</strong> ${esc(missing.map(tr).join(", "))}. ${tr("Each one is marked below.")}</div>` : ""}
    ${personal && s.google?.configured ? `<section class="panel" id="myMail">
      <h3>${tr("Personal mailbox")}</h3>
      <p>${tr("Manual import records email dates and direction for contacts on your accounts in the shared timeline. No subjects or message bodies.")}</p>
      ${personal.connected ? `<button class="btn" data-mail="sync">${tr("Import activity")}</button>
        <button class="btn" data-mail="disconnect">${tr("Remove my connection")}</button>`
        : `<button class="btn" data-mail="connect">${tr("Link my mailbox")}</button>`}
      </section>` : ""}
    <div class="grid-2" style="align-items:start">
      <section class="${setupClass(s.google?.configured)}">
        <h3>Gmail</h3>
        ${s.google?.configured ? "" : envWarning(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], tr("log emails with your contacts"))}
        <p>${s.google?.connected ? `Connected as <strong>${esc(s.google.email)}</strong>. ${tr("Emails to and from your contacts are logged every 15 minutes.")}` : tr("Not connected. Connect to log emails with your contacts automatically (read-only access).")}</p>
        <p class="small muted">${tr("Last sync:")} ${esc(ago(s.google?.last_sync))}</p>
        <div class="row">
          ${s.google?.connected
            ? `<button class="btn" id="gSync">${tr("Sync now")}</button><button class="btn btn-danger" id="gDisc">${tr("Disconnect")}</button>`
            : `<button class="btn btn-primary" id="gConn" ${s.google?.configured ? "" : "disabled"}>${tr("Connect Gmail")}</button>`}
        </div>
      </section>
      <section class="${setupClass(s.pos?.configured)}">
        <h3>Loyverse POS</h3>
        ${s.pos?.configured ? `<p>${tr("Configured. Receipts for linked accounts sync every hour.")}</p>` : envWarning(["LOYVERSE_ACCESS_TOKEN"], tr("pull order history"))}
        <p class="small muted">${tr("Last sync:")} ${esc(ago(s.pos?.last_sync))} · ${spanish ? `Inactividad tras ${s.dormant_days} días sin pedidos.` : `Deals go dormant after ${s.dormant_days} days without an order.`}</p>
        ${s.pos?.configured ? `<p class="small">Next scheduled scan · ${esc(nextSync.toLocaleTimeString(locale,{hour:"2-digit",minute:"2-digit"}))}</p>` : ""}
        ${s.pos?.job ? `<p>${s.pos.job.account ? "Account refresh" : s.pos.job.allHistory ? "All available history" : s.pos.job.full ? "Lookback reconciliation" : "Scheduled or manual scan"} · ${esc(s.pos.job.customers ?? "—")} customers in scope · ${esc(s.pos.job.processedCustomers ?? 0)} totals refreshed</p>
        ${s.pos.job.failedRecords ? `<p>Stopped at receipt ${esc(s.pos.job.recordPosition)}. One record failed. The page was rolled back.</p>` : ""}
        <p role="status">${esc(s.pos.job.state==="running" && s.pos.job.expires<Date.now() ? "Interrupted" : s.pos.job.state)} · ${s.pos.job.pages} pages · ${s.pos.job.scanned} receipts</p>` : ""}
        ${s.pos?.job?.guidance ? `<p role="alert">${esc(s.pos.job.guidance)}</p>` : ""}
        ${s.pos?.pendingGlobal ? "<p>Incomplete scan. Sync now will replay the unfinished window.</p>" : ""}
        ${s.pos?.job?.state==="running" && pb.authStore.record.role==="administrator" ? '<button class="btn" id="posCancel">Cancel sync</button>' : ""}
        ${s.pos?.job?.state==="cancelled" ? '<p>Earlier pages may be saved. Run Sync now to refresh totals.</p>' : ""}
        ${s.pos?.configured && pb.authStore.record.role==="administrator" ? '<button class="btn" id="posAll">Reconcile all available history</button>' : ""}
        <button class="btn" id="posFull" ${s.pos?.configured ? "" : "disabled"}>Reconcile lookback</button>
        <button class="btn" id="sqSync" ${s.pos?.configured ? "" : "disabled"}>${tr("Sync now")}</button>
      </section>
      <section class="${setupClass(s.places?.configured)}">
        <h3>${tr("Google Maps lead search")}</h3>
        ${s.places?.configured ? `<p>${tr("Configured.")}</p>` : envWarning(["GOOGLE_PLACES_API_KEY"], tr("search Google Maps for leads"))}
        <p class="small">${tr("Searches this month:")} ${s.places?.search_used} of ${s.places?.search_limit}<br>${tr("Phone lookups this month:")} ${s.places?.details_used} of ${s.places?.details_limit}</p>
        <p class="small muted">${tr("Caps stay below Google's free monthly allowance. Change them in .env.")}</p>
      </section>
      <section class="panel">
        <h3>${tr("Your password")}</h3>
        <form class="form" id="pwForm">
          <label>${tr("Current password")}<input name="oldPassword" type="password" autocomplete="current-password" required></label>
          ${newPasswordFields(null, pb.authStore.record?.email).html}
          <div><button class="btn btn-primary" type="submit">${tr("Change password")}</button></div>
        </form>
      </section>
      <section class="${setupClass(s.mail?.configured)}">
        <h3>${tr("Password reset emails")}</h3>
        ${s.mail?.configured
          ? `<p>${tr("On. \"Forgot password?\" emails a reset link from")} <strong>${esc(s.mail.sender || "your mail server")}</strong>.</p>`
          : envWarning(["SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD"], tr("email password-reset links")) + `<p class="small muted">${tr("Or set up mail in the")} <a href="/_/#/settings/mail" target="_blank" rel="noopener">${tr("admin dashboard")}</a>. ${tr("Until then, reset a password by setting a temporary one for the user in the admin dashboard.")}</p>`}
      </section>
      <section class="panel">
        <h3>${tr("Users and backups")}</h3>
        <p>${tr("Add sales users, export data and schedule backups in the")} <a href="/_/" target="_blank" rel="noopener">${tr("admin dashboard")}</a>.</p>
        <p class="small muted">${spanish ? `Las contraseñas iniciales son temporales. Al ingresar, cada usuario debe elegir una de al menos ${PUBLIC.password_min} caracteres con letras, números y un símbolo, salvo que use al menos ${PUBLIC.password_long} caracteres.` : `New users and passwords you set there are temporary: the user picks their own at the next sign-in. Passwords need ${PUBLIC.password_min}+ characters with a letter and a number, plus a symbol unless they're ${PUBLIC.password_long}+ characters. The dashboard's "Generate" button makes a password that meets this (rarely it won't have a number; just generate again).`}</p>
      </section>
    </div>`;
  const pwForm = $("#pwForm");
  const pwValid = newPasswordFields(pwForm, pb.authStore.record?.email).wire();
  pwForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!pwValid()) return;
    const f = formData(pwForm);
    try { await busy($("button[type=submit]", pwForm), () => changeOwnPassword(f.oldPassword, f.password)); } catch (_) { return; }
    pwForm.reset(); $("[data-pw-new]", pwForm).dispatchEvent(new Event("input"));
    toast(tr("Password changed"));
  });
  for (const button of $$("[data-mail]")) button.onclick = () => busy(button, async () => {
    const result = await mailbox(button.dataset.mail);
    if (result.url) location.assign(result.url);
    else await render();
  });
  $("#logout").addEventListener("click", () => { visitQueue.length = 0; visitVault=null; pb.authStore.clear(); location.hash = ""; render(); });
  const conn = $("#gConn");
  if (conn) conn.addEventListener("click", async () => { const r = await busy(conn, () => api("/google/auth-url")); location.href = r.url; });
  const gs = $("#gSync");
  if (gs) gs.addEventListener("click", async () => { const r = await busy(gs, () => api("/sync/gmail", { method: "POST" })); toast(spanish ? `${r.created ?? 0} correos registrados` : `${r.created ?? 0} new emails logged`); render(); });
  const gd = $("#gDisc");
  if (gd) gd.addEventListener("click", async () => { if (!confirm(tr("Disconnect Gmail?"))) return; await busy(gd, () => api("/google/disconnect", { method: "POST" })); render(); });
  const sq = $("#sqSync");
  if ($("#posCancel")) $("#posCancel").onclick=async()=>{
    await busy($("#posCancel"),()=>api("/sync/pos/cancel",{method:"POST",body:{id:s.pos.job.id}}));
    render();
  };
  if ($("#posAll")) $("#posAll").onclick=async()=>{
    if (!confirm("Scan all available Loyverse receipts? This may take several minutes.")) return;
    await busy($("#posAll"),()=>api("/sync/pos",{method:"POST",body:{allHistory:true}}));
    render();
  };
  if ($("#posFull")) $("#posFull").onclick=async()=>{await busy($("#posFull"),()=>api("/sync/pos",{method:"POST",body:{full:true}}));render();};
  if (sq) sq.addEventListener("click", async () => { const r = await busy(sq, () => api("/sync/pos", { method: "POST" })); toast(r.note || r.skipped || (spanish ? `${r.updated} cuentas actualizadas, ${r.created} recibos nuevos` : `${r.updated} accounts updated, ${r.created} new receipts`)); render(); });
});

// ---------------------------------------------------------------- password show/hide
// Adds a Show/Hide button to every password field as it appears. The button sits outside the
// <label> so the field's accessible name stays exactly the label text.
function addPasswordToggle(input) {
  const label = input.closest("label");
  if (!label || input.dataset.pwToggle) return;
  input.dataset.pwToggle = "1";
  const name = (label.firstChild?.textContent || "password").trim().toLowerCase();
  const wrap = document.createElement("div");
  wrap.className = "pw-field";
  label.replaceWith(wrap);
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "pw-toggle";
  const set = (show) => {
    input.type = show ? "text" : "password";
    btn.textContent = show ? tr("Hide") : tr("Show");
    btn.setAttribute("aria-label", `${show ? tr("Hide") : tr("Show")} ${name}`);
    btn.setAttribute("aria-pressed", String(show));
  };
  set(false);
  btn.addEventListener("click", () => { set(input.type === "password"); input.focus(); });
  wrap.append(label, btn);
  input.form?.addEventListener("reset", () => set(false)); // after re-attaching: detached inputs have no form
}
new MutationObserver(() => $$("input[type=password]:not([data-pw-toggle])").forEach(addPasswordToggle))
  .observe(document.body, { childList: true, subtree: true });
$$("input[type=password]").forEach(addPasswordToggle);

// ---------------------------------------------------------------- boot
// The worker caches only a generic offline fallback, never authenticated data.
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("/sw.js").catch(() => {});
$("#quickLog").addEventListener("click", () => {
  const m = location.hash.match(/^#\/account\/(\w+)/);
  touchDialog(m ? m[1] : null, render);
});

(async () => {
  await publicConfig;
  render();
})();
