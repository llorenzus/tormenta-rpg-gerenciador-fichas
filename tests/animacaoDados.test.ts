import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { RolagemSessao } from '../src/models/sessao';
import { rolarFormula } from '../src/utils/diceRoller';
import {
  MAX_DADOS_ANIMADOS,
  OPCOES_PREFERENCIA_ANIMACAO,
  carregarPreferenciaAnimacaoDados,
  deveAnimarRolagem,
  montarFormulaD20ComBonus,
  normalizarFormulaDanoArma,
  obterFormaGeometricaDado,
  prepararDadosParaAnimacao,
  salvarPreferenciaAnimacaoDados,
} from '../src/utils/animacaoDadosUtils';
import {
  carregarPreferenciaSomDados,
  salvarPreferenciaSomDados,
  tocarSomCritico,
  tocarSomFalhaCritica,
  tocarSomRolagemDados,
} from '../src/utils/diceSound';
import { StorageAssincronoLeve } from '../src/services/sessaoAtivaManager';

function criarFakeStorage(): StorageAssincronoLeve {
  const mapa = new Map<string, string>();
  return {
    async getItem(k) {
      return mapa.has(k) ? mapa.get(k)! : null;
    },
    async setItem(k, v) {
      mapa.set(k, v);
    },
  };
}

function criarRolagemExemplo(override?: Partial<RolagemSessao>): RolagemSessao {
  return {
    id: 'roll-1',
    autorUid: 'uid-jogador-1',
    autorNome: 'Lorenzo',
    personagemNome: 'Valeros',
    origem: 'Perícia: Percepção',
    formula: '1d20 + 7',
    dados: [{ lados: 20, resultado: 18, sinal: 1 }],
    modificador: 7,
    total: 25,
    critico: false,
    falhaCritica: false,
    secreta: false,
    criadoEm: 2000,
    ...override,
  };
}

describe('animacaoDadosUtils - Formas Geométricas e Quantidade Dinâmica', () => {
  it('deve mapear cada tipo de dado para sua forma geométrica distinta', () => {
    assert.strictEqual(obterFormaGeometricaDado(4), 'triangulo');
    assert.strictEqual(obterFormaGeometricaDado(6), 'quadrado');
    assert.strictEqual(obterFormaGeometricaDado(8), 'losango');
    assert.strictEqual(obterFormaGeometricaDado(10), 'pipa');
    assert.strictEqual(obterFormaGeometricaDado(100), 'pipa');
    assert.strictEqual(obterFormaGeometricaDado(12), 'pentagono');
    assert.strictEqual(obterFormaGeometricaDado(20), 'hexagono');
  });

  it('deve preparar exatamente a quantidade de dados da rolagem e limitar em 12 com badge excedente', () => {
    const roll2d20 = rolarFormula('2d20', () => 0.5);
    const prep2d20 = prepararDadosParaAnimacao(roll2d20.dados);
    assert.strictEqual(prep2d20.dadosVisiveis.length, 2);
    assert.strictEqual(prep2d20.excedente, 0);

    const rollMisto = rolarFormula('1d10+2d4', () => 0.5);
    const prepMisto = prepararDadosParaAnimacao(rollMisto.dados);
    assert.strictEqual(prepMisto.dadosVisiveis.length, 3);
    assert.strictEqual(prepMisto.dadosVisiveis[0].lados, 10);
    assert.strictEqual(prepMisto.dadosVisiveis[1].lados, 4);
    assert.strictEqual(prepMisto.dadosVisiveis[2].lados, 4);
    assert.strictEqual(prepMisto.excedente, 0);

    const roll15d6 = rolarFormula('15d6', () => 0.5);
    const prep15d6 = prepararDadosParaAnimacao(roll15d6.dados);
    assert.strictEqual(MAX_DADOS_ANIMADOS, 12);
    assert.strictEqual(prep15d6.dadosVisiveis.length, 12);
    assert.strictEqual(prep15d6.excedente, 3);
  });
});

