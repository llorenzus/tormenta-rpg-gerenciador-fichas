import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  converterMagiaParaItem,
  converterTalentoParaItem,
  converterArmaParaItem,
  converterArmaduraParaItem,
  converterItemGeralParaItem,
  converterManobraParaItem,
  filtrarMagias,
  filtrarTalentos,
  filtrarClasses,
  filtrarRacas,
  filtrarEquipamentos,
  filtrarManobras,
  filtrarRegras,
  buscarEquipamentosSugeridos,
  normalizarTexto,
  calcularSugestoesClasses,
  MANUAIS_CLASSES,
  MANUAIS_BESTIARIO,
  agruparManuaisPorVolume,
  TIPOS_EQUIPAMENTO,
  getTalentoPorId,
  getEquipamentoPorId,
  isEquipamentoArma,
  isEquipamentoArmaduraOuEscudo,
  MagiaData,
  TalentoData,
  EquipamentoData,
  PosturaData,
  GolpeMarcialData,
} from '../src/data';
import { criarNovaFichaPadrao, obterHabilidadesMagicasArma } from '../src/models/ficha';

describe('Conversões e Consultas do Compêndio (TRPG)', () => {
  it('deve converter Magia para item da ficha respeitando custo de PM e descrição', () => {
    const truque: MagiaData = {
      id: 'luz',
      nome: 'Luz',
      nivel: 0,
      escola: 'Evocação',
      tipo: 'Arcana',
      tempoExecucao: 'Padrão',
      alcance: 'Toque',
      alvoAreaEfeito: '1 objeto',
      duracao: '1 hora',
      resistencia: 'Nenhuma',
      descricao: 'O objeto tocado brilha como uma tocha.',
    };

    const itemTruque = converterMagiaParaItem(truque);
    assert.strictEqual(itemTruque.nome, 'Luz');
    assert.strictEqual(itemTruque.nivelCirculo, 0);
    assert.strictEqual(itemTruque.custoPm, '0', 'Magias de nível 0 (truques) devem custar 0 PM');
    assert.strictEqual(itemTruque.descricao.includes('[Evocação • Arcana]'), true);
    assert.strictEqual(itemTruque.descricao.includes('Execução: Padrão'), true);

    const bolaDeFogo: MagiaData = {
      id: 'bola-de-fogo',
      nome: 'Bola de Fogo',
      nivel: 3,
      escola: 'Evocação',
      tipo: 'Arcana',
      tempoExecucao: 'Padrão',
      alcance: 'Médio',
      alvoAreaEfeito: 'Esfera com 6m de raio',
      duracao: 'Instantânea',
      resistencia: 'Reflexos reduz à metade',
      descricao: 'Explosão de chamas causando dano de fogo.',
    };

    const itemBolaDeFogo = converterMagiaParaItem(bolaDeFogo);
    assert.strictEqual(itemBolaDeFogo.nome, 'Bola de Fogo');
    assert.strictEqual(itemBolaDeFogo.nivelCirculo, 3);
    assert.strictEqual(itemBolaDeFogo.custoPm, '3', 'No TRPG, magias de nível N custam N PMs');
    assert.strictEqual(itemBolaDeFogo.descricao.includes('Alcance: Médio'), true);
  });

  it('deve converter Talento para item da ficha com pré-requisitos e categoria', () => {
    const talento: TalentoData = {
      id: 'foco-arma',
      nome: 'Foco em Arma',
      categoria: 'Combate',
      preRequisitos: 'BBA +1, proficiência com a arma.',
      beneficio: '+1 nas jogadas de ataque com a arma escolhida.',
      descricao: 'Você é treinado no uso de um tipo específico de arma.',
    };

    const item = converterTalentoParaItem(talento);
    assert.strictEqual(item.nome, 'Foco em Arma');
    assert.strictEqual(item.descricao.includes('[Combate]'), true);
    assert.strictEqual(item.descricao.includes('Pré-requisitos: BBA +1'), true);
    assert.strictEqual(item.descricao.includes('Benefício: +1 nas jogadas'), true);
  });

  it('deve converter Armas para itens da ficha com propriedades de combate', () => {
    const espadaLonga: EquipamentoData = {
      id: 'espada-longa',
      nome: 'Espada Longa',
      tipo: 'Arma',
      dano: '1d8',
      critico: '19-20/x2',
      alcance: '—',
      tipoDano: 'Corte',
      preco: '15 TO',
      peso: '2 kg',
    };

    const itemArma = converterArmaParaItem(espadaLonga);
    assert.strictEqual(itemArma.nome, 'Espada Longa');
    assert.strictEqual(itemArma.dano, '1d8');
    assert.strictEqual(itemArma.critico, '19-20/x2');
    assert.strictEqual(itemArma.tipoDano, 'Corte');
    assert.strictEqual(itemArma.distancia, '', 'Alcance traço deve se tornar string vazia para armas corpo a corpo');
    assert.strictEqual(itemArma.bonusAtaque, '+0');
    assert.strictEqual(itemArma.usaDestreza, false);

    const arcoCurto: EquipamentoData = {
      id: 'arco-curto',
      nome: 'Arco Curto',
      tipo: 'Arma',
      dano: '1d6',
      critico: 'x3',
      alcance: '15m',
      tipoDano: 'Perfuração',
    };

    const itemArco = converterArmaParaItem(arcoCurto);
    assert.strictEqual(itemArco.distancia, '15m');
    assert.strictEqual(itemArco.critico, 'x3');

    // Habilidades mágicas em armas
    itemArma.habilidadesMagicas = [
      { id: 'h1', nome: 'Flamejante', descricao: '+1d6 de dano de fogo', bonusEquivalente: '+1' },
      { id: 'h2', nome: 'Afiada', descricao: 'Dobra margem de crítico', bonusEquivalente: '+1' },
    ];
    const habs = obterHabilidadesMagicasArma(itemArma);
    assert.strictEqual(habs.length, 2);
    assert.strictEqual(habs[0].nome, 'Flamejante');
    assert.strictEqual(habs[0].bonusEquivalente, '+1');
    assert.strictEqual(habs[1].nome, 'Afiada');
  });

  it('deve converter Armaduras e Escudos para itens defensivos equipados', () => {
    const cotaDeMalha: EquipamentoData = {
      id: 'cota-de-malha',
      nome: 'Cota de Malha',
      tipo: 'Armadura',
      bonusCa: 5,
      penalidadeArmadura: -5,
    };

    const itemArmadura = converterArmaduraParaItem(cotaDeMalha);
    assert.strictEqual(itemArmadura.nome, 'Cota de Malha');
    assert.strictEqual(itemArmadura.tipo, 'ARMADURA');
    assert.strictEqual(itemArmadura.bonusCa, 5);
    assert.strictEqual(itemArmadura.destrezaMaxima, 2);
    assert.strictEqual(itemArmadura.equipada, true);

    const cotaDeTalas: EquipamentoData = {
      id: 'cota-de-talas',
      nome: 'Cota de Talas',
      tipo: 'Armadura',
      categoria: 'Pesada',
      peso: '20kg',
      descricao: 'Armadura pesada',
      livroFonte: 'Módulo Básico',
      bonusCa: 6,
      destrezaMaxima: '+0',
      penalidadeArmadura: -7,
    };
    const itemTalas = converterArmaduraParaItem(cotaDeTalas);
    assert.strictEqual(itemTalas.destrezaMaxima, 0);

    const escudoPesado: EquipamentoData = {
      id: 'escudo-pesado',
      nome: 'Escudo Pesado',
      tipo: 'Escudo',
      bonusCa: 2,
      destrezaMaxima: 'Ilimitada',
      penalidadeArmadura: -2,
    };

    const itemEscudo = converterArmaduraParaItem(escudoPesado);
    assert.strictEqual(itemEscudo.nome, 'Escudo Pesado');
    assert.strictEqual(itemEscudo.tipo, 'ESCUDO');
    assert.strictEqual(itemEscudo.bonusCa, 2);
    assert.strictEqual(itemEscudo.destrezaMaxima, null);
    assert.strictEqual(itemEscudo.equipada, true);
  });

  it('deve converter itens gerais e manobras marciais', () => {
    const corda: EquipamentoData = {
      id: 'corda-15m',
      nome: 'Corda (15m)',
      tipo: 'Item Geral',
      peso: '5 kg',
    };

    const itemGeral = converterItemGeralParaItem(corda);
    assert.strictEqual(itemGeral.nome, 'Corda (15m)');
    assert.strictEqual(itemGeral.quantidade, '1');

    const postura: PosturaData = {
      id: 'postura-equilibrio',
      nome: 'Equilíbrio de Khalmyr',
      tipo: 'Postura',
      efeito: 'Você pode escolher 10 em testes de perícia.',
      descricao: 'Postura focada em estabilidade e disciplina.',
    };

    const itemManobra = converterManobraParaItem(postura);
    assert.strictEqual(itemManobra.nome, 'Equilíbrio de Khalmyr [Postura]');
    assert.strictEqual(itemManobra.descricao.includes('Efeito: Você pode escolher 10'), true);
  });

  it('deve filtrar magias por nível, tipo (arcana/divina) e escola', () => {
    const magiasNivel1 = filtrarMagias({ nivel: 1 });
    assert.strictEqual(magiasNivel1.length > 0, true);
    assert.strictEqual(magiasNivel1.every((m) => m.nivel === 1), true);

    const magiasDivinas = filtrarMagias({ tipo: 'Divina' });
    assert.strictEqual(magiasDivinas.length > 0, true);
    assert.strictEqual(magiasDivinas.every((m) => m.tipo.toLowerCase().includes('divina')), true);

    const magiasEvocacao = filtrarMagias({ escola: 'Evocação' });
    assert.strictEqual(magiasEvocacao.length > 0, true);
    assert.strictEqual(magiasEvocacao.every((m) => m.escola.toLowerCase().includes('evocação')), true);

    const buscaPorNome = filtrarMagias({ termo: 'cura' });
    assert.strictEqual(buscaPorNome.length > 0, true);
    assert.strictEqual(
      buscaPorNome.some((m) => normalizarTexto(m.nome).includes('cura')),
      true
    );
  });

  it('deve filtrar talentos por categoria e termo de busca', () => {
    const talentosCombate = filtrarTalentos({ categoria: 'Combate' });
    assert.strictEqual(talentosCombate.length > 0, true);
    assert.strictEqual(talentosCombate.every((t) => t.categoria === 'Combate'), true);

    const buscaPoderoso = filtrarTalentos({ termo: 'poderoso' });
    assert.strictEqual(buscaPoderoso.length > 0, true);
    assert.strictEqual(
      buscaPoderoso.some((t) => normalizarTexto(t.nome).includes('ataque poderoso')),
      true
    );
  });

  it('deve filtrar equipamentos por tipo e buscar manobras', () => {
    const armas = filtrarEquipamentos('', 'Arma');
    assert.strictEqual(armas.length > 0, true);
    assert.strictEqual(armas.every((e) => e.tipo === 'Arma'), true);

    const posturasFiltradas = filtrarManobras('', 'Postura');
    assert.strictEqual(posturasFiltradas.length > 0, true);
    assert.strictEqual(posturasFiltradas.every((p) => p.tipo === 'Postura'), true);

    const sugestoesArmas = buscarEquipamentosSugeridos('Espada Longa', 'arma');
    assert.strictEqual(sugestoesArmas.length > 0, true);
    assert.strictEqual(sugestoesArmas.every((e) => isEquipamentoArma(e)), true);

    const sugestoesArmaduras = buscarEquipamentosSugeridos('Cota de Malha', 'armadura');
    assert.strictEqual(sugestoesArmaduras.length > 0, true);
    assert.strictEqual(
      sugestoesArmaduras.every(
        (e) => isEquipamentoArmaduraOuEscudo(e) && e.tipo !== 'Escudo'
      ),
      true
    );

    const sugestoesEscudos = buscarEquipamentosSugeridos('Escudo Pesado', 'escudo');
    assert.strictEqual(sugestoesEscudos.length > 0, true);
    assert.strictEqual(
      sugestoesEscudos.every((e) => isEquipamentoArmaduraOuEscudo(e)),
      true
    );
  });

  it('deve conter e filtrar todas as 11 classes e variantes oficiais do Manual do Devoto', () => {
    const classesDevoto = [
      'Abençoado',
      'Samaritano',
      'Clérigo Cruzado',
      'Clérigo Enclausurado',
      'Clérigo Usurpador',
      'Druida Ermitão',
      'Druida Metamorfo',
      'Druida Senhor das Feras',
      'Paladino Caçador de Horrores',
      'Paladino Santo',
      'Paladino Vassalo',
    ];

    for (const nomeClasse of classesDevoto) {
      const encontradas = filtrarClasses(nomeClasse);
      assert.strictEqual(
        encontradas.length > 0,
        true,
        `Classe do Manual do Devoto "${nomeClasse}" não foi encontrada no compêndio`
      );
      const exata = encontradas.find(
        (c) => normalizarTexto(c.nome) === normalizarTexto(nomeClasse)
      );
      assert.ok(exata, `Classe exata "${nomeClasse}" deve existir`);
      assert.strictEqual(exata.livroFonte, 'Manual do Devoto');
      assert.strictEqual(exata.tipo, 'Basica');
      assert.ok(exata.habilidades.length > 0, `Classe "${nomeClasse}" deve conter habilidades`);
    }
  });

  it('deve conter a classe Artífice de Reinos de Moreania com todas as habilidades', () => {
    const encontradas = filtrarClasses('Artífice');
    const artifice = encontradas.find((c) => normalizarTexto(c.nome) === 'artifice');
    assert.ok(artifice, 'Classe Artífice deve existir no compêndio');
    assert.strictEqual(artifice.livroFonte, 'Reinos de Moreania');
    assert.strictEqual(artifice.tipo, 'Basica');
    assert.strictEqual(artifice.pvInicial, 12);
    assert.strictEqual(artifice.pvPorNivel, 3);
    assert.strictEqual(artifice.pmPorNivel, 3);
    assert.strictEqual(artifice.bba, '3/4 por nível');

    const nomesHabs = artifice.habilidades.map((h) => h.nome);
    assert.ok(nomesHabs.some((n) => n.includes('Chave Sônica')));
    assert.ok(nomesHabs.some((n) => n.includes('Infundir Magias')));
    assert.ok(nomesHabs.some((n) => n.includes('Árvore de Natal')));
    assert.ok(nomesHabs.some((n) => n.includes('Companheiro Autômato')));
    assert.ok(nomesHabs.some((n) => n.includes('Artesão Lendário')));
  });

  it('deve filtrar classes e raças por manual de origem (livroFonte)', () => {
    // Classes por manual
    const classesDevoto = filtrarClasses('', 'Todas', 'Manual do Devoto');
    assert.strictEqual(classesDevoto.length >= 11, true);
    assert.strictEqual(classesDevoto.every((c) => c.livroFonte.includes('Manual do Devoto')), true);

    const classesMoreania = filtrarClasses('', 'Todas', 'Reinos de Moreania');
    assert.strictEqual(classesMoreania.length >= 1, true);
    assert.ok(classesMoreania.some((c) => c.nome === 'Artífice'));

    assert.strictEqual(
      (MANUAIS_CLASSES as readonly string[]).includes('Conteúdo Adicional'),
      true
    );
    const classesAdicionais = filtrarClasses('', 'Todas', 'Conteúdo Adicional');
    assert.strictEqual(classesAdicionais.length >= 1, true);
    assert.strictEqual(
      classesAdicionais.every((c) => c.livroFonte.includes('Conteúdo Adicional')),
      true
    );
    assert.ok(classesAdicionais.some((c) => c.nome === 'Xamã'));

    // Raças por manual
    const racasBasico = filtrarRacas('', 'Manual Básico');
    assert.strictEqual(racasBasico.length > 0, true);
    assert.strictEqual(racasBasico.every((r) => r.livroFonte.includes('Manual Básico')), true);
  });

  it('deve conter a classe Xamã (Conteúdo Adicional: Dragão Brasil 138) com totens, caminhos e cálculos corretos', () => {
    const encontradas = filtrarClasses('Xamã');
    const xama = encontradas.find((c) => c.id === 'xama');
    assert.ok(xama, 'Classe Xamã deve existir no compêndio');
    assert.strictEqual(xama.livroFonte, 'Conteúdo Adicional: Dragão Brasil 138');
    assert.strictEqual(xama.tipo, 'Basica');
    assert.strictEqual(xama.pvInicial, 16);
    assert.strictEqual(xama.pvPorNivel, 4);
    assert.strictEqual(xama.pmInicial, '5 + mod. Sabedoria');
    assert.strictEqual(xama.pmPorNivel, 3);
    assert.strictEqual(xama.bba, '3/4 por nível');
    assert.strictEqual(xama.preRequisitos, 'Nenhum.');
    assert.strictEqual(xama.periciasIniciais, '4 + mod. Inteligência');
    assert.strictEqual(xama.periciasDeClasse?.length, 8);

    const totemHab = xama.habilidades.find((h) => h.nome === 'Totem Xamânico');
    assert.ok(totemHab, 'Habilidade Totem Xamânico deve existir');
    const totensEsperados = [
      'Calcinante (fogo)',
      'Elemental do Fogo (fogo)',
      'Labareda (fogo)',
      'Magma Líquido (fogo)',
      'Aterramento (ar)',
      'Capacitor (ar)',
      'Elemental da Tempestade (ar)',
      'Rajada de Vento (ar)',
      'Maré de Magia (água)',
      'Ressonância (água)',
      'Torrente Curativa (água)',
      'Vínculo Espiritual (água)',
      'Elemental da Terra (terra)',
      'Prisão Terrena (terra)',
      'Muralha Terrana (terra)',
      'Sísmico (terra)',
    ];
    for (const totem of totensEsperados) {
      assert.ok(totemHab.descricao.includes(totem), `Totem "${totem}" deve constar na descrição`);
    }

    const nomesHabs = xama.habilidades.map((h) => h.nome);
    assert.ok(nomesHabs.includes('Mestre dos Elementos'));
    assert.ok(nomesHabs.includes('Xamanismo (Lobo Espiritual)'));
    assert.ok(nomesHabs.includes('Caminho dos Elementos'));
    assert.ok(nomesHabs.includes('Xamanismo (Caminhar sobre a Água)'));
    assert.ok(nomesHabs.includes('Xamanismo (Visão Distante)'));
    assert.ok(nomesHabs.includes('Xamanismo (Revocação Astral)'));
    assert.ok(nomesHabs.includes('Xamanismo (Reencarnação)'));

    const fichaXama = criarNovaFichaPadrao();
    fichaXama.constituicao = 14; // +2
    fichaXama.sabedoria = 16; // +3
    fichaXama.classes = [{ id: 'c-xama', nome: 'Xamã', nivel: 5 }];
    const derivados = calcularSugestoesClasses(fichaXama);
    assert.ok(derivados, 'Sugestões de classe devem ser calculadas para Xamã');
    // PV: (16+2) + 4*(4+2) = 18 + 24 = 42
    assert.strictEqual(derivados.pvTotal, 42);
    // PM: (5+3) + 4*3 = 8 + 12 = 20
    assert.strictEqual(derivados.pmTotal, 20);
    // BBA 3/4 no 5º nível: floor(5 * 0.75) = 3
    assert.strictEqual(derivados.bba, 3);
  });

  it('deve conter a classe de prestígio Cavaleiro da Morte (Conteúdo Adicional: Dragão Brasil 138) com disciplinas e cálculo de PM fixo', () => {
    const prestigiosAdicionais = filtrarClasses('', 'Prestigio', 'Conteúdo Adicional');
    const cavaleiro = prestigiosAdicionais.find((c) => c.id === 'cavaleiro_da_morte');
    assert.ok(cavaleiro, 'Cavaleiro da Morte deve aparecer em Prestígio + Conteúdo Adicional');
    assert.strictEqual(cavaleiro.livroFonte, 'Conteúdo Adicional: Dragão Brasil 138');
    assert.strictEqual(cavaleiro.tipo, 'Prestigio');
    assert.strictEqual(cavaleiro.pvPorNivel, 3);
    assert.strictEqual(cavaleiro.pmInicial, '4');
    assert.strictEqual(cavaleiro.pmPorNivel, 2);
    assert.strictEqual(cavaleiro.bba, '1 por nível (total)');

    const nomesHabs = cavaleiro.habilidades.map((h) => h.nome);
    for (const habEsperada of [
      'Magia da Alma',
      'Golpe da Morte',
      'Reerguido',
      'Disciplina da Necrópole',
      'Garra da Morte',
      'Disciplina da Necrópole (4º nível)',
      'Corcel da Morte',
      'Disciplina da Necrópole (6º nível)',
      'Andar do Espectro',
      'Disciplina da Necrópole (8º nível)',
      'Zona Antimagia',
      'Disciplina da Necrópole (10º nível)',
    ]) {
      assert.ok(nomesHabs.includes(habEsperada), `Habilidade "${habEsperada}" deve existir`);
    }

    const textoCompletoHabs = cavaleiro.habilidades.map((h) => h.descricao).join('\n');
    for (const poder of [
      'Golpe Gélido',
      'Impacto Uivante',
      'Inverno Impiedoso',
      'Fortitude Gélida',
      'Sopro da Serpe Gélida',
      'Peste Sanguínea',
      'Sangue Fervente',
      'Sorvessangue',
      'Escudo de Sangue',
      'Purgatório',
      'Reviver Morto',
      'Ataque Supurante',
      'Morte e Decomposição',
      'Eclosão',
    ]) {
      assert.ok(textoCompletoHabs.includes(poder), `Poder de disciplina "${poder}" deve constar`);
    }

    // Multiclasse Guerreiro 5 / Cavaleiro da Morte 3 (CON 14 = +2)
    const fichaMulti = criarNovaFichaPadrao();
    fichaMulti.constituicao = 14; // +2
    fichaMulti.classes = [
      { id: 'c-guerreiro', nome: 'Guerreiro', nivel: 5 },
      { id: 'c-dk', nome: 'Cavaleiro da Morte', nivel: 3 },
    ];
    const derivados = calcularSugestoesClasses(fichaMulti);
    assert.ok(derivados, 'Sugestões de classe devem ser calculadas para multiclasse');
    // PV Guerreiro 5: (20+2) + 4*(5+2) = 22 + 28 = 50; Cavaleiro da Morte 3: 3*(3+2) = 15 -> Total 65
    assert.strictEqual(derivados.pvTotal, 65);
    // PM Cavaleiro da Morte 3: 4 inicial + 2*2 = 8 PM
    assert.strictEqual(derivados.pmTotal, 8);
    // BBA: Guerreiro 5 (+5) + Cavaleiro da Morte 3 (+3) = +8
    assert.strictEqual(derivados.bba, 8);
  });

  it('deve manter listagens ordenadas em ordem alfabética', () => {
    const classesTodas = filtrarClasses('', 'Todas', 'Todos');
    for (let i = 0; i < classesTodas.length - 1; i++) {
      const cmp = classesTodas[i].nome.localeCompare(classesTodas[i + 1].nome, 'pt-BR');
      assert.strictEqual(
        cmp <= 0,
        true,
        `Classes fora de ordem: "${classesTodas[i].nome}" antes de "${classesTodas[i + 1].nome}"`
      );
    }

    const racasTodas = filtrarRacas('', 'Todos');
    for (let i = 0; i < racasTodas.length - 1; i++) {
      const cmp = racasTodas[i].nome.localeCompare(racasTodas[i + 1].nome, 'pt-BR');
      assert.strictEqual(
        cmp <= 0,
        true,
        `Raças fora de ordem: "${racasTodas[i].nome}" antes de "${racasTodas[i + 1].nome}"`
      );
    }
  });

  it('deve filtrar armas mágicas por nível de bônus equivalente', () => {
    const armasBonus1 = filtrarRegras('', 'Armas Mágicas', '+1');
    assert.strictEqual(armasBonus1.length > 0, true);
    assert.strictEqual(armasBonus1.every((r) => (r.bonusEquivalente || '').includes('+1')), true);

    const armasBonus2 = filtrarRegras('', 'Armas Mágicas', '+2');
    assert.strictEqual(armasBonus2.length > 0, true);
    assert.strictEqual(armasBonus2.every((r) => (r.bonusEquivalente || '').includes('+2')), true);

    const pesquisaMagias = filtrarRegras('', 'Pesquisa de Magias');
    assert.strictEqual(pesquisaMagias.length, 3);
    assert.ok(pesquisaMagias.some((r) => r.id === 'pesquisa_magias_regras_gerais'));
    assert.ok(pesquisaMagias.some((r) => r.id === 'pesquisa_magias_biblioteca_arcana'));

    const conjuntosBardos = filtrarRegras('', 'Conjuntos de Bardos');
    assert.strictEqual(conjuntosBardos.length, 6);
    assert.ok(conjuntosBardos.some((r) => r.id === 'conjunto_bardo_agressivo'));
    assert.ok(conjuntosBardos.some((r) => r.id === 'conjunto_bardo_esoterico'));

    const aprimoramentos = filtrarRegras('', 'Aprimoramentos');
    assert.strictEqual(aprimoramentos.length, 20);
    assert.ok(aprimoramentos.some((r) => r.id === 'aprimoramento_arma_precisa'));
    assert.ok(aprimoramentos.some((r) => r.id === 'aprimoramento_selada'));
    assert.ok(aprimoramentos.some((r) => r.id === 'fabricacao_avancada_cds'));

    const itensMonstruosos = filtrarRegras('', 'Itens Monstruosos');
    assert.strictEqual(itensMonstruosos.length, 17);
    assert.ok(itensMonstruosos.some((r) => r.id === 'item_monstruoso_armadura_draconica'));
    assert.ok(itensMonstruosos.some((r) => r.id === 'item_monstruoso_chifre_unicornio'));

    const riqueza = filtrarRegras('', 'Riqueza e Comércio');
    assert.strictEqual(riqueza.length, 3);
    assert.ok(riqueza.some((r) => r.id === 'dinheiro_inicial_niveis'));

    const regrasEquip = filtrarRegras('', 'Regras de Equipamento');
    assert.strictEqual(regrasEquip.length, 7);
    assert.ok(regrasEquip.some((r) => r.id === 'armas_proficiencia_grupos'));
    assert.ok(regrasEquip.some((r) => r.id === 'armas_qualidades_critico_distancia'));
    assert.ok(regrasEquip.some((r) => r.id === 'armaduras_e_escudos_proficiencia'));
    assert.ok(regrasEquip.some((r) => r.id === 'armaduras_qualidades'));
    assert.ok(regrasEquip.some((r) => r.id === 'pecas_obra_prima'));

    const regrasMagias = filtrarRegras('', 'Regras de Magias');
    assert.strictEqual(regrasMagias.length, 12);
    assert.ok(regrasMagias.some((r) => r.id === 'magias_conhecidas'));
    assert.ok(regrasMagias.some((r) => r.id === 'pontos_de_magia_conjuracao'));
    assert.ok(regrasMagias.some((r) => r.id === 'magia_e_armaduras_falha_arcana'));
    assert.ok(regrasMagias.some((r) => r.id === 'testes_de_resistencia_magias'));

    const regrasItensMagicos = filtrarRegras('', 'Regras de Itens Mágicos');
    assert.strictEqual(regrasItensMagicos.length, 11);
    assert.ok(regrasItensMagicos.some((r) => r.id === 'itens_magicos_limites_e_destruicao'));
    assert.ok(regrasItensMagicos.some((r) => r.id === 'pocoes_regras_e_tabela'));
    assert.ok(regrasItensMagicos.some((r) => r.id === 'pergaminhos_arcanos_tabelas'));
    assert.ok(regrasItensMagicos.some((r) => r.id === 'varinhas_regras_e_tabela'));

    const materiais = filtrarRegras('', 'Materiais Especiais');
    assert.strictEqual(materiais.length, 8);
    assert.ok(materiais.some((r) => r.id === 'material_especial_aco_rubi'));
    assert.ok(materiais.some((r) => r.id === 'material_especial_mitral'));
    assert.ok(materiais.some((r) => r.id === 'material_especial_prata'));
    assert.ok(materiais.some((r) => r.id === 'materiais_especiais_tabela_precos'));

    const couraca = getEquipamentoPorId('couraca');
    assert.ok(couraca);
    assert.strictEqual(couraca.penalidadeArmadura, -4);
    assert.strictEqual(isEquipamentoArmaduraOuEscudo(couraca), true);

    const acidoConc = getEquipamentoPorId('acido_concentrado');
    assert.ok(acidoConc);
    assert.strictEqual(acidoConc.tipo, 'Item Alquímico');
    assert.strictEqual(acidoConc.cdOficio, 20);

    const poderesArmas = filtrarRegras('', 'Armas Mágicas');
    assert.ok(poderesArmas.some((r) => r.id === 'poder_escudo_animado'));
    assert.ok(poderesArmas.some((r) => r.id === 'poder_armadura_fortificacao_pesada'));
    assert.ok(poderesArmas.some((r) => r.id === 'poder_armadura_sombria_maior'));

    const linguaFlamejante = getEquipamentoPorId('arma_magica_lingua_flamejante');
    assert.ok(linguaFlamejante);
    assert.strictEqual(isEquipamentoArma(linguaFlamejante), true);

    const armaduraCelestial = getEquipamentoPorId('armadura_magica_armadura_celestial');
    assert.ok(armaduraCelestial);
    assert.strictEqual(isEquipamentoArmaduraOuEscudo(armaduraCelestial), true);

    const escudoDoSol = getEquipamentoPorId('escudo_magico_escudo_do_sol');
    assert.ok(escudoDoSol);
    assert.strictEqual(isEquipamentoArmaduraOuEscudo(escudoDoSol), true);

    const holyAvenger = getEquipamentoPorId('artefato_holy_avenger');
    assert.ok(holyAvenger);
    assert.strictEqual(isEquipamentoArma(holyAvenger), true);

    const shorder = getEquipamentoPorId('artefato_shorder');
    assert.ok(shorder);
    assert.strictEqual(isEquipamentoArmaduraOuEscudo(shorder), true);
  });

  it('deve refletir adição e posterior exclusão de itens da ficha sem falsos positivos', () => {
    const limpo = (s: string) => s.replace(/\s*\[.*?\]/g, '').trim().toLowerCase();
    const checarPossuiTalento = (talentos: Array<{ nome: string }>, nomeTalento: string) => {
      const nomeNorm = nomeTalento.trim().toLowerCase();
      const nomeLimpo = limpo(nomeTalento);
      return talentos.some((t) => limpo(t.nome) === nomeLimpo || t.nome.trim().toLowerCase() === nomeNorm);
    };

    let listaTalentos: Array<{ id: string; nome: string; descricao: string }> = [];

    // Adiciona o talento
    const talentoItem = converterTalentoParaItem({
      id: 't-1',
      nome: 'Ataque Poderoso',
      categoria: 'Combate',
      descricao: 'Você pode trocar precisão por dano bruto.',
      livroFonte: 'Manual Básico',
    });
    listaTalentos.push(talentoItem);
    assert.strictEqual(checarPossuiTalento(listaTalentos, 'Ataque Poderoso'), true);

    // Exclui o talento da ficha
    listaTalentos = listaTalentos.filter((t) => t.id !== talentoItem.id);

    // O status deve voltar para falso (botão volta para + Adicionar vermelho)
    assert.strictEqual(checarPossuiTalento(listaTalentos, 'Ataque Poderoso'), false);
  });

  it('deve suportar tipos Item Mágico, Simbionte, Artefato e Implante no filtro de equipamentos e manter novos talentos sem duplicata', () => {
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Item Alquímico'), true);
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Item Mágico'), true);
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Objeto Litúrgico'), true);
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Simbionte'), true);
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Artefato'), true);
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Implante'), true);

    const objetosLiturgicos = filtrarEquipamentos('', 'Objeto Litúrgico');
    assert.strictEqual(objetosLiturgicos.length, 20);
    assert.strictEqual(objetosLiturgicos.every((e) => e.tipo === 'Objeto Litúrgico'), true);
    const espadaJustica = objetosLiturgicos.find((e) => e.id === 'objeto_liturgico_espada_da_justica');
    assert.ok(espadaJustica, 'Espada da Justiça deve existir');
    assert.strictEqual(isEquipamentoArma(espadaJustica), true);
    const caldeiraoVida = objetosLiturgicos.find((e) => e.id === 'objeto_liturgico_caldeirao_da_vida');
    assert.ok(caldeiraoVida, 'Caldeirão da Vida deve existir');
    assert.strictEqual(isEquipamentoArma(caldeiraoVida), false);

    const itensAlquimicos = filtrarEquipamentos('', 'Item Alquímico');
    assert.strictEqual(itensAlquimicos.length >= 14, true);
    assert.strictEqual(itensAlquimicos.every((e) => e.tipo === 'Item Alquímico'), true);
    const aguaCong = itensAlquimicos.find((e) => e.id === 'agua_congelante');
    assert.ok(aguaCong, 'Água Congelante deve existir');
    assert.strictEqual(aguaCong.cdOficio, 15);
    assert.strictEqual(aguaCong.custoMateriaPrima, '3 TO');

    const itensMagicos = filtrarEquipamentos('', 'Item Mágico');
    assert.strictEqual(itensMagicos.length >= 17, true);
    assert.strictEqual(itensMagicos.every((e) => e.tipo === 'Item Mágico'), true);
    assert.ok(itensMagicos.some((e) => e.id === 'tunica_da_fe'));
    assert.ok(itensMagicos.some((e) => e.id === 'anel_contramagica'));
    assert.strictEqual(itensMagicos.some((e) => e.id === 'traje_de_frio'), false);

    const simbiontes = filtrarEquipamentos('', 'Simbionte');
    assert.strictEqual(simbiontes.length, 9);
    assert.strictEqual(simbiontes.every((e) => e.tipo === 'Simbionte'), true);
    assert.ok(simbiontes.some((e) => e.id === 'simbionte_bioarmadura'));
    assert.ok(simbiontes.some((e) => e.id === 'simbionte_visorg'));
    assert.ok(simbiontes.some((e) => e.id === 'simbionte_gigante_rubro'));

    const artefatos = filtrarEquipamentos('', 'Artefato');
    assert.strictEqual(artefatos.length >= 8, true);
    assert.strictEqual(artefatos.every((e) => e.tipo === 'Artefato' && !e.preco), true);
    assert.ok(artefatos.some((e) => e.id === 'chapeu_da_conjuracao_imprevisivel'));
    const ruina = artefatos.find((e) => e.id === 'ruina_da_civilizacao');
    assert.ok(ruina, 'Artefato Ruína da Civilização deve existir');
    assert.strictEqual(isEquipamentoArma(ruina), true);
    const escudoAzgher = artefatos.find((e) => e.id === 'escudo_de_azgher');
    assert.ok(escudoAzgher, 'Artefato Escudo de Azgher deve existir');
    assert.strictEqual(isEquipamentoArmaduraOuEscudo(escudoAzgher), true);
    assert.strictEqual(converterArmaduraParaItem(escudoAzgher).tipo, 'ESCUDO');

    const implantes = filtrarEquipamentos('', 'Implante');
    assert.strictEqual(implantes.length, 10);
    assert.strictEqual(implantes.every((e) => e.tipo === 'Implante' && Boolean(e.preRequisitos)), true);
    assert.ok(implantes.some((e) => e.id === 'implante_braco_de_ogro'));
    assert.ok(implantes.some((e) => e.id === 'implante_tentaculos_com_garras'));

    assert.ok(getTalentoPorId('coragem_total'), 'Talento Coragem Total deve existir');
    assert.ok(getTalentoPorId('realizar_implante'), 'Talento Realizar Implante deve existir');
    assert.ok(getTalentoPorId('cura_gentil'), 'Talento Cura Gentil deve ser mantido');
    assert.strictEqual(getTalentoPorId('cura_gentil_talento'), undefined, 'Duplicata cura_gentil_talento deve ser removida');
  });

  it('deve filtrar armas por categoria/empunhadura, armaduras/escudos por peso e buscar por nome em todos os equipamentos', () => {
    assert.strictEqual(TIPOS_EQUIPAMENTO.includes('Armadilha'), true);
    const armadilhas = filtrarEquipamentos('', 'Armadilha');
    assert.strictEqual(armadilhas.length, 13);

    const simples = filtrarEquipamentos('', 'Arma', { categoriaArma: 'Simples' });
    const marciais = filtrarEquipamentos('', 'Arma', { categoriaArma: 'Marcial' });
    const exoticas = filtrarEquipamentos('', 'Arma', { categoriaArma: 'Exótica' });
    assert.ok(simples.length > 0 && simples.every((e) => e.categoria === 'Simples'));
    assert.ok(marciais.length > 0 && marciais.every((e) => e.categoria === 'Marcial'));
    assert.ok(exoticas.length > 0 && exoticas.every((e) => e.categoria === 'Exótica'));

    const umaMao = filtrarEquipamentos('', 'Arma', { empunhaduraArma: 'Uma mão' });
    const duasMaos = filtrarEquipamentos('', 'Arma', { empunhaduraArma: 'Duas mãos' });
    const aDistancia = filtrarEquipamentos('', 'Arma', { empunhaduraArma: 'À Distância' });
    assert.ok(umaMao.length > 0 && umaMao.every((e) => e.empunhadura === 'Uma mão'));
    assert.ok(duasMaos.length > 0 && duasMaos.every((e) => e.empunhadura === 'Duas mãos'));
    assert.ok(aDistancia.length > 0 && aDistancia.every((e) => (e.empunhadura || '').includes('Distância')));

    const armLeve = filtrarEquipamentos('', 'Armadura', { categoriaArmadura: 'Leve' });
    const armMedia = filtrarEquipamentos('', 'Armadura', { categoriaArmadura: 'Média' });
    const armPesada = filtrarEquipamentos('', 'Armadura', { categoriaArmadura: 'Pesada' });
    assert.ok(armLeve.length > 0 && armLeve.every((e) => e.categoria === 'Leve'));
    assert.ok(armMedia.length > 0 && armMedia.every((e) => e.categoria === 'Média'));
    assert.ok(armPesada.length > 0 && armPesada.every((e) => e.categoria === 'Pesada'));

    const escLeve = filtrarEquipamentos('', 'Escudo', { categoriaArmadura: 'Leve' });
    const escPesado = filtrarEquipamentos('', 'Escudo', { categoriaArmadura: 'Pesada' });
    assert.ok(escLeve.length > 0 && escLeve.every((e) => e.categoria === 'Leve'));
    assert.ok(escPesado.length > 0 && escPesado.every((e) => e.categoria === 'Pesado'));

    const buscaGlobal = filtrarEquipamentos('Arapuca', 'Todos');
    assert.ok(buscaGlobal.some((e) => e.id === 'armadilha_arapuca'));
    const buscaArmadura = filtrarEquipamentos('Cota de Malha', 'Todos');
    assert.ok(buscaArmadura.some((e) => e.tipo === 'Armadura'));
  });

  it('deve agrupar manuais com volumes sob um pai e expor subdivisões para sub-busca', () => {
    const gruposBestiario = agruparManuaisPorVolume(MANUAIS_BESTIARIO);
    const bestiarioArton = gruposBestiario.find((g) => g.pai === 'Bestiário de Arton');
    assert.ok(bestiarioArton);
    assert.deepStrictEqual(
      bestiarioArton.subdivisoes.map((s) => s.rotulo),
      ['Vol. 1', 'Vol. 2']
    );

    const soAventuras = gruposBestiario.find((g) => g.pai === 'Só Aventuras');
    assert.ok(soAventuras);
    assert.deepStrictEqual(
      soAventuras.subdivisoes.map((s) => s.rotulo),
      ['Vol. 2', 'Vol. 3', 'Vol. 4']
    );

    const gruposColon = agruparManuaisPorVolume([
      'Conteúdo Adicional',
      'Conteúdo Adicional: Dragão Brasil 138',
    ]);
    const conteudoAdicional = gruposColon.find((g) => g.pai === 'Conteúdo Adicional');
    assert.ok(conteudoAdicional);
    assert.strictEqual(conteudoAdicional.subdivisoes.length, 2);
    assert.strictEqual(conteudoAdicional.subdivisoes[0].rotulo, 'Geral');
    assert.strictEqual(conteudoAdicional.subdivisoes[1].rotulo, 'Dragão Brasil 138');
    assert.ok(agruparManuaisPorVolume(MANUAIS_CLASSES).length > 0);
  });
});
