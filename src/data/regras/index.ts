import condicoesRaw from './condicoes.json';
import pontosAcaoRaw from './pontos_acao.json';
import armasMagicasRaw from './armas_magicas.json';
import criacaoItensMagicosRaw from './criacao_itens_magicos.json';
import pesquisaMagiasRaw from './pesquisa_magias.json';
import conjuntosBardosRaw from './conjuntos_bardos.json';
import aprimoramentosRaw from './aprimoramentos.json';
import itensMonstruososRaw from './itens_monstruosos.json';
import riquezaComercioRaw from './riqueza_comercio.json';
import regrasEquipamentoRaw from './regras_equipamento.json';
import regrasMagiasRaw from './regras_magias.json';
import regrasItensMagicosRaw from './regras_itens_magicos.json';
import materiaisEspeciaisRaw from './materiais_especiais.json';
import regrasTalentosRaw from './regras_talentos.json';
import habilidadesCriaturasRaw from './habilidades_criaturas.json';
import tesourosRaw from './tesouros.json';
import encontrosAleatoriosRaw from './encontros_aleatorios.json';
import sacrificiosRaw from './sacrificios.json';

export interface CondicaoData {
  id: string;
  nome: string;
  tipo: string;
  descricao: string;
  livroFonte: string;
}

export interface RegraData {
  id: string;
  nome: string;
  tipo: string; // 'Condição' | 'Pontos de Ação' | 'Armas Mágicas'
  subtipo?: string;
  bonusEquivalente?: string;
  preco?: string;
  descricao: string;
  detalhes?: string;
  livroFonte: string;
}

export const condicoes: CondicaoData[] = condicoesRaw as CondicaoData[];
export const pontosAcao: RegraData[] = pontosAcaoRaw as RegraData[];
export const armasMagicas: RegraData[] = armasMagicasRaw as RegraData[];
export const criacaoItensMagicos: RegraData[] = criacaoItensMagicosRaw as RegraData[];
export const pesquisaMagias: RegraData[] = pesquisaMagiasRaw as RegraData[];
export const conjuntosBardos: RegraData[] = conjuntosBardosRaw as RegraData[];
export const aprimoramentos: RegraData[] = aprimoramentosRaw as RegraData[];
export const itensMonstruosos: RegraData[] = itensMonstruososRaw as RegraData[];
export const riquezaComercio: RegraData[] = riquezaComercioRaw as RegraData[];
export const regrasEquipamento: RegraData[] = regrasEquipamentoRaw as RegraData[];
export const regrasMagias: RegraData[] = regrasMagiasRaw as RegraData[];
export const regrasItensMagicos: RegraData[] = regrasItensMagicosRaw as RegraData[];
export const materiaisEspeciais: RegraData[] = materiaisEspeciaisRaw as RegraData[];
export const regrasTalentos: RegraData[] = regrasTalentosRaw as RegraData[];
export const habilidadesCriaturas: RegraData[] = habilidadesCriaturasRaw as RegraData[];
export const tesouros: RegraData[] = tesourosRaw as RegraData[];
export const encontrosAleatorios: RegraData[] = encontrosAleatoriosRaw as RegraData[];
export const sacrificios: RegraData[] = sacrificiosRaw as RegraData[];

export const todasRegras: RegraData[] = [
  ...condicoes.map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: 'Condição',
    subtipo: 'Condição Prejudicial',
    descricao: c.descricao,
    livroFonte: c.livroFonte,
  })),
  ...pontosAcao,
  ...armasMagicas,
  ...criacaoItensMagicos,
  ...pesquisaMagias,
  ...conjuntosBardos,
  ...aprimoramentos,
  ...itensMonstruosos,
  ...riquezaComercio,
  ...regrasEquipamento,
  ...regrasMagias,
  ...regrasItensMagicos,
  ...materiaisEspeciais,
  ...regrasTalentos,
  ...habilidadesCriaturas,
  ...tesouros,
  ...encontrosAleatorios,
  ...sacrificios,
];

export const getCondicaoPorId = (id: string): CondicaoData | undefined => {
  return condicoes.find((c) => c.id === id);
};

function normalizarChaveCondicao(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Busca a regra oficial de Tormenta RPG de uma condição pelo nome (ignorando caixa e acentos).
 * Retorna `null` para condições personalizadas criadas pela mesa.
 */
export const buscarRegraCondicao = (
  nomeCondicao: string | null | undefined
): CondicaoData | null => {
  if (!nomeCondicao || typeof nomeCondicao !== 'string') return null;
  const alvo = normalizarChaveCondicao(nomeCondicao);
  if (!alvo) return null;

  const exata = condicoes.find((c) => normalizarChaveCondicao(c.nome) === alvo);
  if (exata) return exata;

  return (
    condicoes.find(
      (c) =>
        normalizarChaveCondicao(c.id) === alvo ||
        normalizarChaveCondicao(c.nome).startsWith(alvo)
    ) ?? null
  );
};

export const getRegraPorId = (id: string): RegraData | undefined => {
  return todasRegras.find((r) => r.id === id);
};
