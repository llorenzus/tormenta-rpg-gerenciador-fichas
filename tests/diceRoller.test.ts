import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  MAX_DADOS_POR_ROLAGEM,
  MAX_LADOS_DADO,
  MAX_TAMANHO_FORMULA,
  MIN_LADOS_DADO,
  montarFormulaDaBandeja,
  parsearFormula,
  rolarFormula,
  validarFormula,
} from '../src/utils/diceRoller';

function criarRngSequencial(valoresFace: Array<{ face: number; lados: number }>): () => number {
  let idx = 0;
  return () => {
    const atual = valoresFace[idx++];
    if (!atual) {
      throw new Error(`RNG chamado mais vezes do que o esperado (índice ${idx - 1}).`);
    }
    return (atual.face - 0.5) / atual.lados;
  };
}

describe('diceRoller - Parser e Rolador de Dados', () => {
  it('deve parsear e rolar fórmulas simples e combinadas corretamente', () => {
    const rng = criarRngSequencial([
      { face: 7, lados: 10 },
      { face: 3, lados: 4 },
      { face: 4, lados: 4 },
    ]);

    const res = rolarFormula('1d10+2d4+3', rng);

    assert.strictEqual(res.formulaOriginal, '1d10+2d4+3');
    assert.strictEqual(res.formulaNormalizada, '1d10 + 2d4 + 3');
    assert.strictEqual(res.modificador, 3);
    assert.strictEqual(res.total, 17);
    assert.strictEqual(res.critico, false);
    assert.strictEqual(res.falhaCritica, false);
    assert.deepStrictEqual(res.dados, [
      { lados: 10, resultado: 7, sinal: 1 },
      { lados: 4, resultado: 3, sinal: 1 },
      { lados: 4, resultado: 4, sinal: 1 },
    ]);
  });

  it('deve aceitar espaços, letras maiúsculas, abreviação d20 e múltiplos modificadores', () => {
    const rng = criarRngSequencial([{ face: 14, lados: 20 }]);
    const res = rolarFormula('  D20 + 5 + 2 - 3  ', rng);

    assert.strictEqual(res.formulaOriginal, '  D20 + 5 + 2 - 3  ');
    assert.strictEqual(res.formulaNormalizada, '1d20 + 4');
    assert.strictEqual(res.modificador, 4);
    assert.strictEqual(res.total, 18);
    assert.strictEqual(res.dados.length, 1);
    assert.strictEqual(res.dados[0].lados, 20);
    assert.strictEqual(res.dados[0].resultado, 14);
  });

  it('deve suportar modificador negativo (3d6-1), 1d8+1d6+4 e 1d100', () => {
    const res3d6 = rolarFormula(
      '3d6-1',
      criarRngSequencial([
        { face: 5, lados: 6 },
        { face: 4, lados: 6 },
        { face: 3, lados: 6 },
      ])
    );
    assert.strictEqual(res3d6.formulaNormalizada, '3d6 - 1');
    assert.strictEqual(res3d6.modificador, -1);
    assert.strictEqual(res3d6.total, 11);

    const resMisto = rolarFormula(
      '1d8+1d6+4',
      criarRngSequencial([
        { face: 8, lados: 8 },
        { face: 2, lados: 6 },
      ])
    );
    assert.strictEqual(resMisto.formulaNormalizada, '1d8 + 1d6 + 4');
    assert.strictEqual(resMisto.total, 14);

    const resD100 = rolarFormula('1d100', criarRngSequencial([{ face: 87, lados: 100 }]));
    assert.strictEqual(resD100.formulaNormalizada, '1d100');
    assert.strictEqual(resD100.total, 87);
    assert.strictEqual(resD100.dados[0].lados, 100);
  });

  it('deve suportar termos de dado negativos (sinal -1)', () => {
    const rng = criarRngSequencial([
      { face: 15, lados: 20 },
      { face: 3, lados: 4 },
    ]);
    const res = rolarFormula('1d20 - 1d4 + 2', rng);

    assert.strictEqual(res.formulaNormalizada, '1d20 - 1d4 + 2');
    assert.strictEqual(res.dados[0].sinal, 1);
    assert.strictEqual(res.dados[1].sinal, -1);
    assert.strictEqual(res.total, 15 - 3 + 2);
  });

  it('deve suportar kh1 (manter maior) e kl1 (manter menor) marcando descartados', () => {
    const resKh = rolarFormula(
      '2d20kh1 + 5',
      criarRngSequencial([
        { face: 4, lados: 20 },
        { face: 18, lados: 20 },
      ])
    );

    assert.strictEqual(resKh.formulaNormalizada, '2d20kh1 + 5');
    assert.strictEqual(resKh.total, 23);
    assert.deepStrictEqual(resKh.dados, [
      { lados: 20, resultado: 4, sinal: 1, descartado: true },
      { lados: 20, resultado: 18, sinal: 1 },
    ]);

    const resKl = rolarFormula(
      '2d20kl1 + 5',
      criarRngSequencial([
        { face: 4, lados: 20 },
        { face: 18, lados: 20 },
      ])
    );

    assert.strictEqual(resKl.formulaNormalizada, '2d20kl1 + 5');
    assert.strictEqual(resKl.total, 9);
    assert.deepStrictEqual(resKl.dados, [
      { lados: 20, resultado: 4, sinal: 1 },
      { lados: 20, resultado: 18, sinal: 1, descartado: true },
    ]);
  });

  it('deve lidar corretamente com empates em kh1 e múltiplos dados em 4d6kh3', () => {
    const resEmpate = rolarFormula(
      '2d20kh1',
      criarRngSequencial([
        { face: 15, lados: 20 },
        { face: 15, lados: 20 },
      ])
    );
    assert.strictEqual(resEmpate.total, 15);
    assert.strictEqual(resEmpate.dados.filter((d) => !d.descartado).length, 1);
    assert.strictEqual(resEmpate.dados.filter((d) => d.descartado).length, 1);

    const res4d6 = rolarFormula(
      '4d6kh3',
      criarRngSequencial([
        { face: 2, lados: 6 },
        { face: 6, lados: 6 },
        { face: 4, lados: 6 },
        { face: 5, lados: 6 },
      ])
    );
    assert.strictEqual(res4d6.total, 15);
    assert.strictEqual(res4d6.dados[0].descartado, true);
    assert.strictEqual(res4d6.dados.filter((d) => !d.descartado).length, 3);

    const resShorthand = rolarFormula(
      '2d20kh',
      criarRngSequencial([
        { face: 9, lados: 20 },
        { face: 16, lados: 20 },
      ])
    );
    assert.strictEqual(resShorthand.formulaNormalizada, '2d20kh1');
    assert.strictEqual(resShorthand.total, 16);
  });

  it('deve detectar crítico (20 natural) e falha crítica (1 natural) apenas em d20 ativo positivo', () => {
    const resCrit = rolarFormula('1d20+6', criarRngSequencial([{ face: 20, lados: 20 }]));
    assert.strictEqual(resCrit.critico, true);
    assert.strictEqual(resCrit.falhaCritica, false);

    const resFalha = rolarFormula('1d20+6', criarRngSequencial([{ face: 1, lados: 20 }]));
    assert.strictEqual(resFalha.critico, false);
    assert.strictEqual(resFalha.falhaCritica, true);

    // Em vantagem (kh1) com [1, 20], o 1 é descartado -> apenas critico = true
    const resVantagem = rolarFormula(
      '2d20kh1',
      criarRngSequencial([
        { face: 1, lados: 20 },
        { face: 20, lados: 20 },
      ])
    );
    assert.strictEqual(resVantagem.critico, true);
    assert.strictEqual(resVantagem.falhaCritica, false);

    // Em desvantagem (kl1) com [1, 20], o 20 é descartado -> apenas falhaCritica = true
    const resDesvantagem = rolarFormula(
      '2d20kl1',
      criarRngSequencial([
        { face: 1, lados: 20 },
        { face: 20, lados: 20 },
      ])
    );
    assert.strictEqual(resDesvantagem.critico, false);
    assert.strictEqual(resDesvantagem.falhaCritica, true);

    // d100 tirando 20 ou 1 não marca crítico nem falha crítica
    const resD100 = rolarFormula('1d100', criarRngSequencial([{ face: 20, lados: 100 }]));
    assert.strictEqual(resD100.critico, false);
    assert.strictEqual(resD100.falhaCritica, false);

    // -1d20 tirando 20 não marca crítico
    const resNegD20 = rolarFormula('-1d20', criarRngSequencial([{ face: 20, lados: 20 }]));
    assert.strictEqual(resNegD20.critico, false);
    assert.strictEqual(resNegD20.total, -20);
  });

  it('deve aplicar limites de segurança contra payloads abusivos', () => {
    // Limites válidos exatos
    assert.doesNotThrow(() => parsearFormula(`${MAX_DADOS_POR_ROLAGEM}d6`));
    assert.doesNotThrow(() => parsearFormula(`1d${MIN_LADOS_DADO}`));
    assert.doesNotThrow(() => parsearFormula(`1d${MAX_LADOS_DADO}`));

    // Excesso de dados em termo único e somado entre termos
    assert.throws(() => parsearFormula(`${MAX_DADOS_POR_ROLAGEM + 1}d6`), /máximo/i);
    assert.throws(() => parsearFormula('20d6 + 11d4'), /máximo/i);

    // Lados inválidos
    assert.throws(() => parsearFormula('1d1'), /lados/i);
    assert.throws(() => parsearFormula('1d0'), /lados/i);
    assert.throws(() => parsearFormula(`1d${MAX_LADOS_DADO + 1}`), /lados/i);

    // Quantidade inválida
    assert.throws(() => parsearFormula('0d20'), /quantidade/i);

    // Fórmula excessivamente longa
    const formulaGigante = `1d20${' + 1'.repeat(MAX_TAMANHO_FORMULA)}`;
    assert.throws(() => parsearFormula(formulaGigante), /tamanho máximo/i);
  });

  it('deve rejeitar fórmulas sintaticamente inválidas e expor validarFormula', () => {
    const invalidas = [
      '',
      '   ',
      '10',
      '+5',
      '1d20++2',
      '1d20+',
      '1d20 + abc',
      '1d20*2',
      '2d20kh3',
      '2d20kh0',
      '1d20kl2',
      'd',
    ];

    for (const formula of invalidas) {
      const check = validarFormula(formula);
      assert.strictEqual(check.valida, false, `Esperava fórmula inválida: "${formula}"`);
      assert.ok(check.erro && check.erro.length > 0);
    }

    assert.deepStrictEqual(validarFormula('2d20kh1 + 4'), { valida: true });
  });

  it('deve gerar resultados dentro do intervalo válido usando Math.random padrão', () => {
    for (let i = 0; i < 30; i++) {
      const res = rolarFormula('2d20 + 1d6 - 2');
      assert.strictEqual(res.dados.length, 3);
      assert.ok(res.dados[0].resultado >= 1 && res.dados[0].resultado <= 20);
      assert.ok(res.dados[1].resultado >= 1 && res.dados[1].resultado <= 20);
      assert.ok(res.dados[2].resultado >= 1 && res.dados[2].resultado <= 6);
      const esperado =
        res.dados[0].resultado + res.dados[1].resultado + res.dados[2].resultado - 2;
      assert.strictEqual(res.total, esperado);
    }
  });

  it('deve montar fórmula a partir da bandeja por toque em ordem decrescente de lados', () => {
    assert.strictEqual(montarFormulaDaBandeja({ 10: 1, 4: 2 }, 3), '1d10 + 2d4 + 3');
    assert.strictEqual(montarFormulaDaBandeja({ 20: 1 }, -2), '1d20 - 2');
    assert.strictEqual(montarFormulaDaBandeja({ 6: 3 }, 0), '3d6');
    assert.strictEqual(
      montarFormulaDaBandeja({ 4: 1, 20: 1, 8: 2 }, 5),
      '1d20 + 2d8 + 1d4 + 5'
    );
    assert.strictEqual(montarFormulaDaBandeja({}, 0), '');
    assert.strictEqual(montarFormulaDaBandeja({}, 4), '');
    assert.strictEqual(montarFormulaDaBandeja({ 20: 0, 6: -2, 1: 3 }, 2), '');

    // Roundtrip: fórmula gerada pela bandeja deve ser rolável pelo parser
    const formulaGerada = montarFormulaDaBandeja({ 10: 1, 4: 2 }, 3);
    assert.strictEqual(validarFormula(formulaGerada).valida, true);
  });
});
