import {
  ArmaItem,
  ArmaduraEquipamento,
  FichaPersonagem,
  gerarId,
  HabilidadeOuTalento,
  ItemGeral,
  MagiaItem,
  obterClassesFicha,
  obterModAtributo,
  calcularPmInicialTexto,
  parsearDestrezaMaxima,
  buscarDestrezaMaximaCompendio,
} from '../models/ficha';
import { ClasseData, classes } from './classes';
import {
  EquipamentoData,
  equipamentos,
  isEquipamentoArma,
  isEquipamentoArmaduraOuEscudo,
  TipoEquipamento,
} from './equipamentos';
import { MagiaData, magias } from './magias';
import { RacaData, racas } from './racas';
import { CategoriaTalento, TalentoData, talentos } from './talentos';
import { CondicaoData, condicoes, RegraData, todasRegras } from './regras';
import { GolpeMarcialData, golpesMarciais, PosturaData, posturas } from './manobras';

export const normalizarTexto = (texto: string): string => {
  if (!texto || typeof texto !== 'string') return '';
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
};

export const formatarDescricaoTalento = (talento: TalentoData): string => {
  const partes: string[] = [];
  partes.push(`[${talento.categoria}]`);
  if (talento.preRequisitos && talento.preRequisitos.trim()) {
    partes.push(`Pré-requisitos: ${talento.preRequisitos}`);
  }
  if (talento.beneficio && talento.beneficio.trim()) {
    partes.push(`Benefício: ${talento.beneficio}`);
  } else if (talento.descricao && talento.descricao.trim()) {
    partes.push(`Efeito: ${talento.descricao}`);
  }
  return partes.join('\n');
};

export const formatarDescricaoMagia = (magia: MagiaData): string => {
  const partes: string[] = [];
  partes.push(`[${magia.escola} • ${magia.tipo}]`);

  const detalhesCabecalho: string[] = [];
  if (magia.tempoExecucao) detalhesCabecalho.push(`Execução: ${magia.tempoExecucao}`);
  if (magia.alcance) detalhesCabecalho.push(`Alcance: ${magia.alcance}`);
  if (magia.alvoAreaEfeito) detalhesCabecalho.push(`Área/Alvo: ${magia.alvoAreaEfeito}`);
  if (magia.duracao) detalhesCabecalho.push(`Duração: ${magia.duracao}`);
  if (magia.resistencia) detalhesCabecalho.push(`Resistência: ${magia.resistencia}`);

  if (detalhesCabecalho.length > 0) {
    partes.push(detalhesCabecalho.join(' | '));
  }

  if (magia.componenteMaterial) {
    partes.push(`Componente Material: ${magia.componenteMaterial}`);
  }
  if (magia.custoXp) {
    partes.push(`Custo em XP: ${magia.custoXp}`);
  }

  if (magia.descricao) {
    partes.push(`\n${magia.descricao}`);
  }

  return partes.join('\n');
};

export const converterTalentoParaItem = (talento: TalentoData): HabilidadeOuTalento => {
  return {
    id: gerarId(),
    nome: talento.nome,
    descricao: formatarDescricaoTalento(talento),
  };
};

export const converterMagiaParaItem = (magia: MagiaData): MagiaItem => {
  return {
    id: gerarId(),
    nivelCirculo: magia.nivel,
    nome: magia.nome,
    custoPm: magia.nivel === 0 ? '0' : String(magia.nivel),
    descricao: formatarDescricaoMagia(magia),
    tipo: magia.tipo,
  };
};

export const converterArmaParaItem = (equip: EquipamentoData): ArmaItem => {
  return {
    id: gerarId(),
    nome: equip.nome,
    bonusAtaque: '+0',
    dano: equip.dano || '1d6',
    critico: equip.critico || '20/x2',
    distancia: equip.alcance && equip.alcance !== '—' ? equip.alcance : '',
    tipoDano: equip.tipoDano || 'Corte',
    usaDestreza: false,
    outrosBonus: 0,
    habilidadesMagicas: [],
  };
};

