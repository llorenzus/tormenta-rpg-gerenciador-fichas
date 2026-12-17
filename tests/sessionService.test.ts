import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  LIMITE_ROLAGENS_PADRAO,
  MAX_CONDICOES_MEMBRO,
  MAX_LIMITE_ROLAGENS,
  CACHE_TTL_MESAS_MS,
  CACHE_TTL_MEMBROS_MS,
  obterCacheMinhasMesas,
  salvarCacheMinhasMesas,
  invalidarCacheMinhasMesas,
  obterCacheMembrosMesa,
  salvarCacheMembrosMesa,
  invalidarCacheMembrosMesa,
  MAX_TAMANHO_NOME_MESA,
  alterarStatusSessao,
  atualizarResumoMembroSessao,
  criarMesaCampanha,
  definirPresencaMembroSessao,
  entrarMesaPorCodigo,
  enviarRolagemSessao,
  excluirMesaCampanha,
  filtrarRolagensVisiveis,
  formatarCodigoConviteAmigavel,
  gerarCodigoMesa,
  listarMembrosMesa,
  listarMinhasMesas,
  normalizarChaveConvite,
  normalizarLimiteRolagens,
  obterSessaoPorId,
  observarMembrosSessao,
  observarRolagensSessao,
  observarSessao,
  prepararPayloadResumoMembro,
  prepararPayloadRolagemSessao,
  regenerarCodigoMesa,
  removerParticipanteMesa,
  renomearMesaCampanha,
  sairDefinitivamenteDaMesa,
  sanitizarPayloadFirestore,
  SUBCOLECOES_SESSAO_LIMPEZA,
  validarCodigoConviteEntrada,
  validarIdSessao,
  validarNomeMesa,
  validarStatusSessao,
  validarUidUsuario,
} from '../src/services/sessionService';
import { RolagemSessao } from '../src/models/sessao';
import { MAX_DADOS_POR_ROLAGEM } from '../src/utils/diceRoller';

describe('sessionService.ts - Geração de Código de Convite', () => {
  it('deve gerar código amigável no formato TRPG-XXXX sem caracteres ambíguos', () => {
    for (let i = 0; i < 20; i++) {
      const codigo = gerarCodigoMesa();
      assert.match(codigo, /^TRPG-[A-HJ-NP-Z2-9]{4}$/);
      assert.strictEqual(codigo.length, 9);
    }
  });

  it('deve gerar código determinístico quando recebe gerador aleatório customizado', () => {
    const amostras = [0, 0.25, 0.5, 0.99];
    let idx = 0;
    const rng = () => amostras[idx++ % amostras.length];

    const codigo1 = gerarCodigoMesa(rng);
    idx = 0;
    const codigo2 = gerarCodigoMesa(rng);

    assert.strictEqual(codigo1, codigo2);
    assert.match(codigo1, /^TRPG-[A-HJ-NP-Z2-9]{4}$/);
  });

  it('deve normalizar chaves e formatar códigos amigáveis independentemente de caixa ou separadores', () => {
    assert.strictEqual(normalizarChaveConvite('  trpg-4f9k  '), 'TRPG4F9K');
    assert.strictEqual(normalizarChaveConvite('trpg 4f9k'), 'TRPG4F9K');
    assert.strictEqual(formatarCodigoConviteAmigavel('trpg4f9k'), 'TRPG-4F9K');
    assert.strictEqual(formatarCodigoConviteAmigavel('  trpg-4f9k '), 'TRPG-4F9K');
    assert.strictEqual(formatarCodigoConviteAmigavel('ab12c3'), 'AB12C3');

    const validado = validarCodigoConviteEntrada('  trpg-4f9k ');
    assert.deepStrictEqual(validado, {
      codigoAmigavel: 'TRPG-4F9K',
      codigoChave: 'TRPG4F9K',
    });
  });

  it('deve rejeitar códigos de convite vazios, curtos demais ou longos demais', () => {
    assert.throws(() => validarCodigoConviteEntrada(''), /Código de convite inválido/);
    assert.throws(() => validarCodigoConviteEntrada('A-1'), /Código de convite inválido/);
    assert.throws(() => validarCodigoConviteEntrada('A'.repeat(20)), /Código de convite inválido/);
    assert.throws(() => validarCodigoConviteEntrada(null as any), /Código de convite inválido/);
  });
});

