import equipamentosRaw from './equipamentos.json';

export type TipoEquipamento =
  | 'Arma'
  | 'Armadura'
  | 'Escudo'
  | 'Item Geral'
  | 'Item Alquímico'
  | 'Item Mágico'
  | 'Objeto Litúrgico'
  | 'Simbionte'
  | 'Artefato'
  | 'Implante'
  | 'Armadilha';

export interface EquipamentoData {
  id: string;
  nome: string;
  tipo: TipoEquipamento;
  categoria: string;
  preco?: string;
  peso: string;
  preRequisitos?: string;
  // Campos de Item Alquímico (fabricação)
  custoMateriaPrima?: string;
  tempoFabricacao?: string;
  cdOficio?: number;
  // Campos de Arma
  dano?: string;
  critico?: string;
  alcance?: string;
  tipoDano?: string;
  empunhadura?: string;
  // Campos de Armadura / Escudo
  bonusCa?: number;
  destrezaMaxima?: string;
  penalidadeArmadura?: number;
  // Descrição geral
  descricao: string;
  livroFonte: string;
}

export const equipamentos: EquipamentoData[] =
  equipamentosRaw as unknown as EquipamentoData[];

export const getEquipamentoPorId = (id: string): EquipamentoData | undefined => {
  return equipamentos.find((e) => e.id === id);
};

export const getEquipamentosPorTipo = (
  tipo: TipoEquipamento
): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === tipo);
};

export const getArmas = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Arma');
};

export const getArmadurasEEscudos = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Armadura' || e.tipo === 'Escudo');
};

export const getItensGerais = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Item Geral');
};

export const getItensAlquimicos = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Item Alquímico');
};

export const getItensMagicos = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Item Mágico');
};

export const getSimbiontes = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Simbionte');
};

export const getArtefatos = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Artefato');
};

export const getImplantes = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Implante');
};

export const getObjetosLiturgicos = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Objeto Litúrgico');
};

export const getArmadilhas = (): EquipamentoData[] => {
  return equipamentos.filter((e) => e.tipo === 'Armadilha');
};

export const isEquipamentoArma = (equip: EquipamentoData): boolean => {
  return (
    equip.tipo === 'Arma' ||
    ((equip.tipo === 'Artefato' ||
      equip.tipo === 'Objeto Litúrgico' ||
      equip.tipo === 'Item Mágico') &&
      Boolean(equip.dano))
  );
};

export const isEquipamentoArmaduraOuEscudo = (equip: EquipamentoData): boolean => {
  return (
    equip.tipo === 'Armadura' ||
    equip.tipo === 'Escudo' ||
    ((equip.tipo === 'Artefato' ||
      equip.tipo === 'Objeto Litúrgico' ||
      equip.tipo === 'Item Mágico') &&
      equip.bonusCa !== undefined)
  );
};

export default equipamentos;

