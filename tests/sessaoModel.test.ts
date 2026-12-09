import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  FichaPersonagem,
  calcularCaTotal,
  calcularResistencia,
  calcularTotalPericia,
  criarNovaFichaPadrao,
  obterPmMaxEfetivo,
  obterPvMaxEfetivo,
} from '../src/models/ficha';
import {
  TIMEOUT_PRESENCA_OBSOLETA_MS,
  contarRolagensNaoLidas,
  ehMembroOnlineEfetivo,
  extrairResumoMembroDaFicha,
  gerarCodigoConvite,
  normalizarCodigoConvite,
  normalizarMesaCampanha,
  normalizarMembroSessao,
  normalizarRolagemSessao,
  podeVerFichaDoMembro,
} from '../src/models/sessao';
import { buscarRegraCondicao } from '../src/data/regras';
import { MAX_DADOS_POR_ROLAGEM } from '../src/utils/diceRoller';

function criarFichaExemplo(): FichaPersonagem {
  const base = criarNovaFichaPadrao();
  const pericias = base.pericias.map((p) =>
    p.nome === 'Percepção' ? { ...p, treinada: true, outrosBonus: 2 } : p
  );

  return {
    ...base,
    id: 'ficha-valeros',
    nomePersonagem: 'Valeros',
    jogador: 'Lucas',
    nivel: 6,
    forca: 18,
    destreza: 14,
    constituicao: 16,
    inteligencia: 10,
    sabedoria: 14,
    carisma: 12,
    pvTotal: 62,
    pvAtual: 48,
    pmTotal: 12,
    pmAtual: 9,
    peTotal: 5,
    peAtual: 3,
    caBonusTamanho: 0,
    caOutrosBonus: 1,
    fortitudeOutros: 3,
    reflexosOutros: 2,
    vontadeOutros: 1,
    armaduras: [
      { id: 'arm-1', nome: 'Cota de Malha', tipo: 'ARMADURA', bonusCa: 5, equipada: true },
      { id: 'esc-1', nome: 'Escudo Pesado', tipo: 'ESCUDO', bonusCa: 2, equipada: true },
      { id: 'arm-2', nome: 'Gibão Reserva', tipo: 'ARMADURA', bonusCa: 3, equipada: false },
    ],
    pericias,
    buffsTemporarios: {
      sabedoria: 2,
      ca: 2,
      fortitude: 1,
      pvMax: 10,
      pmMax: 4,
    },
  };
}

