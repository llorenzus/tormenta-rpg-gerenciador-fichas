import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  CHAVE_TEMA_APP,
  COLORS,
  DARK_COLORS,
  LIGHT_COLORS,
  TEMAS_DISPONIVEIS,
  carregarPreferenciaTema,
  ehTemaEscuro,
  normalizarTemaApp,
  obterCoresTema,
  salvarPreferenciaTema,
  ThemeColors,
} from '../src/theme/colors';

describe('Tema e Seletor de Paletas (ThemeContext e Paletas)', () => {
  it('deve manter todas as chaves de ThemeColors sincronizadas em todas as 8 paletas', () => {
    assert.strictEqual(TEMAS_DISPONIVEIS.length, 8);
    const chavesClaras = Object.keys(LIGHT_COLORS).sort();

    // Compatibilidade com exportação padrão COLORS e DARK_COLORS
    assert.strictEqual(COLORS, LIGHT_COLORS);
    assert.strictEqual(obterCoresTema('claro'), LIGHT_COLORS);
    assert.strictEqual(obterCoresTema('escuro_azul'), DARK_COLORS);
    assert.strictEqual(ehTemaEscuro('claro'), false);

    const idsUnicos = new Set(TEMAS_DISPONIVEIS.map((t) => t.id));
    assert.strictEqual(idsUnicos.size, TEMAS_DISPONIVEIS.length);

    for (const opcao of TEMAS_DISPONIVEIS) {
      const chaves = Object.keys(opcao.cores).sort();
      assert.deepStrictEqual(chaves, chavesClaras, `Chaves divergentes no tema ${opcao.id}`);
      assert.strictEqual(obterCoresTema(opcao.id), opcao.cores);

      if (opcao.ehEscuro) {
        assert.notStrictEqual(opcao.cores.background, LIGHT_COLORS.background);
        assert.notStrictEqual(opcao.cores.surface, LIGHT_COLORS.surface);
        assert.notStrictEqual(opcao.cores.text, LIGHT_COLORS.text);
      }

      for (const chave of chaves as (keyof ThemeColors)[]) {
        assert.ok(
          opcao.cores[chave] && opcao.cores[chave].trim().length > 0,
          `Chave vazia no tema ${opcao.id}: ${chave}`
        );
      }
    }
  });

  it('deve persistir e recuperar qualquer tema via storage mantendo retrocompatibilidade com "escuro"', async () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      async getItem(k: string) {
        return store.has(k) ? store.get(k)! : null;
      },
      async setItem(k: string, v: string) {
        store.set(k, v);
      },
    };

    assert.strictEqual(normalizarTemaApp(null), 'claro');
    assert.strictEqual(normalizarTemaApp('invalido'), 'claro');
    assert.strictEqual(normalizarTemaApp('escuro'), 'escuro_azul');
    assert.strictEqual(normalizarTemaApp('escuro_roxo'), 'escuro_roxo');
    assert.strictEqual(normalizarTemaApp('escuro_esmeralda'), 'escuro_esmeralda');

    assert.strictEqual(await carregarPreferenciaTema(fakeStorage), 'claro');

    await salvarPreferenciaTema('escuro_ambar', fakeStorage);
    assert.strictEqual(store.get(CHAVE_TEMA_APP), 'escuro_ambar');
    assert.strictEqual(await carregarPreferenciaTema(fakeStorage), 'escuro_ambar');

    await salvarPreferenciaTema('claro', fakeStorage);
    assert.strictEqual(await carregarPreferenciaTema(fakeStorage), 'claro');
  });

  it('deve garantir que todas as telas e componentes UI usam estilos dinâmicos e expõem o seletor de temas', () => {
    const dirs = [
      path.resolve(__dirname, '../src/screens'),
      path.resolve(__dirname, '../src/components'),
    ];
    const arquivos: string[] = [path.resolve(__dirname, '../App.tsx')];

    for (const d of dirs) {
      for (const f of fs.readdirSync(d)) {
        if (f.endsWith('.tsx')) arquivos.push(path.join(d, f));
      }
    }

    assert.ok(arquivos.length >= 30, 'Deve auditar todas as telas e componentes UI');

    for (const arq of arquivos) {
      const conteudo = fs.readFileSync(arq, 'utf8');
      const nomeRel = path.relative(path.resolve(__dirname, '..'), arq);
      assert.strictEqual(
        /const styles = StyleSheet\.create\(/.test(conteudo),
        false,
        `${nomeRel} não deve usar StyleSheet.create estático`
      );
      assert.ok(
        conteudo.includes('useThemedStyles') || conteudo.includes('criarStyles(colors)'),
        `${nomeRel} deve consumir estilos dinâmicos para reagir aos temas`
      );
    }

    const appSrc = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
    assert.ok(appSrc.includes('<ThemeProvider>'), 'App.tsx deve envolver o app com ThemeProvider');

    const ctxSrc = fs.readFileSync(path.resolve(__dirname, '../src/theme/ThemeContext.tsx'), 'utf8');
    assert.ok(ctxSrc.includes('<ModalSeletorTema'), 'ThemeProvider deve renderizar ModalSeletorTema');

    for (const tela of [
      '../src/screens/TelaInicialScreen.tsx',
      '../src/screens/ListaFichasScreen.tsx',
      '../src/screens/FichaDetalheScreen.tsx',
      '../src/screens/PainelMestreScreen.tsx',
      '../src/components/CompendioModal.tsx',
    ]) {
      const src = fs.readFileSync(path.resolve(__dirname, tela), 'utf8');
      assert.ok(src.includes('abrirSeletorTema'), `${tela} deve abrir o seletor de temas`);
    }
  });
});
