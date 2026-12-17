import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AtributosMonstro,
  EntradaAtaqueMonstro,
  HabilidadeEspecialMonstro,
  MonstroData,
  normalizarEntradaAtaque,
  ResistenciasMonstro,
} from '../data/bestiario';
import { gerarId } from '../models/ficha';

const STORAGE_KEY_LOCAL = '@tormenta_rpg:bestiario_custom_local_v1';
const STORAGE_PREFIX_USER = '@tormenta_rpg:bestiario_custom_user_v1_';
const STORAGE_PREFIX_SESSAO = '@tormenta_rpg:bestiario_sessao_v1_';

function obterChaveStorage(userId?: string | null): string {
  const uid = typeof userId === 'string' ? userId.trim() : '';
  return uid ? `${STORAGE_PREFIX_USER}${uid}` : STORAGE_KEY_LOCAL;
}

function normalizarNumero(valor: unknown, fallback = 0): number {
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num)) return fallback;
  return Math.trunc(num);
}

function normalizarAtributo(valor: unknown, fallback = 10): number | null {
  if (valor === null || valor === '—' || valor === '-') return null;
  return normalizarNumero(valor, fallback);
}

function normalizarListaAtaques(valor: unknown): EntradaAtaqueMonstro[] {
  if (!Array.isArray(valor)) return [];
  const lista: EntradaAtaqueMonstro[] = [];
  for (const item of valor) {
    if (typeof item === 'string') {
      if (item.trim()) lista.push(normalizarEntradaAtaque(item));
    } else if (item && typeof item === 'object') {
      lista.push(normalizarEntradaAtaque(item as EntradaAtaqueMonstro));
    }
  }
  return lista;
}

function normalizarListaTexto(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

function normalizarHabilidadesEspeciais(valor: unknown): HabilidadeEspecialMonstro[] {
  if (!Array.isArray(valor)) return [];
  const lista: HabilidadeEspecialMonstro[] = [];
  for (const item of valor) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<HabilidadeEspecialMonstro>;
    const nome = typeof obj.nome === 'string' ? obj.nome.trim() : '';
    const descricao = typeof obj.descricao === 'string' ? obj.descricao.trim() : '';
    if (!nome && !descricao) continue;
    lista.push({
      nome: nome || 'Habilidade',
      descricao,
    });
  }
  return lista;
}

export function normalizarMonstro(raw: Partial<MonstroData>): MonstroData {
  const agora = Date.now();
  const resRaw = (raw.resistencias || {}) as Partial<ResistenciasMonstro>;
  const atrRaw = (raw.atributos || {}) as Partial<AtributosMonstro>;

  const ndBruto = raw.nd;
  const nd =
    typeof ndBruto === 'number' && Number.isFinite(ndBruto)
      ? ndBruto
      : typeof ndBruto === 'string' && ndBruto.trim()
      ? ndBruto.trim()
      : 1;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `monstro_${gerarId()}`,
    nome: typeof raw.nome === 'string' && raw.nome.trim() ? raw.nome.trim() : 'Novo Monstro',
    nd,
    tipo: typeof raw.tipo === 'string' && raw.tipo.trim() ? raw.tipo.trim() : 'Monstro',
    dadosVida: typeof raw.dadosVida === 'string' ? raw.dadosVida.trim() : '',
    tamanho: typeof raw.tamanho === 'string' && raw.tamanho.trim() ? raw.tamanho.trim() : 'Médio',
    tendencia: typeof raw.tendencia === 'string' ? raw.tendencia.trim() : 'Neutro',
    iniciativa: normalizarNumero(raw.iniciativa, 0),
    sentidos: typeof raw.sentidos === 'string' ? raw.sentidos.trim() : '',
    ca: Math.max(1, normalizarNumero(raw.ca, 10)),
    pv: Math.max(1, normalizarNumero(raw.pv, 10)),
    pm: raw.pm !== undefined ? Math.max(0, normalizarNumero(raw.pm, 0)) : undefined,
    resistencias: {
      fortitude: normalizarNumero(resRaw.fortitude, 0),
      reflexos: normalizarNumero(resRaw.reflexos, 0),
      vontade: normalizarNumero(resRaw.vontade, 0),
    },
    deslocamento: typeof raw.deslocamento === 'string' ? raw.deslocamento.trim() : '9m',
    ataquesCorpoACorpo: normalizarListaAtaques(raw.ataquesCorpoACorpo),
    ataquesDistancia: normalizarListaAtaques(raw.ataquesDistancia),
    atributos: {
      for: normalizarAtributo(atrRaw.for, 10),
      des: normalizarAtributo(atrRaw.des, 10),
      con: normalizarAtributo(atrRaw.con, 10),
      int: normalizarAtributo(atrRaw.int, 10),
      sab: normalizarAtributo(atrRaw.sab, 10),
      car: normalizarAtributo(atrRaw.car, 10),
    },
    pericias: normalizarListaTexto(raw.pericias),
    habilidadesEspeciais: normalizarHabilidadesEspeciais(raw.habilidadesEspeciais),
    tesouro: typeof raw.tesouro === 'string' ? raw.tesouro.trim() : '',
    descricao: typeof raw.descricao === 'string' ? raw.descricao.trim() : '',
    livroFonte: typeof raw.livroFonte === 'string' ? raw.livroFonte.trim() : 'Criação do Mestre',
    customizado: raw.customizado !== undefined ? Boolean(raw.customizado) : true,
    criadoEm: typeof raw.criadoEm === 'number' ? raw.criadoEm : agora,
    atualizadoEm: typeof raw.atualizadoEm === 'number' ? raw.atualizadoEm : agora,
  };
}

