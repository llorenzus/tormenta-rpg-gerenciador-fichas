import bestiarioRaw from './bestiario.json';
import { AtaqueNpcCombate, CombatenteNpcPrivado } from '../../models/combate';

export const TIPOS_CRIATURA_BESTIARIO = [
  'Animal',
  'Construto',
  'Espírito',
  'Humanoide',
  'Monstro',
  'Morto-vivo',
] as const;

export type TipoCriaturaBestiario = (typeof TIPOS_CRIATURA_BESTIARIO)[number];

export interface ResistenciasMonstro {
  fortitude: number;
  reflexos: number;
  vontade: number;
}

export type ValorAtributoMonstro = number | null;

export interface AtributosMonstro {
  for: ValorAtributoMonstro;
  des: ValorAtributoMonstro;
  con: ValorAtributoMonstro;
  int: ValorAtributoMonstro;
  sab: ValorAtributoMonstro;
  car: ValorAtributoMonstro;
}

export function formatarAtributoMonstro(
  valor: ValorAtributoMonstro | string | undefined,
  comMod = false
): string {
  if (valor === null || valor === undefined || valor === '—' || valor === '-') {
    return '—';
  }
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num)) return '—';
  if (!comMod) return String(num);
  const mod = Math.floor((num - 10) / 2);
  return `${num} (${mod >= 0 ? `+${mod}` : mod})`;
}

export interface HabilidadeEspecialMonstro {
  nome: string;
  descricao: string;
}

export interface AtaqueMonstro {
  nome: string;
  acerto: number;
  dano: string;
  critico?: string;
  observacao?: string;
  efeito_especial?: HabilidadeEspecialMonstro[];
}

export type EntradaAtaqueMonstro = string | AtaqueMonstro;

export interface MonstroData {
  id: string;
  nome: string;
  nd: number | string;
  tipo: string;
  dadosVida?: string;
  tamanho: string;
  tendencia?: string;
  iniciativa: number;
  sentidos?: string;
  ca: number;
  pv: number;
  pm?: number;
  resistencias: ResistenciasMonstro;
  deslocamento?: string;
  ataquesCorpoACorpo: EntradaAtaqueMonstro[];
  ataquesDistancia: EntradaAtaqueMonstro[];
  atributos: AtributosMonstro;
  pericias: string[];
  habilidadesEspeciais: HabilidadeEspecialMonstro[];
  tesouro?: string;
  descricao?: string;
  livroFonte?: string;
  livrosFonte?: string[];
  aventuras?: string[];
  customizado?: boolean;
  criadoEm?: number;
  atualizadoEm?: number;
}

export const bestiarioOficial: MonstroData[] = [
  ...(bestiarioRaw as unknown as MonstroData[]),
].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { ignorePunctuation: true }));

export function getLivrosFonteMonstro(monstro: Pick<MonstroData, 'livroFonte' | 'livrosFonte'>): string[] {
  if (Array.isArray(monstro.livrosFonte) && monstro.livrosFonte.length > 0) {
    return monstro.livrosFonte.map((l) => l.trim()).filter((l) => l.length > 0);
  }
  const unico = (monstro.livroFonte || '').trim();
  return unico ? [unico] : [];
}

export const MANUAIS_BESTIARIO: string[] = [
  'Todos',
  ...Array.from(
    new Set(
      bestiarioOficial
        .flatMap((m) => getLivrosFonteMonstro(m))
        .filter((livro) => livro.length > 0)
    )
  ),
];

export function getMonstroOficialPorId(id: string): MonstroData | undefined {
  return bestiarioOficial.find((m) => m.id === id);
}

export function normalizarEntradaAtaque(
  entrada: EntradaAtaqueMonstro
): AtaqueMonstro {
  if (typeof entrada !== 'string') {
    const efeitos = Array.isArray(entrada.efeito_especial)
      ? entrada.efeito_especial
          .filter((e) => e && (e.nome?.trim() || e.descricao?.trim()))
          .map((e) => ({
            nome: (e.nome || 'Efeito').trim(),
            descricao: (e.descricao || '').trim(),
          }))
      : [];
    return {
      nome: (entrada.nome || 'Ataque').trim(),
      acerto: Math.trunc(Number(entrada.acerto) || 0),
      dano: (entrada.dano || '').trim(),
      ...(entrada.critico?.trim() ? { critico: entrada.critico.trim() } : {}),
      ...(entrada.observacao?.trim() ? { observacao: entrada.observacao.trim() } : {}),
      ...(efeitos.length > 0 ? { efeito_especial: efeitos } : {}),
    };
  }
  const limpo = entrada.trim();
  const match = limpo.match(/^(.+?)\s+([+-]\d+)\s*\((.+)\)$/);
  if (!match) {
    return { nome: limpo, acerto: 0, dano: '' };
  }
  const nome = match[1].trim();
  const acerto = Math.trunc(Number(match[2]) || 0);
  const detalhe = match[3].trim();
  const matchDano = detalhe.match(/^(\d+d\d+(?:[+-]\d+)?)(?:,\s*([^,]+))?(?:\s+(.*))?$/i);
  if (matchDano) {
    return {
      nome,
      acerto,
      dano: matchDano[1].trim(),
      ...(matchDano[2]?.trim() ? { critico: matchDano[2].trim() } : {}),
      ...(matchDano[3]?.trim() ? { observacao: matchDano[3].trim() } : {}),
    };
  }
  return { nome, acerto, dano: '', observacao: detalhe };
}