export const converterArmaduraParaItem = (equip: EquipamentoData): ArmaduraEquipamento => {
  const ehEscudo =
    equip.tipo === 'Escudo' || normalizarTexto(equip.nome).includes('escudo');
  const destrezaMaxima =
    equip.destrezaMaxima !== undefined
      ? parsearDestrezaMaxima(equip.destrezaMaxima)
      : buscarDestrezaMaximaCompendio(equip.nome);
  return {
    id: gerarId(),
    nome: equip.nome,
    tipo: ehEscudo ? 'ESCUDO' : 'ARMADURA',
    bonusCa: equip.bonusCa ?? 1,
    destrezaMaxima,
    ...(equip.penalidadeArmadura !== undefined
      ? { penalidadeArmadura: equip.penalidadeArmadura }
      : {}),
    equipada: true,
  };
};

export const converterItemGeralParaItem = (equip: EquipamentoData): ItemGeral => {
  return {
    id: gerarId(),
    nome: equip.nome,
    quantidade: '1',
  };
};

export const buscarTalentosSugeridos = (
  termo: string,
  categoria?: CategoriaTalento,
  limite = 8
): TalentoData[] => {
  const norm = normalizarTexto(termo);
  if (!norm || norm.length < 2) return [];

  let lista = talentos;
  if (categoria) {
    lista = lista.filter((t) => t.categoria === categoria);
  }

  const exatos: TalentoData[] = [];
  const comecaCom: TalentoData[] = [];
  const contem: TalentoData[] = [];

  for (const t of lista) {
    const nomeNorm = normalizarTexto(t.nome);
    if (nomeNorm === norm) {
      exatos.push(t);
    } else if (nomeNorm.startsWith(norm)) {
      comecaCom.push(t);
    } else if (nomeNorm.includes(norm)) {
      contem.push(t);
    }
    if (exatos.length + comecaCom.length + contem.length >= limite * 2) break;
  }

  return [...exatos, ...comecaCom, ...contem].slice(0, limite);
};

export const buscarEquipamentosSugeridos = (
  termo: string,
  filtro?: TipoEquipamento | 'arma' | 'armadura' | 'escudo' | 'item_geral',
  limite = 8
): EquipamentoData[] => {
  const norm = normalizarTexto(termo);
  if (!norm || norm.length < 2) return [];

  const lista = !filtro
    ? equipamentos
    : equipamentos.filter((e) => {
        if (filtro === 'arma') return isEquipamentoArma(e);
        if (filtro === 'armadura') {
          const ehEscudo =
            e.tipo === 'Escudo' || normalizarTexto(e.nome).includes('escudo');
          return isEquipamentoArmaduraOuEscudo(e) && !ehEscudo;
        }
        if (filtro === 'escudo') {
          const ehEscudo =
            e.tipo === 'Escudo' || normalizarTexto(e.nome).includes('escudo');
          return isEquipamentoArmaduraOuEscudo(e) && ehEscudo;
        }
        if (filtro === 'item_geral') {
          return !isEquipamentoArma(e) && !isEquipamentoArmaduraOuEscudo(e);
        }
        return e.tipo === filtro;
      });

  const exatos: EquipamentoData[] = [];
  const comecaCom: EquipamentoData[] = [];
  const contem: EquipamentoData[] = [];

  for (const eq of lista) {
    const nomeNorm = normalizarTexto(eq.nome);
    if (nomeNorm === norm) {
      exatos.push(eq);
    } else if (nomeNorm.startsWith(norm)) {
      comecaCom.push(eq);
    } else if (nomeNorm.includes(norm)) {
      contem.push(eq);
    }
    if (exatos.length + comecaCom.length + contem.length >= limite * 2) break;
  }

  return [...exatos, ...comecaCom, ...contem].slice(0, limite);
};