describe('sessionService.ts - Sanitização de Payloads para Firestore', () => {
  it('sanitizarPayloadFirestore deve remover undefined recursivamente em objetos e arrays', () => {
    const dataExemplo = new Date('2026-01-01T00:00:00Z');
    class CustomSentinel {
      readonly tipo = 'sentinel';
    }
    const sentinel = new CustomSentinel();

    const entrada = {
      nome: 'Valeros',
      vazio: undefined,
      nulo: null,
      zero: 0,
      ativo: false,
      data: dataExemplo,
      sentinel,
      aninhado: {
        manter: 'ok',
        remover: undefined,
      },
      lista: [
        { lados: 20, resultado: 18, sinal: 1, descartado: undefined },
        undefined,
        { lados: 6, resultado: 4, sinal: 1, descartado: true },
      ],
    };

    const limpo = sanitizarPayloadFirestore(entrada) as Record<string, any>;

    assert.strictEqual('vazio' in limpo, false);
    assert.strictEqual(limpo.nome, 'Valeros');
    assert.strictEqual(limpo.nulo, null);
    assert.strictEqual(limpo.zero, 0);
    assert.strictEqual(limpo.ativo, false);
    assert.strictEqual(limpo.data, dataExemplo);
    assert.strictEqual(limpo.sentinel, sentinel);
    assert.deepStrictEqual(limpo.aninhado, { manter: 'ok' });
    assert.deepStrictEqual(limpo.lista, [
      { lados: 20, resultado: 18, sinal: 1 },
      { lados: 6, resultado: 4, sinal: 1, descartado: true },
    ]);
  });

  it('prepararPayloadResumoMembro deve suportar patch parcial sem undefined e ignorar campos arbitrários', () => {
    const payload = prepararPayloadResumoMembro(
      'uid-jogador-1',
      {
        pvAtual: -4,
        pvMax: 0,
        pmAtual: undefined,
        condicoes: ['Envenenado', ' Envenenado ', '', 'Caído'],
        online: true,
        campoMalicioso: 'nao-deve-passar',
      } as any,
      1700000123456
    );

    assert.strictEqual(payload.uid, 'uid-jogador-1');
    assert.strictEqual(payload.pvAtual, -4);
    assert.strictEqual(payload.pvMax, 1);
    assert.strictEqual('pmAtual' in payload, false);
    assert.strictEqual('campoMalicioso' in payload, false);
    assert.deepStrictEqual(payload.condicoes, ['Envenenado', 'Caído']);
    assert.strictEqual(payload.online, true);
    assert.strictEqual(payload.atualizadoEm, 1700000123456);
  });

  it('prepararPayloadResumoMembro deve limitar tamanho de strings e quantidade de condições', () => {
    const muitasCondicoes = Array.from({ length: MAX_CONDICOES_MEMBRO + 10 }, (_, i) => `Condicao ${i}`);

    const payload = prepararPayloadResumoMembro(
      'uid-jogador-2',
      {
        jogadorNome: 'A'.repeat(200),
        nomePersonagem: 'B'.repeat(200),
        characterId: 'C'.repeat(200),
        condicoes: muitasCondicoes,
      },
      1700000000000
    );

    assert.strictEqual((payload.jogadorNome as string).length, 80);
    assert.strictEqual((payload.nomePersonagem as string).length, 120);
    assert.strictEqual((payload.characterId as string).length, 64);
    assert.strictEqual((payload.condicoes as string[]).length, MAX_CONDICOES_MEMBRO);

    const payloadComAjuste = prepararPayloadResumoMembro(
      'uid-jogador-2',
      {
        pvAtual: 15,
        ajusteMestre: {
          id: 'mestre-pv-123',
          tipo: 'pv',
          deltaPv: -5,
          pvAtual: 15,
          criadoEm: 1700000100000,
        },
      },
      1700000100000
    );
    assert.deepStrictEqual(payloadComAjuste.ajusteMestre, {
      id: 'mestre-pv-123',
      tipo: 'pv',
      deltaPv: -5,
      pvAtual: 15,
      criadoEm: 1700000100000,
    });

    const payloadComAjustePm = prepararPayloadResumoMembro(
      'uid-jogador-2',
      {
        pmAtual: 6,
        ajusteMestre: {
          id: 'mestre-pm-124',
          tipo: 'pm',
          deltaPm: -4,
          pmAtual: 6,
          criadoEm: 1700000100500,
        },
      },
      1700000100500
    );
    assert.deepStrictEqual(payloadComAjustePm.ajusteMestre, {
      id: 'mestre-pm-124',
      tipo: 'pm',
      deltaPm: -4,
      pmAtual: 6,
      criadoEm: 1700000100500,
    });
  });

  it('prepararPayloadRolagemSessao deve validar limites de dados, truncar textos e eliminar undefined', () => {
    const payload = prepararPayloadRolagemSessao(
      {
        autorUid: 'uid-p1',
        autorNome: '  Lucas  ',
        personagemNome: 'Valeros',
        origem: 'Ataque com Espada Longa',
        formula: '1d20 + 8',
        dados: [{ lados: 20, resultado: 20, sinal: 1, descartado: undefined }],
        modificador: 8,
        total: 28,
        critico: true,
        falhaCritica: false,
        secreta: false,
      },
      'roll-abc',
      1700000999000
    );

    assert.strictEqual(payload.id, 'roll-abc');
    assert.strictEqual(payload.autorUid, 'uid-p1');
    assert.strictEqual(payload.autorNome, 'Lucas');
    assert.strictEqual(payload.criadoEm, 1700000999000);
    assert.strictEqual('descartado' in payload.dados[0], false);

    const dadosExcessivos = Array.from({ length: MAX_DADOS_POR_ROLAGEM + 1 }, () => ({
      lados: 6,
      resultado: 3,
      sinal: 1 as const,
    }));

    assert.throws(
      () =>
        prepararPayloadRolagemSessao(
          {
            autorUid: 'uid-p1',
            autorNome: 'Lucas',
            personagemNome: 'Valeros',
            origem: 'Dano',
            formula: '31d6',
            dados: dadosExcessivos,
            modificador: 0,
            total: 93,
            critico: false,
            falhaCritica: false,
            secreta: false,
          },
          'roll-excesso'
        ),
      /limite máximo de 30 dados/
    );
  });
});

