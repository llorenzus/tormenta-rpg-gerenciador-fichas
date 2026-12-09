import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { getClassePorNome } from '../src/data/classes';
import {
  aplicarClasseNaFicha,
  atualizarClassesFicha,
  criarNovaFichaPadrao,
  gerarId,
  obterClassesFicha,
} from '../src/models/ficha';
import {
  extrairNomesTalentosIniciaisDaClasse,
  sincronizarTalentosIniciaisDeClasse,
} from '../src/utils/talentosIniciaisClasse';

describe('talentosIniciaisClasse - Sincronização Automática da 1ª Classe', () => {
  it('deve extrair corretamente os talentos iniciais de classes básicas e variantes com exclusões', () => {
    const samurai = getClassePorNome('Samurai')!;
    const mago = getClassePorNome('Mago')!;
    const guerreiroEscolastico = getClassePorNome('Guerreiro Escolástico')!;
    const barbaroMachado = getClassePorNome('Bárbaro do Machado de Pedra')!;

    assert.deepStrictEqual(extrairNomesTalentosIniciaisDaClasse(samurai), [
      'Usar Armaduras Leves',
      'Usar Armaduras Médias',
      'Usar Armaduras Pesadas',
      'Usar Armas Simples',
      'Usar Armas Marciais',
      'Fortitude Maior',
      'Vontade de Ferro',
    ]);

    assert.deepStrictEqual(extrairNomesTalentosIniciaisDaClasse(mago), [
      'Usar Armas Simples',
      'Vontade de Ferro',
    ]);

    const xama = getClassePorNome('Xamã')!;
    assert.ok(xama, 'Classe Xamã deve ser encontrada por nome');
    assert.deepStrictEqual(extrairNomesTalentosIniciaisDaClasse(xama), [
      'Usar Armaduras Leves',
      'Usar Armaduras Médias',
      'Usar Armas Simples',
      'Usar Escudos',
      'Fortitude Maior',
      'Vontade de Ferro',
      'Senso da Natureza',
    ]);

    // Guerreiro Escolástico: "Não recebe Usar Armaduras (pesadas)"
    const talentosEsc = extrairNomesTalentosIniciaisDaClasse(guerreiroEscolastico);
    assert.strictEqual(talentosEsc.includes('Usar Armaduras Leves'), true);
    assert.strictEqual(talentosEsc.includes('Usar Armaduras Médias'), true);
    assert.strictEqual(talentosEsc.includes('Usar Armaduras Pesadas'), false);
    assert.strictEqual(talentosEsc.includes('Fortitude Maior'), true);

    // Bárbaro do Machado de Pedra: não recebe armaduras/armas/escudos, recebe Treino em Perícia (Sobrevivência), Vitalidade e Fortitude Maior
    const talentosMachado = extrairNomesTalentosIniciaisDaClasse(barbaroMachado);
    assert.strictEqual(talentosMachado.includes('Usar Armaduras Leves'), false);
    assert.strictEqual(talentosMachado.includes('Usar Escudos'), false);
    assert.strictEqual(talentosMachado.includes('Treino em Perícia (Sobrevivência)'), true);
    assert.strictEqual(talentosMachado.includes('Vitalidade'), true);
    assert.strictEqual(talentosMachado.includes('Fortitude Maior'), true);
  });

  it('deve cobrir Samurai 1 -> Samurai 1 / Mago 1 -> remover Samurai deixando Mago 2 preservando talentos manuais', () => {
    const samurai = getClassePorNome('Samurai')!;
    const mago = getClassePorNome('Mago')!;

    // 0. Personagem sem classe com 1 talento adicionado manualmente
    let ficha = criarNovaFichaPadrao();
    ficha = {
      ...ficha,
      talentos: [
        {
          id: 'manual-1',
          nome: 'Iniciativa Aprimorada',
          descricao: 'Você recebe +4 em testes de Iniciativa.',
        },
      ],
    };

    // 1. Adiciona Samurai 1 -> adiciona talentos iniciais de Samurai + mantém talento manual
    ficha = sincronizarTalentosIniciaisDeClasse(aplicarClasseNaFicha(ficha, samurai));
    const nomesAposSamurai = ficha.talentos.map((t) => t.nome);
    assert.strictEqual(nomesAposSamurai.includes('Iniciativa Aprimorada'), true);
    assert.strictEqual(nomesAposSamurai.includes('Usar Armaduras Pesadas'), true);
    assert.strictEqual(nomesAposSamurai.includes('Fortitude Maior'), true);
    assert.strictEqual(nomesAposSamurai.includes('Vontade de Ferro'), true);

    // Jogador adiciona outro talento manual no meio do caminho
    ficha = {
      ...ficha,
      talentos: [
        ...ficha.talentos,
        {
          id: 'manual-2',
          nome: 'Foco em Arma (Katana)',
          descricao: '+1 nas jogadas de ataque com Katana.',
        },
      ],
    };

    // 2. Adiciona Mago 1 (Multiclasse: Samurai 1 / Mago 1) -> apenas talentos iniciais de Samurai contam!
    ficha = sincronizarTalentosIniciaisDeClasse(aplicarClasseNaFicha(ficha, mago));
    const autoAposMago = ficha.talentos.filter((t) => Boolean(t.origemClasseInicial));
    assert.ok(autoAposMago.every((t) => t.origemClasseInicial === 'Samurai'));
    assert.strictEqual(ficha.talentos.some((t) => t.nome === 'Usar Armaduras Pesadas'), true);
    assert.strictEqual(ficha.talentos.some((t) => t.nome === 'Fortitude Maior'), true);

    // 3. Jogador remove Samurai e deixa Mago 2 -> agora apenas talentos iniciais de Mago + talentos manuais!
    const apenasMago2 = obterClassesFicha(ficha)
      .filter((c) => c.nome !== 'Samurai')
      .map((c) => ({ ...c, nivel: 2 }));
    ficha = sincronizarTalentosIniciaisDeClasse(atualizarClassesFicha(ficha, apenasMago2));

    const nomesFinais = ficha.talentos.map((t) => t.nome);
    // Talentos iniciais de Samurai que Mago NÃO possui devem ter sido removidos
    assert.strictEqual(nomesFinais.includes('Usar Armaduras Pesadas'), false);
    assert.strictEqual(nomesFinais.includes('Usar Armas Marciais'), false);
    assert.strictEqual(nomesFinais.includes('Fortitude Maior'), false);

    // Talentos iniciais de Mago devem estar presentes e marcados com origemClasseInicial = 'Mago'
    const autoMago = ficha.talentos.filter((t) => t.origemClasseInicial === 'Mago');
    assert.deepStrictEqual(
      autoMago.map((t) => t.nome),
      ['Usar Armas Simples', 'Vontade de Ferro']
    );

    // Talentos manuais NUNCA devem ser afetados
    assert.strictEqual(nomesFinais.includes('Iniciativa Aprimorada'), true);
    assert.strictEqual(nomesFinais.includes('Foco em Arma (Katana)'), true);
  });

  it('não deve duplicar nem remover talento que o jogador adicionou manualmente antes de pegar a classe', () => {
    const mago = getClassePorNome('Mago')!;
    let ficha = criarNovaFichaPadrao();
    ficha = {
      ...ficha,
      talentos: [
        {
          id: 'manual-vontade',
          nome: 'Vontade de Ferro',
          descricao: 'Adicionado manualmente pelo jogador.',
        },
      ],
    };

    ficha = sincronizarTalentosIniciaisDeClasse(aplicarClasseNaFicha(ficha, mago));
    const vontades = ficha.talentos.filter((t) => t.nome === 'Vontade de Ferro');
    assert.strictEqual(vontades.length, 1, 'Não deve duplicar talento manual existente');
    assert.strictEqual(vontades[0].id, 'manual-vontade');
    assert.strictEqual(vontades[0].origemClasseInicial, undefined);

    // Remove todas as classes -> mantém Vontade de Ferro manual, remove Usar Armas Simples automático
    ficha = sincronizarTalentosIniciaisDeClasse(
      atualizarClassesFicha(ficha, [{ id: gerarId(), nome: '', nivel: 1 }])
    );
    assert.deepStrictEqual(
      ficha.talentos.map((t) => t.nome),
      ['Vontade de Ferro']
    );
  });
});