describe('animacaoDadosUtils - Filtro Obrigatório de Histórico e Preferência', () => {
  it('NUNCA deve animar rolagens antigas com criadoEm <= entrouEmTimestamp', () => {
    const antiga = criarRolagemExemplo({ id: 'old-1', criadoEm: 1000 });
    const exatamenteNaEntrada = criarRolagemExemplo({ id: 'eq-1', criadoEm: 1500 });
    const nova = criarRolagemExemplo({ id: 'new-1', criadoEm: 1501 });

    assert.strictEqual(
      deveAnimarRolagem(antiga, {
        preferencia: 'todas',
        usuarioUid: 'uid-jogador-1',
        entrouEmTimestamp: 1500,
        isLocalSolo: false,
      }),
      false
    );

    assert.strictEqual(
      deveAnimarRolagem(exatamenteNaEntrada, {
        preferencia: 'todas',
        usuarioUid: 'uid-jogador-1',
        entrouEmTimestamp: 1500,
        isLocalSolo: false,
      }),
      false
    );

    assert.strictEqual(
      deveAnimarRolagem(nova, {
        preferencia: 'todas',
        usuarioUid: 'uid-jogador-1',
        entrouEmTimestamp: 1500,
        isLocalSolo: false,
      }),
      true
    );
  });

  it('deve respeitar as 3 preferências do usuário (todas, proprias, desativado) e deduplicar IDs', () => {
    const rollOutro = criarRolagemExemplo({ id: 'r-outro', autorUid: 'uid-outro', criadoEm: 3000 });
    const rollMinha = criarRolagemExemplo({ id: 'r-minha', autorUid: 'uid-eu', criadoEm: 3000 });

    // Desativado bloqueia tudo (online e solo)
    assert.strictEqual(
      deveAnimarRolagem(rollMinha, {
        preferencia: 'desativado',
        usuarioUid: 'uid-eu',
        entrouEmTimestamp: 1000,
        isLocalSolo: false,
      }),
      false
    );
    assert.strictEqual(
      deveAnimarRolagem(rollMinha, {
        preferencia: 'desativado',
        usuarioUid: 'uid-eu',
        entrouEmTimestamp: null,
        isLocalSolo: true,
      }),
      false
    );

    // Só minhas rolagens: bloqueia rolagens de outros e permite próprias e solo
    assert.strictEqual(
      deveAnimarRolagem(rollOutro, {
        preferencia: 'proprias',
        usuarioUid: 'uid-eu',
        entrouEmTimestamp: 1000,
        isLocalSolo: false,
      }),
      false
    );
    assert.strictEqual(
      deveAnimarRolagem(rollMinha, {
        preferencia: 'proprias',
        usuarioUid: 'uid-eu',
        entrouEmTimestamp: 1000,
        isLocalSolo: false,
      }),
      true
    );
    assert.strictEqual(
      deveAnimarRolagem(rollMinha, {
        preferencia: 'proprias',
        usuarioUid: null,
        entrouEmTimestamp: null,
        isLocalSolo: true,
      }),
      true
    );

    // Deduplicação por ID já animado
    const jaAnimados = new Set(['r-minha']);
    assert.strictEqual(
      deveAnimarRolagem(rollMinha, {
        preferencia: 'todas',
        usuarioUid: 'uid-eu',
        entrouEmTimestamp: 1000,
        idsJaAnimados: jaAnimados,
      }),
      false
    );
  });

  it('deve persistir e recuperar a preferência de animação no AsyncStorage', async () => {
    const storage = criarFakeStorage();
    assert.strictEqual(await carregarPreferenciaAnimacaoDados(storage), 'todas');

    await salvarPreferenciaAnimacaoDados('proprias', storage);
    assert.strictEqual(await carregarPreferenciaAnimacaoDados(storage), 'proprias');

    await salvarPreferenciaAnimacaoDados('desativado', storage);
    assert.strictEqual(await carregarPreferenciaAnimacaoDados(storage), 'desativado');

    assert.deepStrictEqual(
      OPCOES_PREFERENCIA_ANIMACAO.map((o) => o.rotulo),
      ['Animar todas', 'Só minhas rolagens', 'Desativar animações']
    );
  });
});

describe('animacaoDadosUtils - Fórmulas de Rolagem Rápida 1 Toque', () => {
  it('deve montar fórmulas d20 com bônus positivo, negativo e zero', () => {
    assert.strictEqual(montarFormulaD20ComBonus(7), '1d20 + 7');
    assert.strictEqual(montarFormulaD20ComBonus(-2), '1d20 - 2');
    assert.strictEqual(montarFormulaD20ComBonus(0), '1d20');
  });

  it('deve normalizar fórmulas de dano de armas incluindo armas duplas e sufixos de texto', () => {
    assert.strictEqual(normalizarFormulaDanoArma('1d8+4'), '1d8+4');
    assert.strictEqual(normalizarFormulaDanoArma('2d6 + 3'), '2d6 + 3');
    assert.strictEqual(normalizarFormulaDanoArma('1d6 / 1d6'), '1d6');
    assert.strictEqual(normalizarFormulaDanoArma('1d10+2 perfurante'), '1d10+2');
    assert.strictEqual(normalizarFormulaDanoArma(''), null);
    assert.strictEqual(normalizarFormulaDanoArma('especial'), null);
  });
});

