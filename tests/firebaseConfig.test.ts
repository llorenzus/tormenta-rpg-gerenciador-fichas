import { describe, it } from 'node:test';
import assert from 'node:assert';
import { app, auth, db, firebaseConfig, isFirebaseConfigured } from '../src/services/firebase';

describe('Configuração e Conexão do Firebase (Auth e Firestore)', () => {
  it('deve exportar as instâncias singleton de app, auth e db', () => {
    assert.ok(app, 'FirebaseApp deve estar inicializado');
    assert.ok(auth, 'FirebaseAuth deve estar inicializado');
    assert.ok(db, 'FirebaseFirestore deve estar inicializado');
  });

  it('deve expor a estrutura esperada de firebaseConfig lida exclusivamente do ambiente', () => {
    assert.strictEqual(typeof firebaseConfig, 'object');
    assert.strictEqual(typeof firebaseConfig.apiKey, 'string');
    assert.strictEqual(typeof firebaseConfig.projectId, 'string');
    assert.strictEqual(typeof firebaseConfig.authDomain, 'string');
    assert.strictEqual(typeof firebaseConfig.storageBucket, 'string');
    assert.strictEqual(typeof firebaseConfig.messagingSenderId, 'string');
    assert.strictEqual(typeof firebaseConfig.appId, 'string');
    assert.strictEqual(typeof firebaseConfig.measurementId, 'string');
  });

  it('deve refletir corretamente isFirebaseConfigured() conforme as variáveis de ambiente', () => {
    const esperado = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
    assert.strictEqual(isFirebaseConfigured(), esperado);
  });

  it(
    'deve carregar com sucesso as credenciais do .env/secrets para firebaseConfig',
    { skip: !isFirebaseConfigured() && 'Variáveis EXPO_PUBLIC_FIREBASE_* não definidas no ambiente' },
    () => {
      assert.ok(firebaseConfig.apiKey, 'apiKey não deve estar vazia');
      assert.ok(firebaseConfig.projectId, 'projectId não deve estar vazio');
      assert.ok(firebaseConfig.authDomain, 'authDomain não deve estar vazio');
      assert.ok(firebaseConfig.appId, 'appId não deve estar vazio');
    }
  );

  it('deve garantir que o Firestore e Auth foram instanciados com o app correto', () => {
    assert.strictEqual(db.app, app);
    assert.strictEqual(auth.app, app);
  });

  it(
    'deve testar a conectividade online com os servidores de autenticação do Firebase (Ping de Conexão)',
    { skip: !isFirebaseConfigured() && 'Variáveis EXPO_PUBLIC_FIREBASE_* não definidas no ambiente' },
    async () => {
      // Testa comunicação direta com a API pública do Firebase Auth Identity Toolkit da Google
      const url = `https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${firebaseConfig.apiKey}`;
      const resposta = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ continueUri: 'http://localhost' }),
      });

      // Se a chave for inválida ou o projeto não existir, Google retorna 400 com API_KEY_INVALID ou 403
      // Quando a chave é válida e a conexão funciona, Google processa e responde (código 400 por payload de teste esperado)
      const dados = (await resposta.json()) as any;
      assert.ok(dados, 'Deve receber resposta dos servidores da Google');
      assert.notStrictEqual(dados?.error?.message, 'API_KEY_INVALID', 'A chave do Firebase deve ser válida na Google');
      assert.strictEqual(
        dados?.error?.message,
        'MISSING_IDENTIFIER',
        'Servidor do Firebase respondeu com sucesso à chamada'
      );
    }
  );
});
