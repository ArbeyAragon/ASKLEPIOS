// Robots quirúrgicos (category 'quirurgico', src/core/examples/quirúrgicos/com-*.ts): prueba guiada por el registro.
// Cada ejemplo es un ensamble de al menos ocho pasos que termina en la animación (show 'sim' o título
// «Simulación»/«Funcionamiento»), se construye sin errores de API, todas sus piezas son sólidos cerrados,
// el documento pesa como mucho 1500 KB, tiene al menos una junta motorizada y cada texto tiene traducción
// al inglés (contenido global o el campo `en` del ejemplo). Sin robots quirúrgicos registrados pasa vacía.
//   node scripts/run-eda-tests.mjs quirúrgico
import assert from 'node:assert/strict';
import { EXAMPLE_SCRIPTS, buildExampleDoc } from '../../src/core/exampleScripts';
import { CATALOG } from '../../src/core/catalog';
import { validateDocument } from '../../src/core/api';
import { CONTENT_EN } from '../../src/i18n/content';

export const tests: Record<string, () => void> = {};

const USV = EXAMPLE_SCRIPTS.filter((s) => s.category === 'quirurgico');

tests['registro de robots quirúrgicos'] = () => {
  console.log(`  ${USV.length} robots quirúrgicos registrados${USV.length ? ': ' + USV.map((s) => s.id).join(', ') : ''}`);
  assert.equal(new Set(USV.map((s) => s.id)).size, USV.length, 'ids repetidos');
};

for (const s of USV) {
  tests[`${s.id}: pasos, geometría, juntas y tamaño`] = () => {
    assert.equal(s.kind, 'assembly');
    assert.ok(s.family, 'falta la familia');
    assert.ok(s.steps.length >= 8, 'al menos ocho pasos: ' + s.steps.length);
    const last = s.steps[s.steps.length - 1];
    assert.ok(last.show === 'sim' || last.title === 'Simulación' || last.title === 'Funcionamiento', `el último paso debe ser la animación (show 'sim' o «Simulación»/«Funcionamiento»): «${last.title}»`);
    for (const pid of s.parts ?? []) assert.ok(CATALOG.some((c) => c.id === pid), 'parte de catálogo inexistente: ' + pid);
    const t0 = Date.now();
    const doc = buildExampleDoc(s);
    const ms = Date.now() - t0;
    assert.ok(ms < 60000, 'construcción lenta: ' + ms + ' ms');
    assert.deepEqual(doc.metadata?.apiErrors ?? [], [], 'errores de API');
    const comps = doc.components ?? [];
    assert.ok(comps.length > 0, 'ensamble sin componentes');
    for (const c of comps) {
      const v = validateDocument(c.partDoc);
      assert.equal(v.openEdges, 0, `${c.name}: ${v.openEdges} aristas abiertas`);
      assert.equal(v.emptyBodies.length, 0, `${c.name}: cuerpos vacíos`);
    }
    const own = validateDocument(doc);
    assert.equal(own.openEdges, 0, 'cuerpos propios con aristas abiertas');
    const kb = Math.round(JSON.stringify(doc).length / 1024);
    assert.ok(kb <= 1500, 'documento demasiado grande: ' + kb + ' KB');
    const driven = (doc.joints ?? []).filter((j) => j.driver);
    assert.ok(driven.length >= 1, 'falta al menos una junta motorizada');
    console.log(`  ${s.id}: ${s.steps.length} pasos, ${comps.length} componentes, ${driven.length} juntas motorizadas, ${kb} KB, ${ms} ms`);
  };

  tests[`${s.id}: todos los textos tienen traducción al inglés`] = () => {
    const texts = [s.name, s.family ?? '', s.summary ?? '', s.howItWorks ?? '', ...s.steps.flatMap((st) => [st.title, st.narration])].filter(Boolean);
    const missing = texts.filter((t) => !(t in CONTENT_EN) && !s.en?.[t]);
    assert.deepEqual(missing.map((m) => m.slice(0, 60)), [], 'sin traducción');
  };
}
