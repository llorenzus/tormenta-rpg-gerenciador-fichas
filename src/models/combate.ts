import { MembroSessao } from './sessao';

export type TipoCombatente = 'jogador' | 'npc';

export type EstadoSaudeCombatente = 'ileso' | 'ferido' | 'critico' | 'caido';

export type AcaoEspecialCombate = 'atrasando' | 'preparando';

export interface CondicaoCombate {
  nome: string;
  duracaoRodadas?: number;
}

export interface EfeitoEspecialAtaque {
  nome: string;
  descricao: string;
}

export interface AtaqueNpcCombate {
  nome: string;
  acerto: number;
  dano: string;
  critico?: string;
  observacao?: string;
  efeito_especial?: EfeitoEspecialAtaque[];
}

export interface CombatentePublicoSessao {
  id: string;
  tipo: TipoCombatente;
  uid?: string;
  characterId?: string;
  nome: string;
  iniciativa: number;
  modificadorIniciativa: number;
  ocultoNaOrdem?: boolean;
  acaoEspecial?: AcaoEspecialCombate;
  condicoes: string[];
  condicoesDetalhadas?: CondicaoCombate[];
  estadoSaude: EstadoSaudeCombatente;
  pvRevelado?: boolean;
  pvAtual?: number;
  pvMax?: number;
  caRevelada?: boolean;
  ca?: number;
}

export interface CombatenteNpcPrivado {
  id: string;
  nome: string;
  pvAtual: number;
  pvMax: number;
  ca: number;
  iniciativaBonus: number;
  fortitude: number;
  reflexos: number;
  vontade: number;
  condicoes: string[];
  condicoesDetalhadas?: CondicaoCombate[];
  ataques?: AtaqueNpcCombate[];
  notasMestre?: string;
  ocultoNaOrdem: boolean;
  pvRevelado: boolean;
  caRevelada: boolean;
}

export interface EstadoCombateSessao {
  ativo: boolean;
  rodadaAtual: number;
  turnoIndex: number;
  combatenteAtivoId: string | null;
  ordemCombatentes: CombatentePublicoSessao[];
  iniciadoEm: number;
  atualizadoEm: number;
}

export interface EstadoCombatePrivadoMestre {
  npcs: CombatenteNpcPrivado[];
  atualizadoEm: number;
}

export const ESTADO_COMBATE_INICIAL: EstadoCombateSessao = {
  ativo: false,
  rodadaAtual: 1,
  turnoIndex: 0,
  combatenteAtivoId: null,
  ordemCombatentes: [],
  iniciadoEm: 0,
  atualizadoEm: 0,
};

export const ESTADO_COMBATE_PRIVADO_INICIAL: EstadoCombatePrivadoMestre = {
  npcs: [],
  atualizadoEm: 0,
};

export const ROTULOS_ESTADO_SAUDE: Record<EstadoSaudeCombatente, string> = {
  ileso: 'Ileso',
  ferido: 'Ferido',
  critico: 'Crítico',
  caido: 'Caído',
};

function normalizarTexto(valor: unknown, fallback = ''): string {
  if (typeof valor !== 'string') return fallback;
  const limpo = valor.trim();
  return limpo || fallback;
}

function normalizarInteiro(valor: unknown, fallback = 0): number {
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num)) return fallback;
  return Math.trunc(num);
}

function normalizarListaStrings(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const item of valor) {
    if (typeof item !== 'string') continue;
    const limpo = item.trim();
    if (!limpo || vistos.has(limpo)) continue;
    vistos.add(limpo);
    resultado.push(limpo);
  }
  return resultado;
}

export function calcularEstadoSaudeCombatente(
  pvAtual: number,
  pvMax: number
): EstadoSaudeCombatente {
  if (!Number.isFinite(pvAtual) || pvAtual <= 0) return 'caido';
  if (!Number.isFinite(pvMax) || pvMax <= 0 || pvAtual >= pvMax) return 'ileso';
  const ratio = pvAtual / pvMax;
  if (ratio <= 0.25) return 'critico';
  return 'ferido';
}

export function ordenarCombatentesPorIniciativa(
  combatentes: CombatentePublicoSessao[]
): CombatentePublicoSessao[] {
  return [...combatentes].sort((a, b) => {
    if (b.iniciativa !== a.iniciativa) {
      return b.iniciativa - a.iniciativa;
    }
    if (b.modificadorIniciativa !== a.modificadorIniciativa) {
      return b.modificadorIniciativa - a.modificadorIniciativa;
    }
    return 0;
  });
}