describe('Ajustes de UX e Layout (Menu Hambúrguer, Abas Nítidas, Mestre, PE e Compêndio)', () => {
  it('deve validar menu hambúrguer mobile, abas da Home sem texto borrado, título Mestre, remoção de PE e filtros com wrap', () => {
    const homeSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/ListaFichasScreen.tsx'),
      'utf8'
    );
    const fichaSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/FichaDetalheScreen.tsx'),
      'utf8'
    );
    const painelSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/PainelMesa.tsx'),
      'utf8'
    );
    const habClasseSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaHabilidadesClasse.tsx'),
      'utf8'
    );
    const compendioSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/CompendioModal.tsx'),
      'utf8'
    );

    assert.ok(homeSrc.includes('btnMenuHamburger'), 'ListaFichasScreen deve ter menu hambúrguer no mobile');
    assert.strictEqual(
      homeSrc.includes("textShadowColor: '#FFFFFF'"),
      false,
      'Abas iniciais da Home não devem usar sombra branca desfocada no texto'
    );
    assert.ok(
      homeSrc.includes("color: '#FFEAA7'"),
      'Aba ativa da Home deve usar alto contraste nítido no texto'
    );
    assert.ok(fichaSrc.includes('btnMenuHamburgerFicha'), 'FichaDetalheScreen deve ter menu hambúrguer no mobile');
    assert.ok(painelSrc.includes("item.autorUid === mesaAtiva.mestreUid"), 'Log de rolagens deve exibir Mestre quando autor for o Mestre');
    assert.strictEqual(
      habClasseSrc.includes('Pontos de Energia (PE)'),
      false,
      'AbaHabilidadesClasse não deve mais exibir Pontos de Energia (PE)'
    );
    assert.ok(compendioSrc.includes('styles.chipsWrap'), 'CompendioModal deve usar chipsWrap com flexWrap para não cortar filtros');
    assert.strictEqual(
      compendioSrc.includes('Todos os Níveis'),
      false,
      'CompendioModal não deve exibir o filtro Todos os Níveis em Magias'
    );
    assert.ok(
      compendioSrc.includes('CATEGORIAS_TALENTO_COMPENDIO') &&
        compendioSrc.includes('TIPOS_EQUIPAMENTO_COMPENDIO') &&
        compendioSrc.includes('TIPOS_REGRA_COMPENDIO'),
      'CompendioModal deve obrigar filtros específicos em Talentos, Equipamentos e Regras'
    );
  });
});