describe('sessionService.ts - Filtro de Rolagens Secretas', () => {
  const rolagensExemplo: RolagemSessao[] = [
    {
      id: 'r1',
      autorUid: 'uid-mestre',
      autorNome: 'Mestre',
      personagemNome: 'Dragão',
      origem: 'Sopro de Fogo',
      formula: '6d6',
      dados: [{ lados: 6, resultado: 5, sinal: 1 }],
      modificador: 0,
      total: 30,
      critico: false,
      falhaCritica: false,
      secreta: true,
      criadoEm: 300,
    },
    {
      id: 'r2',
      autorUid: 'uid-ana',
      autorNome: 'Ana',
      personagemNome: 'Lyra',
      origem: 'Furtividade',
      formula: '1d20 + 7',
      dados: [{ lados: 20, resultado: 15, sinal: 1 }],
      modificador: 7,
      total: 22,
      critico: false,
      falhaCritica: false,
      secreta: true,
      criadoEm: 200,
    },
    {
      id: 'r3',
      autorUid: 'uid-lucas',
      autorNome: 'Lucas',
      personagemNome: 'Valeros',
      origem: 'Iniciativa',
      formula: '1d20 + 4',
      dados: [{ lados: 20, resultado: 12, sinal: 1 }],
      modificador: 4,
      total: 16,
      critico: false,
      falhaCritica: false,
      secreta: false,
      criadoEm: 100,
    },
  ];

  it('Mestre deve visualizar todas as rolagens (públicas e secretas)', () => {
    const visiveis = filtrarRolagensVisiveis(rolagensExemplo, 'uid-mestre', true);
    assert.deepStrictEqual(
      visiveis.map((r) => r.id),
      ['r1', 'r2', 'r3']
    );
  });

  it('Participante deve visualizar rolagens públicas e apenas suas próprias rolagens secretas', () => {
    const visiveisAna = filtrarRolagensVisiveis(rolagensExemplo, 'uid-ana', false);
    assert.deepStrictEqual(
      visiveisAna.map((r) => r.id),
      ['r2', 'r3']
    );

    const visiveisLucas = filtrarRolagensVisiveis(rolagensExemplo, 'uid-lucas', false);
    assert.deepStrictEqual(
      visiveisLucas.map((r) => r.id),
      ['r3']
    );
  });

  it('Usuário sem UID informado (não Mestre) deve visualizar somente rolagens públicas', () => {
    const visiveis = filtrarRolagensVisiveis(rolagensExemplo, undefined, false);
    assert.deepStrictEqual(
      visiveis.map((r) => r.id),
      ['r3']
    );
  });
});

