# 02 — Registro de defectos

Un defecto por fila; el ID se usa en la rama de corrección (`fix/CTZ-XX-DEF-NNN-...`). Severidades: ver `01-PLAN-PRUEBAS.md` §6.

| ID | Fecha | Historia | Severidad | Descripción y pasos para reproducir | Dispositivo / ambiente | Reportó | Asignado a | Estado | Corregido en |
|---|---|---|---|---|---|---|---|---|---|
| DEF-001 | 26/12/2026 | CTZ-08 | Media | La barra de pestañas queda tapada por los botones de navegación de Android. **Pasos:** 1) usar un teléfono con navegación de 3 botones; 2) iniciar sesión y abrir cualquier pestaña. **Esperado:** la barra queda por encima de los botones. **Causa probable:** altura fija en `mobile/app/(tabs)/_layout.tsx` sin sumar el margen inferior seguro | Samsung Galaxy A21s, Android 12; APK `preview` `c9de37c8` (rama `test/CTZ-33-dev-recording-check`) | Jorge | Rowlis | Abierto | — |
