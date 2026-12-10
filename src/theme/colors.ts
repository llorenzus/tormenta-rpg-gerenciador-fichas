export type TemaApp =
  | 'claro'
  | 'escuro_carmesim'
  | 'escuro_azul'
  | 'escuro_grafite'
  | 'escuro_ambar'
  | 'escuro_esmeralda'
  | 'escuro_roxo'
  | 'escuro_petroleo';

export interface ThemeColors {
  primary: string;
  primaryDark: string;
  gold: string;
  background: string;
  surface: string;
  surfaceVariant: string;
  border: string;
  text: string;
  textSecondary: string;
  white: string;
  danger: string;
  success: string;
  // Tokens semânticos estendidos para alto contraste no modo claro e noturno
  surfaceSubtle: string;
  inputBg: string;
  placeholder: string;
  goldText: string;
  accentText: string;
  accentDarkText: string;
  warningBg: string;
  warningBgSoft: string;
  warningBorder: string;
  warningText: string;
  warningTextStrong: string;
  dangerBg: string;
  dangerBgSoft: string;
  dangerBorder: string;
  dangerText: string;
  successBg: string;
  successBorder: string;
  successText: string;
  infoBg: string;
  infoBorder: string;
  infoText: string;
  purpleBg: string;
  purpleBorder: string;
  purpleText: string;
  overlay: string;
  muted: string;
}

export interface TemaOpcaoMeta {
  id: TemaApp;
  nome: string;
  subtitulo: string;
  icone: string;
  ehEscuro: boolean;
  cores: ThemeColors;
}

export const LIGHT_COLORS: ThemeColors = {
  primary: '#8B1E1E',
  primaryDark: '#5C1010',
  gold: '#C89D3C',
  background: '#FAF6EE',
  surface: '#FFFFFF',
  surfaceVariant: '#F2E9D8',
  border: '#DEC9A8',
  text: '#1F1A17',
  textSecondary: '#5E5147',
  white: '#FFFFFF',
  danger: '#B3261E',
  success: '#2E6B3E',
  surfaceSubtle: '#F9F6F0',
  inputBg: '#FFFFFF',
  placeholder: '#9D8E80',
  goldText: '#8A6414',
  accentText: '#8B1E1E',
  accentDarkText: '#5C1010',
  warningBg: '#FEF3C7',
  warningBgSoft: '#FFFBEB',
  warningBorder: '#F59E0B',
  warningText: '#78350F',
  warningTextStrong: '#92400E',
  dangerBg: '#FEE2E2',
  dangerBgSoft: '#FFF5F5',
  dangerBorder: '#FCA5A5',
  dangerText: '#B3261E',
  successBg: '#E8F5E9',
  successBorder: '#A5D6A7',
  successText: '#2E6B3E',
  infoBg: '#EBF5FF',
  infoBorder: '#93C5FD',
  infoText: '#1565C0',
  purpleBg: '#F3E8FF',
  purpleBorder: '#D8B4FE',
  purpleText: '#3B0764',
  overlay: 'rgba(0, 0, 0, 0.55)',
  muted: '#777777',
};

const DARK_SEMANTIC_BASE = {
  white: '#FFFFFF',
  danger: '#C93B36',
  success: '#2F855A',
  gold: '#E2B753',
  goldText: '#EBC66C',
  warningBg: '#312512',
  warningBgSoft: '#251D10',
  warningBorder: '#B47A18',
  warningText: '#FDE68A',
  warningTextStrong: '#FCD34D',
  dangerBg: '#36171C',
  dangerBgSoft: '#291318',
  dangerBorder: '#8E353A',
  dangerText: '#FCA5A5',
  successBg: '#122C22',
  successBorder: '#2E6B4F',
  successText: '#86EFAC',
  infoBg: '#142744',
  infoBorder: '#2D5994',
  infoText: '#93C5FD',
  purpleBg: '#251B3E',
  purpleBorder: '#6B46A8',
  purpleText: '#E9D5FF',
  overlay: 'rgba(5, 8, 15, 0.78)',
};

