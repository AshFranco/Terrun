# Documentos Legales de Terrun (`CTZ-27` · `RF-12` · `RNF-07`)

**Responsable:** Diana Ferreras (Product Owner)  
**Versiones vigentes:** Términos `1.1` (desde el `4 de enero de 2027`; hasta ese día rige la `1.0`) y Privacidad `1.1` (desde el `28 de diciembre de 2026`)  
**Marco legal:** Ley No. 172-13 de la República Dominicana (Protección de Datos de Carácter Personal).

---

## 1. Archivos en esta carpeta

| Archivo | Tipo (`legal_document_type`) | Versión (`version`) | Fecha de vigencia (`effective_from`) | Propósito |
|---|---|---|---|---|
| [`terminos-v1.0.md`](terminos-v1.0.md) | `terms` | `1.0` | `2026-11-17T00:00:00Z` | Reglas de uso de la app en fase de pruebas, desplazamiento no motorizado inclusivo, juego limpio antitrampas (`RF-28`), seguridad vial y límite de responsabilidad. **La reemplaza la `1.1` el 4 de enero de 2027; se conserva porque hay cuentas que aceptaron ese texto exacto.** |
| [`terminos-v1.1.md`](terminos-v1.1.md) | `terms` | `1.1` | `2027-01-04T00:00:00Z` | Igual que la `1.0`, con el aviso de notificaciones en Android 13 o superior (§5.2) y OpenFreeMap como proveedor del mapa (§9.1, `D-87`). |
| [`privacidad-v1.0.md`](privacidad-v1.0.md) | `privacy` | `1.0` | `2026-11-17T00:00:00Z` | Tratamiento de datos personales bajo la **Ley No. 172-13**, datos técnicos y de perfil, diferencia mapa/muro, recorte de 200 m (`RNF-07`), transferencia internacional (`Neon`, `Render`, `Cloudflare R2`, `Resend`, `Google Workspace`), conservación y derechos. **Reemplazada por la `1.1`; se conserva porque hay cuentas que aceptaron ese texto exacto.** |
| [`privacidad-v1.1.md`](privacidad-v1.1.md) | `privacy` | `1.1` | `2026-12-28T00:00:00Z` | Igual que la `1.0`, con el uso de la ubicación para centrar el mapa, el aviso de notificaciones en Android 13 o superior y OpenFreeMap como proveedor del mapa (`D-87`). |
| [`NOTA-FASE-REAL.md`](NOTA-FASE-REAL.md) | Interno | — | — | Checklist de acciones legales y técnicas obligatorias cuando Terrun pase de proyecto académico en pruebas a plataforma pública real. |

---

## 2. Semilla de base de datos (`LegalDocumentSeed.cs`)

La semilla de documentos legales vive en `backend/src/Terrun.Infrastructure/Persistence/Seed/LegalDocumentSeed.cs`. Una versión publicada no se edita: cada cambio es un archivo y un registro nuevos. Estos son los registros:

```json
[
  {
    "type": "terms",
    "version": "1.0",
    "url": "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/terminos-v1.0.md",
    "effectiveFrom": "2026-11-17T00:00:00Z"
  },
  {
    "type": "privacy",
    "version": "1.0",
    "url": "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/privacidad-v1.0.md",
    "effectiveFrom": "2026-11-17T00:00:00Z"
  },
  {
    "type": "privacy",
    "version": "1.1",
    "url": "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/privacidad-v1.1.md",
    "effectiveFrom": "2026-12-28T00:00:00Z"
  },
  {
    "type": "terms",
    "version": "1.1",
    "url": "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/terminos-v1.1.md",
    "effectiveFrom": "2027-01-04T00:00:00Z"
  }
]
```

*(Nota: cuando se publique la URL comercial en `CTZ-66`, el campo `url` apuntará al dominio web público sin cambiar la versión salvo que cambie el contenido).*

---

## 3. Textos cortos de interfaz para la aplicación móvil (`src/i18n/es.json`)

### 3.1 Casillas de consentimiento separadas en Registro (`P-02`, `RF-01`, `RF-12`, `D-26`)
Deben mostrarse **por separado y desmarcadas por defecto**:
- **Casilla 1 (Términos):** *"He leído y acepto los **Términos y Condiciones (v1.1)** de Terrun y declaro que tengo al menos 18 años."*
- **Casilla 2 (Privacidad):** *"He leído y acepto la **Política de Privacidad (v1.1)** de Terrun, incluyendo el tratamiento de mis datos de actividad deportiva y ubicación GPS conforme a la Ley No. 172-13."*

### 3.2 Aviso previo al permiso de ubicación GPS (`P-06`, `RF-06`)
> *"Terrun recopila tu ubicación para grabar el recorrido de tus carreras y calcular las zonas que conquistas, incluso cuando no estás usando la app: minimizada o con la pantalla bloqueada. Solo lo hace mientras tienes una actividad en curso y, si permites las notificaciones, lo verás en una notificación fija. Con la app abierta, también la usamos para centrar el mapa donde estás. Si cierras la app sin terminar la carrera, puede seguir grabando o interrumpirse. Vuelve a abrir Terrun para continuarla o terminarla. Nadie ve tu posición en vivo, y al compartir una ruta recortamos los primeros y los últimos 200 m."*
