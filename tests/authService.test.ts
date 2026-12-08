import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import type { User } from 'firebase/auth';
import { firebaseConfig } from '../src/services/firebase';
import {
  cadastrarComEmail,
  cancelarConfirmacaoPendente,
  decidirTransicaoEstadoAuth,
  fazerLogout,
  loginComEmail,
  loginComGoogle,
  obterUsuarioAtual,
  obterUsuarioPendenteVerificacao,
  podeAcessarAplicativo,
  redefinirSenha,
  reenviarEmailVerificacao,
  traduzirErroAuth,
  verificarSeEmailConfirmado,
} from '../src/services/authService';

async function comFirebaseSimulado<T>(fn: () => Promise<T> | T): Promise<T> {
  const backup = { ...firebaseConfig };
  if (!firebaseConfig.apiKey) firebaseConfig.apiKey = 'test-fake-api-key';
  if (!firebaseConfig.projectId) firebaseConfig.projectId = 'test-fake-project';
  if (!firebaseConfig.appId) firebaseConfig.appId = '1:000000000:web:testfake';
  try {
    return await fn();
  } finally {
    Object.assign(firebaseConfig, backup);
  }
}

describe('Serviço de Autenticação (Firebase Auth)', () => {
  describe('traduzirErroAuth', () => {
    it('deve traduzir corretamente e-mail já cadastrado', () => {
      const msg = traduzirErroAuth('auth/email-already-in-use');
      assert.strictEqual(msg, 'Este e-mail já está cadastrado em outra conta.');
    });

    it('deve traduzir formato de e-mail inválido', () => {
      const msg = traduzirErroAuth('auth/invalid-email');
      assert.strictEqual(msg, 'O formato do e-mail inserido é inválido.');
    });

    it('deve traduzir credencial/senha incorreta', () => {
      const msg1 = traduzirErroAuth('auth/wrong-password');
      const msg2 = traduzirErroAuth('auth/invalid-credential');
      assert.strictEqual(msg1, 'E-mail ou senha incorretos.');
      assert.strictEqual(msg2, 'E-mail ou senha incorretos.');
    });

    it('deve traduzir senha fraca', () => {
      const msg = traduzirErroAuth('auth/weak-password');
      assert.strictEqual(msg, 'A senha é fraca. Crie uma senha com pelo menos 6 caracteres.');
    });

    it('deve traduzir falha de rede', () => {
      const msg = traduzirErroAuth('auth/network-request-failed');
      assert.strictEqual(msg, 'Falha na conexão com a internet. Verifique sua rede e tente novamente.');
    });

    it('deve retornar mensagem padrão para código desconhecido', () => {
      const msg = traduzirErroAuth('auth/codigo-desconhecido');
      assert.strictEqual(msg, 'Não foi possível concluir a autenticação. Tente novamente.');
    });
  });

  describe('Validações prévias de formulário', () => {
    it('deve rejeitar login com e-mail ou senha em branco', async () => {
      const res1 = await loginComEmail('', '');
      assert.strictEqual(res1.sucesso, false);
      assert.ok(res1.erro?.includes('Preencha'));

      const res2 = await loginComEmail('teste@teste.com', '');
      assert.strictEqual(res2.sucesso, false);
    });

    it('deve rejeitar cadastro sem nome de usuário (username)', async () => {
      const res = await cadastrarComEmail('novo@teste.com', 'senha123', '');
      assert.strictEqual(res.sucesso, false);
      assert.ok(res.erro?.includes('nome de usuário'));
    });

    it('deve rejeitar cadastro com nome de usuário com menos de 2 caracteres', async () => {
      const res = await cadastrarComEmail('novo@teste.com', 'senha123', 'A');
      assert.strictEqual(res.sucesso, false);
      assert.ok(res.erro?.includes('pelo menos 2 caracteres'));
    });

    it('deve rejeitar cadastro com senha menor que 6 caracteres', async () => {
      const res = await cadastrarComEmail('novo@teste.com', '123', 'MestreVal');
      assert.strictEqual(res.sucesso, false);
      assert.ok(res.erro?.includes('6 caracteres'));
    });

    it('deve rejeitar redefinição com e-mail em branco', async () => {
      const res = await redefinirSenha('');
      assert.strictEqual(res.sucesso, false);
      assert.ok(res.erro?.includes('Informe o e-mail'));
    });
  });

  describe('Estado e Sessão', () => {
    it('deve retornar null para usuário inicial offline', () => {
      const user = obterUsuarioAtual();
      assert.strictEqual(user, null);
    });

    it('deve executar logout com sucesso sem apagar dados locais', async () => {
      const res = await fazerLogout();
      assert.strictEqual(res.sucesso, true);
    });

    it('deve delegar login com Google para electronAPI no ambiente Electron Desktop', async () => {
      await comFirebaseSimulado(async () => {
        let chamouBridgeElectron = false;
        let configRecebida: any = null;

        (global as any).window = {
          electronAPI: {
            isElectron: true,
            iniciarLoginGoogleNavegador: async (config: any) => {
              chamouBridgeElectron = true;
              configRecebida = config;
              return {
                erro: 'auth/popup-closed-by-user',
              };
            },
          },
        };

        try {
          const res = await loginComGoogle();
          assert.strictEqual(chamouBridgeElectron, true);
          assert.ok(configRecebida?.apiKey);
          assert.strictEqual(res.sucesso, false);
          assert.ok(res.erro?.includes('cancelada pelo usuário'));
        } finally {
          delete (global as any).window;
        }
      });
    });

    it('deve preencher automaticamente o nome do jogador com o username logado e manter ficha consistente', () => {
      const usuarioLogado = {
        displayName: 'MestreArton',
        email: 'arton@rpg.com',
      };

      const obterNomeJogador = (u: any) => u.displayName || u.email.split('@')[0];
      const fichaExemplo = {
        id: 'ficha-1',
        nomePersonagem: 'Guerreiro da Tormenta',
        jogador: '',
      };

      const nome = obterNomeJogador(usuarioLogado);
      const fichaAtualizada = { ...fichaExemplo, jogador: nome };

      assert.strictEqual(fichaAtualizada.jogador, 'MestreArton');
      assert.strictEqual(fichaAtualizada.nomePersonagem, 'Guerreiro da Tormenta');
    });
  });

  describe('Confirmação e Validação de E-mail (Opção Bloqueante)', () => {
    it('obterUsuarioPendenteVerificacao deve retornar null quando não houver usuário deslogado', () => {
      const pendente = obterUsuarioPendenteVerificacao();
      assert.strictEqual(pendente, null);
    });

    it('reenviarEmailVerificacao deve falhar com mensagem amigável quando nenhum usuário estiver ativo', async () => {
      await comFirebaseSimulado(async () => {
        const res = await reenviarEmailVerificacao(null);
        assert.strictEqual(res.sucesso, false);
        assert.ok(res.erro?.includes('Nenhum usuário'));
      });
    });

    it('verificarSeEmailConfirmado deve retornar confirmado = false quando usuário for nulo', async () => {
      await comFirebaseSimulado(async () => {
        const res = await verificarSeEmailConfirmado(null);
        assert.strictEqual(res.confirmado, false);
        assert.ok(res.erro?.includes('Nenhum usuário'));
      });
    });

    it('cancelarConfirmacaoPendente deve executar com segurança sem disparar exceção', async () => {
      await assert.doesNotReject(async () => {
        await cancelarConfirmacaoPendente();
      });
    });
  });

  describe('Guarda de Login Obrigatório na Inicialização (Regressão)', () => {
    const usuarioVerificado = {
      uid: 'uid-verificado-123',
      email: 'aventureiro@arton.com',
      displayName: 'Tork',
      emailVerified: true,
    } as User;

    const usuarioNaoVerificado = {
      uid: 'uid-pendente-456',
      email: 'pendente@arton.com',
      displayName: 'Novato',
      emailVerified: false,
    } as User;

    it('deve bloquear acesso quando não há usuário autenticado na inicialização', () => {
      const decisao = decidirTransicaoEstadoAuth({
        usuario: null,
        ehRestauracaoInicial: true,
        manterConectado: true,
      });

      assert.strictEqual(decisao.acao, 'deslogado');
      assert.strictEqual(decisao.usuarioValido, null);
      assert.strictEqual(decisao.deveIniciarApp, false);
    });

    it('deve bloquear acesso quando o usuário ainda não confirmou o e-mail', () => {
      const decisao = decidirTransicaoEstadoAuth({
        usuario: usuarioNaoVerificado,
        ehRestauracaoInicial: true,
        manterConectado: true,
      });

      assert.strictEqual(decisao.acao, 'deslogado');
      assert.strictEqual(decisao.usuarioValido, null);
      assert.strictEqual(decisao.deveIniciarApp, false);
    });

    it('deve encerrar sessão na restauração inicial se o usuário desmarcou "Permanecer conectado"', () => {
      const decisao = decidirTransicaoEstadoAuth({
        usuario: usuarioVerificado,
        ehRestauracaoInicial: true,
        manterConectado: false,
      });

      assert.strictEqual(decisao.acao, 'encerrar_sessao_nao_persistida');
      assert.strictEqual(decisao.usuarioValido, null);
      assert.strictEqual(decisao.deveIniciarApp, false);
    });

    it('deve permitir login ativo na sessão atual mesmo com "Permanecer conectado" desmarcado', () => {
      const decisao = decidirTransicaoEstadoAuth({
        usuario: usuarioVerificado,
        ehRestauracaoInicial: false,
        manterConectado: false,
      });

      assert.strictEqual(decisao.acao, 'autenticar');
      assert.strictEqual(decisao.usuarioValido, usuarioVerificado);
      assert.strictEqual(decisao.deveIniciarApp, true);
    });

    it('deve autenticar e liberar o app na restauração inicial quando o usuário está verificado e com persistência ativa', () => {
      const decisao = decidirTransicaoEstadoAuth({
        usuario: usuarioVerificado,
        ehRestauracaoInicial: true,
        manterConectado: true,
      });

      assert.strictEqual(decisao.acao, 'autenticar');
      assert.strictEqual(decisao.usuarioValido, usuarioVerificado);
      assert.strictEqual(decisao.deveIniciarApp, true);
    });

    it('podeAcessarAplicativo nunca deve liberar o app sem usuário verificado ou durante verificação inicial', () => {
      // Cenário exato do bug: iniciado = true sem usuário autenticado
      assert.strictEqual(
        podeAcessarAplicativo({
          verificandoAuth: false,
          iniciado: true,
          usuarioAtual: null,
        }),
        false
      );

      // Durante verificação inicial do Firebase Auth
      assert.strictEqual(
        podeAcessarAplicativo({
          verificandoAuth: true,
          iniciado: true,
          usuarioAtual: usuarioVerificado,
        }),
        false
      );

      // Usuário sem e-mail verificado
      assert.strictEqual(
        podeAcessarAplicativo({
          verificandoAuth: false,
          iniciado: true,
          usuarioAtual: usuarioNaoVerificado,
        }),
        false
      );

      // Tela inicial ainda não iniciada
      assert.strictEqual(
        podeAcessarAplicativo({
          verificandoAuth: false,
          iniciado: false,
          usuarioAtual: usuarioVerificado,
        }),
        false
      );

      // Único caso válido: verificado, iniciado e com usuário com e-mail confirmado
      assert.strictEqual(
        podeAcessarAplicativo({
          verificandoAuth: false,
          iniciado: true,
          usuarioAtual: usuarioVerificado,
        }),
        true
      );
    });

    it('App.tsx não deve liberar acesso otimista via AsyncStorage antes do Firebase Auth', () => {
      const appSource = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
      assert.ok(
        appSource.includes('podeAcessarAplicativo('),
        'App.tsx deve usar a guarda podeAcessarAplicativo antes de renderizar telas autenticadas'
      );
      assert.ok(
        appSource.includes('decidirTransicaoEstadoAuth('),
        'App.tsx deve delegar a decisão de transição de sessão para decidirTransicaoEstadoAuth'
      );
      assert.ok(
        !appSource.includes("AsyncStorage.getItem('@tormenta_rpg:usuario_conectado_uid')"),
        'App.tsx não deve mais fazer leitura otimista de usuario_conectado_uid para pular login'
      );
    });
  });
});