describe('sessionService.ts - Validação de Parâmetros e Garantias Arquiteturais', () => {
  it('deve validar nome de mesa, ID de sessão, UID, status e limite de rolagens', () => {
    assert.strictEqual(validarNomeMesa('  Coração de Rubi  '), 'Coração de Rubi');
    assert.throws(() => validarNomeMesa('   '), /nome válido/);
    assert.throws(() => validarNomeMesa('X'.repeat(MAX_TAMANHO_NOME_MESA + 1)), /máximo/);

    assert.strictEqual(validarIdSessao(' sess-123 '), 'sess-123');
    assert.throws(() => validarIdSessao(''), /ID da sessão/);
    assert.throws(() => validarIdSessao('sess/invalida'), /formato inválido/);

    assert.strictEqual(validarUidUsuario(' uid-1 '), 'uid-1');
    assert.throws(() => validarUidUsuario(''), /UID obrigatório/);

    assert.strictEqual(validarStatusSessao('ao_vivo'), 'ao_vivo');
    assert.strictEqual(validarStatusSessao('pausada'), 'pausada');
    assert.throws(() => validarStatusSessao('encerrada'), /Status de sessão inválido/);

    assert.strictEqual(normalizarLimiteRolagens(undefined), LIMITE_ROLAGENS_PADRAO);
    assert.strictEqual(normalizarLimiteRolagens(0), 1);
    assert.strictEqual(normalizarLimiteRolagens(-5), 1);
    assert.strictEqual(normalizarLimiteRolagens(999), MAX_LIMITE_ROLAGENS);
    assert.strictEqual(normalizarLimiteRolagens(45), 45);
  });

  it('operações assíncronas devem rejeitar parâmetros inválidos antes de chamar o Firestore', async () => {
    await assert.rejects(() => criarMesaCampanha({ uid: '' }, 'Campanha'), /UID obrigatório/);
    await assert.rejects(() => criarMesaCampanha({ uid: 'gm-1' }, '   '), /nome válido/);
    await assert.rejects(() => entrarMesaPorCodigo({ uid: '' }, 'TRPG-4F9K'), /UID obrigatório/);
    await assert.rejects(() => entrarMesaPorCodigo({ uid: 'p-1' }, '12'), /Código de convite inválido/);
    await assert.rejects(() => alterarStatusSessao('', 'ao_vivo'), /ID da sessão/);
    await assert.rejects(() => alterarStatusSessao('sess-1', 'outra' as any), /Status de sessão inválido/);
    await assert.rejects(() => atualizarResumoMembroSessao('', 'u1', { pvAtual: 10 }), /ID da sessão/);
    await assert.rejects(() => definirPresencaMembroSessao('sess-1', '', false), /UID obrigatório/);
    await assert.rejects(() => obterSessaoPorId(''), /ID da sessão/);
    await assert.rejects(() => renomearMesaCampanha('', 'Novo Nome'), /ID da sessão/);
    await assert.rejects(() => renomearMesaCampanha('sess-1', '   '), /nome válido/);
    await assert.rejects(() => regenerarCodigoMesa(''), /ID da sessão/);
    await assert.rejects(() => listarMembrosMesa(''), /ID da sessão/);
    await assert.rejects(() => removerParticipanteMesa('', 'u1'), /ID da sessão/);
    await assert.rejects(() => removerParticipanteMesa('sess-1', ''), /UID obrigatório/);
    await assert.rejects(() => sairDefinitivamenteDaMesa('', 'u1'), /ID da sessão/);
    await assert.rejects(() => sairDefinitivamenteDaMesa('sess-1', ''), /UID obrigatório/);
    await assert.rejects(() => excluirMesaCampanha(''), /ID da sessão/);
    assert.deepStrictEqual([...SUBCOLECOES_SESSAO_LIMPEZA], ['rolls', 'members', 'combat', 'combat_private']);
    await assert.rejects(
      () =>
        enviarRolagemSessao('sess-1', {
          autorUid: 'u1',
          autorNome: 'Jogador',
          personagemNome: 'Herói',
          origem: 'Teste',
          formula: '',
          dados: [],
          modificador: 0,
          total: 0,
          critico: false,
          falhaCritica: false,
          secreta: false,
        }),
      /Fórmula da rolagem é obrigatória/
    );

    const mesasVazias = await listarMinhasMesas('');
    assert.deepStrictEqual(mesasVazias, []);
  });

  it('listeners com sessionId vazio devem retornar unsubscribe seguro e emitir estado vazio', () => {
    let sessaoRecebida: any = 'nao-chamado';
    const unsubSessao = observarSessao('', (mesa) => {
      sessaoRecebida = mesa;
    });
    assert.strictEqual(sessaoRecebida, null);
    assert.strictEqual(typeof unsubSessao, 'function');
    unsubSessao();

    let membrosRecebidos: any = null;
    const unsubMembros = observarMembrosSessao('   ', (membros) => {
      membrosRecebidos = membros;
    });
    assert.deepStrictEqual(membrosRecebidos, []);
    unsubMembros();

    let rolagensRecebidas: any = null;
    const unsubRolagens = observarRolagensSessao('', (rolagens) => {
      rolagensRecebidas = rolagens;
    });
    assert.deepStrictEqual(rolagensRecebidas, []);
    unsubRolagens();
  });

  it('sessionService.ts não deve conter heartbeat nem timers periódicos e firestore.rules deve preservar regras antigas e novas', () => {
    const serviceSource = fs.readFileSync(
      path.resolve(__dirname, '../src/services/sessionService.ts'),
      'utf8'
    );
    assert.strictEqual(/\bsetInterval\s*\(/.test(serviceSource), false);
    assert.strictEqual(/\bsetTimeout\s*\(/.test(serviceSource), false);

    const rulesSource = fs.readFileSync(
      path.resolve(__dirname, '../firestore.rules'),
      'utf8'
    );
    // Regras existentes preservadas
    assert.ok(rulesSource.includes('match /users/{userId}/characters/{characterId}'));
    assert.ok(rulesSource.includes('match /users_profiles/{profileUserId}'));
    assert.ok(rulesSource.includes('match /shared_characters/{characterId}'));
    // Novas regras da Sessão Online
    assert.ok(rulesSource.includes('match /session_invites/{codigo}'));
    assert.ok(rulesSource.includes('match /sessions/{sessionId}'));
    assert.ok(rulesSource.includes('match /members/{memberUid}'));
    assert.ok(rulesSource.includes('match /rolls/{rollId}'));
    assert.ok(rulesSource.includes('allow update: if false;'));
    assert.ok(rulesSource.includes('data.dados.size() <= 30'));
    assert.ok(rulesSource.includes('function isSelfLeavingSession('));
    assert.ok(rulesSource.includes("'codigoConvite'"));
    assert.ok(rulesSource.includes("'ultimaSessaoEm'"));
    assert.ok(rulesSource.includes("data.ajusteMestre.tipo in ['pv', 'pm', 'pe', 'recursos', 'condicoes']"));
    assert.ok(rulesSource.includes('memberUid != get(/databases/$(database)/documents/sessions/$(sessionId)).data.mestreUid'));
  });

  it('deve otimizar observarRolagensSessao (limite 20, secretas próprias sem duplicar públicas e fallbacks com limit) e isolar janela do Compêndio', () => {
    assert.strictEqual(LIMITE_ROLAGENS_PADRAO, 20);

    const sessionSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/services/sessionService.ts'),
      'utf8'
    );
    assert.ok(
      sessionSrc.includes("where('secreta', '==', true)"),
      'Query própria do jogador deve filtrar apenas rolagens secretas para não duplicar públicas'
    );
    assert.ok(
      !sessionSrc.includes('const qTodasFallback = query(rollsCol);'),
      'Fallback de rolagens do Mestre não deve consultar toda a subcoleção sem limit()'
    );
    assert.ok(
      !sessionSrc.includes("const qPublicasFallback = query(rollsCol, where('secreta', '==', false));"),
      'Fallback de rolagens públicas deve possuir limit()'
    );

    const appSrc = fs.readFileSync(
      path.resolve(__dirname, '../App.tsx'),
      'utf8'
    );
    assert.ok(
      appSrc.includes('isJanelaCompendio ? <JanelaCompendioStandalone /> : <AppConteudo />'),
      'Janela dedicada do Compêndio deve ser isolada no componente raiz App sem montar AppConteudo'
    );
  });

  it('deve manter cache com TTL e invalidação para listarMinhasMesas e listarMembrosMesa', () => {
    assert.strictEqual(CACHE_TTL_MESAS_MS, 180000);
    assert.strictEqual(CACHE_TTL_MEMBROS_MS, 180000);

    invalidarCacheMinhasMesas();
    invalidarCacheMembrosMesa();

    const mesaExemplo = {
      id: 'mesa-cache-1',
      nome: 'Campanha Teste',
      codigoConvite: 'TRPG-1234',
      mestreUid: 'uid-mestre',
      mestreNome: 'Mestre',
      status: 'pausada' as const,
      participantesUids: [],
      criadaEm: 1000,
      atualizadaEm: 1000,
    };

    salvarCacheMinhasMesas('uid-mestre', [mesaExemplo], 10_000, 60_000);
    assert.strictEqual(obterCacheMinhasMesas('uid-mestre', 30_000)?.length, 1);
    assert.strictEqual(obterCacheMinhasMesas('uid-mestre', 70_001), null, 'Cache deve expirar após o TTL');

    salvarCacheMinhasMesas('uid-mestre', [mesaExemplo], 10_000, 60_000);
    invalidarCacheMinhasMesas('uid-mestre');
    assert.strictEqual(obterCacheMinhasMesas('uid-mestre', 20_000), null, 'Invalidação deve limpar o cache');

    const membroExemplo = {
      uid: 'uid-jog',
      jogadorNome: 'Jogador',
      characterId: 'char-1',
      nomePersonagem: 'Herói',
      pvAtual: 20,
      pvMax: 20,
      pmAtual: 0,
      pmMax: 0,
      peAtual: 0,
      peMax: 0,
      ca: 15,
      fortitude: 2,
      reflexos: 2,
      vontade: 2,
      percepcao: 2,
      online: true,
      atualizadoEm: 1000,
    };

    salvarCacheMembrosMesa('mesa-cache-1', [membroExemplo], 10_000, 60_000);
    assert.strictEqual(obterCacheMembrosMesa('mesa-cache-1', 30_000)?.length, 1);
    invalidarCacheMembrosMesa('mesa-cache-1');
    assert.strictEqual(obterCacheMembrosMesa('mesa-cache-1', 30_000), null);
  });
});