export const buscarMagiasSugeridas = (
  termo: string,
  nivelFiltro?: number | null,
  limite = 8
): MagiaData[] => {
  const norm = normalizarTexto(termo);
  if (!norm || norm.length < 2) return [];

  let lista = magias;
  if (nivelFiltro !== undefined && nivelFiltro !== null) {
    lista = lista.filter((m) => m.nivel === nivelFiltro);
  }

  const exatos: MagiaData[] = [];
  const comecaCom: MagiaData[] = [];
  const contem: MagiaData[] = [];

  for (const m of lista) {
    const nomeNorm = normalizarTexto(m.nome);
    if (nomeNorm === norm) {
      exatos.push(m);
    } else if (nomeNorm.startsWith(norm)) {
      comecaCom.push(m);
    } else if (nomeNorm.includes(norm)) {
      contem.push(m);
    }
    if (exatos.length + comecaCom.length + contem.length >= limite * 2) break;
  }

  return [...exatos, ...comecaCom, ...contem].slice(0, limite);
};

export const buscarRacasSugeridas = (termo: string, limite = 8): RacaData[] => {
  const norm = normalizarTexto(termo);
  if (!norm || norm.length < 2) return [];

  return racas
    .filter((r) => normalizarTexto(r.nome).includes(norm))
    .slice(0, limite);
};

export const buscarClassesSugeridas = (termo: string, limite = 8): ClasseData[] => {
  const norm = normalizarTexto(termo);
  if (!norm || norm.length < 2) return [];

  return classes
    .filter((c) => normalizarTexto(c.nome).includes(norm))
    .slice(0, limite);
};

export interface FiltrosTalentos {
  termo?: string;
  categoria?: CategoriaTalento | 'Todas';
}

