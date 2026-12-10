import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CHAVE_TEMA_APP,
  carregarPreferenciaTema as carregarTemaComStorage,
  ehTemaEscuro,
  LIGHT_COLORS,
  normalizarTemaApp,
  obterCoresTema,
  obterMetaTema,
  salvarPreferenciaTema as salvarTemaComStorage,
  TemaApp,
  TemaOpcaoMeta,
  TemaStorageLike,
  ThemeColors,
} from './colors';
import { ModalSeletorTema } from '../components/ModalSeletorTema';

export { CHAVE_TEMA_APP, normalizarTemaApp };

export const carregarPreferenciaTema = async (
  storage: TemaStorageLike = AsyncStorage
): Promise<TemaApp> => carregarTemaComStorage(storage);

export const salvarPreferenciaTema = async (
  tema: TemaApp,
  storage: TemaStorageLike = AsyncStorage
): Promise<void> => salvarTemaComStorage(tema, storage);

export interface ThemeContextValue {
  tema: TemaApp;
  temaMeta: TemaOpcaoMeta;
  isDark: boolean;
  colors: ThemeColors;
  definirTema: (novoTema: TemaApp) => void;
  alternarTema: () => void;
  abrirSeletorTema: () => void;
  fecharSeletorTema: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  tema: 'claro',
  temaMeta: obterMetaTema('claro'),
  isDark: false,
  colors: LIGHT_COLORS,
  definirTema: () => {},
  alternarTema: () => {},
  abrirSeletorTema: () => {},
  fecharSeletorTema: () => {},
});

const lerTemaInicialWeb = (): TemaApp => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const salvo = window.localStorage?.getItem(CHAVE_TEMA_APP);
      if (salvo) return normalizarTemaApp(salvo);
    } catch {
      // Ignora bloqueios de localStorage
    }
  }
  return 'claro';
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tema, setTema] = useState<TemaApp>(lerTemaInicialWeb);
  const [ultimoTemaEscuro, setUltimoTemaEscuro] = useState<TemaApp>('escuro_azul');
  const [seletorVisivel, setSeletorVisivel] = useState(false);

  useEffect(() => {
    let ativo = true;
    carregarPreferenciaTema().then((salvo) => {
      if (ativo) {
        setTema(salvo);
        if (ehTemaEscuro(salvo)) {
          setUltimoTemaEscuro(salvo);
        }
      }
    });
    return () => {
      ativo = false;
    };
  }, []);

  // Aplica fundo nativo e color-scheme no Web/Electron + sincroniza entre janelas (ex.: Compêndio)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const coresAtuais = obterCoresTema(tema);
      document.body.style.backgroundColor = coresAtuais.background;
      document.documentElement.style.backgroundColor = coresAtuais.background;
      document.documentElement.style.colorScheme = ehTemaEscuro(tema) ? 'dark' : 'light';
    }
  }, [tema]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === CHAVE_TEMA_APP && ev.newValue) {
        const normalizado = normalizarTemaApp(ev.newValue);
        setTema(normalizado);
        if (ehTemaEscuro(normalizado)) {
          setUltimoTemaEscuro(normalizado);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const definirTema = useCallback((novoTema: TemaApp) => {
    const normalizado = normalizarTemaApp(novoTema);
    setTema(normalizado);
    if (ehTemaEscuro(normalizado)) {
      setUltimoTemaEscuro(normalizado);
    }
    salvarPreferenciaTema(normalizado);
  }, []);

  const alternarTema = useCallback(() => {
    setTema((prev) => {
      const proximo: TemaApp = ehTemaEscuro(prev) ? 'claro' : ultimoTemaEscuro;
      salvarPreferenciaTema(proximo);
      return proximo;
    });
  }, [ultimoTemaEscuro]);

  const abrirSeletorTema = useCallback(() => setSeletorVisivel(true), []);
  const fecharSeletorTema = useCallback(() => setSeletorVisivel(false), []);

  const temaMeta = obterMetaTema(tema);
  const colors = temaMeta.cores;
  const isDark = temaMeta.ehEscuro;

  const value = useMemo<ThemeContextValue>(
    () => ({
      tema,
      temaMeta,
      isDark,
      colors,
      definirTema,
      alternarTema,
      abrirSeletorTema,
      fecharSeletorTema,
    }),
    [tema, temaMeta, isDark, colors, definirTema, alternarTema, abrirSeletorTema, fecharSeletorTema]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
      <ModalSeletorTema
        visivel={seletorVisivel}
        temaAtual={tema}
        colors={colors}
        onSelecionarTema={definirTema}
        onFechar={fecharSeletorTema}
      />
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => useContext(ThemeContext);

// Cache por factory + objeto de paleta (no máximo 1 entrada por paleta)
const estilosCache = new WeakMap<Function, WeakMap<ThemeColors, unknown>>();

export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const { colors } = useTheme();
  return useMemo(() => {
    let mapaPorPaleta = estilosCache.get(factory);
    if (!mapaPorPaleta) {
      mapaPorPaleta = new WeakMap<ThemeColors, unknown>();
      estilosCache.set(factory, mapaPorPaleta);
    }
    const existente = mapaPorPaleta.get(colors) as T | undefined;
    if (existente) return existente;
    const criado = factory(colors);
    mapaPorPaleta.set(colors, criado);
    return criado;
  }, [factory, colors]);
}
