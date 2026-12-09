import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  aplicarCompartilhamentoFicha,
  aplicarRevogacaoCompartilhamento,
  aplicarVisibilidadeFichaNaMesa,
  mesclarFichasCompartilhadasPorId,
} from '../src/services/sharingService';
import { FichaPersonagem, normalizarFicha } from '../src/models/ficha';

function criarFichaBase(id: string, nome: string): FichaPersonagem {
  return normalizarFicha({
    id,
    nomePersonagem: nome,
    userId: 'user-dono-123',
    pvTotal: 20,
    pvAtual: 20,
    pmTotal: 5,
    pmAtual: 5,
    bba: 1,
    nivel: 1,
    forca: 14,
    destreza: 14,
    constituicao: 14,
    inteligencia: 10,
    sabedoria: 10,
    carisma: 10,
    caBonusTamanho: 0,
    caOutrosBonus: 0,
    fortitudeOutros: 0,
    reflexosOutros: 0,
    vontadeOutros: 0,
    pericias: [],
    habilidadesRaca: [],
    habilidadesClasse: [],
    manobras: [],
    talentos: [],
    magias: [],
    armas: [],
    armaduras: [],
    itensGerais: [],
  });
}

describe('Serviço de Compartilhamento de Fichas (sharingService)', () => {
  const donoMock = {
    uid: 'user-dono-123',
    email: 'mestre@tormenta.com',
    displayName: 'Mestre Arthur',
  };

  it('normalizarFicha deve preservar campos de compartilhamento e leitura', () => {
    const ficha = criarFichaBase('f-1', 'Ladino Sombrio');
    ficha.campanha = 'Fim dos Tempos';
    ficha.isCompartilhadaComigo = true;
    ficha.donoNome = 'Mestre Arthur';
    ficha.donoId = 'user-dono-123';
    ficha.sharedWithUids = ['alvo-456'];
    ficha.compartilhadaCom = [
      { uid: 'alvo-456', email: 'jogador@email.com', username: 'jogador_1', compartilhadoEm: 12345 },
    ];

    const normalizada = normalizarFicha(ficha);
    assert.strictEqual(normalizada.campanha, 'Fim dos Tempos');
    assert.strictEqual(normalizada.isCompartilhadaComigo, true);
    assert.strictEqual(normalizada.donoNome, 'Mestre Arthur');
    assert.strictEqual(normalizada.donoId, 'user-dono-123');
    assert.deepStrictEqual(normalizada.sharedWithUids, ['alvo-456']);
    assert.strictEqual(normalizada.compartilhadaCom?.length, 1);
    assert.strictEqual(normalizada.compartilhadaCom[0].uid, 'alvo-456');
  });

  it('aplicarCompartilhamentoFicha deve adicionar usuário aos compartilhados e definir dados do dono', () => {
    const ficha = criarFichaBase('f-2', 'Paladino da Luz');
    const alvo = {
      uid: 'jogador-789',
      email: 'jogador@email.com',
      username: 'paladino_fan',
      displayName: 'Fã de Paladino',
    };

    const fichaCompartilhada = aplicarCompartilhamentoFicha(donoMock, ficha, alvo);

    assert.ok(fichaCompartilhada.sharedWithUids?.includes('jogador-789'));
    assert.strictEqual(fichaCompartilhada.compartilhadaCom?.length, 1);
    assert.strictEqual(fichaCompartilhada.compartilhadaCom[0].uid, 'jogador-789');
    assert.strictEqual(fichaCompartilhada.donoId, 'user-dono-123');
    assert.strictEqual(fichaCompartilhada.donoNome, 'Mestre Arthur');
  });

  it('não deve permitir compartilhar ficha com a própria conta', () => {
    const ficha = criarFichaBase('f-3', 'Mago Elemental');
    const mesmoUsuario = {
      uid: 'user-dono-123',
      email: 'mestre@tormenta.com',
      username: 'mestre',
    };

    assert.throws(
      () => {
        aplicarCompartilhamentoFicha(donoMock, ficha, mesmoUsuario);
      },
      /Você já é o proprietário desta ficha/
    );
  });

  it('aplicarRevogacaoCompartilhamento deve revogar o acesso do usuário especificado', () => {
    let ficha = criarFichaBase('f-4', 'Bárbaro Furioso');
    const alvo1 = { uid: 'user-1', email: 'u1@test.com', username: 'u1' };
    const alvo2 = { uid: 'user-2', email: 'u2@test.com', username: 'u2' };

    ficha = aplicarCompartilhamentoFicha(donoMock, ficha, alvo1);
    ficha = aplicarCompartilhamentoFicha(donoMock, ficha, alvo2);

    assert.strictEqual(ficha.sharedWithUids?.length, 2);

    // Revoga o user-1
    const atualizada = aplicarRevogacaoCompartilhamento(donoMock, ficha, 'user-1');

    assert.strictEqual(atualizada.sharedWithUids?.length, 1);
    assert.strictEqual(atualizada.sharedWithUids[0], 'user-2');
    assert.strictEqual(atualizada.compartilhadaCom?.length, 1);
    assert.strictEqual(atualizada.compartilhadaCom[0].uid, 'user-2');
    assert.strictEqual(atualizada.ownerId, 'user-dono-123');

    // Revoga o último usuário -> sharedWithUids deve permanecer array vazio [] (nunca undefined)
    const semCompartilhamento = aplicarRevogacaoCompartilhamento(donoMock, atualizada, 'user-2');
    assert.deepStrictEqual(semCompartilhamento.sharedWithUids, []);
    assert.deepStrictEqual(semCompartilhamento.compartilhadaCom, []);
  });

  it('mesclarFichasCompartilhadasPorId deve deduplicar coleção raiz e legado mantendo a versão mais recente', () => {
    const raizAtual = { ...criarFichaBase('char-1', 'Paladino Raiz'), updatedAt: 4000, atualizadoEm: 4000 };
    const legadoAntigo = { ...criarFichaBase('char-1', 'Paladino Legado'), updatedAt: 2000, atualizadoEm: 2000 };
    const somenteLegado = { ...criarFichaBase('char-2', 'Bardo Legado'), updatedAt: 3000, atualizadoEm: 3000 };
    const empateRaiz = { ...criarFichaBase('char-3', 'Mago Raiz'), updatedAt: 2500, atualizadoEm: 2500 };
    const empateLegado = { ...criarFichaBase('char-3', 'Mago Legado'), updatedAt: 2500, atualizadoEm: 2500 };

    const resultado = mesclarFichasCompartilhadasPorId(
      [raizAtual, empateRaiz],
      [legadoAntigo, somenteLegado, empateLegado]
    );

    assert.strictEqual(resultado.length, 3);
    // Ordenado por timestamp decrescente
    assert.strictEqual(resultado[0].id, 'char-1');
    assert.strictEqual(resultado[0].nomePersonagem, 'Paladino Raiz');
    assert.strictEqual(resultado[1].id, 'char-2');
    assert.strictEqual(resultado[1].nomePersonagem, 'Bardo Legado');
    // Em empate de timestamp, prioriza coleção raiz `characters`
    assert.strictEqual(resultado[2].id, 'char-3');
    assert.strictEqual(resultado[2].nomePersonagem, 'Mago Raiz');
  });

  it('aplicarVisibilidadeFichaNaMesa deve controlar acesso opt-in (mestre, selecionados, grupo) preservando outras mesas', () => {
    const base = criarFichaBase('char-mesa', 'Kael');
    base.sharedWithUids = ['gm-outra-mesa'];

    // 1. Padrão 'mestre': adiciona mestre da mesa sem expor aos colegas e preserva outra mesa
    const r1 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: base,
      mestreUid: 'gm-1',
      visibilidade: 'mestre',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r1.mudou, true);
    assert.deepStrictEqual(r1.fichaAtualizada.sharedWithUids?.sort(), ['gm-1', 'gm-outra-mesa']);
    assert.deepStrictEqual(r1.uidsAutorizadosMesa, []);

    // 2. 'selecionados': libera colega-a, mantém colega-b bloqueado
    const r2 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r1.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'selecionados',
      autorizadosUids: ['colega-a'],
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r2.mudou, true);
    assert.deepStrictEqual(r2.fichaAtualizada.sharedWithUids?.sort(), [
      'colega-a',
      'gm-1',
      'gm-outra-mesa',
    ]);
    assert.deepStrictEqual(r2.uidsAutorizadosMesa, ['colega-a']);

    // 3. 'grupo': libera todos os participantes da mesa
    const r3 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r2.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'grupo',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r3.mudou, true);
    assert.deepStrictEqual(r3.fichaAtualizada.sharedWithUids?.sort(), [
      'colega-a',
      'colega-b',
      'gm-1',
      'gm-outra-mesa',
    ]);

    // 4. Voltar para 'mestre' revoga colega-a e colega-b desta mesa, preservando gm-1 e gm-outra-mesa
    const r4 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r3.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'mestre',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r4.mudou, true);
    assert.deepStrictEqual(r4.fichaAtualizada.sharedWithUids?.sort(), ['gm-1', 'gm-outra-mesa']);
  });
});