export function moverCombatenteNaOrdem(
  ordem: CombatentePublicoSessao[],
  combatenteId: string,
  direcao: 'subir' | 'descer'
): CombatentePublicoSessao[] {
  const idx = ordem.findIndex((c) => c.id === combatenteId);
  if (idx < 0) return ordem;
  const novoIdx = direcao === 'subir' ? idx - 1 : idx + 1;
  if (novoIdx < 0 || novoIdx >= ordem.length) return ordem;

  const copia = [...ordem];
  const [removido] = copia.splice(idx, 1);
  copia.splice(novoIdx, 0, removido);
  return copia;
}

export function criarCombatenteJogadorDeMembro(
  membro: MembroSessao,
  iniciativa: number = 0,
  modificadorIniciativa: number = 0
): CombatentePublicoSessao {
  return {
    id: `player_${membro.uid}`,
    tipo: 'jogador',
    uid: membro.uid,
    characterId: membro.characterId,
    nome: membro.nomePersonagem || membro.jogadorNome || 'Jogador',
    iniciativa: Math.trunc(iniciativa),
    modificadorIniciativa: Math.trunc(modificadorIniciativa),
    ocultoNaOrdem: false,
    condicoes: [...(membro.condicoes ?? [])],
    estadoSaude: calcularEstadoSaudeCombatente(membro.pvAtual, membro.pvMax),
    pvRevelado: true,
    pvAtual: membro.pvAtual,
    pvMax: membro.pvMax,
    caRevelada: true,
    ca: membro.ca,
  };
}

/**
 * Gera a representação pública de um NPC/inimigo para `combat/atual`.
 * Dados sensíveis (PV exato e CA) só são incluídos no payload público
 * quando explicitamente revelados pelo Mestre.
 */
export function sincronizarNpcNoPublico(
  npc: CombatenteNpcPrivado,
  iniciativa: number
): CombatentePublicoSessao {
  const detalhadas = npc.condicoesDetalhadas
    ? npc.condicoesDetalhadas.map((c) => ({ ...c }))
    : npc.condicoes.map((nome) => ({ nome }));

  const base: CombatentePublicoSessao = {
    id: npc.id,
    tipo: 'npc',
    nome: npc.nome,
    iniciativa: Math.trunc(iniciativa),
    modificadorIniciativa: Math.trunc(npc.iniciativaBonus),
    ocultoNaOrdem: Boolean(npc.ocultoNaOrdem),
    condicoes: detalhadas.map((c) => c.nome),
    condicoesDetalhadas: detalhadas,
    estadoSaude: calcularEstadoSaudeCombatente(npc.pvAtual, npc.pvMax),
    pvRevelado: Boolean(npc.pvRevelado),
    caRevelada: Boolean(npc.caRevelada),
  };

  if (npc.pvRevelado) {
    base.pvAtual = Math.trunc(npc.pvAtual);
    base.pvMax = Math.trunc(npc.pvMax);
  }
  if (npc.caRevelada) {
    base.ca = Math.trunc(npc.ca);
  }

  return base;
}

export function obterCondicoesDetalhadas(
  combatente: Pick<CombatentePublicoSessao, 'condicoes' | 'condicoesDetalhadas'>
): CondicaoCombate[] {
  if (Array.isArray(combatente.condicoesDetalhadas) && combatente.condicoesDetalhadas.length > 0) {
    return combatente.condicoesDetalhadas.map((c) => ({ ...c }));
  }
  return (combatente.condicoes ?? []).map((nome) => ({ nome }));
}

export function aplicarCondicaoComDuracao(
  listaAtual: CondicaoCombate[],
  nome: string,
  duracaoRodadas?: number
): CondicaoCombate[] {
  const limpo = nome.trim();
  if (!limpo) return listaAtual;
  const chave = limpo.toLowerCase();
  const duracaoValida =
    typeof duracaoRodadas === 'number' && Number.isFinite(duracaoRodadas) && duracaoRodadas >= 1
      ? Math.trunc(duracaoRodadas)
      : undefined;

  const filtrada = listaAtual.filter((c) => c.nome.trim().toLowerCase() !== chave);
  const nova: CondicaoCombate = duracaoValida !== undefined
    ? { nome: limpo, duracaoRodadas: duracaoValida }
    : { nome: limpo };

  return [...filtrada, nova];
}

export function removerCondicaoCombate(
  listaAtual: CondicaoCombate[],
  nome: string
): CondicaoCombate[] {
  const chave = nome.trim().toLowerCase();
  return listaAtual.filter((c) => c.nome.trim().toLowerCase() !== chave);
}

