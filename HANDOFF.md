# HANDOFF — Sociograma Aula

Notas de traspaso. Última actualización: 2026-12-18 (commit `3e9e192`).

## Estado

- `npm run build:app` pasa sin errores (vue-tsc + vite). La UI no se ha probado en navegador.
- `dist/` está versionado y lo regenera GitHub Actions al hacer push a `main`. No hace falta commitear `dist/` en cambios de `src/` (y `build:app` borra `dist/manual/`).

## Cambios recientes

- Predicciones y tooltips del grafo traducidos ES/EN; `ResultsView` recalcula al cambiar idioma.
- `deleteGroupData()` borra respuestas y distribución de un grupo eliminado.
- `exportAllData()` incluye `distributions`; `importFromFile()` valida el JSON, filtra grupos inválidos y restaura distribuciones.
- Importación CSV robusta (BOM, comillas, `,` `;` tabulador, cabecera) y `await` en guardados.
- Cabecera móvil: menú posicionado bien; logo con `import.meta.env.BASE_URL`; toast con `clearTimeout`; importación con confirmación.

## Mejoras pendientes

### 1. Traducir informes al inglés
- `src/utils/report-intelligence.ts` genera textos, perfiles y recomendaciones solo en español. `generateGroupAnalysis()` no recibe `lang`. Los informes HTML los muestran tal cual aunque `lang='en'`.
- `src/utils/reports.ts` tiene secciones fijas en español en `generateReportHTML()` y `downloadAnonymizedReportHTML()`: etiquetas "Reciprocidad", "Centralización", "Total elecciones", "Estatus", "Elec.", "Rech.", "Recomendación", cabeceras "Subgrupos detectados", "Conflictos", "Recomendaciones para orientación", "Anonimizado", bloque "Usa este informe con IA" y sus prompts.
- `downloadAnonymizedJSON()` usa claves y nota `_nota` en español (es formato de datos; decidir si se mantiene o se localiza).
- Pasos: añadir claves `report.*` / `intelligence.*` en ES y EN en `src/utils/locales.ts`; pasar `lang` a `generateGroupAnalysis()` y usar `t(key, lang)`; usar `lang` en todos los textos fijos. No romper las claves `prediction.*` existentes.

### 2. Probar la UI en navegador
- No verificado visualmente: menú móvil desplegable, logo en subruta `/SociogramaAula/`, cambio ES/EN (¿se actualizan predicciones, tooltips y gráfico?), importación JSON con confirmación y restauración de distribución, importación CSV con comillas/BOM/cabecera.
- Probar también: grupo vacío, un solo alumno, respuestas idénticas, editor manual de matriz.

### 3. Botón de deshacer en el editor manual de la matriz
- `ResultsView.vue`: el editor cambia la matriz con clic (ciclo vacío → elección → rechazo → vacío) y arrastrar nombres. No hay historial.
- Pasos: guardar copias de la matriz antes de cada cambio (pila limitada, p. ej. 20 estados), botón "Deshacer" con icono SVG y traducción ES/EN, deshabilitado si la pila está vacía; recalcular con `computeFromMatrix()` al deshacer.

## Reglas del proyecto

- Sin autoría externa en el repo (nada de `Co-Authored-By` ni créditos de terceros).
- i18n: toda cadena visible va en `src/utils/locales.ts` en ES y EN.
- TypeScript strict, imports con `@/`, `await` en todos los guardados, sin CDN.