export const filtrarTalentos = ({
  termo = '',
  categoria = 'Todas',
}: FiltrosTalentos): TalentoData[] => {
  const normTermo = normalizarTexto(termo);

  return talentos
    .filter((t) => {
      if (categoria !== 'Todas' && t.categoria !== categoria) {
        return false;
      }
      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(t.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export interface FiltrosMagias {
  termo?: string;
  nivel?: number | null; // null = todos
  tipo?: 'Todas' | 'Arcana' | 'Divina';
  escola?: string | 'Todas';
}

export const filtrarMagias = ({
  termo = '',
  nivel = null,
  tipo = 'Todas',
  escola = 'Todas',
}: FiltrosMagias): MagiaData[] => {
  const normTermo = normalizarTexto(termo);
  const normTipo = normalizarTexto(tipo);
  const normEscola = normalizarTexto(escola);

  return magias
    .filter((m) => {
      if (nivel !== null && m.nivel !== nivel) {
        return false;
      }

      if (tipo !== 'Todas') {
        const tipoMagiaNorm = normalizarTexto(m.tipo);
        if (!tipoMagiaNorm.includes(normTipo)) {
          return false;
        }
      }

      if (escola !== 'Todas') {
        const escolaMagiaNorm = normalizarTexto(m.escola);
        if (!escolaMagiaNorm.includes(normEscola)) {
          return false;
        }
      }

      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(m.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const filtrarRacas = (termo = '', manual = 'Todos'): RacaData[] => {
  const normTermo = normalizarTexto(termo);
  const normManual = normalizarTexto(manual);

  return racas
    .filter((r) => {
      if (manual !== 'Todos') {
        const livroNorm = normalizarTexto(r.livroFonte || '');
        if (!livroNorm.includes(normManual)) {
          return false;
        }
      }

      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(r.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const filtrarClasses = (
  termo = '',
  tipo: 'Todas' | 'Basica' | 'Prestigio' = 'Todas',
  manual = 'Todos'
): ClasseData[] => {
  const normTermo = normalizarTexto(termo);
  const normManual = normalizarTexto(manual);

  return classes
    .filter((c) => {
      if (tipo !== 'Todas' && c.tipo !== tipo) return false;
      if (manual !== 'Todos') {
        const livroNorm = normalizarTexto(c.livroFonte || '');
        if (!livroNorm.includes(normManual)) {
          return false;
        }
      }
      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(c.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const CATEGORIAS_ARMA = [
  'Todas',
  'Simples',
  'Marcial',
  'Exótica',
  'Tecnológica',
  'Munição',
  'Arma Mágica',
] as const;

export type CategoriaArmaFiltro = (typeof CATEGORIAS_ARMA)[number];

export const EMPUNHADURAS_ARMA = [
  'Todas',
  'Leve',
  'Uma mão',
  'Duas mãos',
  'Dupla',
  'À Distância',
] as const;

export type EmpunhaduraArmaFiltro = (typeof EMPUNHADURAS_ARMA)[number];

export const CATEGORIAS_ARMADURA_ESCUDO = [
  'Todas',
  'Leve',
  'Média',
  'Pesada',
] as const;

export type CategoriaArmaduraEscudoFiltro = (typeof CATEGORIAS_ARMADURA_ESCUDO)[number];

export interface FiltrosEquipamentoOpcoes {
  categoriaArma?: CategoriaArmaFiltro;
  empunhaduraArma?: EmpunhaduraArmaFiltro;
  categoriaArmadura?: CategoriaArmaduraEscudoFiltro;
}

export const filtrarEquipamentos = (
  termo = '',
  tipo: 'Todos' | TipoEquipamento = 'Todos',
  opcoes: FiltrosEquipamentoOpcoes = {}
): EquipamentoData[] => {
  const normTermo = normalizarTexto(termo);
  const {
    categoriaArma = 'Todas',
    empunhaduraArma = 'Todas',
    categoriaArmadura = 'Todas',
  } = opcoes;

  return equipamentos
    .filter((e) => {
      if (tipo !== 'Todos' && e.tipo !== tipo) return false;

      if (tipo === 'Arma') {
        if (
          categoriaArma !== 'Todas' &&
          normalizarTexto(e.categoria) !== normalizarTexto(categoriaArma)
        ) {
          return false;
        }
        if (empunhaduraArma !== 'Todas') {
          const empNorm = normalizarTexto(e.empunhadura || '');
          const filtroEmpNorm = normalizarTexto(empunhaduraArma);
          if (filtroEmpNorm === 'a distancia') {
            if (!empNorm.includes('distancia')) return false;
          } else if (empNorm !== filtroEmpNorm) {
            return false;
          }
        }
      }

      if (
        (tipo === 'Armadura' || tipo === 'Escudo') &&
        categoriaArmadura !== 'Todas'
      ) {
        const catNorm = normalizarTexto(e.categoria);
        const filtroCatNorm = normalizarTexto(categoriaArmadura);
        if (filtroCatNorm === 'pesada') {
          if (catNorm !== 'pesada' && catNorm !== 'pesado') return false;
        } else if (catNorm !== filtroCatNorm) {
          return false;
        }
      }

      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(e.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const ESCOLAS_MAGIA = [
  'Todas',
  'Abjuração',
  'Adivinhação',
  'Convocação',
  'Encantamento',
  'Evocação',
  'Ilusão',
  'Necromancia',
  'Transmutação',
];

export const CATEGORIAS_TALENTO: Array<CategoriaTalento | 'Todas'> = [
  'Todas',
  'Combate',
  'Destino',
  'Magia',
  'Perícia',
  'Poderes Concedidos',
  'Racial',
  'Regional',
  'Tormenta',
];

export const TIPOS_EQUIPAMENTO: Array<'Todos' | TipoEquipamento> = [
  'Todos',
  'Arma',
  'Armadura',
  'Escudo',
  'Item Geral',
  'Item Alquímico',
  'Item Mágico',
  'Objeto Litúrgico',
  'Simbionte',
  'Artefato',
  'Implante',
  'Armadilha',
];

export const MANUAIS_CLASSES = [
  'Todos',
  'Manual Básico',
  'Manual do Devoto',
  'Manual do Arcano',
  'Manual do Malandro',
  'Manual do Combate',
  'Manual das Classes de Prestígio',
  'Manual das Raças',
  'Reinos de Moreania',
  'Guia da Trilogia',
  'Guerras Táuricas',
  'Valkaria: Cidade sob a Deusa',
  'Bestiário de Arton',
  'Conteúdo Adicional',
] as const;

export const MANUAIS_RACAS = [
  'Todos',
  'Manual Básico',
  'Manual das Raças',
  'Manual do Arcano',
] as const;

export const NIVEIS_BONUS_ARMAS_MAGICAS = [
  'Todos',
  '+1',
  '+2',
  '+3',
  '+4',
  '+5',
] as const;

export const TIPOS_REGRA = [
  'Todas',
  'Condições',
  'Pontos de Ação',
  'Armas Mágicas',
  'Aprimoramentos',
  'Itens Monstruosos',
  'Criação de Itens Mágicos',
  'Pesquisa de Magias',
  'Conjuntos de Bardos',
  'Riqueza e Comércio',
  'Regras de Equipamento',
  'Materiais Especiais',
  'Regras de Magias',
  'Regras de Itens Mágicos',
  'Regras de Talentos',
  'Criaturas',
  'Objetos Animados',
  'Tesouros',
  'Encontros Aleatórios',
  'Sacrifícios',
] as const;

export type TipoRegraFiltro = (typeof TIPOS_REGRA)[number];
export type TipoRegraCompendio = Exclude<TipoRegraFiltro, 'Todas'>;

export type GrupoRegraId =
  | 'combate_mesa'
  | 'forja_itens'
  | 'magia_criacao'
  | 'personagem_economia';

export interface GrupoRegraConfig {
  id: GrupoRegraId;
  nome: string;
  tipos: readonly TipoRegraCompendio[];
}

export const GRUPOS_REGRA: readonly GrupoRegraConfig[] = [
  {
    id: 'combate_mesa',
    nome: 'Combate & Mesa',
    tipos: ['Condições', 'Pontos de Ação', 'Criaturas', 'Objetos Animados', 'Tesouros', 'Encontros Aleatórios', 'Sacrifícios'],
  },
  {
    id: 'forja_itens',
    nome: 'Forja & Itens',
    tipos: [
      'Armas Mágicas',
      'Aprimoramentos',
      'Materiais Especiais',
      'Itens Monstruosos',
      'Conjuntos de Bardos',
    ],
  },
  {
    id: 'magia_criacao',
    nome: 'Magia & Criação',
    tipos: [
      'Regras de Magias',
      'Pesquisa de Magias',
      'Criação de Itens Mágicos',
      'Regras de Itens Mágicos',
    ],
  },
  {
    id: 'personagem_economia',
    nome: 'Personagem & Economia',
    tipos: [
      'Regras de Talentos',
      'Regras de Equipamento',
      'Riqueza e Comércio',
    ],
  },
] as const;

export const filtrarRegras = (
  termo = '',
  categoria: TipoRegraFiltro = 'Todas',
  bonusArma = 'Todos'
): RegraData[] => {
  const normTermo = normalizarTexto(termo);

  return todasRegras
    .filter((r) => {
      if (categoria === 'Condições' && r.tipo !== 'Condição') return false;
      if (categoria === 'Pontos de Ação' && r.tipo !== 'Pontos de Ação') return false;
      if (categoria === 'Armas Mágicas' && r.tipo !== 'Armas Mágicas') return false;
      if (categoria === 'Aprimoramentos' && r.tipo !== 'Aprimoramentos') return false;
      if (categoria === 'Itens Monstruosos' && r.tipo !== 'Itens Monstruosos') return false;
      if (categoria === 'Criação de Itens Mágicos' && r.tipo !== 'Criação de Itens Mágicos') return false;
      if (categoria === 'Pesquisa de Magias' && r.tipo !== 'Pesquisa de Magias') return false;
      if (categoria === 'Conjuntos de Bardos' && r.tipo !== 'Conjuntos de Bardos') return false;
      if (categoria === 'Riqueza e Comércio' && r.tipo !== 'Riqueza e Comércio') return false;
      if (categoria === 'Regras de Equipamento' && r.tipo !== 'Regras de Equipamento') return false;
      if (categoria === 'Materiais Especiais' && r.tipo !== 'Materiais Especiais') return false;
      if (categoria === 'Regras de Magias' && r.tipo !== 'Regras de Magias') return false;
      if (categoria === 'Regras de Itens Mágicos' && r.tipo !== 'Regras de Itens Mágicos') return false;
      if (categoria === 'Regras de Talentos' && r.tipo !== 'Regras de Talentos') return false;
      if (categoria === 'Criaturas' && r.tipo !== 'Criaturas') return false;
      if (categoria === 'Objetos Animados' && r.tipo !== 'Objetos Animados') return false;
      if (categoria === 'Tesouros' && r.tipo !== 'Tesouros') return false;
      if (categoria === 'Encontros Aleatórios' && r.tipo !== 'Encontros Aleatórios') return false;
      if (categoria === 'Sacrifícios' && r.tipo !== 'Sacrifícios') return false;

      if (categoria === 'Armas Mágicas' && bonusArma !== 'Todos') {
        const bonus = r.bonusEquivalente || '';
        if (!bonus.includes(bonusArma)) return false;
      }

      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(r.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const filtrarCondicoes = (termo = ''): CondicaoData[] => {
  const normTermo = normalizarTexto(termo);
  if (!normTermo) {
    return [...condicoes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  return condicoes
    .filter((c) => normalizarTexto(c.nome).includes(normTermo))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const filtrarManobras = (
  termo = '',
  tipo: 'Todas' | 'Postura' | 'Golpe Marcial' = 'Todas'
): Array<PosturaData | GolpeMarcialData> => {
  const normTermo = normalizarTexto(termo);
  const todasManobras: Array<PosturaData | GolpeMarcialData> = [
    ...posturas,
    ...golpesMarciais,
  ];

  return todasManobras
    .filter((m) => {
      if (tipo !== 'Todas' && m.tipo !== tipo) return false;
      if (!normTermo) return true;

      const nomeNorm = normalizarTexto(m.nome);
      return nomeNorm.includes(normTermo);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const buscarManobrasSugeridas = (
  termo: string,
  tipo?: 'Postura' | 'Golpe Marcial',
  limite = 6
): Array<PosturaData | GolpeMarcialData> => {
  return filtrarManobras(termo, tipo || 'Todas').slice(0, limite);
};

export const formatarDescricaoManobra = (
  manobra: PosturaData | GolpeMarcialData
): string => {
  const partes: string[] = [];
  if ('custo' in manobra && manobra.custo) {
    partes.push(`Custo: ${manobra.custo}`);
  }
  if (manobra.efeito) {
    partes.push(`Efeito: ${manobra.efeito}`);
  }
  if (manobra.descricao && manobra.descricao !== manobra.efeito) {
    partes.push(manobra.descricao);
  }
  return partes.join('\n\n');
};

export const converterManobraParaItem = (
  manobra: PosturaData | GolpeMarcialData
): HabilidadeOuTalento => {
  return {
    id: gerarId(),
    nome: `${manobra.nome} [${manobra.tipo}]`,
    descricao: formatarDescricaoManobra(manobra),
  };
};

export interface SugestaoClasses {
  pvTotal: number;
  explicacaoPv: string;
  pmTotal: number;
  explicacaoPm: string;
  bba: number;
  explicacaoBba: string;
}

export const calcularSugestoesClasses = (
  ficha: FichaPersonagem
): SugestaoClasses | null => {
  const classesFicha = obterClassesFicha(ficha).filter(
    (c) => c.nome && c.nome.trim().length > 0 && c.nivel > 0
  );
  if (classesFicha.length === 0) return null;

  const modCon = obterModAtributo(ficha, 'CON');
  let pvTotal = 0;
  let pmTotal = 0;
  let bbaTotal = 0;

  const partesPv: string[] = [];
  const partesPm: string[] = [];
  const partesBba: string[] = [];

  classesFicha.forEach((c, idx) => {
    const nomeNorm = normalizarTexto(c.nome);
    const classeData = classes.find((cd) => normalizarTexto(cd.nome) === nomeNorm);

    if (!classeData) {
      return;
    }

    // --- CÁLCULO DE PV ---
    if (idx === 0) {
      const pvPrimeiroNivel = Math.max(1, classeData.pvInicial + modCon);
      let pvAdicional = 0;
      if (c.nivel > 1) {
        pvAdicional = (c.nivel - 1) * Math.max(1, classeData.pvPorNivel + modCon);
      }
      const pvClasse = pvPrimeiroNivel + pvAdicional;
      pvTotal += pvClasse;
      partesPv.push(
        c.nivel === 1
          ? `${c.nome}: ${classeData.pvInicial}+Con (${pvClasse} PV)`
          : `${c.nome} ${c.nivel}: ${pvPrimeiroNivel} nv 1 + ${c.nivel - 1}x(${classeData.pvPorNivel}+Con) (${pvClasse} PV)`
      );
    } else {
      const pvClasse = c.nivel * Math.max(1, classeData.pvPorNivel + modCon);
      pvTotal += pvClasse;
      partesPv.push(
        `${c.nome} ${c.nivel}: ${c.nivel}x(${classeData.pvPorNivel}+Con) (${pvClasse} PV)`
      );
    }

    // --- CÁLCULO DE PM ---
    const pmi = classeData.pmInicial || '0';
    const pmn = classeData.pmPorNivel || 0;
    if (pmi !== '0' || pmn > 0) {
      const matchApt = pmi.match(/a partir do (\d+)º nível/i);
      if (matchApt) {
        const nivelReq = parseInt(matchApt[1], 10);
        if (c.nivel >= nivelReq) {
          const pmInit = calcularPmInicialTexto(pmi, ficha, c.nivel);
          const pmAdic = (c.nivel - nivelReq) * pmn;
          const pmClasse = pmInit + pmAdic;
          pmTotal += pmClasse;
          partesPm.push(`${c.nome} ${c.nivel}: ${pmInit} inicial + ${pmAdic} (${pmClasse} PM)`);
        }
      } else if (pmi.toLowerCase().includes('conforme classe')) {
        const pmClasse = c.nivel * pmn;
        pmTotal += pmClasse;
        partesPm.push(`${c.nome} ${c.nivel}: ${c.nivel}x${pmn} (${pmClasse} PM)`);
      } else {
        const pmInit = calcularPmInicialTexto(pmi, ficha, c.nivel);
        const pmAdic = (c.nivel - 1) * pmn;
        const pmClasse = pmInit + pmAdic;
        pmTotal += pmClasse;
        partesPm.push(
          c.nivel === 1
            ? `${c.nome}: ${pmi} (${pmClasse} PM)`
            : `${c.nome} ${c.nivel}: ${pmInit} inicial + ${c.nivel - 1}x${pmn} (${pmClasse} PM)`
        );
      }
    }

    // --- CÁLCULO DE BBA ---
    const bbaDesc = classeData.bba || '';
    let bbaClasse = 0;
    if (bbaDesc.includes('1 por nível') || bbaDesc.includes('total')) {
      bbaClasse = c.nivel;
      partesBba.push(`${c.nome}: +${bbaClasse}`);
    } else if (bbaDesc.includes('3/4')) {
      bbaClasse = Math.floor(c.nivel * 0.75);
      partesBba.push(`${c.nome}: +${bbaClasse}`);
    } else {
      bbaClasse = Math.floor(c.nivel * 0.5);
      partesBba.push(`${c.nome}: +${bbaClasse}`);
    }
    bbaTotal += bbaClasse;
  });

  if (partesPv.length === 0) return null;

  return {
    pvTotal,
    explicacaoPv: partesPv.join(' + '),
    pmTotal,
    explicacaoPm: partesPm.length > 0 ? partesPm.join(' + ') : 'Nenhuma classe conjuradora (0 PM)',
    bba: bbaTotal,
    explicacaoBba: partesBba.join(' + '),
  };
};

