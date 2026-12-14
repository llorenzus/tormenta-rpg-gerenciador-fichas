import test, { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  obterModAtributo,
  formatarModificador,
  calcularCaTotal,
  calcularGraduacaoPericia,
  calcularTotalPericia,
  calcularAtaqueArma,
  calcularNivelTotal,
  obterClassesFicha,
  calcularResistencia,
  obterBuffsTemporarios,
  temBuffsAtivos,
  contarBuffsAtivos,
  zerarBuffsTemporarios,
  calcularPmInicialTexto,
  aplicarClasseNaFicha,
  sincronizarHabilidadesClassePorNivel,
  obterBbaTotal,
  obterPvMaxEfetivo,
  obterPmMaxEfetivo,
  obterInfoLimiteDestreza,
  normalizarFicha,
  FichaPersonagem,
  ArmaduraEquipamento,
  ArmaItem,
  PericiaItem,
} from '../src/models/ficha';
import { calcularSugestoesClasses } from '../src/data/consultaUtils';
import { getClassePorNome } from '../src/data/classes';

const criarFichaBase = (): FichaPersonagem => ({
  id: 'test-1',
  nomePersonagem: 'Guerreiro de Teste',
  jogador: 'Tester',
  raca: 'Humano',
  classe: 'Guerreiro',
  classes: [{ id: 'c1', nome: 'Guerreiro', nivel: 4 }],
  nivel: 4,
  forca: 16,
  destreza: 14,
  constituicao: 14,
  inteligencia: 10,
  sabedoria: 12,
  carisma: 8,
  pvAtual: 40,
  pvTotal: 40,
  pmAtual: 0,
  pmTotal: 0,
  bba: 4,
  armas: [],
  armaduras: [],
  pericias: [],
  habilidadesRaca: [],
  habilidadesClasse: [],
  talentos: [],
  magias: [],
  itensGerais: [],
  tibares: '100 TO',
  caBonusTamanho: 0,
  caOutrosBonus: 0,
  fortitudeOutros: 0,
  reflexosOutros: 0,
  vontadeOutros: 0,
});

