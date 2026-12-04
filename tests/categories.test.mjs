import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../lib/categories.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { normalizeCategoryName, resolveCategoryReference } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const categories = [
  { id: 'category-keychains', slug: 'chaveiros-9f003eef', name: 'Chaveiros' },
  { id: 'category-decor', slug: 'decora-es-12345678', name: 'Decorações' },
];

test('resolves legacy links by normalized names despite migration-generated slugs', () => {
  assert.equal(resolveCategoryReference(categories, 'chaveiros')?.id, 'category-keychains');
  assert.equal(resolveCategoryReference(categories, 'decoracoes')?.id, 'category-decor');
  assert.equal(resolveCategoryReference(categories, '  DECORAÇÕES  ')?.id, 'category-decor');
  assert.equal(normalizeCategoryName('DÉCORAÇÕES & Casa'), 'decoracoes-casa');
});

test('keeps canonical identifiers and slugs authoritative', () => {
  assert.equal(resolveCategoryReference(categories, 'category-keychains')?.id, 'category-keychains');
  assert.equal(resolveCategoryReference(categories, 'decora-es-12345678')?.id, 'category-decor');
  const collision = [...categories, { id: 'category-special', slug: 'chaveiros', name: 'Especiais' }];
  assert.equal(resolveCategoryReference(collision, 'chaveiros')?.id, 'category-special');
  assert.equal(resolveCategoryReference([{ id: 'other', slug: 'category-decor', name: 'Outros' }, ...categories], 'category-decor')?.id, 'category-decor');
});

test('never assigns unrelated or empty references to a category', () => {
  for (const value of [undefined, null, '', '   ', '!!!', 'categoria-inexistente']) {
    assert.equal(resolveCategoryReference(categories, value), null);
  }
  assert.equal(resolveCategoryReference([], 'chaveiros'), null);
});