export function decrementarCondicoesDoCombatente(
  combatente: CombatentePublicoSessao
): { combatenteAtualizado: CombatentePublicoSessao; expiradas: string[] } {
  const atuais = obterCondicoesDetalhadas(combatente);
  if (atuais.length === 0) {
    return { combatenteAtualizado: combatente, expiradas: [] };
  }

  const expiradas: string[] = [];
  const restantes: CondicaoCombate[] = [];

  for (const cond of atuais) {
    if (cond.duracaoRodadas === undefined) {
      restantes.push(cond);
      continue;
    }
    const proximaDuracao = cond.duracaoRodadas - 1;
    if (proximaDuracao <= 0) {
      expiradas.push(cond.nome);
    } else {
      restantes.push({ ...cond, duracaoRodadas: proximaDuracao });
    }
  }

  return {
    combatenteAtualizado: {
      ...combatente,
      condicoes: restantes.map((c) => c.nome),
      condicoesDetalhadas: restantes,
    },
    expiradas,
  };
}

export function avancarTurnoCombateComExpiracoes(
  estado: EstadoCombateSessao,
  agora: number = Date.now()
): {
  novoEstado: EstadoCombateSessao;
  expiracoes: Array<{ combatenteId: string; combatenteNome: string; condicao: string }>;
} {
  if (!estado.ativo || estado.ordemCombatentes.length === 0) {
    return { novoEstado: estado, expiracoes: [] };
  }

  const expiracoes: Array<{ combatenteId: string; combatenteNome: string; condicao: string }> = [];
  const ordemAtualizada = estado.ordemCombatentes.map((c, idx) => {
    if (idx !== estado.turnoIndex) return c;
    const { combatenteAtualizado, expiradas } = decrementarCondicoesDoCombatente(c);
    for (const condicao of expiradas) {
      expiracoes.push({
        combatenteId: c.id,
        combatenteNome: c.nome,
        condicao,
      });
    }
    return combatenteAtualizado;
  });

  const estadoComCondicoes: EstadoCombateSessao = {
    ...estado,
    ordemCombatentes: ordemAtualizada,
  };

  return {
    novoEstado: avancarTurnoCombate(estadoComCondicoes, agora),
    expiracoes,
  };
}

export function filtrarCombatentesVisiveisParaJogador(
  ordem: CombatentePublicoSessao[]
): CombatentePublicoSessao[] {
  if (!Array.isArray(ordem)) return [];
  return ordem.filter((c) => !c.ocultoNaOrdem);
}

export function avancarTurnoCombate(
  estado: EstadoCombateSessao,
  agora: number = Date.now()
): EstadoCombateSessao {
  if (!estado.ativo || estado.ordemCombatentes.length === 0) {
    return estado;
  }

  const total = estado.ordemCombatentes.length;
  let proximoIndice = estado.turnoIndex + 1;
  let proximaRodada = Math.max(1, estado.rodadaAtual);

  if (proximoIndice >= total) {
    proximoIndice = 0;
    proximaRodada += 1;
  }

  return {
    ...estado,
    rodadaAtual: proximaRodada,
    turnoIndex: proximoIndice,
    combatenteAtivoId: estado.ordemCombatentes[proximoIndice]?.id ?? null,
    atualizadoEm: agora,
  };
}

export function voltarTurnoCombate(
  estado: EstadoCombateSessao,
  agora: number = Date.now()
): EstadoCombateSessao {
  if (!estado.ativo || estado.ordemCombatentes.length === 0) {
    return estado;
  }

  const total = estado.ordemCombatentes.length;
  let indiceAnterior = estado.turnoIndex - 1;
  let rodadaAnterior = Math.max(1, estado.rodadaAtual);

  if (indiceAnterior < 0) {
    if (rodadaAnterior > 1) {
      rodadaAnterior -= 1;
      indiceAnterior = total - 1;
    } else {
      indiceAnterior = 0;
    }
  }

  return {
    ...estado,
    rodadaAtual: rodadaAnterior,
    turnoIndex: indiceAnterior,
    combatenteAtivoId: estado.ordemCombatentes[indiceAnterior]?.id ?? null,
    atualizadoEm: agora,
  };
}