describe('Integração Estrutural da Fase 5 (Overlay e Botões 1 Toque)', () => {
  it('OverlayAnimacaoDados deve usar apenas Animated/View, pointerEvents=box-none e zero WebGL/Three.js', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../src/components/OverlayAnimacaoDados.tsx'),
      'utf8'
    );
    assert.ok(src.includes('pointerEvents="box-none"'), 'Overlay deve ser não-intrusivo');
    assert.ok(src.includes('Animated.spring'), 'Overlay deve animar com Animated');
    assert.ok(src.includes('+{excedente} dados'), 'Overlay deve exibir badge +N dados quando > 12');
    assert.strictEqual(src.toLowerCase().includes('three'), false);
    assert.strictEqual(src.toLowerCase().includes('webgl'), false);
  });

  it('Abas da ficha devem conter botões de rolagem rápida 1 toque (Perícias, Resistências/Iniciativa e Armas)', () => {
    const periciasSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaPericias.tsx'),
      'utf8'
    );
    const atributosSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaAtributos.tsx'),
      'utf8'
    );
    const equipamentosSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaEquipamentos.tsx'),
      'utf8'
    );
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');

    assert.ok(periciasSrc.includes('Perícia: ${pericia.nome}'), 'AbaPericias deve rolar Perícia: <Nome>');
    assert.ok(periciasSrc.includes('btnRolarPericia'), 'AbaPericias deve ter botão 🎲 por perícia');

    assert.ok(atributosSrc.includes('Resistência: ${res.nome}'), 'AbaAtributos deve rolar Fortitude/Reflexos/Vontade');
    assert.ok(atributosSrc.includes("origem: 'Iniciativa'"), 'AbaAtributos deve rolar Iniciativa');

    assert.ok(equipamentosSrc.includes('🎲 Acerto'), 'AbaEquipamentos deve ter botão 🎲 Acerto');
    assert.ok(equipamentosSrc.includes('🎲 Dano'), 'AbaEquipamentos deve ter botão 🎲 Dano');

    assert.ok(appSrc.includes('OverlayAnimacaoDados'), 'App.tsx deve montar OverlayAnimacaoDados');
    assert.ok(appSrc.includes('handleRolarRapido'), 'App.tsx deve rotear rolagens rápidas (online vs solo)');
  });

  it('deve persistir preferência de som dos dados e operar sem erros em ambiente sem AudioContext', async () => {
    const storage = criarFakeStorage();
    assert.strictEqual(await carregarPreferenciaSomDados(storage), true);

    await salvarPreferenciaSomDados(false, storage);
    assert.strictEqual(await carregarPreferenciaSomDados(storage), false);

    await salvarPreferenciaSomDados(true, storage);
    assert.strictEqual(await carregarPreferenciaSomDados(storage), true);

    // No Node (sem window.AudioContext) deve retornar false silenciosamente sem lançar exceção
    assert.strictEqual(tocarSomRolagemDados(2), false);
    assert.strictEqual(tocarSomCritico(), false);
    assert.strictEqual(tocarSomFalhaCritica(), false);
  });

  it('deve garantir fallback de índice no listener de rolagens e posicionamento fixed no Windows/Web', () => {
    const sessionSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/services/sessionService.ts'),
      'utf8'
    );
    const overlaySrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/OverlayAnimacaoDados.tsx'),
      'utf8'
    );

    assert.ok(
      sessionSrc.includes('observarQueryRolagensComFallback'),
      'sessionService deve possuir fallback automático para queries de rolls sem índice composto'
    );
    assert.ok(
      overlaySrc.includes("position: 'fixed'"),
      'OverlayAnimacaoDados deve usar position fixed na Web/Windows para não ficar oculto ou recortado'
    );
    assert.ok(
      overlaySrc.includes('tocarSomRolagemDados'),
      'OverlayAnimacaoDados deve disparar efeito sonoro ao rolar dados'
    );
  });

  it('Bug 3: App e FichaDetalheScreen devem suprimir overlay global quando bottom sheet mobile estiver aberto e compartilhar idsJaAnimadosRef', () => {
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
    const fichaSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/FichaDetalheScreen.tsx'),
      'utf8'
    );
    const overlaySrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/OverlayAnimacaoDados.tsx'),
      'utf8'
    );

    assert.ok(overlaySrc.includes('idsJaAnimadosRef?:'), 'OverlayAnimacaoDados deve aceitar idsJaAnimadosRef compartilhado');
    assert.ok(fichaSrc.includes('onBottomSheetMesaVisivelChange'), 'FichaDetalheScreen deve informar abertura do bottom sheet mobile');
    assert.ok(appSrc.includes('!bottomSheetMesaAbertoMobile'), 'App.tsx deve suprimir overlay global enquanto bottom sheet mobile estiver aberto');
    assert.ok(appSrc.includes('idsJaAnimadosRef={idsRolagensAnimadasRef}'), 'App.tsx deve compartilhar idsRolagensAnimadasRef entre os overlays');
  });
});