describe('Regras do Tormenta RPG - Cálculos e Modificadores', () => {
  it('deve calcular corretamente os modificadores de atributos oficiais (TRPG)', () => {
    const ficha = criarFichaBase();

    // 10 e 11 => 0
    ficha.forca = 10;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 0);
    ficha.forca = 11;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 0);

    // Valores pares e ímpares positivos
    ficha.forca = 12;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 1);
    ficha.forca = 13;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 1);
    ficha.forca = 16;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 3);
    ficha.forca = 18;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 4);
    ficha.forca = 20;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 5);

    // Valores negativos
    ficha.forca = 9;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), -1);
    ficha.forca = 8;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), -1);
    ficha.forca = 6;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), -2);
    ficha.forca = 1;
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), -5);
  });

  it('deve formatar modificadores com sinal correto (+ ou -)', () => {
    assert.strictEqual(formatarModificador(3), '+3');
    assert.strictEqual(formatarModificador(0), '+0');
    assert.strictEqual(formatarModificador(-2), '-2');
  });

  it('deve calcular graduação de perícias oficiais (nível + 3 para treinadas, 1/2 nível para não-treinadas)', () => {
    const ficha = criarFichaBase();
    ficha.nivel = 4;

    const periciaTreinada: PericiaItem = {
      id: 'p1',
      nome: 'Atletismo',
      atributoChave: 'FOR',
      treinada: true,
      outrosBonus: 0,
    };

    const periciaNaoTreinada: PericiaItem = {
      id: 'p2',
      nome: 'Acrobacia',
      atributoChave: 'DES',
      treinada: false,
      outrosBonus: 0,
    };

    // Nível 4: treinada = 4 + 3 = 7; não-treinada = floor(4/2) = 2
    assert.strictEqual(calcularGraduacaoPericia(ficha, periciaTreinada), 7);
    assert.strictEqual(calcularGraduacaoPericia(ficha, periciaNaoTreinada), 2);

    // Nível 5: treinada = 5 + 3 = 8; não-treinada = floor(5/2) = 2
    ficha.nivel = 5;
    assert.strictEqual(calcularGraduacaoPericia(ficha, periciaTreinada), 8);
    assert.strictEqual(calcularGraduacaoPericia(ficha, periciaNaoTreinada), 2);
  });

  it('deve calcular o total da perícia somando graduação + mod. atributo + outros bônus', () => {
    const ficha = criarFichaBase();
    ficha.nivel = 4;
    ficha.forca = 16; // mod = +3

    const pericia: PericiaItem = {
      id: 'p1',
      nome: 'Atletismo',
      atributoChave: 'FOR',
      treinada: true, // grad = 4 + 3 = 7
      outrosBonus: 2, // bônus de item/raça
    };

    // Total = 7 (graduação) + 3 (mod FOR) + 2 (outros) = 12
    assert.strictEqual(calcularTotalPericia(ficha, pericia), 12);
  });

  it('deve calcular a Classe de Armadura (CA) considerando base 10 + 1/2 nível + DES + equipamentos equipados', () => {
    const ficha = criarFichaBase();
    ficha.nivel = 4; // 1/2 nível = +2
    ficha.destreza = 14; // mod DES = +2

    // Sem armadura: 10 + 2 (1/2 nív) + 2 (DES) = 14
    assert.strictEqual(calcularCaTotal(ficha), 14);

    // Com Cota de Malha (+5 CA, Des Max +2): 10 + 2 + 2 + 5 = 19
    const armadura: ArmaduraEquipamento = {
      id: 'a1',
      nome: 'Cota de Malha',
      tipo: 'ARMADURA',
      bonusCa: 5,
      destrezaMaxima: 2,
      penalidadeArmadura: -5,
      equipada: true,
    };
    ficha.armaduras = [armadura];
    assert.strictEqual(calcularCaTotal(ficha), 19);

    // Adiciona Escudo Pesado (+2 CA): 19 + 2 = 21
    const escudo: ArmaduraEquipamento = {
      id: 'e1',
      nome: 'Escudo Pesado',
      tipo: 'ESCUDO',
      bonusCa: 2,
      destrezaMaxima: 99,
      penalidadeArmadura: -2,
      equipada: true,
    };
    ficha.armaduras.push(escudo);
    assert.strictEqual(calcularCaTotal(ficha), 21);

    // Se desequipar o escudo, não deve contar
    escudo.equipada = false;
    assert.strictEqual(calcularCaTotal(ficha), 19);
  });

  it('deve calcular o acerto total de arma considerando BBA + mod. atributo + tamanho + outros', () => {
    const ficha = criarFichaBase();
    ficha.bba = 4;
    ficha.forca = 16; // mod = +3
    ficha.caBonusTamanho = 0;

    const espadaLonga: ArmaItem = {
      id: 'arm-1',
      nome: 'Espada Longa',
      bonusAtaque: '+0',
      dano: '1d8',
      critico: '19-20/x2',
      tipo: 'Corpo a corpo',
      outrosBonus: '2', // arma de obra-prima / mágica +2
    };

    // Acerto = BBA (4) + FOR (3) + Tam (0) + Outros (2) = 9
    assert.strictEqual(calcularAtaqueArma(ficha, espadaLonga), 9);

    // Arma de Destreza (à distância / acuidade)
    const arcoLongo: ArmaItem = {
      id: 'arm-2',
      nome: 'Arco Longo',
      bonusAtaque: '+0',
      dano: '1d8',
      critico: 'x3',
      tipo: 'À distância',
      usaDestreza: true,
      outrosBonus: '1',
    };
    // Acerto = BBA (4) + DES (2) + Tam (0) + Outros (1) = 7
    assert.strictEqual(calcularAtaqueArma(ficha, arcoLongo), 7);
  });

  it('deve gerenciar progressão e cálculo de multiclasse corretamente', () => {
    const ficha = criarFichaBase();
    ficha.classes = [
      { id: 'c1', nome: 'Guerreiro', nivel: 3 },
      { id: 'c2', nome: 'Mago', nivel: 2 },
    ];

    // Nível total deve ser a soma das classes: 3 + 2 = 5
    assert.strictEqual(calcularNivelTotal(ficha.classes), 5);

    // Lista de classes deve conter ambas
    const classes = obterClassesFicha(ficha);
    assert.strictEqual(classes.length, 2);
    assert.strictEqual(classes[0].nome, 'Guerreiro');
    assert.strictEqual(classes[1].nome, 'Mago');
  });

  it('deve aplicar buffs temporários de atributos, resistências e PV corretamente e zerar no descanso', () => {
    const ficha = criarFichaBase();
    ficha.forca = 16;       // Mod base: +3
    ficha.destreza = 14;    // Mod base: +2
    ficha.constituicao = 14;// Mod base: +2
    ficha.nivel = 4;        // 1/2 nível = 2

    // Inicialmente sem buffs
    assert.strictEqual(temBuffsAtivos(ficha), false);
    assert.strictEqual(contarBuffsAtivos(ficha), 0);
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 3);
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 2);
    assert.strictEqual(calcularResistencia(ficha, 'fortitude'), 4); // 2 (meio nív) + 2 (CON) + 0

    // Aplicar buffs temporários: +4 Força (ex: Força do Touro), +2 Destreza, +3 Fortitude, +4 CA e +15 PV temp
    ficha.buffsTemporarios = {
      forca: 4,
      destreza: 2,
      fortitude: 3,
      ca: 4,
      pvTemporario: 15,
    };

    assert.strictEqual(temBuffsAtivos(ficha), true);
    assert.strictEqual(contarBuffsAtivos(ficha), 5);

    // Força agora é 20 => Mod +5
    assert.strictEqual(obterModAtributo(ficha, 'FOR'), 5);
    // Destreza agora é 16 => Mod +3
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 3);

    // CA deve refletir o mod de DES aumentado (+3) e o buff de CA (+4)
    // CA = 10 + 2 (1/2 nív) + 3 (DES buffado) + 4 (CA buff temp) = 19
    assert.strictEqual(calcularCaTotal(ficha), 19);

    // Ataque com arma de Força deve refletir mod FOR (+5)
    const espada: ArmaItem = {
      id: 'a-test',
      nome: 'Espada',
      bonusAtaque: '',
      dano: '1d8',
      critico: '19-20',
      tipo: 'Corpo a corpo',
    };
    // Acerto = 4 (BBA) + 5 (FOR buffada) = 9
    assert.strictEqual(calcularAtaqueArma(ficha, espada), 9);

    // Fortitude = 2 (meio nív) + 2 (CON) + 0 + 3 (buff fortitude) = 7
    assert.strictEqual(calcularResistencia(ficha, 'fortitude'), 7);

    // Ao zerar (equivalente ao Descanso Pleno)
    const fichaDescansada = zerarBuffsTemporarios(ficha);
    assert.strictEqual(temBuffsAtivos(fichaDescansada), false);
    assert.strictEqual(contarBuffsAtivos(fichaDescansada), 0);
    assert.strictEqual(obterModAtributo(fichaDescansada, 'FOR'), 3);
    assert.strictEqual(obterModAtributo(fichaDescansada, 'DES'), 2);
    assert.strictEqual(calcularCaTotal(fichaDescansada), 14);
    assert.strictEqual(calcularResistencia(fichaDescansada, 'fortitude'), 4);
  });

  it('deve calcular corretamente o PM inicial a partir do texto oficial de pmInicial', () => {
    const ficha = criarFichaBase();
    ficha.inteligencia = 16; // mod +3
    ficha.carisma = 14;     // mod +2
    ficha.sabedoria = 18;   // mod +4

    // Mago: 1 + mod. Inteligência
    assert.strictEqual(calcularPmInicialTexto('1 + mod. Inteligência', ficha, 1), 4);

    // Feiticeiro: 3 + mod. Carisma
    assert.strictEqual(calcularPmInicialTexto('3 + mod. Carisma', ficha, 1), 5);

    // Clérigo: 1 + mod. Sabedoria
    assert.strictEqual(calcularPmInicialTexto('1 + mod. Sabedoria', ficha, 1), 5);

    // Guerreiro / Bárbaro: 0
    assert.strictEqual(calcularPmInicialTexto('0', ficha, 1), 0);

    // Ranger: 0 (1 + mod. Sabedoria a partir do 4º nível)
    assert.strictEqual(calcularPmInicialTexto('0 (1 + mod. Sabedoria a partir do 4º nível)', ficha, 3), 0);
    assert.strictEqual(calcularPmInicialTexto('0 (1 + mod. Sabedoria a partir do 4º nível)', ficha, 4), 5);
  });

  it('deve calcular sugestões oficiais de PV, PM e BBA para classes e multiclasse', () => {
    const ficha = criarFichaBase();
    ficha.constituicao = 14; // mod +2
    ficha.inteligencia = 16; // mod +3

    // Caso 1: Guerreiro nível 5 (PV inicial 20, 5/nv; BBA total; PM 0)
    ficha.classes = [{ id: 'c1', nome: 'Guerreiro', nivel: 5 }];
    ficha.classe = 'Guerreiro 5';
    const sugGuerreiro = calcularSugestoesClasses(ficha);
    assert.ok(sugGuerreiro);
    // PV = 20 + 2 (1º nv) + 4 * (5 + 2) = 22 + 28 = 50
    assert.strictEqual(sugGuerreiro!.pvTotal, 50);
    assert.strictEqual(sugGuerreiro!.pmTotal, 0);
    assert.strictEqual(sugGuerreiro!.bba, 5);

    // Caso 2: Mago nível 3 (PV inicial 8, 2/nv; BBA 1/2; PM inicial 1+mod.INT, +3/nv)
    ficha.classes = [{ id: 'c2', nome: 'Mago', nivel: 3 }];
    ficha.classe = 'Mago 3';
    const sugMago = calcularSugestoesClasses(ficha);
    assert.ok(sugMago);
    // PV = 8 + 2 (1º nv) + 2 * (2 + 2) = 10 + 8 = 18
    assert.strictEqual(sugMago!.pvTotal, 18);
    // PM = (1 + 3) + 2 * 3 = 10
    assert.strictEqual(sugMago!.pmTotal, 10);
    // BBA = floor(3 * 0.5) = 1
    assert.strictEqual(sugMago!.bba, 1);
  });

  it('deve inicializar PV e PM automaticamente ao aplicar primeira classe em ficha nova', () => {
    const fichaNova = criarFichaBase();
    fichaNova.classes = [];
    fichaNova.classe = '';
    fichaNova.pvTotal = 10;
    fichaNova.pvAtual = 10;
    fichaNova.pmTotal = 0;
    fichaNova.pmAtual = 0;
    fichaNova.constituicao = 14; // mod +2
    fichaNova.inteligencia = 16; // mod +3

    const classeMago = {
      nome: 'Mago',
      pvInicial: 8,
      pvPorNivel: 2,
      pmInicial: '1 + mod. Inteligência',
      pmPorNivel: 3,
      bba: '1/2 por nível (baixo)',
      habilidades: [{ nivel: 1, nome: 'Magias', descricao: 'Lança magias arcanas.' }],
    };

    const fichaAtualizada = aplicarClasseNaFicha(fichaNova, classeMago);
    // PV = 8 + 2 (CON) = 10
    assert.strictEqual(fichaAtualizada.pvTotal, 10);
    assert.strictEqual(fichaAtualizada.pvAtual, 10);
    // PM = 1 + 3 (INT) = 4
    assert.strictEqual(fichaAtualizada.pmTotal, 4);
    assert.strictEqual(fichaAtualizada.pmAtual, 4);
    assert.strictEqual(fichaAtualizada.habilidadesClasse.length, 1);
  });

  it('deve somar pvBonus e pmBonus de talentos aos totais de PV e PM', () => {
    const ficha = criarFichaBase();
    ficha.pvTotal = 20;
    ficha.pvAtual = 20;
    ficha.pvBonus = 0;
    ficha.pmTotal = 10;
    ficha.pmAtual = 10;
    ficha.pmBonus = 0;

    // Simula adição de bônus de Vitalidade (+6 PV)
    const deltaPv = 6;
    ficha.pvBonus = 6;
    ficha.pvTotal += deltaPv;
    ficha.pvAtual += deltaPv;
    assert.strictEqual(ficha.pvTotal, 26);
    assert.strictEqual(ficha.pvAtual, 26);

    // Simula adição de bônus de Aptidão Mágica (+2 PM)
    const deltaPm = 2;
    ficha.pmBonus = 2;
    ficha.pmTotal += deltaPm;
    ficha.pmAtual += deltaPm;
    assert.strictEqual(ficha.pmTotal, 12);
    assert.strictEqual(ficha.pmAtual, 12);
  });

  it('deve calcular BBA total incluindo bbaOutros e refletir em calcularAtaqueArma', () => {
    const ficha = criarFichaBase();
    ficha.bba = 5;
    ficha.bbaOutros = 2;
    ficha.forca = 16; // mod = +3
    ficha.caBonusTamanho = 0;

    assert.strictEqual(obterBbaTotal(ficha), 7);

    const espada: ArmaItem = {
      id: 'arm-espada',
      nome: 'Espada Bastarda',
      bonusAtaque: '+0',
      dano: '1d10',
      critico: '19-20/x2',
      tipo: 'Corpo a corpo',
      outrosBonus: '1',
    };

    // BBA total (5 + 2 = 7) + FOR (3) + Tam (0) + Outros (1) = 11
    assert.strictEqual(calcularAtaqueArma(ficha, espada), 11);
  });

  it('deve normalizar ficha preservando abasOcultas e bbaOutros', () => {
    const fichaIncompleta = {
      id: 'f-norm',
      nomePersonagem: 'Normalizado',
      bba: 3,
      bbaOutros: 2,
      abasOcultas: ['manobras', 'magias'],
    } as unknown as FichaPersonagem;

    const normalizada = normalizarFicha(fichaIncompleta);
    assert.strictEqual(normalizada.bba, 3);
    assert.strictEqual(normalizada.bbaOutros, 2);
    assert.deepStrictEqual(normalizada.abasOcultas, ['manobras', 'magias']);
  });

  it('deve aplicar buffs temporários de Vida Máxima (pvMax) e Mana Máxima (pmMax)', () => {
    const ficha = criarFichaBase();
    ficha.pvTotal = 30;
    ficha.pmTotal = 15;

    // Sem buffs
    assert.strictEqual(obterPvMaxEfetivo(ficha), 30);
    assert.strictEqual(obterPmMaxEfetivo(ficha), 15);

    // Adiciona buff de Fúria (+10 PV Máximo) e Concentração (+5 PM Máximo)
    ficha.buffsTemporarios = {
      pvMax: 10,
      pmMax: 5,
    };

    assert.strictEqual(temBuffsAtivos(ficha), true);
    assert.strictEqual(contarBuffsAtivos(ficha), 2);
    assert.strictEqual(obterPvMaxEfetivo(ficha), 40);
    assert.strictEqual(obterPmMaxEfetivo(ficha), 20);

    // Ao zerar
    const zerada = zerarBuffsTemporarios(ficha);
    assert.strictEqual(temBuffsAtivos(zerada), false);
    assert.strictEqual(obterPvMaxEfetivo(zerada), 30);
    assert.strictEqual(obterPmMaxEfetivo(zerada), 15);
  });

  it('deve adicionar habilidades ao subir de nível e remover ao diminuir nível preservando manuais e multiclasse', () => {
    const samurai = getClassePorNome('Samurai');
    const barbaroSemAcento = getClassePorNome('Barbaro');
    assert.ok(samurai, 'Samurai deve existir no compêndio');
    assert.ok(barbaroSemAcento, 'getClassePorNome deve encontrar Bárbaro mesmo sem acento');
    assert.strictEqual(barbaroSemAcento.nome, 'Bárbaro');
    assert.strictEqual(getClassePorNome('Samurai 2')?.nome, 'Samurai');

    // Começa com Samurai nível 1 + 1 habilidade manual + 1 habilidade de outra classe
    let habs = sincronizarHabilidadesClassePorNivel(
      [
        { id: 'manual-1', nome: 'Habilidade Customizada da Mesa', descricao: 'Manual' },
        { id: 'outra-1', nome: 'Fúria 1/dia [Bárbaro 1]', descricao: 'Outra classe' },
      ],
      samurai,
      1
    );
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 1]')), true);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 2]')), false);

    // Sobe para Samurai nível 3
    habs = sincronizarHabilidadesClassePorNivel(habs, samurai, 3);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 1]')), true);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 2]')), true);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 3]')), true);

    // Reduz para Samurai nível 2 -> remove nível 3, mantém níveis 1 e 2
    habs = sincronizarHabilidadesClassePorNivel(habs, samurai, 2);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 1]')), true);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 2]')), true);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 3]')), false);

    // Reduz para Samurai nível 1 -> remove nível 2, mantém nível 1, manual e Bárbaro
    habs = sincronizarHabilidadesClassePorNivel(habs, samurai, 1);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 1]')), true);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai 2]')), false);
    assert.strictEqual(habs.some((h) => h.id === 'manual-1'), true);
    assert.strictEqual(habs.some((h) => h.id === 'outra-1'), true);

    // Remove a classe (nível 0) -> remove todas do Samurai e preserva manual e Bárbaro
    habs = sincronizarHabilidadesClassePorNivel(habs, samurai, 0);
    assert.strictEqual(habs.some((h) => h.nome.includes('[Samurai ')), false);
    assert.strictEqual(habs.some((h) => h.id === 'manual-1'), true);
    assert.strictEqual(habs.some((h) => h.id === 'outra-1'), true);
  });

  it('deve limitar o modificador de Destreza pelo bônus máximo da armadura equipada e informar o motivo', () => {
    const ficha = criarFichaBase();
    ficha.nivel = 4; // 1/2 nível = +2
    ficha.destreza = 18; // mod bruto = +4

    // Sem armadura: mod DES = +4, não limitado
    let info = obterInfoLimiteDestreza(ficha);
    assert.strictEqual(info.limitado, false);
    assert.strictEqual(info.modBruto, 4);
    assert.strictEqual(info.modEfetivo, 4);
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 4);

    // Equipa Armadura Completa (+8 CA, Máx DES +1)
    ficha.armaduras = [
      {
        id: 'arm-comp',
        nome: 'Armadura Completa',
        tipo: 'ARMADURA',
        bonusCa: 8,
        destrezaMaxima: 1,
        equipada: true,
      },
    ];

    info = obterInfoLimiteDestreza(ficha);
    assert.strictEqual(info.limitado, true);
    assert.strictEqual(info.modBruto, 4);
    assert.strictEqual(info.modEfetivo, 1);
    assert.strictEqual(info.fonteNome, 'Armadura Completa');
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 1);
    // CA = 10 + 2 (1/2 nív) + 1 (DES limitada) + 8 (armadura) = 21
    assert.strictEqual(calcularCaTotal(ficha), 21);
    // Reflexos = 2 (1/2 nív) + 1 (DES limitada) = 3
    assert.strictEqual(calcularResistencia(ficha, 'reflexos'), 3);

    // Desequipar restaura o modificador original (+4)
    ficha.armaduras[0].equipada = false;
    assert.strictEqual(obterInfoLimiteDestreza(ficha).limitado, false);
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 4);

    // Quando o bônus máx da armadura não reduz a DES do personagem (ex: DES 12 = +1 com Cota de Malha máx +2)
    ficha.destreza = 12; // mod = +1
    ficha.armaduras = [
      {
        id: 'arm-malha',
        nome: 'Cota de Malha',
        tipo: 'ARMADURA',
        bonusCa: 5,
        destrezaMaxima: 2,
        equipada: true,
      },
    ];
    info = obterInfoLimiteDestreza(ficha);
    assert.strictEqual(info.limitado, false);
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 1);

    // Cota de Talas (destrezaMaxima: 0) reduz DES positiva para +0, mas mantém DES negativa (-1)
    ficha.armaduras = [
      {
        id: 'arm-talas',
        nome: 'Cota de Talas',
        tipo: 'ARMADURA',
        bonusCa: 6,
        destrezaMaxima: 0,
        equipada: true,
      },
    ];
    ficha.destreza = 14; // mod bruto +2 -> limitado a 0
    assert.strictEqual(obterInfoLimiteDestreza(ficha).limitado, true);
    assert.strictEqual(obterModAtributo(ficha, 'DES'), 0);

    ficha.destreza = 8; // mod bruto -1 -> permanece -1, não limitado
    assert.strictEqual(obterInfoLimiteDestreza(ficha).limitado, false);
    assert.strictEqual(obterModAtributo(ficha, 'DES'), -1);

    // normalizarFicha preenche destrezaMaxima ausente a partir do compêndio e preserva null explícito
    const legada = normalizarFicha({
      ...ficha,
      armaduras: [
        { id: 'leg-1', nome: 'Armadura Completa', tipo: 'ARMADURA', bonusCa: 8, equipada: true },
        { id: 'leg-2', nome: 'Armadura Completa', tipo: 'ARMADURA', bonusCa: 8, destrezaMaxima: null, equipada: true },
      ],
    });
    assert.strictEqual(legada.armaduras[0].destrezaMaxima, 1);
    assert.strictEqual(legada.armaduras[1].destrezaMaxima, null);
  });
});
