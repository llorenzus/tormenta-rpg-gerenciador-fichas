import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bestiarioOficial,
  converterMonstroParaCombatenteNpc,
  getMonstroOficialPorId,
  MANUAIS_BESTIARIO,
} from '../src/data/bestiario';
import {
  clonarMonstroParaCustomizado,
  normalizarMonstro,
} from '../src/storage/bestiarioStorage';

describe('Bestiário Oficial e Customizado', () => {
  it('deve conter a Aranha Gigante com os dados exatos do manual', () => {
    const aranha = getMonstroOficialPorId('aranha_gigante');
    assert.ok(aranha, 'Aranha Gigante deve existir no bestiarioOficial');
    assert.equal(aranha.nome, 'Aranha Gigante');
    assert.equal(aranha.nd, 2);
    assert.equal(aranha.dadosVida, 'Animal 4');
    assert.equal(aranha.tamanho, 'Grande (comprido)');
    assert.equal(aranha.tendencia, 'Neutro');
    assert.equal(aranha.iniciativa, 5);
    assert.equal(aranha.ca, 16);
    assert.equal(aranha.pv, 20);
    assert.deepEqual(aranha.resistencias, { fortitude: 5, reflexos: 8, vontade: 2 });
    assert.equal(aranha.deslocamento, '12m, escalar 12m');
    assert.deepEqual(aranha.atributos, {
      for: 15,
      des: 17,
      con: 12,
      int: 1,
      sab: 10,
      car: 2,
    });
    assert.equal(aranha.habilidadesEspeciais.length, 0);
    const mordida = aranha.ataquesCorpoACorpo[0];
    assert.ok(mordida && typeof mordida !== 'string');
    assert.equal(mordida.efeito_especial?.[0]?.nome, 'Veneno');
    const teia = aranha.ataquesDistancia[0];
    assert.ok(teia && typeof teia !== 'string');
    assert.equal(teia.efeito_especial?.[0]?.nome, 'Teia');

    const killbone = getMonstroOficialPorId('kill_bone');
    assert.ok(killbone);
    assert.equal(killbone.habilidadesEspeciais.length, 2);
    assert.equal(killbone.habilidadesEspeciais[0]?.nome, 'Redução de Dano');
    assert.equal(killbone.habilidadesEspeciais[1]?.nome, 'Espinhos');
    assert.equal(aranha.tesouro, 'nenhum');
  });

  it('deve conter as criaturas do Manual Básico com IDs únicos', () => {
    const ids = bestiarioOficial.map((m) => m.id);
    assert.ok(bestiarioOficial.length >= 55);
    assert.equal(new Set(ids).size, bestiarioOficial.length);
    for (const id of [
      'aranha_gigante',
      'asa_assassina',
      'kill_bone',
      'lobo_das_cavernas',
      'rato_gigante',
      'urso_coruja',
      'gargula',
      'golem_de_ferro',
      'objeto_animado_minimo',
      'objeto_animado_pequeno',
      'objeto_animado_medio',
      'objeto_animado_grande',
      'objeto_animado_enorme',
      'objeto_animado_descomunal',
      'objeto_animado_colossal',
      'soldado_mecanico',
      'elemental_ar_pequeno',
      'elemental_fogo_pequeno',
      'elemental_agua_medio',
      'elemental_terra_medio',
      'elemental_ar_enorme',
      'elemental_agua_enorme',
      'elemental_fogo_enorme',
      'elemental_terra_enorme',
      'guerreiro_de_chifres',
      'centauro',
      'centauro_chefe',
      'elfo_do_mar',
      'gnoll',
      'goblin',
      'hobgoblin',
      'bugbear',
      'kobold',
      'nagah',
      'nagah_cultista',
      'sprite',
      'sprite_encantadora',
      'ogro',
      'trog',
      'dragao_filhote',
      'dragao_jovem',
      'dragao_adulto',
      'dragao_veneravel',
      'ente',
      'homem_vegetal',
      'uktril',
      'geraktril',
      'reishid',
      'limo_sangrento',
      'otyugh',
      'troll',
      'carnical',
      'esqueleto',
      'sombra',
      'zumbi',
      'abelha_de_fogo',
      'esqueleto_arcano_do_ar',
      'esqueleto_arcano_maior_do_ar',
      'cromo_hidra',
      'esqueleto_arcano_da_eletricidade',
      'esqueleto_arcano_do_fogo',
      'esqueleto_arcano_maior_da_eletricidade',
      'esqueleto_arcano_maior_do_fogo',
      'esqueleto_arcano_maior_do_gelo',
      'lobo_das_neves',
      'necro_aranha',
      'sprout',
    ]) {
      assert.ok(getMonstroOficialPorId(id), `Deve conter ${id}`);
    }
    assert.ok(MANUAIS_BESTIARIO.includes('Manual Básico'));
    assert.ok(MANUAIS_BESTIARIO.includes('Manual do Arcano'));
    const golem = getMonstroOficialPorId('golem_de_ferro');
    assert.ok(golem);
    assert.equal(golem.atributos.con, null);
    assert.equal(golem.atributos.int, null);
  });

  it('deve converter um monstro para CombatenteNpcPrivado preservando PV, CA, resistências e notas', () => {
    const aranha = bestiarioOficial[0];
    const npc = converterMonstroParaCombatenteNpc(aranha, {
      nomeSufixo: '#1',
      ocultoNaOrdem: true,
    });
    assert.equal(npc.nome, 'Aranha Gigante #1');
    assert.equal(npc.pvAtual, 20);
    assert.equal(npc.pvMax, 20);
    assert.equal(npc.ca, 16);
    assert.equal(npc.iniciativaBonus, 5);
    assert.equal(npc.fortitude, 5);
    assert.equal(npc.reflexos, 8);
    assert.equal(npc.vontade, 2);
    assert.equal(npc.ocultoNaOrdem, true);
    assert.ok(npc.ataques && npc.ataques.length === 2);
    assert.equal(npc.ataques[0]?.nome, 'mordida');
    assert.equal(npc.ataques[0]?.acerto, 5);
    assert.equal(npc.ataques[0]?.dano, '1d8+4');
    assert.equal(npc.ataques[0]?.efeito_especial?.[0]?.nome, 'Veneno');
    assert.equal(npc.ataques[1]?.nome, 'teia');
    assert.equal(npc.ataques[1]?.acerto, 5);
    assert.equal(npc.ataques[1]?.dano, '');
    assert.equal(npc.ataques[1]?.efeito_especial?.[0]?.nome, 'Teia');
    assert.ok(npc.notasMestre?.includes('mordida +5'));
    assert.ok(npc.notasMestre?.includes('Teia (teia):'));
    assert.ok(npc.notasMestre?.includes('Veneno (mordida):'));
  });

  it('deve clonar um monstro oficial para edição customizada sem alterar o original', () => {
    const aranha = bestiarioOficial[0];
    const clone = clonarMonstroParaCustomizado(aranha);
    assert.notEqual(clone.id, aranha.id);
    assert.equal(clone.nome, 'Aranha Gigante (Variante)');
    assert.equal(clone.customizado, true);
    assert.equal(clone.pv, 20);

    const normalizado = normalizarMonstro({ nome: '  Goblin Chefe  ', pv: 0, ca: -5 });
    assert.equal(normalizado.nome, 'Goblin Chefe');
    assert.equal(normalizado.pv, 1);
    assert.equal(normalizado.ca, 1);
  });
});