describe('sessao.ts - Modelos e Normalizadores da Sessão Online', () => {
  it('deve normalizar MesaCampanha com segurança e fallback de status pausada', () => {
    const mesa = normalizarMesaCampanha(
      {
        nome: '  Coração de Rubi  ',
        codigoConvite: ' ab-12 c3 ',
        mestreUid: 'uid-mestre',
        mestreNome: '  Mestre Arton  ',
        status: 'invalido' as any,
        participantesUids: ['uid-1', ' uid-1 ', '', 'uid-2', 123 as any],
        criadaEm: { toMillis: () => 1700000000000 } as any,
        atualizadaEm: { seconds: 1700000100, nanoseconds: 500_000_000 } as any,
      },
      'mesa-fallback'
    );

    assert.strictEqual(mesa.id, 'mesa-fallback');
    assert.strictEqual(mesa.nome, 'Coração de Rubi');
    assert.strictEqual(mesa.codigoConvite, 'AB12C3');
    assert.strictEqual(mesa.mestreUid, 'uid-mestre');
    assert.strictEqual(mesa.mestreNome, 'Mestre Arton');
    assert.strictEqual(mesa.status, 'pausada');
    assert.deepStrictEqual(mesa.participantesUids, ['uid-1', 'uid-2']);
    assert.strictEqual(mesa.criadaEm, 1700000000000);
    assert.strictEqual(mesa.atualizadaEm, 1700000100500);

    const mesaAoVivo = normalizarMesaCampanha({ id: 'm2', status: 'ao_vivo', ultimaSessaoEm: 1700000900000 });
    assert.strictEqual(mesaAoVivo.status, 'ao_vivo');
    assert.strictEqual(mesaAoVivo.ultimaSessaoEm, 1700000900000);

    const mesaNula = normalizarMesaCampanha(null, 'm-null');
    assert.strictEqual(mesaNula.id, 'm-null');
    assert.strictEqual(mesaNula.nome, 'Mesa sem nome');
    assert.strictEqual(mesaNula.status, 'pausada');
    assert.deepStrictEqual(mesaNula.participantesUids, []);
  });

  it('deve normalizar MembroSessao preservando PV negativo e deduplicando condições', () => {
    const membro = normalizarMembroSessao(
      {
        jogadorNome: '  Ana  ',
        characterId: 'char-1',
        nomePersonagem: '  Lyra  ',
        pvAtual: -5,
        pvMax: 0,
        pmAtual: 4,
        pmMax: -3,
        peAtual: 1,
        peMax: 2,
        ca: 18,
        fortitude: -1,
        reflexos: 5,
        vontade: 7,
        percepcao: 9,
        condicoes: ['Envenenado', ' Envenenado ', '', 'Abalado'],
        online: true,
        atualizadoEm: 1700000500000,
      },
      'uid-ana'
    );

    assert.strictEqual(membro.uid, 'uid-ana');
    assert.strictEqual(membro.jogadorNome, 'Ana');
    assert.strictEqual(membro.nomePersonagem, 'Lyra');
    assert.strictEqual(membro.pvAtual, -5);
    assert.strictEqual(membro.pvMax, 1);
    assert.strictEqual(membro.pmMax, 0);
    assert.strictEqual(membro.fortitude, -1);
    assert.deepStrictEqual(membro.condicoes, ['Envenenado', 'Abalado']);
    assert.strictEqual(membro.online, true);
    assert.strictEqual(membro.atualizadoEm, 1700000500000);
  });

  it('deve normalizar RolagemSessao respeitando limite de dados e recalculando total se ausente', () => {
    const dadosExcessivos = Array.from({ length: MAX_DADOS_POR_ROLAGEM + 10 }, () => ({
      lados: 6,
      resultado: 4,
      sinal: 1 as const,
    }));

    const rolagemLimitada = normalizarRolagemSessao(
      {
        autorUid: 'u1',
        autorNome: 'Pedro',
        personagemNome: 'Kael',
        origem: 'Bola de Fogo',
        formula: '40d6',
        dados: dadosExcessivos,
        modificador: 2,
        secreta: true,
      },
      'roll-1'
    );

    assert.strictEqual(rolagemLimitada.id, 'roll-1');
    assert.strictEqual(rolagemLimitada.dados.length, MAX_DADOS_POR_ROLAGEM);
    assert.strictEqual(rolagemLimitada.total, MAX_DADOS_POR_ROLAGEM * 4 + 2);
    assert.strictEqual(rolagemLimitada.secreta, true);

    const rolagemComDescarteEInvalidos = normalizarRolagemSessao({
      id: 'roll-2',
      dados: [
        { lados: 20, resultado: 20, sinal: 1 },
        { lados: 20, resultado: 3, sinal: 1, descartado: true },
        { lados: 1, resultado: 1, sinal: 1 }, // inválido (lados < 2)
        { lados: 2000, resultado: 50, sinal: 1 }, // inválido (lados > 1000)
        { lados: 4, resultado: 99, sinal: -1 }, // resultado clampado para 4
      ],
      modificador: 5,
      critico: true,
      falhaCritica: false,
    });

    assert.deepStrictEqual(rolagemComDescarteEInvalidos.dados, [
      { lados: 20, resultado: 20, sinal: 1 },
      { lados: 20, resultado: 3, sinal: 1, descartado: true },
      { lados: 4, resultado: 4, sinal: -1 },
    ]);
    assert.strictEqual(rolagemComDescarteEInvalidos.total, 20 - 4 + 5);
    assert.strictEqual(rolagemComDescarteEInvalidos.critico, true);
  });

  it('deve extrair resumo do membro reaproveitando os cálculos oficiais da ficha (incluindo buffs)', () => {
    const ficha = criarFichaExemplo();
    const percepcaoItem = ficha.pericias.find((p) => p.nome === 'Percepção')!;

    const resumo = extrairResumoMembroDaFicha(ficha, 'uid-lucas', 'Lucas GM', {
      condicoes: ['Inspirado'],
      online: true,
      atualizadoEm: 1700001234567,
    });

    assert.strictEqual(resumo.uid, 'uid-lucas');
    assert.strictEqual(resumo.jogadorNome, 'Lucas GM');
    assert.strictEqual(resumo.characterId, 'ficha-valeros');
    assert.strictEqual(resumo.nomePersonagem, 'Valeros');
    assert.strictEqual(resumo.pvAtual, 48);
    assert.strictEqual(resumo.pvMax, obterPvMaxEfetivo(ficha)); // 62 + 10 = 72
    assert.strictEqual(resumo.pvMax, 72);
    assert.strictEqual(resumo.pmAtual, 9);
    assert.strictEqual(resumo.pmMax, obterPmMaxEfetivo(ficha)); // 12 + 4 = 16
    assert.strictEqual(resumo.pmMax, 16);
    assert.strictEqual(resumo.peAtual, 3);
    assert.strictEqual(resumo.peMax, 5);
    assert.strictEqual(resumo.ca, calcularCaTotal(ficha)); // 10 + 3 + 2 + 5 + 2 + 0 + 1 + 2 = 25
    assert.strictEqual(resumo.ca, 25);
    assert.strictEqual(resumo.fortitude, calcularResistencia(ficha, 'fortitude')); // 3 + 3 + 3 + 1 = 10
    assert.strictEqual(resumo.reflexos, calcularResistencia(ficha, 'reflexos')); // 3 + 2 + 2 = 7
    assert.strictEqual(resumo.vontade, calcularResistencia(ficha, 'vontade')); // 3 + 3 (SAB 14+2=16 -> +3) + 1 = 7
    assert.strictEqual(resumo.percepcao, calcularTotalPericia(ficha, percepcaoItem)); // (6+3) + 3 + 2 = 14
    assert.strictEqual(resumo.percepcao, 14);
    assert.deepStrictEqual(resumo.condicoes, ['Inspirado']);
    assert.strictEqual(resumo.online, true);
    assert.strictEqual(resumo.atualizadoEm, 1700001234567);
  });

  it('deve calcular Percepção não treinada como fallback quando ficha.pericias estiver vazia', () => {
    const ficha = criarNovaFichaPadrao();
    ficha.nivel = 4; // 1/2 nível = 2
    ficha.sabedoria = 14; // mod +2
    ficha.pericias = [];
    ficha.nomePersonagem = '';
    ficha.jogador = 'Jogador da Ficha';
    ficha.peTotal = undefined;
    ficha.peAtual = undefined;

    const resumo = extrairResumoMembroDaFicha(ficha, 'uid-2', '');

    assert.strictEqual(resumo.nomePersonagem, 'Sem Nome');
    assert.strictEqual(resumo.jogadorNome, 'Jogador da Ficha');
    assert.strictEqual(resumo.peMax, 0);
    assert.strictEqual(resumo.peAtual, 0);
    assert.strictEqual(resumo.percepcao, 4); // 2 + 2
  });

  it('deve gerar e normalizar códigos de convite sem caracteres ambíguos', () => {
    assert.strictEqual(normalizarCodigoConvite('  tr-9k 2x  '), 'TR9K2X');

    const codigo = gerarCodigoConvite(6);
    assert.strictEqual(codigo.length, 6);
    assert.match(codigo, /^[A-HJ-NP-Z2-9]{6}$/);
  });

  it('extrairResumoMembroDaFicha deve espelhar ficha.condicoes automaticamente quando opcoes.condicoes não for passado', () => {
    const ficha = criarFichaExemplo();
    ficha.condicoes = ['Abalado', 'Caído'];

    const resumo = extrairResumoMembroDaFicha(ficha, 'uid-lucas', 'Lucas');
    assert.deepStrictEqual(resumo.condicoes, ['Abalado', 'Caído']);
  });

  it('normalizarMembroSessao deve preservar ajusteMestre válido e ehMembroOnlineEfetivo deve detectar presença obsoleta', () => {
    const agora = 1_700_000_000_000;
    const membro = normalizarMembroSessao(
      {
        uid: 'u1',
        online: true,
        atualizadoEm: agora,
        ajusteMestre: {
          id: 'mestre-pv-1',
          tipo: 'pv',
          deltaPv: -7,
          pvAtual: 23,
          criadoEm: agora,
        },
      },
      'u1'
    );

    assert.deepStrictEqual(membro.ajusteMestre, {
      id: 'mestre-pv-1',
      tipo: 'pv',
      deltaPv: -7,
      pvAtual: 23,
      criadoEm: agora,
    });

    assert.strictEqual(ehMembroOnlineEfetivo(membro, agora + 60_000), true);
    assert.strictEqual(
      ehMembroOnlineEfetivo(membro, agora + TIMEOUT_PRESENCA_OBSOLETA_MS + 1),
      false
    );
    assert.strictEqual(ehMembroOnlineEfetivo({ ...membro, online: false }, agora), false);
  });

  it('podeVerFichaDoMembro deve respeitar padrão Apenas Mestre e modos selecionados/grupo', () => {
    const base = {
      uid: 'uid-dono',
      characterId: 'char-1',
    };

    // Padrão (sem visibilidadeFicha definida): apenas o Mestre vê
    assert.strictEqual(podeVerFichaDoMembro(base, 'uid-mestre', 'uid-mestre'), true);
    assert.strictEqual(podeVerFichaDoMembro(base, 'uid-colega-1', 'uid-mestre'), false);
    assert.strictEqual(podeVerFichaDoMembro(base, 'uid-dono', 'uid-mestre'), false);

    // Selecionados: Mestre + apenas colegas autorizados
    const selecionados = {
      ...base,
      visibilidadeFicha: 'selecionados' as const,
      autorizadosVerFichaUids: ['uid-colega-1'],
    };
    assert.strictEqual(podeVerFichaDoMembro(selecionados, 'uid-mestre', 'uid-mestre'), true);
    assert.strictEqual(podeVerFichaDoMembro(selecionados, 'uid-colega-1', 'uid-mestre'), true);
    assert.strictEqual(podeVerFichaDoMembro(selecionados, 'uid-colega-2', 'uid-mestre'), false);

    // Grupo: todos os colegas da mesa veem
    const grupo = {
      ...base,
      visibilidadeFicha: 'grupo' as const,
    };
    assert.strictEqual(podeVerFichaDoMembro(grupo, 'uid-colega-2', 'uid-mestre'), true);
  });

  it('normalizarMembroSessao deve preservar ajusteMestre para PM e PE', () => {
    const agora = 1_700_000_000_000;
    const membroPm = normalizarMembroSessao(
      {
        uid: 'u1',
        ajusteMestre: {
          id: 'mestre-pm-1',
          tipo: 'pm',
          deltaPm: -3,
          pmAtual: 7,
          criadoEm: agora,
        },
      },
      'u1'
    );
    assert.deepStrictEqual(membroPm.ajusteMestre, {
      id: 'mestre-pm-1',
      tipo: 'pm',
      deltaPm: -3,
      pmAtual: 7,
      criadoEm: agora,
    });

    const membroPe = normalizarMembroSessao(
      {
        uid: 'u1',
        ajusteMestre: {
          id: 'mestre-pe-1',
          tipo: 'pe',
          deltaPe: 1,
          peAtual: 4,
          criadoEm: agora,
        },
      },
      'u1'
    );
    assert.deepStrictEqual(membroPe.ajusteMestre, {
      id: 'mestre-pe-1',
      tipo: 'pe',
      deltaPe: 1,
      peAtual: 4,
      criadoEm: agora,
    });
  });

  it('contarRolagensNaoLidas deve ignorar rolagens próprias e anteriores ao marco local', () => {
    const baseRoll = {
      autorNome: 'Alguém',
      personagemNome: 'Herói',
      origem: 'Teste',
      formula: '1d20',
      dados: [{ lados: 20, resultado: 10, sinal: 1 as const }],
      modificador: 0,
      total: 10,
      critico: false,
      falhaCritica: false,
      secreta: false,
    };

    const rolagens = [
      { ...baseRoll, id: 'r1', autorUid: 'uid-outro', criadoEm: 1000 }, // antiga
      { ...baseRoll, id: 'r2', autorUid: 'uid-eu', criadoEm: 1500 }, // própria
      { ...baseRoll, id: 'r3', autorUid: 'uid-outro', criadoEm: 2000 }, // nova de colega
      { ...baseRoll, id: 'r4', autorUid: 'uid-mestre', criadoEm: 2500 }, // nova do mestre
    ];

    assert.strictEqual(contarRolagensNaoLidas(rolagens, 1000, 'uid-eu'), 2);
    assert.strictEqual(contarRolagensNaoLidas(rolagens, 2500, 'uid-eu'), 0);
    assert.strictEqual(contarRolagensNaoLidas(rolagens, 1000, null), 3);
  });

  it('buscarRegraCondicao deve localizar regras oficiais ignorando acento/caixa e retornar null para personalizadas', () => {
    const abalado = buscarRegraCondicao('abalado');
    assert.ok(abalado && abalado.nome.toLowerCase() === 'abalado' && abalado.descricao.length > 10);

    const caido = buscarRegraCondicao('Caido');
    assert.ok(caido && caido.descricao.length > 10);

    assert.strictEqual(buscarRegraCondicao('Maldição Inventada da Campanha'), null);
    assert.strictEqual(buscarRegraCondicao(''), null);
  });
});
