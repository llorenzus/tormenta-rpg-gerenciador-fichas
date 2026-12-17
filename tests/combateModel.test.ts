import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  CombatenteNpcPrivado,
  CombatentePublicoSessao,
  EstadoCombateSessao,
  aplicarCondicaoComDuracao,
  avancarTurnoCombate,
  avancarTurnoCombateComExpiracoes,
  calcularEstadoSaudeCombatente,
  filtrarCombatentesVisiveisParaJogador,
  moverCombatenteNaOrdem,
  normalizarEstadoCombatePrivado,
  normalizarEstadoCombateSessao,
  ordenarCombatentesPorIniciativa,
  recalcularIndiceTurnoAposEdicao,
  removerCondicaoCombate,
  sincronizarNpcNoPublico,
  voltarTurnoCombate,
} from '../src/models/combate';

describe('Modelo de Combate em Sessão Online', () => {
  it('deve calcular estadoSaude qualitativo corretamente', () => {
    assert.strictEqual(calcularEstadoSaudeCombatente(30, 30), 'ileso');
    assert.strictEqual(calcularEstadoSaudeCombatente(20, 30), 'ferido');
    assert.strictEqual(calcularEstadoSaudeCombatente(7, 30), 'critico');
    assert.strictEqual(calcularEstadoSaudeCombatente(0, 30), 'caido');
    assert.strictEqual(calcularEstadoSaudeCombatente(-5, 30), 'caido');
  });

  it('deve ordenar combatentes por iniciativa e modificador sem desempate por nome', () => {
    const lista: CombatentePublicoSessao[] = [
      {
        id: 'npc_1',
        tipo: 'npc',
        nome: 'Zumbi',
        iniciativa: 15,
        modificadorIniciativa: 2,
        condicoes: [],
        estadoSaude: 'ileso',
      },
      {
        id: 'player_1',
        tipo: 'jogador',
        nome: 'Valeros',
        iniciativa: 15,
        modificadorIniciativa: 4,
        condicoes: [],
        estadoSaude: 'ileso',
      },
      {
        id: 'npc_2',
        tipo: 'npc',
        nome: 'Abissal',
        iniciativa: 15,
        modificadorIniciativa: 2,
        condicoes: [],
        estadoSaude: 'ileso',
      },
      {
        id: 'player_2',
        tipo: 'jogador',
        nome: 'Kael',
        iniciativa: 22,
        modificadorIniciativa: 5,
        condicoes: [],
        estadoSaude: 'ileso',
      },
    ];

    const ordenada = ordenarCombatentesPorIniciativa(lista);
    assert.deepStrictEqual(
      ordenada.map((c) => c.id),
      ['player_2', 'player_1', 'npc_1', 'npc_2']
    );
  });

  it('deve mover combatente manualmente para cima e para baixo na ordem', () => {
    const ordem: CombatentePublicoSessao[] = [
      { id: 'a', tipo: 'jogador', nome: 'A', iniciativa: 20, modificadorIniciativa: 2, condicoes: [], estadoSaude: 'ileso' },
      { id: 'b', tipo: 'npc', nome: 'B', iniciativa: 15, modificadorIniciativa: 1, condicoes: [], estadoSaude: 'ileso' },
      { id: 'c', tipo: 'npc', nome: 'C', iniciativa: 15, modificadorIniciativa: 1, condicoes: [], estadoSaude: 'ileso' },
    ];

    const subiu = moverCombatenteNaOrdem(ordem, 'c', 'subir');
    assert.deepStrictEqual(subiu.map((x) => x.id), ['a', 'c', 'b']);

    const desceu = moverCombatenteNaOrdem(subiu, 'a', 'descer');
    assert.deepStrictEqual(desceu.map((x) => x.id), ['c', 'a', 'b']);

    // Limites não alteram a lista
    assert.deepStrictEqual(moverCombatenteNaOrdem(ordem, 'a', 'subir').map((x) => x.id), ['a', 'b', 'c']);
    assert.deepStrictEqual(moverCombatenteNaOrdem(ordem, 'c', 'descer').map((x) => x.id), ['a', 'b', 'c']);
  });

  it('deve ocultar PV e CA do NPC no payload público até o Mestre revelar', () => {
    const npcOculto: CombatenteNpcPrivado = {
      id: 'npc_orc',
      nome: 'Orc Chefe',
      pvAtual: 15,
      pvMax: 45,
      ca: 18,
      iniciativaBonus: 2,
      fortitude: 6,
      reflexos: 3,
      vontade: 2,
      condicoes: ['Abalado'],
      notasMestre: 'Foge se cair abaixo de 10 PV',
      ocultoNaOrdem: false,
      pvRevelado: false,
      caRevelada: false,
    };

    const pubOculto = sincronizarNpcNoPublico(npcOculto, 14);
    assert.strictEqual(pubOculto.estadoSaude, 'ferido');
    assert.strictEqual(pubOculto.pvAtual, undefined);
    assert.strictEqual(pubOculto.pvMax, undefined);
    assert.strictEqual(pubOculto.ca, undefined);
    assert.strictEqual('notasMestre' in pubOculto, false);

    const npcRevelado: CombatenteNpcPrivado = {
      ...npcOculto,
      pvRevelado: true,
      caRevelada: true,
    };
    const pubRevelado = sincronizarNpcNoPublico(npcRevelado, 14);
    assert.strictEqual(pubRevelado.pvAtual, 15);
    assert.strictEqual(pubRevelado.pvMax, 45);
    assert.strictEqual(pubRevelado.ca, 18);
  });

  it('deve filtrar combatentes ocultos na ordem para a visão dos jogadores', () => {
    const ordem: CombatentePublicoSessao[] = [
      {
        id: 'p1',
        tipo: 'jogador',
        nome: 'Herói',
        iniciativa: 18,
        modificadorIniciativa: 3,
        ocultoNaOrdem: false,
        condicoes: [],
        estadoSaude: 'ileso',
      },
      {
        id: 'npc_emboscada',
        tipo: 'npc',
        nome: 'Assassino',
        iniciativa: 20,
        modificadorIniciativa: 6,
        ocultoNaOrdem: true,
        condicoes: [],
        estadoSaude: 'ileso',
      },
    ];

    const visiveis = filtrarCombatentesVisiveisParaJogador(ordem);
    assert.deepStrictEqual(
      visiveis.map((c) => c.id),
      ['p1']
    );
  });

  it('deve avançar e voltar turnos atualizando rodadaAtual corretamente', () => {
    const inicial: EstadoCombateSessao = {
      ativo: true,
      rodadaAtual: 1,
      turnoIndex: 0,
      combatenteAtivoId: 'a',
      iniciadoEm: 1000,
      atualizadoEm: 1000,
      ordemCombatentes: [
        {
          id: 'a',
          tipo: 'jogador',
          nome: 'A',
          iniciativa: 20,
          modificadorIniciativa: 2,
          condicoes: [],
          estadoSaude: 'ileso',
        },
        {
          id: 'b',
          tipo: 'npc',
          nome: 'B',
          iniciativa: 10,
          modificadorIniciativa: 1,
          condicoes: [],
          estadoSaude: 'ileso',
        },
      ],
    };

    const t1 = avancarTurnoCombate(inicial, 2000);
    assert.strictEqual(t1.rodadaAtual, 1);
    assert.strictEqual(t1.turnoIndex, 1);
    assert.strictEqual(t1.combatenteAtivoId, 'b');

    const t2 = avancarTurnoCombate(t1, 3000);
    assert.strictEqual(t2.rodadaAtual, 2);
    assert.strictEqual(t2.turnoIndex, 0);
    assert.strictEqual(t2.combatenteAtivoId, 'a');

    const v1 = voltarTurnoCombate(t2, 4000);
    assert.strictEqual(v1.rodadaAtual, 1);
    assert.strictEqual(v1.turnoIndex, 1);
    assert.strictEqual(v1.combatenteAtivoId, 'b');

    const v0 = voltarTurnoCombate(inicial, 5000);
    assert.strictEqual(v0.rodadaAtual, 1);
    assert.strictEqual(v0.turnoIndex, 0);
    assert.strictEqual(v0.combatenteAtivoId, 'a');
  });

  it('deve recalcular o índice do turno após reordenação ou remoção', () => {
    const ordem: CombatentePublicoSessao[] = [
      { id: 'x', tipo: 'npc', nome: 'X', iniciativa: 25, modificadorIniciativa: 0, condicoes: [], estadoSaude: 'ileso' },
      { id: 'y', tipo: 'jogador', nome: 'Y', iniciativa: 15, modificadorIniciativa: 0, condicoes: [], estadoSaude: 'ileso' },
    ];

    const mantido = recalcularIndiceTurnoAposEdicao(ordem, 'y', 0);
    assert.strictEqual(mantido.turnoIndex, 1);
    assert.strictEqual(mantido.combatenteAtivoId, 'y');

    const removido = recalcularIndiceTurnoAposEdicao(ordem, 'z', 5);
    assert.strictEqual(removido.turnoIndex, 1);
    assert.strictEqual(removido.combatenteAtivoId, 'y');
  });

  it('deve normalizar estado público e privado descartando campos inválidos ou não revelados', () => {
    const pub = normalizarEstadoCombateSessao({
      ativo: true,
      rodadaAtual: 0,
      turnoIndex: 99,
      ordemCombatentes: [
        {
          id: 'npc_1',
          tipo: 'npc',
          nome: 'Lobo',
          iniciativa: 12,
          pvRevelado: false,
          pvAtual: 99,
          pvMax: 99,
          caRevelada: false,
          ca: 20,
        },
      ],
    });

    assert.strictEqual(pub.rodadaAtual, 1);
    assert.strictEqual(pub.turnoIndex, 0);
    assert.strictEqual(pub.combatenteAtivoId, 'npc_1');
    assert.strictEqual(pub.ordemCombatentes[0].pvAtual, undefined);
    assert.strictEqual(pub.ordemCombatentes[0].ca, undefined);

    const priv = normalizarEstadoCombatePrivado({
      npcs: [{ id: 'npc_1', nome: 'Lobo', pvAtual: 14, pvMax: 20, ca: 15 }],
      atualizadoEm: 1234,
    });
    assert.strictEqual(priv.npcs.length, 1);
    assert.strictEqual(priv.npcs[0].pvAtual, 14);
    assert.strictEqual(priv.npcs[0].ca, 15);
  });

  it('deve aplicar, remover e decrementar duração de condições em rodadas ao avançar turno', () => {
    let conds = aplicarCondicaoComDuracao([], 'Abalado', 2);
    conds = aplicarCondicaoComDuracao(conds, 'Caído');
    assert.strictEqual(conds.length, 2);
    assert.strictEqual(conds[0].duracaoRodadas, 2);
    assert.strictEqual(conds[1].duracaoRodadas, undefined);

    const estado: EstadoCombateSessao = {
      ativo: true,
      rodadaAtual: 1,
      turnoIndex: 0,
      combatenteAtivoId: 'npc_1',
      iniciadoEm: 1000,
      atualizadoEm: 1000,
      ordemCombatentes: [
        {
          id: 'npc_1',
          tipo: 'npc',
          nome: 'Goblin',
          iniciativa: 18,
          modificadorIniciativa: 2,
          condicoes: conds.map((c) => c.nome),
          condicoesDetalhadas: conds,
          estadoSaude: 'ferido',
        },
        {
          id: 'p1',
          tipo: 'jogador',
          nome: 'Valeros',
          iniciativa: 12,
          modificadorIniciativa: 1,
          condicoes: [],
          estadoSaude: 'ileso',
        },
      ],
    };

    // Fim do turno 1 do Goblin: Abalado cai para 1 rodada, não expira ainda
    const r1 = avancarTurnoCombateComExpiracoes(estado, 2000);
    assert.strictEqual(r1.expiracoes.length, 0);
    assert.strictEqual(r1.novoEstado.ordemCombatentes[0].condicoesDetalhadas?.[0].duracaoRodadas, 1);

    // Avança turno do Valeros (volta pro Goblin na Rodada 2)
    const r1b = avancarTurnoCombateComExpiracoes(r1.novoEstado, 3000);
    assert.strictEqual(r1b.novoEstado.rodadaAtual, 2);

    // Fim do turno 2 do Goblin: Abalado expira! Caído (permanente) permanece
    const r2 = avancarTurnoCombateComExpiracoes(r1b.novoEstado, 4000);
    assert.strictEqual(r2.expiracoes.length, 1);
    assert.deepStrictEqual(r2.expiracoes[0], {
      combatenteId: 'npc_1',
      combatenteNome: 'Goblin',
      condicao: 'Abalado',
    });
    assert.deepStrictEqual(r2.novoEstado.ordemCombatentes[0].condicoes, ['Caído']);

    const aposRemocao = removerCondicaoCombate(
      r2.novoEstado.ordemCombatentes[0].condicoesDetalhadas ?? [],
      'Caído'
    );
    assert.strictEqual(aposRemocao.length, 0);
  });
});