export const DARK_AZUL_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#1E40AF',
  primaryDark: '#0F2147',
  background: '#0E131B',
  surface: '#161E2B',
  surfaceVariant: '#1F2A3C',
  surfaceSubtle: '#1A2332',
  inputBg: '#111824',
  border: '#324158',
  text: '#F1F5F9',
  textSecondary: '#A8B7CC',
  placeholder: '#74869E',
  muted: '#8E9FB8',
  accentText: '#93C5FD',
  accentDarkText: '#BFDBFE',
};

export const DARK_CARMESIM_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#9E2626',
  primaryDark: '#3A0E0E',
  background: '#12100E',
  surface: '#1D1916',
  surfaceVariant: '#2A2420',
  surfaceSubtle: '#231E1A',
  inputBg: '#161310',
  border: '#443931',
  text: '#F3ECE2',
  textSecondary: '#B9ABA0',
  placeholder: '#8A7B6E',
  muted: '#A39589',
  accentText: '#F08A84',
  accentDarkText: '#F3B4AE',
  overlay: 'rgba(0, 0, 0, 0.78)',
};

export const DARK_GRAFITE_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#374151',
  primaryDark: '#1C2026',
  background: '#0F1114',
  surface: '#181B20',
  surfaceVariant: '#23272F',
  surfaceSubtle: '#1D2128',
  inputBg: '#12151A',
  border: '#383F4B',
  text: '#F3F4F6',
  textSecondary: '#A7B0BE',
  placeholder: '#7A8494',
  muted: '#8F98A8',
  accentText: '#E2B753',
  accentDarkText: '#CBD5E1',
};

export const DARK_AMBAR_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#A16207',
  primaryDark: '#2E2212',
  background: '#121110',
  surface: '#1C1A17',
  surfaceVariant: '#28241F',
  surfaceSubtle: '#221F1B',
  inputBg: '#161411',
  border: '#453C31',
  text: '#F5EFE6',
  textSecondary: '#BEB2A2',
  placeholder: '#8C8070',
  muted: '#A49888',
  accentText: '#FCD34D',
  accentDarkText: '#FDE68A',
};

export const DARK_ESMERALDA_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#1E6B4B',
  primaryDark: '#0D2B1F',
  background: '#0D1512',
  surface: '#15221D',
  surfaceVariant: '#1E3029',
  surfaceSubtle: '#192923',
  inputBg: '#101B17',
  border: '#2F4A3E',
  text: '#ECFDF5',
  textSecondary: '#A3C2B4',
  placeholder: '#6E8F81',
  muted: '#87A89A',
  accentText: '#6EE7B7',
  accentDarkText: '#A7F3D0',
};

export const DARK_ROXO_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#5B21B6',
  primaryDark: '#241447',
  background: '#110E1A',
  surface: '#1B1629',
  surfaceVariant: '#26203B',
  surfaceSubtle: '#211B32',
  inputBg: '#151122',
  border: '#3E345C',
  text: '#F5F3FF',
  textSecondary: '#B7ACC9',
  placeholder: '#83769C',
  muted: '#9D91B5',
  accentText: '#C4B5FD',
  accentDarkText: '#DDD6FE',
};

export const DARK_PETROLEO_COLORS: ThemeColors = {
  ...DARK_SEMANTIC_BASE,
  primary: '#0F766E',
  primaryDark: '#0E2A31',
  background: '#0C1517',
  surface: '#132125',
  surfaceVariant: '#1C3036',
  surfaceSubtle: '#17282D',
  inputBg: '#0F1B1E',
  border: '#2D4B54',
  text: '#F0FDFA',
  textSecondary: '#A1BFC6',
  placeholder: '#6C8E96',
  muted: '#85A7AF',
  accentText: '#5EEAD4',
  accentDarkText: '#99F6E4',
};

// Alias padrão do tema escuro
export const DARK_COLORS: ThemeColors = DARK_AZUL_COLORS;