export function formatarAtaqueMonstro(entrada: EntradaAtaqueMonstro): string {
  if (typeof entrada === 'string') return entrada;
  const sinalAcerto = entrada.acerto >= 0 ? `+${entrada.acerto}` : `${entrada.acerto}`;
  const partesDetalhe: string[] = [];
  if (entrada.dano) partesDetalhe.push(entrada.dano);
  if (entrada.critico) partesDetalhe.push(entrada.critico);
  const baseDetalhe = partesDetalhe.join(', ');
  const detalheCompleto = [baseDetalhe, entrada.observacao].filter(Boolean).join(' ');
  return detalheCompleto
    ? `${entrada.nome} ${sinalAcerto} (${detalheCompleto})`
    : `${entrada.nome} ${sinalAcerto}`;
}

export function extrairAtaquesMonstro(monstro: MonstroData): AtaqueNpcCombate[] {
  return [...(monstro.ataquesCorpoACorpo || []), ...(monstro.ataquesDistancia || [])].map(
    normalizarEntradaAtaque
  );
}

export function formatarNotasMestreMonstro(monstro: MonstroData): string {
  const linhas: string[] = [];
  linhas.push(`ND ${monstro.nd} • ${monstro.dadosVida || monstro.tipo}, ${monstro.tamanho}${monstro.tendencia ? `, ${monstro.tendencia}` : ''}`);
  if (monstro.deslocamento) {
    linhas.push(`Deslocamento: ${monstro.deslocamento}`);
  }
  if (monstro.sentidos) {
    linhas.push(`Sentidos: ${monstro.sentidos}`);
  }
  if (monstro.ataquesCorpoACorpo.length > 0) {
    linhas.push(
      `Corpo-a-Corpo: ${monstro.ataquesCorpoACorpo.map(formatarAtaqueMonstro).join('; ')}`
    );
    for (const atk of monstro.ataquesCorpoACorpo) {
      if (typeof atk !== 'string' && atk.efeito_especial?.length) {
        for (const ef of atk.efeito_especial) {
          linhas.push(`  • ${ef.nome} (${atk.nome}): ${ef.descricao}`);
        }
      }
    }
  }
  if (monstro.ataquesDistancia.length > 0) {
    linhas.push(
      `À Distância: ${monstro.ataquesDistancia.map(formatarAtaqueMonstro).join('; ')}`
    );
    for (const atk of monstro.ataquesDistancia) {
      if (typeof atk !== 'string' && atk.efeito_especial?.length) {
        for (const ef of atk.efeito_especial) {
          linhas.push(`  • ${ef.nome} (${atk.nome}): ${ef.descricao}`);
        }
      }
    }
  }
  if (monstro.pericias.length > 0) {
    linhas.push(`Perícias: ${monstro.pericias.join(', ')}`);
  }
  if (monstro.habilidadesEspeciais.length > 0) {
    for (const hab of monstro.habilidadesEspeciais) {
      linhas.push(`${hab.nome}: ${hab.descricao}`);
    }
  }
  if (monstro.tesouro) {
    linhas.push(`Tesouro: ${monstro.tesouro}`);
  }
  return linhas.join('\n');
}

export function converterMonstroParaCombatenteNpc(
  monstro: MonstroData,
  opcoes?: {
    id?: string;
    nomeSufixo?: string;
    ocultoNaOrdem?: boolean;
  }
): CombatenteNpcPrivado {
  const agora = Date.now();
  const id = opcoes?.id || `npc_${agora}_${Math.random().toString(36).slice(2, 6)}`;
  const nomeBase = (monstro.nome || 'Monstro').trim();
  const nomeFinal = opcoes?.nomeSufixo ? `${nomeBase} ${opcoes.nomeSufixo}`.trim() : nomeBase;
  const pvMax = Math.max(1, Math.trunc(Number(monstro.pv) || 1));
  const ataques = extrairAtaquesMonstro(monstro);

  return {
    id,
    nome: nomeFinal,
    pvAtual: pvMax,
    pvMax,
    ca: Math.trunc(Number(monstro.ca) || 10),
    iniciativaBonus: Math.trunc(Number(monstro.iniciativa) || 0),
    fortitude: Math.trunc(Number(monstro.resistencias?.fortitude) || 0),
    reflexos: Math.trunc(Number(monstro.resistencias?.reflexos) || 0),
    vontade: Math.trunc(Number(monstro.resistencias?.vontade) || 0),
    condicoes: [],
    ...(ataques.length > 0 ? { ataques } : {}),
    notasMestre: formatarNotasMestreMonstro(monstro),
    ocultoNaOrdem: Boolean(opcoes?.ocultoNaOrdem),
    pvRevelado: false,
    caRevelada: false,
  };
}

export default bestiarioOficial;
