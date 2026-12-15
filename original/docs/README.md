# CET-QUIR — robot quirúrgico open source de investigación (índice)

Plataforma de cirugía mínimamente invasiva **de banco y fantoma, no clínica**: carro con tres brazos (dos instrumentales y uno de cámara estéreo) con centro remoto de movimiento por doble paralelogramo, instrumentos Ø8 × 350 mm con muñeca de 2 GDL y pinza movidas por tendones de nitinol superelástico, consola de teleoperación con escalado 3:1 y supervisor de seguridad independiente de dos canales. Mecanismos de dominio público (patente expirada) o de diseño propio; **libertad de operación no garantizada** (ver `FTO.md`).

| Entregable | Dónde |
|---|---|
| Documento de diseño: revisión de los 15 problemas del informe, decisiones con números, arquitectura, subensambles, DH, presupuesto de error, seguridad, fabricación, bancos de ensayo | `DISENO.md` |
| Matriz preliminar de libertad de operación, proyectos aprovechables y licencias | `FTO.md` |
| Lista de materiales (US$, fecha, enlaces de búsqueda) | `LISTA_DE_MATERIALES.md` |
| Ensambles paso a paso en la aplicación (categoría «Robot quirúrgico») | `quir-brazo-rcm`, `quir-instrumento`, `quir-consola`, `quir-camara`, `quir-quirofano` (`src/core/examples/quirurgico/`) |
| Circuitos en el simulador | `eda-ctrl-inversor-foc` (placa de articulación, ya existente), `eda-quir-tendon` (4 canales gimbal + tensión de tendón), `eda-quir-supervisor` (parada segura de dos canales) (`src/eda/examples/`) |
| Documentación de electrónica | `docs/electronica/CTRL_INVERSOR_FOC.md`, `QUIR_TENDON.md`, `QUIR_SUPERVISOR.md` (los dos últimos los crean los encargos de electrónica) |
| Informe de referencia (da Vinci, análisis externo) | no se incluye en el repositorio; resumen de sus hallazgos en `DISENO.md` §B |

Licencias: hardware CERN-OHL-P-2.0, software Apache-2.0, documentación CC BY 4.0 (no cubren patentes de terceros; ver `FTO.md` §3).

## Cómo se regeneran y comprueban

```bash
# índice de ejemplos (al añadir archivos en src/core/examples/quirurgico/)
node scripts/gen-indexes.mjs
# comprobación de cada ejemplo CAD
node scripts/check-example.mjs example quir-brazo-rcm
node scripts/check-overlaps.mjs quir-brazo-rcm --z0 32        # 0 interferencias (grupos Quirófano/Paciente se ignoran)
npx tsx scripts/i18n-gaps.ts quir-brazo-rcm                   # debe imprimir @@done
./node_modules/.bin/tsc -b
# electrónica (ERC/DRC, simulación; ~25 min)
node scripts/run-eda-tests.mjs examples
# capturas y videos (servidor en 5174 o compilación estática en 5175)
CETCAD_URL=http://localhost:5175 node scripts/media/capture-drones.mjs docs/_videowork/quir quir-brazo-rcm,quir-instrumento,quir-consola,quir-camara,quir-quirofano
CETCAD_URL=http://localhost:5175 node scripts/media/capture-eda.mjs docs/_videowork/quir-eda "eda-quir-tendon,eda-quir-supervisor"
# copia de los documentos a public/proyectos/robot-quirurgico/ para las carpetas de proyecto del Home
node scripts/sync-proyectos.mjs
```

Metas de laboratorio: repetibilidad de la punta ≤ 0,5 mm, error absoluto ≤ 1 mm, error del RCM ≤ 0,5 mm (bancos de ensayo en `DISENO.md` §L).
