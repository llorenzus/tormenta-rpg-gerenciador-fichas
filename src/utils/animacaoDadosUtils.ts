import { DadoRolado, validarFormula } from './diceRoller';
import { RolagemSessao } from '../models/sessao';
import { StorageAssincronoLeve } from '../services/sessaoAtivaManager';

export type PreferenciaAnimacaoDados = 'todas' | 'proprias' | 'desativado';

export type FormaGeometricaDado =
  | 'triangulo'
  | 'quadrado'
  | 'losango'
  | 'pipa'
  | 'pentagono'
  | 'hexagono';

export interface OpcoesFiltroAnimacao {
  preferencia: PreferenciaAnimacaoDados;
  usuarioUid?: string | null;
  entrouEmTimestamp?: number | null;
  isLocalSolo?: boolean;
  idsJaAnimados?: Set<string>;
}

export interface OpcaoPreferenciaAnimacao {
  valor: PreferenciaAnimacaoDados;
  rotulo: string;
}

export interface SolicitacaoRolagemRapida {
  origem: string;
  formula: string;
  secreta?: boolean;
  personagemNome?: string;
}

export const STORAGE_KEY_PREFERENCIA_ANIMACAO_DADOS =
  '@tormenta_rpg:preferencia_animacao_dados';

export const MAX_DADOS_ANIMADOS = 12;
export const MAX_FILA_ANIMACAO_DADOS = 5;
export const DURACAO_ROLAGEM_ANIMACAO_MS = 1000;
export const DURACAO_AUTO_FECHAR_MS = 3000;

export const OPCOES_PREFERENCIA_ANIMACAO: OpcaoPreferenciaAnimacao[] = [
  { valor: 'todas', rotulo: 'Animar todas' },
  { valor: 'proprias', rotulo: 'Só minhas rolagens' },
  { valor: 'desativado', rotulo: 'Desativar animações' },
];

export function normalizarPreferenciaAnimacao(valor: unknown): PreferenciaAnimacaoDados {
  if (valor === 'proprias' || valor === 'desativado' || valor === 'todas') {
    return valor;
  }
  return 'todas';
}

export async function carregarPreferenciaAnimacaoDados(
  storage?: StorageAssincronoLeve
): Promise<PreferenciaAnimacaoDados> {
  if (!storage) return 'todas';
  try {
    const raw = await storage.getItem(STORAGE_KEY_PREFERENCIA_ANIMACAO_DADOS);
    return normalizarPreferenciaAnimacao(raw);
  } catch {
    return 'todas';
  }
}

export async function salvarPreferenciaAnimacaoDados(
  preferencia: PreferenciaAnimacaoDados,
  storage?: StorageAssincronoLeve
): Promise<void> {
  if (!storage) return;
  try {
    await storage.setItem(
      STORAGE_KEY_PREFERENCIA_ANIMACAO_DADOS,
      normalizarPreferenciaAnimacao(preferencia)
    );
  } catch {
    // Falha silenciosa em armazenamento local
  }
}

/**
 * Mapeia a quantidade de lados do dado para sua forma geométrica distinta:
 * - d4: triângulo
 * - d6: quadrado arredondado
 * - d8: losango
 * - d10 / d100: pipa
 * - d12: pentágono
 * - d20 (e demais): hexágono/icosaedro estilizado
 */
export function obterFormaGeometricaDado(lados: number): FormaGeometricaDado {
  switch (lados) {
    case 4:
      return 'triangulo';
    case 6:
      return 'quadrado';
    case 8:
      return 'losango';
    case 10:
    case 100:
      return 'pipa';
    case 12:
      return 'pentagono';
    case 20:
    default:
      return 'hexagono';
  }
}

/**
 * Limita a quantidade de dados renderizados simultaneamente (máx. 12)
 * retornando o excedente para exibição do badge `+N dados`.
 */
export function prepararDadosParaAnimacao(
  dados: DadoRolado[],
  maxDados: number = MAX_DADOS_ANIMADOS
): { dadosVisiveis: DadoRolado[]; excedente: number } {
  if (!Array.isArray(dados) || dados.length === 0) {
    return { dadosVisiveis: [], excedente: 0 };
  }
  const limite = Math.max(1, Math.trunc(maxDados) || MAX_DADOS_ANIMADOS);
  const dadosVisiveis = dados.slice(0, limite);
  const excedente = Math.max(0, dados.length - limite);
  return { dadosVisiveis, excedente };
}

/**
 * Filtro obrigatório de histórico e preferência do usuário:
 * - Respeita `desativado` e `proprias`.
 * - Para rolagens de sessão online (`!isLocalSolo`), exige estritamente
 *   `criadoEm > entrouEmTimestamp` para nunca animar histórico antigo ao abrir a sala ou reconectar.
 */
export function deveAnimarRolagem(
  rolagem: RolagemSessao | null | undefined,
  opcoes: OpcoesFiltroAnimacao
): boolean {
  if (!rolagem || !rolagem.id || !Array.isArray(rolagem.dados) || rolagem.dados.length === 0) {
    return false;
  }

  if (opcoes.preferencia === 'desativado') {
    return false;
  }

  if (opcoes.idsJaAnimados?.has(rolagem.id)) {
    return false;
  }

  if (opcoes.preferencia === 'proprias' && !opcoes.isLocalSolo) {
    const uidLimpo = opcoes.usuarioUid?.trim() || '';
    if (!uidLimpo || rolagem.autorUid !== uidLimpo) {
      return false;
    }
  }

  if (!opcoes.isLocalSolo) {
    const entrouEm = opcoes.entrouEmTimestamp;
    if (typeof entrouEm !== 'number' || !Number.isFinite(entrouEm) || entrouEm <= 0) {
      return false;
    }
    if (rolagem.criadoEm <= entrouEm) {
      return false;
    }
  }

  return true;
}

/**
 * Monta fórmula padrão de teste d20 com modificador (ex: `1d20 + 7`, `1d20 - 1`, `1d20`).
 */
export function montarFormulaD20ComBonus(bonus: number): string {
  const num = Number.isFinite(bonus) ? Math.trunc(bonus) : 0;
  if (num > 0) return `1d20 + ${num}`;
  if (num < 0) return `1d20 - ${Math.abs(num)}`;
  return '1d20';
}

/**
 * Extrai e valida a fórmula de dano de uma arma (ex: `"1d8+4"`, `"2d6 + 3"`, `"1d8/1d8"`, `"1d6 cortante"`).
 * Retorna `null` se não houver expressão de dados válida.
 */
export function normalizarFormulaDanoArma(danoBruto: string | null | undefined): string | null {
  if (typeof danoBruto !== 'string') return null;
  const limpo = danoBruto.trim();
  if (!limpo) return null;

  // Se for arma dupla (ex: "1d8/1d8"), usa a primeira expressão
  const partePrincipal = limpo.split('/')[0].trim();

  if (validarFormula(partePrincipal).valida) {
    return partePrincipal;
  }

  // Extrai expressão composta de dados e modificadores ignorando palavras extras (ex: "1d8+2 cortante")
  const match = partePrincipal.match(
    /(?:[+-]?\s*\d*d\d+(?:(?:kh|kl)\d*)?(?:\s*[+-]\s*(?:\d*d\d+(?:(?:kh|kl)\d*)?|\d+))*)/i
  );
  if (match && match[0]) {
    const candidato = match[0].trim();
    if (validarFormula(candidato).valida) {
      return candidato;
    }
  }

  return null;
}