export function recalcularIndiceTurnoAposEdicao(
  novaOrdem: CombatentePublicoSessao[],
  combatenteAtivoIdAnterior: string | null,
  turnoIndexAnterior: number
): { turnoIndex: number; combatenteAtivoId: string | null } {
  if (novaOrdem.length === 0) {
    return { turnoIndex: 0, combatenteAtivoId: null };
  }

  if (combatenteAtivoIdAnterior) {
    const idx = novaOrdem.findIndex((c) => c.id === combatenteAtivoIdAnterior);
    if (idx >= 0) {
      return { turnoIndex: idx, combatenteAtivoId: combatenteAtivoIdAnterior };
    }
  }

  const clampedIdx = Math.max(0, Math.min(turnoIndexAnterior, novaOrdem.length - 1));
  return {
    turnoIndex: clampedIdx,
    combatenteAtivoId: novaOrdem[clampedIdx]?.id ?? null,
  };
}

function normalizarCondicoesDetalhadas(valor: unknown, fallbackStrings: string[]): CondicaoCombate[] {
  if (!Array.isArray(valor)) {
    return fallbackStrings.map((nome) => ({ nome }));
  }
  const vistos = new Set<string>();
  const resultado: CondicaoCombate[] = [];
  for (const item of valor) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const nome = normalizarTexto(obj.nome);
    if (!nome) continue;
    const chave = nome.toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);

    const dur = obj.duracaoRodadas;
    if (typeof dur === 'number' && Number.isFinite(dur) && dur >= 1) {
      resultado.push({ nome, duracaoRodadas: Math.trunc(dur) });
    } else {
      resultado.push({ nome });
    }
  }
  return resultado;
}

export function normalizarCombatentePublico(raw: unknown): CombatentePublicoSessao | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = normalizarTexto(obj.id);
  if (!id) return null;

  const tipo: TipoCombatente = obj.tipo === 'npc' ? 'npc' : 'jogador';
  const estadoBruto = obj.estadoSaude;
  const estadoSaude: EstadoSaudeCombatente =
    estadoBruto === 'ferido' ||
    estadoBruto === 'critico' ||
    estadoBruto === 'caido' ||
    estadoBruto === 'ileso'
      ? estadoBruto
      : 'ileso';

  const condicoes = normalizarListaStrings(obj.condicoes);
  const condicoesDetalhadas = normalizarCondicoesDetalhadas(obj.condicoesDetalhadas, condicoes);
  const acaoBruta = obj.acaoEspecial;
  const acaoEspecial: AcaoEspecialCombate | undefined =
    acaoBruta === 'atrasando' || acaoBruta === 'preparando' ? acaoBruta : undefined;

  const item: CombatentePublicoSessao = {
    id,
    tipo,
    nome: normalizarTexto(obj.nome, 'Combatente'),
    iniciativa: normalizarInteiro(obj.iniciativa, 0),
    modificadorIniciativa: normalizarInteiro(obj.modificadorIniciativa, 0),
    ocultoNaOrdem: Boolean(obj.ocultoNaOrdem),
    condicoes: condicoesDetalhadas.map((c) => c.nome),
    condicoesDetalhadas,
    estadoSaude,
    pvRevelado: Boolean(obj.pvRevelado),
    caRevelada: Boolean(obj.caRevelada),
  };

  if (acaoEspecial) item.acaoEspecial = acaoEspecial;

  const uid = normalizarTexto(obj.uid);
  if (uid) item.uid = uid;
  const characterId = normalizarTexto(obj.characterId);
  if (characterId) item.characterId = characterId;

  if (item.pvRevelado && obj.pvAtual !== undefined && obj.pvMax !== undefined) {
    item.pvAtual = normalizarInteiro(obj.pvAtual, 0);
    item.pvMax = Math.max(0, normalizarInteiro(obj.pvMax, 0));
  }
  if (item.caRevelada && obj.ca !== undefined) {
    item.ca = normalizarInteiro(obj.ca, 10);
  }

  return item;
}

