import classesRaw from './classes.json';

export interface HabilidadeClasse {
  nivel?: number;
  nome: string;
  descricao: string;
}

export interface ClasseData {
  id: string;
  nome: string;
  tipo: 'Basica' | 'Prestigio';
  pvInicial: number;
  pvPorNivel: number;
  pmInicial?: string;
  pmPorNivel: number;
  periciasIniciais?: string;
  periciasDeClasse?: string[];
  bba: string;
  proficiencias: string;
  habilidades: HabilidadeClasse[];
  preRequisitos?: string;
  descricao: string;
  livroFonte: string;
}

export const classes: ClasseData[] = classesRaw as unknown as ClasseData[];

export const getClassePorId = (id: string): ClasseData | undefined => {
  return classes.find((c) => c.id === id);
};

const normalizarNomeClasse = (nome: string): string => {
  return (nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
};

export const getClassePorNome = (nome: string): ClasseData | undefined => {
  const norm = normalizarNomeClasse(nome);
  if (!norm) return undefined;

  const exata = classes.find((c) => normalizarNomeClasse(c.nome) === norm);
  if (exata) return exata;

  // Fallback: remove sufixo numérico de nível caso venha no texto (ex: "Samurai 2")
  const semNivel = norm.replace(/\s*(?:\(?niv\.?\s*)?\d+\)?$/i, '').trim();
  if (semNivel && semNivel !== norm) {
    return classes.find((c) => normalizarNomeClasse(c.nome) === semNivel);
  }

  return undefined;
};

export const getClassesPorTipo = (tipo: 'Basica' | 'Prestigio'): ClasseData[] => {
  return classes.filter((c) => c.tipo === tipo);
};

export default classes;