export const TEMAS_DISPONIVEIS: TemaOpcaoMeta[] = [
  {
    id: 'claro',
    nome: 'Pergaminho Clássico',
    subtitulo: 'Claro • Carmesim & Pergaminho',
    icone: '☀️',
    ehEscuro: false,
    cores: LIGHT_COLORS,
  },
  {
    id: 'escuro_azul',
    nome: 'Noite Arcana',
    subtitulo: 'Noturno • Azul Escuro & Ouro',
    icone: '🌌',
    ehEscuro: true,
    cores: DARK_AZUL_COLORS,
  },
  {
    id: 'escuro_carmesim',
    nome: 'Obsidiana Carmesim',
    subtitulo: 'Noturno • Rubro Tormenta & Ouro',
    icone: '🩸',
    ehEscuro: true,
    cores: DARK_CARMESIM_COLORS,
  },
  {
    id: 'escuro_ambar',
    nome: 'Taverna de Valkaria',
    subtitulo: 'Noturno • Carvão Quente & Âmbar',
    icone: '🕯️',
    ehEscuro: true,
    cores: DARK_AMBAR_COLORS,
  },
  {
    id: 'escuro_grafite',
    nome: 'Ferro de Doherimm',
    subtitulo: 'Noturno • Grafite Neutro & Ouro',
    icone: '⚒️',
    ehEscuro: true,
    cores: DARK_GRAFITE_COLORS,
  },
  {
    id: 'escuro_esmeralda',
    nome: 'Floresta de Allihanna',
    subtitulo: 'Noturno • Esmeralda Escuro & Ouro',
    icone: '🌿',
    ehEscuro: true,
    cores: DARK_ESMERALDA_COLORS,
  },
  {
    id: 'escuro_roxo',
    nome: 'Ametista de Wynna',
    subtitulo: 'Noturno • Roxo Arcano & Ouro',
    icone: '🔮',
    ehEscuro: true,
    cores: DARK_ROXO_COLORS,
  },
  {
    id: 'escuro_petroleo',
    nome: 'Mar Negro',
    subtitulo: 'Noturno • Azul-Petróleo & Ouro',
    icone: '🌊',
    ehEscuro: true,
    cores: DARK_PETROLEO_COLORS,
  },
];

const MAPA_TEMAS: Record<TemaApp, TemaOpcaoMeta> = TEMAS_DISPONIVEIS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<TemaApp, TemaOpcaoMeta>
);

export const obterMetaTema = (tema: TemaApp): TemaOpcaoMeta =>
  MAPA_TEMAS[tema] || MAPA_TEMAS.claro;

export const obterCoresTema = (tema: TemaApp): ThemeColors =>
  obterMetaTema(tema).cores;

export const ehTemaEscuro = (tema: TemaApp): boolean =>
  obterMetaTema(tema).ehEscuro;

export const CHAVE_TEMA_APP = '@trpg_tema_app';

export interface TemaStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const normalizarTemaApp = (valor: unknown): TemaApp => {
  if (typeof valor !== 'string') return 'claro';
  // Retrocompatibilidade com a primeira versão ('escuro')
  if (valor === 'escuro') return 'escuro_azul';
  if (valor in MAPA_TEMAS) return valor as TemaApp;
  return 'claro';
};

export const carregarPreferenciaTema = async (
  storage: TemaStorageLike
): Promise<TemaApp> => {
  try {
    const salvo = await storage.getItem(CHAVE_TEMA_APP);
    return normalizarTemaApp(salvo);
  } catch {
    return 'claro';
  }
};

export const salvarPreferenciaTema = async (
  tema: TemaApp,
  storage: TemaStorageLike
): Promise<void> => {
  try {
    await storage.setItem(CHAVE_TEMA_APP, normalizarTemaApp(tema));
  } catch {
    // Falha silenciosa em ambientes sem storage persistente
  }
};

// Compatibilidade retroativa com imports estáticos e testes existentes
export const COLORS: ThemeColors = LIGHT_COLORS;