export function normalizarEstadoCombateSessao(raw: unknown): EstadoCombateSessao {
  if (!raw || typeof raw !== 'object') {
    return { ...ESTADO_COMBATE_INICIAL, ordemCombatentes: [] };
  }
  const obj = raw as Record<string, unknown>;
  const ordemBruta = Array.isArray(obj.ordemCombatentes) ? obj.ordemCombatentes : [];
  const ordemCombatentes = ordemBruta
    .map(normalizarCombatentePublico)
    .filter((c): c is CombatentePublicoSessao => c !== null);

  const ativo = Boolean(obj.ativo);
  const rodadaAtual = Math.max(1, normalizarInteiro(obj.rodadaAtual, 1));
  const turnoIndex =
    ordemCombatentes.length > 0
      ? Math.max(0, Math.min(normalizarInteiro(obj.turnoIndex, 0), ordemCombatentes.length - 1))
      : 0;
  const ativoIdBruto = normalizarTexto(obj.combatenteAtivoId);
  const combatenteAtivoId =
    ordemCombatentes.length > 0
      ? (ordemCombatentes.find((c) => c.id === ativoIdBruto)?.id ??
        ordemCombatentes[turnoIndex]?.id ??
        null)
      : null;

  return {
    ativo,
    rodadaAtual,
    turnoIndex,
    combatenteAtivoId,
    ordemCombatentes,
    iniciadoEm: Math.max(0, normalizarInteiro(obj.iniciadoEm, 0)),
    atualizadoEm: Math.max(0, normalizarInteiro(obj.atualizadoEm, 0)),
  };
}

export function normalizarNpcPrivado(raw: unknown): CombatenteNpcPrivado | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = normalizarTexto(obj.id);
  if (!id) return null;

  const pvMax = Math.max(1, normalizarInteiro(obj.pvMax, 10));
  const pvAtual = normalizarInteiro(obj.pvAtual, pvMax);

  const condicoes = normalizarListaStrings(obj.condicoes);
  const condicoesDetalhadas = normalizarCondicoesDetalhadas(obj.condicoesDetalhadas, condicoes);

  const npc: CombatenteNpcPrivado = {
    id,
    nome: normalizarTexto(obj.nome, 'Inimigo'),
    pvAtual,
    pvMax,
    ca: normalizarInteiro(obj.ca, 10),
    iniciativaBonus: normalizarInteiro(obj.iniciativaBonus, 0),
    fortitude: normalizarInteiro(obj.fortitude, 0),
    reflexos: normalizarInteiro(obj.reflexos, 0),
    vontade: normalizarInteiro(obj.vontade, 0),
    condicoes: condicoesDetalhadas.map((c) => c.nome),
    condicoesDetalhadas,
    ocultoNaOrdem: Boolean(obj.ocultoNaOrdem),
    pvRevelado: Boolean(obj.pvRevelado),
    caRevelada: Boolean(obj.caRevelada),
  };

  const notas = normalizarTexto(obj.notasMestre);
  if (notas) npc.notasMestre = notas;

  if (Array.isArray(obj.ataques)) {
    const ataquesNorm: AtaqueNpcCombate[] = [];
    for (const item of obj.ataques) {
      if (!item || typeof item !== 'object') continue;
      const atk = item as Record<string, unknown>;
      const nomeAtk = normalizarTexto(atk.nome);
      if (!nomeAtk) continue;
      const entry: AtaqueNpcCombate = {
        nome: nomeAtk,
        acerto: normalizarInteiro(atk.acerto, 0),
        dano: typeof atk.dano === 'string' ? atk.dano.trim() : '',
      };
      const critico = normalizarTexto(atk.critico);
      if (critico) entry.critico = critico;
      const observacao = normalizarTexto(atk.observacao);
      if (observacao) entry.observacao = observacao;
      if (Array.isArray(atk.efeito_especial)) {
        const efeitos: EfeitoEspecialAtaque[] = [];
        for (const ef of atk.efeito_especial) {
          if (!ef || typeof ef !== 'object') continue;
          const efObj = ef as Record<string, unknown>;
          const efNome = normalizarTexto(efObj.nome);
          const efDesc = normalizarTexto(efObj.descricao);
          if (efNome || efDesc) {
            efeitos.push({ nome: efNome || 'Efeito', descricao: efDesc });
          }
        }
        if (efeitos.length > 0) entry.efeito_especial = efeitos;
      }
      ataquesNorm.push(entry);
    }
    if (ataquesNorm.length > 0) {
      npc.ataques = ataquesNorm;
    }
  }

  return npc;
}

export function normalizarEstadoCombatePrivado(raw: unknown): EstadoCombatePrivadoMestre {
  if (!raw || typeof raw !== 'object') {
    return { ...ESTADO_COMBATE_PRIVADO_INICIAL, npcs: [] };
  }
  const obj = raw as Record<string, unknown>;
  const npcsBrutos = Array.isArray(obj.npcs) ? obj.npcs : [];
  const npcs = npcsBrutos
    .map(normalizarNpcPrivado)
    .filter((n): n is CombatenteNpcPrivado => n !== null);

  return {
    npcs,
    atualizadoEm: Math.max(0, normalizarInteiro(obj.atualizadoEm, 0)),
  };
}
