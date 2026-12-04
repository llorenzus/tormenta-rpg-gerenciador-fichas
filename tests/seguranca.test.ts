import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { criarNovaFichaPadrao } from '../src/models/ficha';
import { escaparHtml, gerarHtmlFichaPdf } from '../src/storage/fichaPdfGenerator';
import { sanitizarUrlHttps, GITHUB_RELEASES_URL } from '../src/utils/updateChecker';

describe('Segurança - Prevenção de XSS na geração de PDF/HTML', () => {
  it('escaparHtml deve neutralizar caracteres especiais de HTML e atributos', () => {
    const entrada = `<script>alert("xss")</script>'&`;
    const saida = escaparHtml(entrada);
    assert.strictEqual(
      saida,
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&#39;&amp;'
    );
  });

  it('gerarHtmlFichaPdf deve escapar payloads maliciosos em todos os campos da ficha e incluir CSP', () => {
    const ficha = criarNovaFichaPadrao();
    ficha.nomePersonagem = '<img src=x onerror=alert(1)>';
    ficha.jogador = '<script>fetch("https://evil.example")</script>';
    ficha.raca = '<b>Elfo</b>';
    ficha.divindade = '"Wynna"';
    ficha.armas = [
      {
        id: 'a1',
        nome: '<svg onload=alert(2)>Espada',
        bonusAtaque: '+5<script>',
        dano: '1d8<img src=x>',
        critico: '19/x2',
        distancia: '-',
        tipoDano: 'Corte',
        usaDestreza: false,
        habilidadesMagicas: ['<script>bad()</script>'],
      },
    ];
    ficha.talentos = [
      {
        id: 't1',
        nome: 'Talento <script>x()</script>',
        descricao: 'Linha 1\n<iframe src="javascript:alert(3)"></iframe>',
      },
    ];
    ficha.magias = [
      {
        id: 'm1',
        nome: 'Bola de Fogo <img onerror=1>',
        nivelCirculo: 3,
        custoPm: 3,
        descricao: 'Explosão <script>pwn()</script>',
      },
    ];
    ficha.itensGerais = [
      {
        id: 'i1',
        nome: 'Poção <svg/onload=alert(4)>',
        quantidade: 2,
      },
    ];

    const html = gerarHtmlFichaPdf(ficha);

    assert.ok(
      html.includes('http-equiv="Content-Security-Policy"'),
      'HTML gerado deve declarar meta Content-Security-Policy'
    );
    assert.ok(!html.includes('<script>'), 'Não pode conter tag <script> não escapada');
    assert.ok(!html.includes('<img '), 'Não pode conter tag <img> injetada');
    assert.ok(!html.includes('<svg'), 'Não pode conter tag <svg> injetada');
    assert.ok(!html.includes('<iframe'), 'Não pode conter tag <iframe> injetada');
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Nome escapado deve estar presente');
    assert.ok(html.includes('Linha 1<br/>&lt;iframe'), 'Quebra de linha preservada após escape');
  });
});

describe('Segurança - Sanitização de URLs de atualização', () => {
  it('sanitizarUrlHttps deve aceitar apenas HTTPS e rejeitar esquemas inseguros', () => {
    assert.strictEqual(
      sanitizarUrlHttps('https://github.com/llorenzus/tormenta-rpg-gerenciador-fichas/releases', GITHUB_RELEASES_URL),
      'https://github.com/llorenzus/tormenta-rpg-gerenciador-fichas/releases'
    );
    assert.strictEqual(sanitizarUrlHttps('http://evil.example/app.exe', GITHUB_RELEASES_URL), GITHUB_RELEASES_URL);
    assert.strictEqual(sanitizarUrlHttps('javascript:alert(1)', GITHUB_RELEASES_URL), GITHUB_RELEASES_URL);
    assert.strictEqual(sanitizarUrlHttps('file:///C:/Windows/win.ini', GITHUB_RELEASES_URL), GITHUB_RELEASES_URL);
    assert.strictEqual(sanitizarUrlHttps('url-invalida', GITHUB_RELEASES_URL), GITHUB_RELEASES_URL);
  });
});

describe('Segurança - Hardening do Electron, Firestore e CI', () => {
  const raiz = path.resolve(__dirname, '..');

  it('electron/main.js deve manter proteção contra Path Traversal, Login CSRF, CORS aberto e popups inseguros', () => {
    const mainJs = fs.readFileSync(path.join(raiz, 'electron', 'main.js'), 'utf8');

    assert.ok(mainJs.includes('sandbox: true'), 'Electron BrowserWindow deve habilitar sandbox: true');
    assert.ok(!mainJs.includes("'Access-Control-Allow-Origin': '*'"), 'Não pode usar CORS wildcard (*) em /auth-callback');
    assert.ok(mainJs.includes('timingSafeEqual'), 'Deve validar nonce do OAuth em tempo constante');
    assert.ok(mainJs.includes('resolverCaminhoSeguroEmDist'), 'Deve validar containment de caminho em dist/');
    assert.ok(mainJs.includes('MAX_AUTH_CALLBACK_BODY_BYTES'), 'Deve limitar tamanho do corpo em /auth-callback');
    assert.ok(mainJs.includes('ehUrlPopupPermitida'), 'Deve validar domínios permitidos via URL parser');
  });

  it('firestore.rules deve validar schema de users_profiles', () => {
    const rules = fs.readFileSync(path.join(raiz, 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('function isValidUserProfile('), 'Deve conter função isValidUserProfile');
    assert.ok(
      rules.includes('allow create, update: if isOwner(profileUserId) && isValidUserProfile(profileUserId);'),
      'users_profiles deve exigir isValidUserProfile em create/update'
    );
  });

  it('workflow de build não deve conter chaves hardcoded nem permissão write global', () => {
    const workflow = fs.readFileSync(path.join(raiz, '.github', 'workflows', 'build.yml'), 'utf8');
    assert.ok(!workflow.includes('AIzaSy'), 'Workflow não pode conter Google API Key hardcoded');
    assert.ok(
      /permissions:\r?\n\s+contents:\s+read/.test(workflow),
      'Permissão top-level do workflow deve ser contents: read'
    );
  });
});
