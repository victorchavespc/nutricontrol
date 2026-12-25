import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (arquivo) => readFileSync(join(RAIZ, arquivo), 'utf8');
const listar = (pasta) =>
  readdirSync(join(RAIZ, pasta), { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile())
    .map((f) => relative(RAIZ, join(f.parentPath, f.name)));

const sw = ler('sw.js');
const html = ler('index.html');
const manifesto = JSON.parse(ler('manifest.webmanifest'));
const guardados = [...sw.match(/const ARQUIVOS = \[([\s\S]*?)\]/)[1].matchAll(/'(.*?)'/g)].map((m) => m[1]);
const doAplicativo = ['index.html', 'manifest.webmanifest', ...listar('css'), ...listar('js'), ...listar('icones')];

test('o service worker guarda todos os arquivos do aplicativo, e só os que existem', () => {
  assert.deepEqual([...guardados].sort(), ['./', ...doAplicativo.map((a) => `./${a}`)].sort());
  assert.equal(new Set(guardados).size, guardados.length);
});

test('a versão do service worker é a mesma mostrada no aplicativo', () => {
  const doSw = sw.match(/const VERSAO = '(.+?)'/)[1];
  const doApp = ler('js/versao.js').match(/VERSAO = '(.+?)'/)[1];
  assert.equal(doSw, doApp);
});

test('só há caminhos relativos e nenhum endereço externo', () => {
  for (const [, endereco] of html.matchAll(/(?:href|src)="(.*?)"/g)) {
    assert.doesNotMatch(endereco, /^(\/|https?:|data:)/, endereco);
    assert.ok(existsSync(join(RAIZ, endereco)), endereco);
  }
  for (const endereco of [manifesto.start_url, manifesto.scope]) assert.equal(endereco, './');
  for (const { src } of manifesto.icons) {
    assert.doesNotMatch(src, /^(\/|https?:)/);
    assert.ok(existsSync(join(RAIZ, src)), src);
  }
  const permitidos = [/^https:\/\/wa\.me\//, /^http:\/\/www\.w3\.org\/2000\/svg/];
  for (const arquivo of ['sw.js', ...listar('js'), ...listar('css')]) {
    const texto = ler(arquivo);
    for (const [endereco] of texto.matchAll(/https?:\/\/[^\s'"`)]+/g)) {
      assert.ok(permitidos.some((p) => p.test(endereco)), `${arquivo}: ${endereco}`);
    }
    for (const [, alvo] of texto.matchAll(/from '(.*?)'/g)) {
      assert.match(alvo, /^\.\.?\//, `${arquivo}: ${alvo}`);
      assert.ok(existsSync(join(RAIZ, dirname(arquivo), alvo)), `${arquivo}: ${alvo}`);
    }
  }
});

test('requisitos do iPhone e de privacidade no index.html', () => {
  assert.match(html, /<html lang="pt-BR">/);
  assert.match(html, /name="robots" content="noindex/);
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /rel="apple-touch-icon" href="[^"]+\.png"/);
  assert.equal(manifesto.display, 'standalone');
});

test('os textos nunca chamam o consumo de seguro nem de ingestão', () => {
  for (const arquivo of listar('js')) assert.doesNotMatch(ler(arquivo), /segur[oa]s?\b|ingest/i, arquivo);
});

test('só o módulo de dados acessa o banco do aparelho', () => {
  for (const arquivo of listar('js').filter((a) => a !== join('js', 'dados.js'))) {
    assert.doesNotMatch(ler(arquivo), /indexedDB|localStorage|sessionStorage/, arquivo);
  }
});