export function criarMonstroCustomizadoPadrao(): MonstroData {
  const agora = Date.now();
  return normalizarMonstro({
    id: `monstro_${gerarId()}`,
    nome: 'Novo Monstro',
    nd: 1,
    tipo: 'Monstro',
    dadosVida: '',
    tamanho: 'Médio',
    tendencia: 'Neutro',
    iniciativa: 0,
    sentidos: '',
    ca: 12,
    pv: 15,
    resistencias: { fortitude: 2, reflexos: 2, vontade: 0 },
    deslocamento: '9m',
    ataquesCorpoACorpo: [],
    ataquesDistancia: [],
    atributos: { for: 12, des: 12, con: 12, int: 10, sab: 10, car: 10 },
    pericias: [],
    habilidadesEspeciais: [],
    tesouro: 'nenhum',
    descricao: '',
    livroFonte: 'Criação do Mestre',
    customizado: true,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

export function clonarMonstroParaCustomizado(origem: MonstroData): MonstroData {
  const agora = Date.now();
  return normalizarMonstro({
    ...origem,
    id: `monstro_${gerarId()}`,
    nome: `${origem.nome} (Variante)`,
    livroFonte: 'Criação do Mestre',
    customizado: true,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

export async function carregarMonstrosCustomizados(
  userId?: string | null
): Promise<MonstroData[]> {
  try {
    const chave = obterChaveStorage(userId);
    const json = await AsyncStorage.getItem(chave);
    if (!json) return [];
    const parsed = JSON.parse(json) as Partial<MonstroData>[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizarMonstro({ ...item, customizado: true }))
      .sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
  } catch (err) {
    console.warn('Erro ao carregar monstros customizados:', err);
    return [];
  }
}

export async function salvarListaMonstrosCustomizados(
  monstros: MonstroData[],
  userId?: string | null
): Promise<void> {
  try {
    const chave = obterChaveStorage(userId);
    const normalizados = monstros.map((m) => normalizarMonstro({ ...m, customizado: true }));
    await AsyncStorage.setItem(chave, JSON.stringify(normalizados));
  } catch (err) {
    console.warn('Erro ao salvar monstros customizados:', err);
  }
}

export async function salvarMonstroCustomizado(
  monstro: MonstroData,
  userId?: string | null
): Promise<MonstroData[]> {
  const atuais = await carregarMonstrosCustomizados(userId);
  const atualizado = normalizarMonstro({
    ...monstro,
    customizado: true,
    atualizadoEm: Date.now(),
  });
  const idx = atuais.findIndex((m) => m.id === atualizado.id);
  const proxima =
    idx >= 0
      ? atuais.map((m, i) => (i === idx ? atualizado : m))
      : [atualizado, ...atuais];
  await salvarListaMonstrosCustomizados(proxima, userId);
  return proxima;
}

export async function excluirMonstroCustomizado(
  id: string,
  userId?: string | null
): Promise<MonstroData[]> {
  const atuais = await carregarMonstrosCustomizados(userId);
  const proxima = atuais.filter((m) => m.id !== id);
  await salvarListaMonstrosCustomizados(proxima, userId);
  return proxima;
}

export async function carregarMonstrosSessao(sessionId: string): Promise<MonstroData[]> {
  const sid = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!sid) return [];
  try {
    const json = await AsyncStorage.getItem(`${STORAGE_PREFIX_SESSAO}${sid}`);
    if (!json) return [];
    const parsed = JSON.parse(json) as Partial<MonstroData>[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => normalizarMonstro(item));
  } catch (err) {
    console.warn('Erro ao carregar monstros da sessão:', err);
    return [];
  }
}

export async function salvarMonstrosSessao(
  sessionId: string,
  monstros: MonstroData[]
): Promise<void> {
  const sid = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!sid) return;
  try {
    const normalizados = monstros.map((m) => normalizarMonstro(m));
    await AsyncStorage.setItem(`${STORAGE_PREFIX_SESSAO}${sid}`, JSON.stringify(normalizados));
  } catch (err) {
    console.warn('Erro ao salvar monstros da sessão:', err);
  }
}
