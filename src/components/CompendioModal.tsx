import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  CATEGORIAS_TALENTO,
  CategoriaTalento,
  ClasseData,
  classes,
  converterArmaParaItem,
  converterArmaduraParaItem,
  converterItemGeralParaItem,
  converterMagiaParaItem,
  converterTalentoParaItem,
  converterManobraParaItem,
  EquipamentoData,
  equipamentos,
  isEquipamentoArma,
  isEquipamentoArmaduraOuEscudo,
  ESCOLAS_MAGIA,
  filtrarClasses,
  filtrarEquipamentos,
  filtrarMagias,
  filtrarRacas,
  filtrarTalentos,
  filtrarCondicoes,
  filtrarManobras,
  filtrarRegras,
  formatarDescricaoMagia,
  formatarDescricaoTalento,
  MagiaData,
  magias,
  RacaData,
  racas,
  TalentoData,
  talentos,
  identificarTalentosCitadosEmPreRequisitos,
  verificarPreRequisitosCumpridos,
  TipoEquipamento,
  TIPOS_EQUIPAMENTO,
  CATEGORIAS_ARMA,
  CategoriaArmaFiltro,
  EMPUNHADURAS_ARMA,
  EmpunhaduraArmaFiltro,
  CATEGORIAS_ARMADURA_ESCUDO,
  CategoriaArmaduraEscudoFiltro,
  GRUPOS_REGRA,
  GrupoRegraId,
  TipoRegraCompendio,
  MANUAIS_CLASSES,
  NIVEIS_BONUS_ARMAS_MAGICAS,
  condicoes,
  todasRegras,
  posturas,
  golpesMarciais,
  CondicaoData,
  RegraData,
  PosturaData,
  GolpeMarcialData,
  bestiarioOficial,
  formatarAtaqueMonstro,
  formatarAtributoMonstro,
  getLivrosFonteMonstro,
  MANUAIS_BESTIARIO,
  MonstroData,
  TIPOS_CRIATURA_BESTIARIO,
  agruparManuaisPorVolume,
  normalizarTexto,
} from '../data';
import { FichaPersonagem, gerarId, HabilidadeOuTalento, obterClassesFicha, aplicarClasseNaFicha, atualizarClassesFicha, sincronizarHabilidadesClassePorNivel } from '../models/ficha';
import { sincronizarTalentosIniciaisDeClasse } from '../utils/talentosIniciaisClasse';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { abrirCompendioEmJanelaSeparada } from '../utils/janelaCompendio';
import {
  ItemDetalheCompendio,
  ModalDetalheCompendio,
} from './ModalDetalheCompendio';

export type AbaCompendio =
  | 'talentos'
  | 'magias'
  | 'racas'
  | 'classes'
  | 'equipamentos'
  | 'manobras'
  | 'regras'
  | 'bestiario';

export type ItemCompendio =
  | { tipo: 'talento'; dado: TalentoData }
  | { tipo: 'magia'; dado: MagiaData }
  | { tipo: 'raca'; dado: RacaData }
  | { tipo: 'classe'; dado: ClasseData }
  | { tipo: 'equipamento'; dado: EquipamentoData }
  | { tipo: 'manobra'; dado: PosturaData | GolpeMarcialData };

interface Props {
  visivel: boolean;
  onFechar: () => void;
  abaInicial?: AbaCompendio;
  nivelFiltroInicial?: number | null;
  categoriaInicial?: CategoriaTalento | 'Todas';
  tipoEquipamentoInicial?: TipoEquipamento;

  // Quando acionado a partir de uma ficha aberta:
  fichaAtual?: FichaPersonagem | null;
  onAtualizarFichaAtual?: (novaFicha: FichaPersonagem) => void;
  onAdicionarTalentoAFicha?: (talento: TalentoData) => void;
  onAdicionarMagiaAFicha?: (magia: MagiaData) => void;
  onAplicarRacaAFicha?: (raca: RacaData) => void;
  onAplicarClasseAFicha?: (classe: ClasseData) => void;
  onAdicionarEquipamentoAFicha?: (equip: EquipamentoData) => void;
  onAdicionarManobraAFicha?: (manobra: PosturaData | GolpeMarcialData) => void;

  // Quando acionado da lista de fichas (selecionador de personagem):
  todasFichas?: FichaPersonagem[];
  onAdicionarItemParaFichaEspecifica?: (
    fichaId: string,
    tipo: 'talento' | 'magia' | 'raca' | 'classe' | 'equipamento' | 'manobra',
    item: TalentoData | MagiaData | RacaData | ClasseData | EquipamentoData | PosturaData | GolpeMarcialData
  ) => void;
  onAdicionarMonstroASessao?: (monstro: MonstroData) => Promise<void> | void;
  onClonarMonstroParaMeusMonstros?: (monstro: MonstroData) => Promise<void> | void;
  standalone?: boolean;
}

const CATEGORIAS_TALENTO_COMPENDIO: CategoriaTalento[] = CATEGORIAS_TALENTO.filter(
  (c): c is CategoriaTalento => c !== 'Todas'
);

const TIPOS_EQUIPAMENTO_COMPENDIO: TipoEquipamento[] = TIPOS_EQUIPAMENTO.filter(
  (t): t is TipoEquipamento => t !== 'Todos'
);

const parsearNdBestiario = (nd: number | string): number => {
  if (typeof nd === 'number') return Number.isFinite(nd) ? nd : -1;
  const limpo = String(nd || '').trim();
  if (!limpo || limpo === '—' || limpo === '-') return -1;
  if (limpo.includes('/')) {
    const [num, den] = limpo.split('/').map(Number);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return num / den;
    }
  }
  const n = Number(limpo);
  return Number.isFinite(n) ? n : -1;
};

type FaixaNdBestiario = 'Todos' | 'menor_1' | '1_4' | '5_10' | '11_15' | '16_20' | '21_mais';
type OrdemBestiario = 'nome' | 'nd_asc' | 'nd_desc';

const FAIXAS_ND_BESTIARIO: readonly { valor: FaixaNdBestiario; rotulo: string }[] = [
  { valor: 'Todos', rotulo: 'Todos NDs' },
  { valor: 'menor_1', rotulo: 'ND < 1' },
  { valor: '1_4', rotulo: 'ND 1–4' },
  { valor: '5_10', rotulo: 'ND 5–10' },
  { valor: '11_15', rotulo: 'ND 11–15' },
  { valor: '16_20', rotulo: 'ND 16–20' },
  { valor: '21_mais', rotulo: 'ND 21+' },
];

const bestiarioIndexado = [...bestiarioOficial]
  .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { ignorePunctuation: true }))
  .map((m) => ({
    monstro: m,
    ndValor: parsearNdBestiario(m.nd),
    tipoNorm: (m.tipo || '').trim().toLowerCase(),
    livrosNorm: getLivrosFonteMonstro(m).map((l) => l.toLowerCase()),
    buscaNorm: normalizarTexto(`${m.nome} ${m.tipo} ${m.tamanho} nd ${m.nd}`),
  }));

export const CompendioModal: React.FC<Props> = ({
  visivel,
  onFechar,
  abaInicial = 'talentos',
  nivelFiltroInicial = null,
  categoriaInicial = 'Combate',
  tipoEquipamentoInicial,
  fichaAtual,
  onAtualizarFichaAtual,
  onAdicionarTalentoAFicha,
  onAdicionarMagiaAFicha,
  onAplicarRacaAFicha,
  onAplicarClasseAFicha,
  onAdicionarEquipamentoAFicha,
  onAdicionarManobraAFicha,
  todasFichas = [],
  onAdicionarItemParaFichaEspecifica,
  onAdicionarMonstroASessao,
  onClonarMonstroParaMeusMonstros,
  standalone = false,
}) => {
  const { colors: COLORS, temaMeta, abrirSeletorTema } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { width: larguraTela } = useWindowDimensions();
  const ehMobileCompacto = Platform.OS !== 'web' || larguraTela < 768;
  const [abaAtiva, setAbaAtiva] = useState<AbaCompendio>(abaInicial);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [filtrosVisiveis, setFiltrosVisiveis] = useState(!ehMobileCompacto);
  const ultimoScrollYRef = React.useRef(0);

  // Debounce na busca para digitação suave no teclado do celular
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setBuscaDebounced(busca);
    }, 150);
    return () => clearTimeout(timer);
  }, [busca]);

  // Filtros de Talentos (filtro obrigatório)
  const [categoriaSel, setCategoriaSel] = useState<CategoriaTalento>(
    categoriaInicial && categoriaInicial !== 'Todas'
      ? categoriaInicial
      : CATEGORIAS_TALENTO_COMPENDIO[0]
  );
  const [apenasRequisitosCumpridos, setApenasRequisitosCumpridos] = useState(false);
  const [talentoDetalheModal, setTalentoDetalheModal] = useState<TalentoData | null>(null);

  // Filtros de Magias (nível obrigatório)
  const [nivelSel, setNivelSel] = useState<number>(
    nivelFiltroInicial !== null && nivelFiltroInicial !== undefined ? nivelFiltroInicial : 0
  );
  const [tipoMagiaSel, setTipoMagiaSel] = useState<'Todas' | 'Arcana' | 'Divina'>('Todas');
  const [escolaSel, setEscolaSel] = useState<string>('Todas');

  // Filtros de Classes
  const [tipoClasseSel, setTipoClasseSel] = useState<'Todas' | 'Basica' | 'Prestigio'>('Todas');
  const [manualClassePaiSel, setManualClassePaiSel] = useState<string>('Todos');
  const [manualClasseSel, setManualClasseSel] = useState<string>('Todos');

  // Filtros de Equipamentos (filtro obrigatório)
  const [tipoEquipSel, setTipoEquipSel] = useState<TipoEquipamento>(
    tipoEquipamentoInicial ?? TIPOS_EQUIPAMENTO_COMPENDIO[0]
  );
  const [categoriaArmaSel, setCategoriaArmaSel] = useState<CategoriaArmaFiltro>('Todas');
  const [empunhaduraArmaSel, setEmpunhaduraArmaSel] = useState<EmpunhaduraArmaFiltro>('Todas');
  const [categoriaArmaduraSel, setCategoriaArmaduraSel] = useState<CategoriaArmaduraEscudoFiltro>('Todas');

  // Filtros de Manobras (Posturas e Golpes)
  const [tipoManobraSel, setTipoManobraSel] = useState<'Todas' | 'Postura' | 'Golpe Marcial'>('Todas');

  // Filtros de Bestiário
  const [tipoCriaturaSel, setTipoCriaturaSel] = useState<string>('Todos');
  const [manualBestiarioPaiSel, setManualBestiarioPaiSel] = useState<string>('Todos');
  const [manualBestiarioSel, setManualBestiarioSel] = useState<string>('Todos');
  const [ndFaixaSel, setNdFaixaSel] = useState<FaixaNdBestiario>('Todos');
  const [ordemBestiario, setOrdemBestiario] = useState<OrdemBestiario>('nome');
  const [feedbackBestiario, setFeedbackBestiario] = useState<Record<string, string>>({});

  const gruposManuaisClasses = useMemo(() => agruparManuaisPorVolume(MANUAIS_CLASSES), []);
  const gruposManuaisBestiario = useMemo(() => agruparManuaisPorVolume(MANUAIS_BESTIARIO), []);

  const grupoManualClasseAtual = useMemo(
    () => gruposManuaisClasses.find((g) => g.pai === manualClassePaiSel) ?? null,
    [gruposManuaisClasses, manualClassePaiSel]
  );
  const grupoManualBestiarioAtual = useMemo(
    () => gruposManuaisBestiario.find((g) => g.pai === manualBestiarioPaiSel) ?? null,
    [gruposManuaisBestiario, manualBestiarioPaiSel]
  );

  const trocarAba = (novaAba: AbaCompendio) => {
    ultimoScrollYRef.current = 0;
    setFiltrosVisiveis(!ehMobileCompacto);
    React.startTransition(() => {
      setAbaAtiva(novaAba);
    });
  };

  const handleScrollLista = React.useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!ehMobileCompacto) return;
      const y = e.nativeEvent.contentOffset.y;
      const dy = y - ultimoScrollYRef.current;
      ultimoScrollYRef.current = y;
      if (y > 40 && dy > 8) {
        setFiltrosVisiveis((prev) => (prev ? false : prev));
      } else if (y <= 10) {
        setFiltrosVisiveis((prev) => (!prev ? true : prev));
      }
    },
    [ehMobileCompacto]
  );

  // Filtros de Regras (2 níveis: grupo macro -> subcategoria)
  const [grupoRegraSel, setGrupoRegraSel] = useState<GrupoRegraId>(GRUPOS_REGRA[0].id);
  const [tipoRegraSel, setTipoRegraSel] = useState<TipoRegraCompendio>(
    GRUPOS_REGRA[0].tipos[0]
  );
  const [bonusArmaMagicaSel, setBonusArmaMagicaSel] = useState<string>('Todos');

  const grupoRegraAtual = useMemo(
    () => GRUPOS_REGRA.find((g) => g.id === grupoRegraSel) ?? GRUPOS_REGRA[0],
    [grupoRegraSel]
  );

  const selecionarGrupoRegra = (grupoId: GrupoRegraId) => {
    setGrupoRegraSel(grupoId);
    const grupo = GRUPOS_REGRA.find((g) => g.id === grupoId);
    if (grupo && !grupo.tipos.includes(tipoRegraSel)) {
      setTipoRegraSel(grupo.tipos[0]);
    }
  };

  // Controle de cards expandidos
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});

  // Modal para escolher personagem caso estejamos na tela geral
  const [itemParaAdicionar, setItemParaAdicionar] = useState<ItemCompendio | null>(null);
  // Modal dedicado de ficha/detalhes completos organizados
  const [itemDetalheModal, setItemDetalheModal] = useState<ItemDetalheCompendio | null>(null);

  // Atualiza estado ao abrir com valores iniciais se mudarem
  React.useEffect(() => {
    if (visivel) {
      setAbaAtiva(abaInicial);
      if (nivelFiltroInicial !== null && nivelFiltroInicial !== undefined) {
        setNivelSel(nivelFiltroInicial);
      } else {
        setNivelSel(0);
      }
      if (categoriaInicial && categoriaInicial !== 'Todas') {
        setCategoriaSel(categoriaInicial);
      } else {
        setCategoriaSel(CATEGORIAS_TALENTO_COMPENDIO[0]);
      }
      if (tipoEquipamentoInicial) {
        setTipoEquipSel(tipoEquipamentoInicial);
        setCategoriaArmaSel('Todas');
        setEmpunhaduraArmaSel('Todas');
        setCategoriaArmaduraSel('Todas');
      }
    }
  }, [visivel, abaInicial, nivelFiltroInicial, categoriaInicial, tipoEquipamentoInicial]);

  const alternarExpandido = (id: string) => {
    setExpandidos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Listas filtradas com proteção quando invisível e busca com debounce
  const talentosFiltrados = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'talentos') return [];
    let lista = filtrarTalentos({ termo: buscaDebounced, categoria: categoriaSel });
    if (apenasRequisitosCumpridos && fichaAtual) {
      lista = lista.filter((t) => verificarPreRequisitosCumpridos(fichaAtual, t).cumpre);
    }
    return lista;
  }, [visivel, standalone, abaAtiva, buscaDebounced, categoriaSel, apenasRequisitosCumpridos, fichaAtual]);

  const magiasFiltradas = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'magias') return [];
    return filtrarMagias({
      termo: buscaDebounced,
      nivel: nivelSel,
      tipo: tipoMagiaSel,
      escola: escolaSel,
    });
  }, [visivel, standalone, abaAtiva, buscaDebounced, nivelSel, tipoMagiaSel, escolaSel]);

  const racasFiltradas = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'racas') return [];
    return filtrarRacas(buscaDebounced);
  }, [visivel, standalone, abaAtiva, buscaDebounced]);

  const classesFiltradas = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'classes') return [];
    if (manualClasseSel !== 'Todos') {
      return filtrarClasses(buscaDebounced, tipoClasseSel, manualClasseSel);
    }
    const base = filtrarClasses(buscaDebounced, tipoClasseSel, 'Todos');
    if (manualClassePaiSel === 'Todos' || !grupoManualClasseAtual) {
      return base;
    }
    const alvosNorm = grupoManualClasseAtual.subdivisoes.map((s) => normalizarTexto(s.valor));
    return base.filter((c) => {
      const livroNorm = normalizarTexto(c.livroFonte || '');
      return alvosNorm.some((alvo) => livroNorm.includes(alvo));
    });
  }, [
    visivel,
    standalone,
    abaAtiva,
    buscaDebounced,
    tipoClasseSel,
    manualClassePaiSel,
    manualClasseSel,
    grupoManualClasseAtual,
  ]);

  const equipamentosFiltrados = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'equipamentos') return [];
    return filtrarEquipamentos(buscaDebounced, tipoEquipSel, {
      categoriaArma: categoriaArmaSel,
      empunhaduraArma: empunhaduraArmaSel,
      categoriaArmadura: categoriaArmaduraSel,
    });
  }, [
    visivel,
    standalone,
    abaAtiva,
    buscaDebounced,
    tipoEquipSel,
    categoriaArmaSel,
    empunhaduraArmaSel,
    categoriaArmaduraSel,
  ]);

  const manobrasFiltradas = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'manobras') return [];
    return filtrarManobras(buscaDebounced, tipoManobraSel);
  }, [visivel, standalone, abaAtiva, buscaDebounced, tipoManobraSel]);

  const regrasFiltradas = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'regras') return [];
    return filtrarRegras(buscaDebounced, tipoRegraSel, bonusArmaMagicaSel);
  }, [visivel, standalone, abaAtiva, buscaDebounced, tipoRegraSel, bonusArmaMagicaSel]);

  const bestiarioFiltrado = useMemo(() => {
    if ((!visivel && !standalone) || abaAtiva !== 'bestiario') return [];
    const termoNorm = normalizarTexto(buscaDebounced);
    const tipoAlvo = tipoCriaturaSel.trim().toLowerCase();
    const manualAlvo = manualBestiarioSel.trim().toLowerCase();
    const alvosPai =
      manualBestiarioSel === 'Todos' && manualBestiarioPaiSel !== 'Todos' && grupoManualBestiarioAtual
        ? grupoManualBestiarioAtual.subdivisoes.map((s) => s.valor.toLowerCase())
        : null;

    const res: { monstro: MonstroData; ndValor: number }[] = [];
    for (let i = 0; i < bestiarioIndexado.length; i++) {
      const { monstro, ndValor, tipoNorm, livrosNorm, buscaNorm } = bestiarioIndexado[i];
      if (tipoCriaturaSel !== 'Todos' && !tipoNorm.includes(tipoAlvo)) continue;
      if (manualBestiarioSel !== 'Todos') {
        if (!livrosNorm.includes(manualAlvo)) continue;
      } else if (alvosPai) {
        if (!livrosNorm.some((l) => alvosPai.includes(l))) continue;
      }
      if (ndFaixaSel === 'menor_1' && ndValor >= 1) continue;
      if (ndFaixaSel === '1_4' && (ndValor < 1 || ndValor > 4)) continue;
      if (ndFaixaSel === '5_10' && (ndValor < 5 || ndValor > 10)) continue;
      if (ndFaixaSel === '11_15' && (ndValor < 11 || ndValor > 15)) continue;
      if (ndFaixaSel === '16_20' && (ndValor < 16 || ndValor > 20)) continue;
      if (ndFaixaSel === '21_mais' && ndValor < 21) continue;
      if (termoNorm && !buscaNorm.includes(termoNorm)) continue;
      res.push({ monstro, ndValor });
    }
    if (ordemBestiario === 'nd_asc') {
      res.sort((a, b) => a.ndValor - b.ndValor);
    } else if (ordemBestiario === 'nd_desc') {
      res.sort((a, b) => b.ndValor - a.ndValor);
    }
    return res.map((r) => r.monstro);
  }, [
    visivel,
    standalone,
    abaAtiva,
    buscaDebounced,
    tipoCriaturaSel,
    manualBestiarioPaiSel,
    manualBestiarioSel,
    grupoManualBestiarioAtual,
    ndFaixaSel,
    ordemBestiario,
  ]);

  const fichaEfetiva = fichaAtual || (todasFichas.length === 1 ? todasFichas[0] : null);
  const podeAdicionarAFicha = Boolean(
    fichaAtual || (onAdicionarItemParaFichaEspecifica && todasFichas.length > 0)
  );

  const handleCliqueAdicionar = (
    tipo: 'talento' | 'magia' | 'raca' | 'classe' | 'equipamento' | 'manobra',
    item: TalentoData | MagiaData | RacaData | ClasseData | EquipamentoData | PosturaData | GolpeMarcialData
  ) => {
    const jaPossui = estaNaListaFicha(tipo, item.nome);
    const alvo = fichaEfetiva;

    // Se já possui o item na ficha, o clique alterna e remove o item, voltando o botão para adicionar
    if (jaPossui && alvo) {
      const nomeNorm = item.nome.trim().toLowerCase();
      const limpo = (s: string) => s.replace(/\s*\[.*?\]/g, '').trim().toLowerCase();
      const nomeLimpo = limpo(item.nome);

      let novaFicha = { ...alvo };
      if (tipo === 'talento') {
        novaFicha.talentos = (novaFicha.talentos || []).filter(
          (t) => limpo(t.nome) !== nomeLimpo && t.nome.trim().toLowerCase() !== nomeNorm
        );
      } else if (tipo === 'magia') {
        novaFicha.magias = (novaFicha.magias || []).filter(
          (m) => limpo(m.nome) !== nomeLimpo && m.nome.trim().toLowerCase() !== nomeNorm
        );
      } else if (tipo === 'manobra') {
        const manobrasAtuais = Array.isArray(novaFicha.manobras) ? novaFicha.manobras : [];
        novaFicha.manobras = manobrasAtuais.filter(
          (m) => limpo(m.nome) !== nomeLimpo && m.nome.trim().toLowerCase() !== nomeNorm
        );
      } else if (tipo === 'equipamento') {
        novaFicha.armas = (novaFicha.armas || []).filter(
          (a) => limpo(a.nome) !== nomeLimpo && a.nome.trim().toLowerCase() !== nomeNorm
        );
        novaFicha.armaduras = (novaFicha.armaduras || []).filter(
          (a) => limpo(a.nome) !== nomeLimpo && a.nome.trim().toLowerCase() !== nomeNorm
        );
        novaFicha.itensGerais = (novaFicha.itensGerais || []).filter(
          (i) => limpo(i.nome) !== nomeLimpo && i.nome.trim().toLowerCase() !== nomeNorm
        );
      } else if (tipo === 'classe') {
        const classesRestantes = obterClassesFicha(novaFicha).filter(
          (c) => limpo(c.nome) !== nomeLimpo && c.nome.trim().toLowerCase() !== nomeNorm
        );
        const habsRestantes = sincronizarHabilidadesClassePorNivel(
          novaFicha.habilidadesClasse || [],
          item as ClasseData,
          0
        );
        novaFicha = sincronizarTalentosIniciaisDeClasse({
          ...atualizarClassesFicha(novaFicha, classesRestantes),
          classe: classesRestantes.length === 0 ? '' : atualizarClassesFicha(novaFicha, classesRestantes).classe,
          habilidadesClasse: habsRestantes,
        });
      }

      if (onAtualizarFichaAtual) {
        onAtualizarFichaAtual(novaFicha);
        return;
      } else if (onAdicionarItemParaFichaEspecifica) {
        onAdicionarItemParaFichaEspecifica(alvo.id, tipo, item);
        return;
      }
    }

    if (fichaAtual) {
      if (tipo === 'talento') {
        if (onAdicionarTalentoAFicha) {
          onAdicionarTalentoAFicha(item as TalentoData);
          return;
        } else if (onAtualizarFichaAtual) {
          const novo = converterTalentoParaItem(item as TalentoData);
          onAtualizarFichaAtual({ ...fichaAtual, talentos: [...fichaAtual.talentos, novo] });
          return;
        }
      } else if (tipo === 'magia') {
        if (onAdicionarMagiaAFicha) {
          onAdicionarMagiaAFicha(item as MagiaData);
          return;
        } else if (onAtualizarFichaAtual) {
          const nova = converterMagiaParaItem(item as MagiaData);
          onAtualizarFichaAtual({ ...fichaAtual, magias: [...fichaAtual.magias, nova] });
          return;
        }
      } else if (tipo === 'raca') {
        if (onAplicarRacaAFicha) {
          onAplicarRacaAFicha(item as RacaData);
          return;
        } else if (onAtualizarFichaAtual) {
          const r = item as RacaData;
          const novosTracos: HabilidadeOuTalento[] = (r.tracosRaciais || []).map((t) => ({
            id: gerarId(),
            nome: `${t.nome} (${r.nome})`,
            descricao: t.descricao,
          }));
          onAtualizarFichaAtual({
            ...fichaAtual,
            raca: r.nome,
            tamanho: r.tamanho,
            deslocamento: `${r.deslocamento}m`,
            habilidadesRaca: [...fichaAtual.habilidadesRaca, ...novosTracos],
          });
          return;
        }
      } else if (tipo === 'classe') {
        if (onAplicarClasseAFicha) {
          onAplicarClasseAFicha(item as ClasseData);
          return;
        } else if (onAtualizarFichaAtual) {
          onAtualizarFichaAtual(
            sincronizarTalentosIniciaisDeClasse(aplicarClasseNaFicha(fichaAtual, item as ClasseData))
          );
          return;
        }
      } else if (tipo === 'equipamento') {
        if (onAdicionarEquipamentoAFicha) {
          onAdicionarEquipamentoAFicha(item as EquipamentoData);
          return;
        } else if (onAtualizarFichaAtual) {
          const eq = item as EquipamentoData;
          if (isEquipamentoArma(eq)) {
            const novaArma = converterArmaParaItem(eq);
            onAtualizarFichaAtual({ ...fichaAtual, armas: [...fichaAtual.armas, novaArma] });
          } else if (isEquipamentoArmaduraOuEscudo(eq)) {
            const novaArmadura = converterArmaduraParaItem(eq);
            onAtualizarFichaAtual({ ...fichaAtual, armaduras: [...fichaAtual.armaduras, novaArmadura] });
          } else {
            const novoItem = converterItemGeralParaItem(eq);
            onAtualizarFichaAtual({ ...fichaAtual, itensGerais: [...fichaAtual.itensGerais, novoItem] });
          }
          return;
        }
      } else if (tipo === 'manobra') {
        if (onAdicionarManobraAFicha) {
          onAdicionarManobraAFicha(item as PosturaData | GolpeMarcialData);
          return;
        } else if (onAtualizarFichaAtual) {
          const nova = converterManobraParaItem(item as PosturaData | GolpeMarcialData);
          const manobrasAtuais = Array.isArray(fichaAtual.manobras) ? fichaAtual.manobras : [];
          onAtualizarFichaAtual({ ...fichaAtual, manobras: [...manobrasAtuais, nova] });
          return;
        }
      }
      if (onAdicionarItemParaFichaEspecifica) {
        onAdicionarItemParaFichaEspecifica(fichaAtual.id, tipo, item);
      }
    } else if (todasFichas.length === 1 && onAdicionarItemParaFichaEspecifica) {
      onAdicionarItemParaFichaEspecifica(todasFichas[0].id, tipo, item);
    } else if (todasFichas.length > 1) {
      setItemParaAdicionar({ tipo, dado: item } as ItemCompendio);
    }
  };

  const confirmarAdicaoParaFicha = (fichaId: string) => {
    if (itemParaAdicionar && onAdicionarItemParaFichaEspecifica) {
      onAdicionarItemParaFichaEspecifica(
        fichaId,
        itemParaAdicionar.tipo,
        itemParaAdicionar.dado
      );
    }
    setItemParaAdicionar(null);
  };

  // Mapeamento em Sets pré-calculado para busca O(1) instantânea (elimina gargalo de rolagem e renders múltiplos)
  const setsFicha = useMemo(() => {
    if (!fichaEfetiva) return null;
    const limpo = (s: string) => s.replace(/\s*\[.*?\]/g, '').trim().toLowerCase();

    const talentosSet = new Set<string>();
    (fichaEfetiva.talentos || []).forEach((t) => {
      talentosSet.add(t.nome.trim().toLowerCase());
      talentosSet.add(limpo(t.nome));
    });

    const magiasSet = new Set<string>();
    (fichaEfetiva.magias || []).forEach((m) => {
      magiasSet.add(m.nome.trim().toLowerCase());
      magiasSet.add(limpo(m.nome));
    });

    const racaSet = new Set<string>();
    if (fichaEfetiva.raca) {
      racaSet.add(fichaEfetiva.raca.trim().toLowerCase());
      racaSet.add(limpo(fichaEfetiva.raca));
    }

    const classesSet = new Set<string>();
    if (fichaEfetiva.classe) {
      classesSet.add(fichaEfetiva.classe.trim().toLowerCase());
      classesSet.add(limpo(fichaEfetiva.classe));
    }
    obterClassesFicha(fichaEfetiva).forEach((c) => {
      classesSet.add(c.nome.trim().toLowerCase());
      classesSet.add(limpo(c.nome));
    });

    const manobrasSet = new Set<string>();
    if (Array.isArray(fichaEfetiva.manobras)) {
      fichaEfetiva.manobras.forEach((m) => {
        manobrasSet.add(m.nome.trim().toLowerCase());
        manobrasSet.add(limpo(m.nome));
      });
    }

    const equipSet = new Set<string>();
    (fichaEfetiva.armas || []).forEach((a) => {
      equipSet.add(a.nome.trim().toLowerCase());
      equipSet.add(limpo(a.nome));
    });
    (fichaEfetiva.armaduras || []).forEach((a) => {
      equipSet.add(a.nome.trim().toLowerCase());
      equipSet.add(limpo(a.nome));
    });
    (fichaEfetiva.itensGerais || []).forEach((i) => {
      equipSet.add(i.nome.trim().toLowerCase());
      equipSet.add(limpo(i.nome));
    });

    return { talentosSet, magiasSet, racaSet, classesSet, manobrasSet, equipSet };
  }, [fichaEfetiva]);

  // Checa em tempo O(1) se o item já está na ficha atual
  const estaNaListaFicha = (
    tipo: 'talento' | 'magia' | 'raca' | 'classe' | 'equipamento' | 'manobra',
    nome: string
  ): boolean => {
    if (!setsFicha) return false;
    const nomeNorm = nome.trim().toLowerCase();
    const limpo = (s: string) => s.replace(/\s*\[.*?\]/g, '').trim().toLowerCase();
    const nomeLimpo = limpo(nome);

    switch (tipo) {
      case 'talento':
        return setsFicha.talentosSet.has(nomeNorm) || setsFicha.talentosSet.has(nomeLimpo);
      case 'magia':
        return setsFicha.magiasSet.has(nomeNorm) || setsFicha.magiasSet.has(nomeLimpo);
      case 'raca':
        return setsFicha.racaSet.has(nomeNorm) || setsFicha.racaSet.has(nomeLimpo);
      case 'classe':
        return setsFicha.classesSet.has(nomeNorm) || setsFicha.classesSet.has(nomeLimpo);
      case 'manobra':
        return setsFicha.manobrasSet.has(nomeNorm) || setsFicha.manobrasSet.has(nomeLimpo);
      default:
        return setsFicha.equipSet.has(nomeNorm) || setsFicha.equipSet.has(nomeLimpo);
    }
  };

  const obterPlaceholderBusca = () => {
    switch (abaAtiva) {
      case 'talentos':
        return 'Buscar talento por nome...';
      case 'magias':
        return 'Buscar magia por nome...';
      case 'racas':
        return 'Buscar raça por nome...';
      case 'classes':
        return 'Buscar classe por nome...';
      case 'equipamentos':
        return 'Buscar equipamento por nome...';
      case 'manobras':
        return 'Buscar manobra por nome...';
      case 'regras':
        return 'Buscar regra por nome...';
      case 'bestiario':
        return 'Buscar monstro por nome, tipo ou ND...';
    }
  };

  const obterContadorTexto = () => {
    switch (abaAtiva) {
      case 'talentos':
        return `${talentosFiltrados.length} talentos encontrados`;
      case 'magias':
        return `${magiasFiltradas.length} magias encontradas`;
      case 'racas':
        return `${racasFiltradas.length} raças encontradas`;
      case 'classes':
        return `${classesFiltradas.length} classes encontradas`;
      case 'equipamentos':
        return `${equipamentosFiltrados.length} equipamentos encontrados`;
      case 'manobras':
        return `${manobrasFiltradas.length} manobras encontradas`;
      case 'regras':
        return `${regrasFiltradas.length} regras encontradas`;
      case 'bestiario':
        return `${bestiarioFiltrado.length} monstros encontrados`;
    }
  };

  const renderChipsRow = (children: React.ReactNode, extraStyle?: any) =>
    ehMobileCompacto ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.chipsScroll, extraStyle]}
      >
        {children}
      </ScrollView>
    ) : (
      <View style={[styles.chipsWrap, extraStyle]}>{children}</View>
    );

  // Se o modal estiver fechado e não for janela separada, desmonta a árvore interna para liberar memória RAM e CPU do celular
  if (!visivel && !standalone) {
    return null;
  }

  const abasConfig: { id: AbaCompendio; rotulo: string }[] = [
    { id: 'talentos', rotulo: `Talentos (${talentos.length})` },
    { id: 'magias', rotulo: `Magias (${magias.length})` },
    { id: 'racas', rotulo: `Raças (${racas.length})` },
    { id: 'classes', rotulo: `Classes (${classes.length})` },
    { id: 'equipamentos', rotulo: `Equipamentos (${equipamentos.length})` },
    { id: 'manobras', rotulo: `Manobras (${posturas.length + golpesMarciais.length})` },
    { id: 'regras', rotulo: `Regras (${todasRegras.length})` },
    { id: 'bestiario', rotulo: `Bestiário (${bestiarioOficial.length})` },
  ];

  const tabsBotoes = abasConfig.map((aba) => (
    <TouchableOpacity
      key={aba.id}
      style={[styles.tabBtn, abaAtiva === aba.id && styles.tabBtnAtivo]}
      onPress={() => trocarAba(aba.id)}
    >
      <Text
        style={[
          styles.tabBtnText,
          abaAtiva === aba.id && styles.tabBtnTextAtivo,
        ]}
      >
        {aba.rotulo}
      </Text>
    </TouchableOpacity>
  ));

  const conteudoCompendio = (
    <SafeAreaView style={styles.container}>
      <View style={styles.innerContainer}>
          {/* Top Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.headerTitle}>Compêndio de Regras</Text>
              {(!ehMobileCompacto || Boolean(fichaAtual)) && (
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {fichaAtual
                    ? `Adicionando à ficha: ${fichaAtual.nomePersonagem || 'Personagem'}`
                    : 'Consulta de Talentos, Magias, Raças, Classes e Equipamentos'}
                </Text>
              )}
            </View>
            <View style={styles.headerActionsRow}>
              <TouchableOpacity
                style={styles.btnDestacar}
                onPress={abrirSeletorTema}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Alterar Tema (${temaMeta.nome})`}
              >
                <Text style={styles.btnDestacarText}>🎨</Text>
              </TouchableOpacity>
              {!standalone && Platform.OS === 'web' && (
                <TouchableOpacity
                  style={styles.btnDestacar}
                  onPress={abrirCompendioEmJanelaSeparada}
                  activeOpacity={0.8}
                  accessibilityLabel="Abrir em Nova Janela Separada"
                >
                  <Text style={styles.btnDestacarText}>🗗 Nova Janela</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.btnFechar} onPress={onFechar}>
                <Text style={styles.btnFecharText}>{standalone ? '✕ Fechar Janela' : '✕ Fechar'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Abas Superiores: rolagem horizontal compacta no mobile, wrap no desktop */}
          <View style={styles.tabsWrapper}>
            {ehMobileCompacto ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.tabsRowScroll}
              >
                {tabsBotoes}
              </ScrollView>
            ) : (
              <View style={styles.tabsRow}>{tabsBotoes}</View>
            )}
          </View>

          {/* Barra de Busca */}
          <View style={styles.buscaWrap}>
            <TextInput
              style={styles.buscaInput}
              placeholder={obterPlaceholderBusca()}
              placeholderTextColor={COLORS.textSecondary}
              value={busca}
              onChangeText={setBusca}
              autoCorrect={false}
            />
            {busca.length > 0 && (
              <TouchableOpacity
                style={styles.btnLimparBusca}
                onPress={() => {
                  setBusca('');
                  setBuscaDebounced('');
                }}
              >
                <Text style={styles.btnLimparBuscaText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Barra de Filtros Contextuais (no mobile usa rolagem horizontal e oculta ao rolar a lista) */}
          {filtrosVisiveis && abaAtiva === 'talentos' && (
            <View style={styles.filtrosContainer}>
              {renderChipsRow(
                CATEGORIAS_TALENTO_COMPENDIO.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.chip, categoriaSel === cat && styles.chipAtivo]}
                    onPress={() => setCategoriaSel(cat)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        categoriaSel === cat && styles.chipTextAtivo,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))
              )}

              {/* Filtro inteligente de Pré-requisitos cumpridos pelo personagem atual */}
              {fichaAtual && (
                <View style={styles.filtroPersonagemRow}>
                  <TouchableOpacity
                    style={[
                      styles.btnFiltroPreReq,
                      apenasRequisitosCumpridos && styles.btnFiltroPreReqAtivo,
                    ]}
                    onPress={() => setApenasRequisitosCumpridos(!apenasRequisitosCumpridos)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.btnFiltroPreReqText,
                        apenasRequisitosCumpridos && styles.btnFiltroPreReqTextAtivo,
                      ]}
                    >
                      {apenasRequisitosCumpridos
                        ? `🎯 Mostrando apenas talentos disponíveis para ${fichaAtual.nomePersonagem?.trim() || 'meu personagem'}`
                        : `🎯 Filtrar apenas talentos disponíveis para ${fichaAtual.nomePersonagem?.trim() || 'meu personagem'}`}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {filtrosVisiveis && abaAtiva === 'magias' && (
            <View style={styles.filtrosContainer}>
              <View style={styles.magiaFiltrosCol}>
                {renderChipsRow(
                  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => (
                    <TouchableOpacity
                      key={lvl}
                      style={[styles.chip, nivelSel === lvl && styles.chipAtivo]}
                      onPress={() => setNivelSel(lvl)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          nivelSel === lvl && styles.chipTextAtivo,
                        ]}
                      >
                        {lvl === 0 ? 'Nível 0' : `${lvl}º Nível`}
                      </Text>
                    </TouchableOpacity>
                  ))
                )}

                {renderChipsRow(
                  <>
                    {(['Todas', 'Arcana', 'Divina'] as const).map((tipo) => (
                      <TouchableOpacity
                        key={tipo}
                        style={[
                          styles.chip,
                          tipoMagiaSel === tipo && styles.chipAtivo,
                        ]}
                        onPress={() => setTipoMagiaSel(tipo)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            tipoMagiaSel === tipo && styles.chipTextAtivo,
                          ]}
                        >
                          {tipo === 'Todas' ? 'Arcana / Divina' : tipo}
                        </Text>
                      </TouchableOpacity>
                    ))}

                    <View style={styles.divisorVertical} />

                    {ESCOLAS_MAGIA.map((esc) => (
                      <TouchableOpacity
                        key={esc}
                        style={[styles.chip, escolaSel === esc && styles.chipAtivo]}
                        onPress={() => setEscolaSel(esc)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            escolaSel === esc && styles.chipTextAtivo,
                          ]}
                        >
                          {esc}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </>,
                  { marginTop: 6 }
                )}
              </View>
            </View>
          )}

          {filtrosVisiveis && abaAtiva === 'classes' && (
            <View style={styles.filtrosContainer}>
              {renderChipsRow(
                (
                  [
                    { valor: 'Todas', rotulo: 'Todas as Classes' },
                    { valor: 'Basica', rotulo: 'Classes Básicas' },
                    { valor: 'Prestigio', rotulo: 'Classes de Prestígio' },
                  ] as const
                ).map((t) => (
                  <TouchableOpacity
                    key={t.valor}
                    style={[
                      styles.chip,
                      tipoClasseSel === t.valor && styles.chipAtivo,
                    ]}
                    onPress={() => setTipoClasseSel(t.valor)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        tipoClasseSel === t.valor && styles.chipTextAtivo,
                      ]}
                    >
                      {t.rotulo}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
              {renderChipsRow(
                <>
                  <TouchableOpacity
                    key="classe_pai_Todos"
                    style={[
                      styles.chip,
                      manualClassePaiSel === 'Todos' && styles.chipAtivo,
                    ]}
                    onPress={() => {
                      setManualClassePaiSel('Todos');
                      setManualClasseSel('Todos');
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        manualClassePaiSel === 'Todos' && styles.chipTextAtivo,
                      ]}
                    >
                      Todos os Manuais
                    </Text>
                  </TouchableOpacity>
                  {gruposManuaisClasses.map((grupo) => (
                    <TouchableOpacity
                      key={`classe_pai_${grupo.pai}`}
                      style={[
                        styles.chip,
                        manualClassePaiSel === grupo.pai && styles.chipAtivo,
                      ]}
                      onPress={() => {
                        setManualClassePaiSel(grupo.pai);
                        setManualClasseSel(
                          grupo.subdivisoes.length === 1 ? grupo.subdivisoes[0].valor : 'Todos'
                        );
                      }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          manualClassePaiSel === grupo.pai && styles.chipTextAtivo,
                        ]}
                      >
                        {grupo.rotulo}
                        {grupo.subdivisoes.length > 1 ? ` (${grupo.subdivisoes.length})` : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>,
                { marginTop: 6 }
              )}
              {grupoManualClasseAtual && grupoManualClasseAtual.subdivisoes.length > 1 &&
                renderChipsRow(
                  <>
                    <TouchableOpacity
                      key="classe_sub_Todos"
                      style={[
                        styles.chip,
                        manualClasseSel === 'Todos' && styles.chipAtivo,
                      ]}
                      onPress={() => setManualClasseSel('Todos')}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          manualClasseSel === 'Todos' && styles.chipTextAtivo,
                        ]}
                      >
                        Todos ({grupoManualClasseAtual.rotulo})
                      </Text>
                    </TouchableOpacity>
                    {grupoManualClasseAtual.subdivisoes.map((sub) => (
                      <TouchableOpacity
                        key={`classe_sub_${sub.valor}`}
                        style={[
                          styles.chip,
                          manualClasseSel === sub.valor && styles.chipAtivo,
                        ]}
                        onPress={() => setManualClasseSel(sub.valor)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            manualClasseSel === sub.valor && styles.chipTextAtivo,
                          ]}
                        >
                          {sub.rotulo}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </>,
                  styles.subfiltrosRow
                )}
              {renderChipsRow(
                <>
                  {(
                    [
                      { valor: 'nome', rotulo: 'Nome (A–Z)' },
                      { valor: 'nd_asc', rotulo: 'ND ↑' },
                      { valor: 'nd_desc', rotulo: 'ND ↓' },
                    ] as const
                  ).map((ord) => (
                    <TouchableOpacity
                      key={`comp_ordem_${ord.valor}`}
                      style={[
                        styles.chip,
                        ordemBestiario === ord.valor && styles.chipAtivo,
                      ]}
                      onPress={() => setOrdemBestiario(ord.valor)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          ordemBestiario === ord.valor && styles.chipTextAtivo,
                        ]}
                      >
                        {ord.rotulo}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  <View style={styles.divisorVertical} />

                  {FAIXAS_ND_BESTIARIO.map((faixa) => (
                    <TouchableOpacity
                      key={`comp_nd_${faixa.valor}`}
                      style={[
                        styles.chip,
                        ndFaixaSel === faixa.valor && styles.chipAtivo,
                      ]}
                      onPress={() => setNdFaixaSel(faixa.valor)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          ndFaixaSel === faixa.valor && styles.chipTextAtivo,
                        ]}
                      >
                        {faixa.rotulo}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>,
                { marginTop: 6 }
              )}
            </View>
          )}

          {filtrosVisiveis && abaAtiva === 'equipamentos' && (
            <View style={styles.filtrosContainer}>
              {renderChipsRow(
                TIPOS_EQUIPAMENTO_COMPENDIO.map((tipo) => (
                  <TouchableOpacity
                    key={tipo}
                    style={[
                      styles.chip,
                      tipoEquipSel === tipo && styles.chipAtivo,
                    ]}
                    onPress={() => {
                      setTipoEquipSel(tipo);
                      setCategoriaArmaSel('Todas');
                      setEmpunhaduraArmaSel('Todas');
                      setCategoriaArmaduraSel('Todas');
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        tipoEquipSel === tipo && styles.chipTextAtivo,
                      ]}
                    >
                      {tipo}
                    </Text>
                  </TouchableOpacity>
                ))
              )}

              {tipoEquipSel === 'Arma' && (
                <>
                  {renderChipsRow(
                    CATEGORIAS_ARMA.map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        style={[
                          styles.chip,
                          categoriaArmaSel === cat && styles.chipAtivo,
                        ]}
                        onPress={() => setCategoriaArmaSel(cat)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            categoriaArmaSel === cat && styles.chipTextAtivo,
                          ]}
                        >
                          {cat === 'Todas' ? 'Todos os Tipos' : cat}
                        </Text>
                      </TouchableOpacity>
                    )),
                    { marginTop: 6 }
                  )}

                  {renderChipsRow(
                    EMPUNHADURAS_ARMA.map((emp) => (
                      <TouchableOpacity
                        key={emp}
                        style={[
                          styles.chip,
                          empunhaduraArmaSel === emp && styles.chipAtivo,
                        ]}
                        onPress={() => setEmpunhaduraArmaSel(emp)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            empunhaduraArmaSel === emp && styles.chipTextAtivo,
                          ]}
                        >
                          {emp === 'Todas' ? 'Qualquer Empunhadura' : emp}
                        </Text>
                      </TouchableOpacity>
                    )),
                    { marginTop: 6 }
                  )}
                </>
              )}

              {(tipoEquipSel === 'Armadura' || tipoEquipSel === 'Escudo') &&
                renderChipsRow(
                  CATEGORIAS_ARMADURA_ESCUDO.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.chip,
                        categoriaArmaduraSel === cat && styles.chipAtivo,
                      ]}
                      onPress={() => setCategoriaArmaduraSel(cat)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          categoriaArmaduraSel === cat && styles.chipTextAtivo,
                        ]}
                      >
                        {cat === 'Todas' ? 'Todas as Categorias' : cat}
                      </Text>
                    </TouchableOpacity>
                  )),
                  { marginTop: 6 }
                )}
            </View>
          )}

          {filtrosVisiveis && abaAtiva === 'manobras' && (
            <View style={styles.filtrosContainer}>
              {renderChipsRow(
                (
                  [
                    { valor: 'Todas', rotulo: 'Todas as Manobras' },
                    { valor: 'Postura', rotulo: 'Posturas' },
                    { valor: 'Golpe Marcial', rotulo: 'Golpes Marciais' },
                  ] as const
                ).map((t) => (
                  <TouchableOpacity
                    key={t.valor}
                    style={[
                      styles.chip,
                      tipoManobraSel === t.valor && styles.chipAtivo,
                    ]}
                    onPress={() => setTipoManobraSel(t.valor)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        tipoManobraSel === t.valor && styles.chipTextAtivo,
                      ]}
                    >
                      {t.rotulo}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {filtrosVisiveis && abaAtiva === 'regras' && (
            <View style={styles.filtrosContainer}>
              {renderChipsRow(
                GRUPOS_REGRA.map((grupo) => (
                  <TouchableOpacity
                    key={grupo.id}
                    style={[
                      styles.chip,
                      grupoRegraSel === grupo.id && styles.chipAtivo,
                    ]}
                    onPress={() => selecionarGrupoRegra(grupo.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        grupoRegraSel === grupo.id && styles.chipTextAtivo,
                      ]}
                    >
                      {grupo.nome}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
              {renderChipsRow(
                grupoRegraAtual.tipos.map((tipo) => (
                  <TouchableOpacity
                    key={tipo}
                    style={[
                      styles.chip,
                      tipoRegraSel === tipo && styles.chipAtivo,
                    ]}
                    onPress={() => setTipoRegraSel(tipo)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        tipoRegraSel === tipo && styles.chipTextAtivo,
                      ]}
                    >
                      {tipo}
                    </Text>
                  </TouchableOpacity>
                )),
                styles.subfiltrosRow
              )}
              {tipoRegraSel === 'Armas Mágicas' &&
                renderChipsRow(
                  NIVEIS_BONUS_ARMAS_MAGICAS.map((bonus) => (
                    <TouchableOpacity
                      key={bonus}
                      style={[
                        styles.chip,
                        bonusArmaMagicaSel === bonus && styles.chipAtivo,
                      ]}
                      onPress={() => setBonusArmaMagicaSel(bonus)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          bonusArmaMagicaSel === bonus && styles.chipTextAtivo,
                        ]}
                      >
                        {bonus === 'Todos' ? 'Todos os Bônus' : `Bônus ${bonus}`}
                      </Text>
                    </TouchableOpacity>
                  )),
                  { marginTop: 6 }
                )}
            </View>
          )}

          {filtrosVisiveis && abaAtiva === 'bestiario' && (
            <View style={styles.filtrosContainer}>
              {renderChipsRow(
                (['Todos', ...TIPOS_CRIATURA_BESTIARIO] as const).map((tipo) => (
                  <TouchableOpacity
                    key={`comp_tipo_${tipo}`}
                    style={[styles.chip, tipoCriaturaSel === tipo && styles.chipAtivo]}
                    onPress={() => setTipoCriaturaSel(tipo)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        tipoCriaturaSel === tipo && styles.chipTextAtivo,
                      ]}
                    >
                      {tipo}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
              {renderChipsRow(
                <>
                  <TouchableOpacity
                    key="comp_manual_pai_Todos"
                    style={[
                      styles.chip,
                      manualBestiarioPaiSel === 'Todos' && styles.chipAtivo,
                    ]}
                    onPress={() => {
                      setManualBestiarioPaiSel('Todos');
                      setManualBestiarioSel('Todos');
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        manualBestiarioPaiSel === 'Todos' && styles.chipTextAtivo,
                      ]}
                    >
                      📚 Todos
                    </Text>
                  </TouchableOpacity>
                  {gruposManuaisBestiario.map((grupo) => (
                    <TouchableOpacity
                      key={`comp_manual_pai_${grupo.pai}`}
                      style={[
                        styles.chip,
                        manualBestiarioPaiSel === grupo.pai && styles.chipAtivo,
                      ]}
                      onPress={() => {
                        setManualBestiarioPaiSel(grupo.pai);
                        setManualBestiarioSel(
                          grupo.subdivisoes.length === 1 ? grupo.subdivisoes[0].valor : 'Todos'
                        );
                      }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          manualBestiarioPaiSel === grupo.pai && styles.chipTextAtivo,
                        ]}
                      >
                        📚 {grupo.rotulo}
                        {grupo.subdivisoes.length > 1 ? ` (${grupo.subdivisoes.length})` : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>,
                { marginTop: 6 }
              )}
              {grupoManualBestiarioAtual && grupoManualBestiarioAtual.subdivisoes.length > 1 &&
                renderChipsRow(
                  <>
                    <TouchableOpacity
                      key="comp_manual_sub_Todos"
                      style={[
                        styles.chip,
                        manualBestiarioSel === 'Todos' && styles.chipAtivo,
                      ]}
                      onPress={() => setManualBestiarioSel('Todos')}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          manualBestiarioSel === 'Todos' && styles.chipTextAtivo,
                        ]}
                      >
                        Todos os volumes
                      </Text>
                    </TouchableOpacity>
                    {grupoManualBestiarioAtual.subdivisoes.map((sub) => (
                      <TouchableOpacity
                        key={`comp_manual_sub_${sub.valor}`}
                        style={[
                          styles.chip,
                          manualBestiarioSel === sub.valor && styles.chipAtivo,
                        ]}
                        onPress={() => setManualBestiarioSel(sub.valor)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            manualBestiarioSel === sub.valor && styles.chipTextAtivo,
                          ]}
                        >
                          {sub.rotulo}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </>,
                  styles.subfiltrosRow
                )}
              {renderChipsRow(
                <>
                  {(
                    [
                      { valor: 'nome', rotulo: 'Nome (A–Z)' },
                      { valor: 'nd_asc', rotulo: 'ND ↑' },
                      { valor: 'nd_desc', rotulo: 'ND ↓' },
                    ] as const
                  ).map((ord) => (
                    <TouchableOpacity
                      key={`comp_ordem_${ord.valor}`}
                      style={[
                        styles.chip,
                        ordemBestiario === ord.valor && styles.chipAtivo,
                      ]}
                      onPress={() => setOrdemBestiario(ord.valor)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          ordemBestiario === ord.valor && styles.chipTextAtivo,
                        ]}
                      >
                        {ord.rotulo}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  <View style={styles.divisorVertical} />

                  {FAIXAS_ND_BESTIARIO.map((faixa) => (
                    <TouchableOpacity
                      key={`comp_nd_${faixa.valor}`}
                      style={[
                        styles.chip,
                        ndFaixaSel === faixa.valor && styles.chipAtivo,
                      ]}
                      onPress={() => setNdFaixaSel(faixa.valor)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          ndFaixaSel === faixa.valor && styles.chipTextAtivo,
                        ]}
                      >
                        {faixa.rotulo}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>,
                { marginTop: 6 }
              )}
            </View>
          )}

          {/* Contador de resultados + botão compacto de Filtros */}
          <View style={styles.contadorRow}>
            <Text style={styles.contadorText}>{obterContadorTexto()}</Text>
            {abaAtiva !== 'racas' && (
              <TouchableOpacity
                style={styles.btnToggleFiltros}
                onPress={() => setFiltrosVisiveis((v) => !v)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnToggleFiltrosText}>
                  {filtrosVisiveis ? 'Filtros ▲' : 'Filtros ▼'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* LISTA DE RESULTADOS POR ABA */}

          {/* 1. ABA DE TALENTOS */}
          {abaAtiva === 'talentos' && (
            <FlatList
              data={talentosFiltrados}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhum talento encontrado com os filtros selecionados.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const jaPossui = estaNaListaFicha('talento', item.nome);
                const talentosCitados = identificarTalentosCitadosEmPreRequisitos(item.preRequisitos, item.id);
                const reqStatus = fichaAtual ? verificarPreRequisitosCumpridos(fichaAtual, item) : null;

                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View style={styles.badgeCategoria}>
                            <Text style={styles.badgeCategoriaText}>
                              {item.categoria}
                            </Text>
                          </View>
                          {item.livroFonte ? (
                            <View style={styles.badgeLivro}>
                              <Text style={styles.badgeLivroText}>
                                {item.livroFonte}
                              </Text>
                            </View>
                          ) : null}
                          {jaPossui && (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>✓ Na Ficha</Text>
                            </View>
                          )}
                          {reqStatus && !jaPossui && (
                            <View
                              style={[
                                styles.badgeReqStatus,
                                reqStatus.cumpre
                                  ? styles.badgeReqCumpre
                                  : styles.badgeReqPendente,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.badgeReqStatusText,
                                  reqStatus.cumpre
                                    ? styles.badgeReqCumpreText
                                    : styles.badgeReqPendenteText,
                                ]}
                              >
                                {reqStatus.cumpre
                                  ? '✓ Requisitos Atendidos'
                                  : '⚠️ Requisitos Pendentes'}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.cardItemNome}>{item.nome}</Text>
                        {item.preRequisitos &&
                          item.preRequisitos !== 'Nenhum.' && (
                            <Text
                              style={styles.cardItemPreReq}
                              numberOfLines={expandido ? undefined : 1}
                            >
                              <Text style={styles.negrito}>Pré-requisitos: </Text>
                              {item.preRequisitos}
                            </Text>
                          )}

                        {/* Chips clicáveis para ver os talentos que são pré-requisito */}
                        {talentosCitados.length > 0 && (
                          <View style={styles.chipsPreReqRow}>
                            <Text style={styles.chipsPreReqLabel}>Ver talento exigido:</Text>
                            {talentosCitados.map((tCitado) => (
                              <TouchableOpacity
                                key={tCitado.id}
                                style={styles.chipPreReqBtn}
                                onPress={() => setTalentoDetalheModal(tCitado)}
                                activeOpacity={0.7}
                              >
                                <Text style={styles.chipPreReqBtnText}>🔗 {tCitado.nome}</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        )}
                      </View>

                      {podeAdicionarAFicha && (
                        <TouchableOpacity
                          style={[
                            styles.btnAdicionar,
                            jaPossui && styles.btnAdicionarSecundario,
                          ]}
                          onPress={() => handleCliqueAdicionar('talento', item)}
                        >
                          <Text
                            style={[
                              styles.btnAdicionarText,
                              jaPossui && styles.btnAdicionarSecundarioText,
                            ]}
                          >
                            {jaPossui ? '✓ Adicionado' : (fichaAtual ? '+ Adicionar' : '+ Personagem')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {!expandido && (
                      <TouchableOpacity
                        onPress={() => alternarExpandido(item.id)}
                        style={styles.previaContainer}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.beneficio}
                        </Text>
                        <Text style={styles.toqueMaisText}>
                          Toque para ver detalhes ▼
                        </Text>
                      </TouchableOpacity>
                    )}

                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        {reqStatus && !reqStatus.cumpre && reqStatus.pendencias.length > 0 && (
                          <View style={styles.pendenciasBox}>
                            <Text style={styles.pendenciasTitulo}>⚠️ Pendências para seu personagem:</Text>
                            {reqStatus.pendencias.map((pend, pIdx) => (
                              <Text key={pIdx} style={styles.pendenciaItem}>• {pend}</Text>
                            ))}
                          </View>
                        )}

                        <View style={styles.beneficioBox}>
                          <Text style={styles.beneficioLabel}>Benefício / Efeito:</Text>
                          <Text style={styles.beneficioTexto}>{item.beneficio || item.descricao}</Text>
                        </View>

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'talento', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 2. ABA DE MAGIAS */}
          {abaAtiva === 'magias' && (
            <FlatList
              data={magiasFiltradas}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhuma magia encontrada com os filtros selecionados.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const jaPossui = estaNaListaFicha('magia', item.nome);
                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View style={styles.badgeNivel}>
                            <Text style={styles.badgeNivelText}>
                              {item.nivel === 0
                                ? 'Nível 0'
                                : `${item.nivel}º Nível`}
                            </Text>
                          </View>
                          <View style={styles.badgeEscola}>
                            <Text style={styles.badgeEscolaText}>
                              {item.escola}
                            </Text>
                          </View>
                          <View style={styles.badgeTipo}>
                            <Text style={styles.badgeTipoText}>{item.tipo}</Text>
                          </View>
                          {item.livroFonte ? (
                            <View style={styles.badgeLivro}>
                              <Text style={styles.badgeLivroText}>
                                {item.livroFonte}
                              </Text>
                            </View>
                          ) : null}
                          {jaPossui && (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>
                                ✓ No Grimório
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.cardItemNome}>{item.nome}</Text>
                        <Text
                          style={styles.cardItemResumo}
                          numberOfLines={expandido ? undefined : 1}
                        >
                          {item.tempoExecucao} • {item.alcance} • {item.duracao}
                        </Text>
                      </View>

                      {podeAdicionarAFicha && (
                        <TouchableOpacity
                          style={[
                            styles.btnAdicionar,
                            jaPossui && styles.btnAdicionarSecundario,
                          ]}
                          onPress={() => handleCliqueAdicionar('magia', item)}
                        >
                          <Text
                            style={[
                              styles.btnAdicionarText,
                              jaPossui && styles.btnAdicionarSecundarioText,
                            ]}
                          >
                            {jaPossui ? '✓ Adicionado' : (fichaAtual ? '+ Adicionar' : '+ Personagem')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {!expandido && (
                      <TouchableOpacity
                        onPress={() => alternarExpandido(item.id)}
                        style={styles.previaContainer}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.descricao}
                        </Text>
                        <Text style={styles.toqueMaisText}>
                          Toque para ver detalhes ▼
                        </Text>
                      </TouchableOpacity>
                    )}

                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        <View style={styles.magiaGridParametros}>
                          <View style={styles.magiaParamItem}>
                            <Text style={styles.paramLabel}>Tempo de Execução:</Text>
                            <Text style={styles.paramVal}>{item.tempoExecucao}</Text>
                          </View>
                          <View style={styles.magiaParamItem}>
                            <Text style={styles.paramLabel}>Alcance:</Text>
                            <Text style={styles.paramVal}>{item.alcance}</Text>
                          </View>
                          {item.alvoAreaEfeito ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>
                                Alvo / Área / Efeito:
                              </Text>
                              <Text style={styles.paramVal}>
                                {item.alvoAreaEfeito}
                              </Text>
                            </View>
                          ) : null}
                          <View style={styles.magiaParamItem}>
                            <Text style={styles.paramLabel}>Duração:</Text>
                            <Text style={styles.paramVal}>{item.duracao}</Text>
                          </View>
                          {item.resistencia ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>
                                Teste de Resistência:
                              </Text>
                              <Text style={styles.paramVal}>{item.resistencia}</Text>
                            </View>
                          ) : null}
                          {item.componenteMaterial ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>
                                Componente Material:
                              </Text>
                              <Text style={styles.paramVal}>
                                {item.componenteMaterial}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <View style={styles.beneficioBox}>
                          <Text style={styles.beneficioLabel}>Efeito Mágico:</Text>
                          <Text style={styles.beneficioTexto}>{item.descricao}</Text>
                        </View>

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'magia', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 3. ABA DE RAÇAS */}
          {abaAtiva === 'racas' && (
            <FlatList
              data={racasFiltradas}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhuma raça encontrada com o termo buscado.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const jaPossui = estaNaListaFicha('raca', item.nome);

                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View style={styles.badgeRaca}>
                            <Text style={styles.badgeRacaText}>Raça</Text>
                          </View>
                          <View style={styles.badgeLivro}>
                            <Text style={styles.badgeLivroText}>{item.livroFonte}</Text>
                          </View>
                          {jaPossui && (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>✓ Raça Atual</Text>
                            </View>
                          )}
                        </View>

                        <Text style={styles.cardItemNome}>{item.nome}</Text>

                        {/* Modificadores de Atributos */}
                        <Text style={styles.cardItemPreReq}>
                          <Text style={styles.negrito}>Atributos: </Text>
                          {item.modificadoresAtributos}
                        </Text>

                        <Text style={styles.cardItemResumo}>
                          Desl: {item.deslocamento} • Tamanho: {item.tamanho}
                          {item.visao ? ` • Visão: ${item.visao}` : ''}
                        </Text>
                      </View>

                      {podeAdicionarAFicha && (
                        <TouchableOpacity
                          style={[
                            styles.btnAdicionar,
                            jaPossui && styles.btnAdicionarSecundario,
                          ]}
                          onPress={() => handleCliqueAdicionar('raca', item)}
                        >
                          <Text
                            style={[
                              styles.btnAdicionarText,
                              jaPossui && styles.btnAdicionarSecundarioText,
                            ]}
                          >
                            {jaPossui ? '✓ Adicionado' : (fichaAtual ? '+ Aplicar' : '+ Personagem')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {!expandido && (
                      <TouchableOpacity
                        onPress={() => alternarExpandido(item.id)}
                        style={styles.previaContainer}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.descricao}
                        </Text>
                        <Text style={styles.toqueMaisText}>
                          Ver traços raciais ({item.tracosRaciais.length}) ▼
                        </Text>
                      </TouchableOpacity>
                    )}

                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        <Text style={styles.cardItemDescricaoFlavor}>
                          "{item.descricao}"
                        </Text>

                        <Text style={styles.secaoTituloInterno}>
                          Traços Raciais:
                        </Text>
                        {item.tracosRaciais.map((traco, idx) => (
                          <View key={idx} style={styles.subItemBox}>
                            <Text style={styles.subItemTitulo}>
                              • {traco.nome}
                            </Text>
                            <Text style={styles.subItemDescricao}>
                              {traco.descricao}
                            </Text>
                          </View>
                        ))}

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'raca', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 4. ABA DE CLASSES */}
          {abaAtiva === 'classes' && (
            <FlatList
              data={classesFiltradas}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhuma classe encontrada com os filtros selecionados.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const jaPossui = estaNaListaFicha('classe', item.nome);
                const ehPrestigio = item.tipo === 'Prestigio';

                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View
                            style={
                              ehPrestigio
                                ? styles.badgePrestigio
                                : styles.badgeClasseBasica
                            }
                          >
                            <Text
                              style={
                                ehPrestigio
                                  ? styles.badgePrestigioText
                                  : styles.badgeClasseBasicaText
                              }
                            >
                              {ehPrestigio ? 'Prestígio' : 'Classe Básica'}
                            </Text>
                          </View>
                          <View style={styles.badgeLivro}>
                            <Text style={styles.badgeLivroText}>
                              {item.livroFonte}
                            </Text>
                          </View>
                          {jaPossui && (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>
                                ✓ Classe Atual
                              </Text>
                            </View>
                          )}
                        </View>

                        <Text style={styles.cardItemNome}>{item.nome}</Text>

                        <Text style={styles.cardItemResumo}>
                          PV: {item.pvInicial} (+{item.pvPorNivel}/nv) • PM: {item.pmInicial && item.pmInicial !== '0' ? `${item.pmInicial} (+${item.pmPorNivel}/nv)` : `+${item.pmPorNivel}/nv`} • BBA: {item.bba}
                        </Text>

                        {item.preRequisitos && (
                          <Text
                            style={styles.cardItemPreReq}
                            numberOfLines={expandido ? undefined : 1}
                          >
                            <Text style={styles.negrito}>Pré-requisitos: </Text>
                            {item.preRequisitos}
                          </Text>
                        )}
                      </View>

                      {podeAdicionarAFicha && (
                        <TouchableOpacity
                          style={[
                            styles.btnAdicionar,
                            jaPossui && styles.btnAdicionarSecundario,
                          ]}
                          onPress={() => handleCliqueAdicionar('classe', item)}
                        >
                          <Text
                            style={[
                              styles.btnAdicionarText,
                              jaPossui && styles.btnAdicionarSecundarioText,
                            ]}
                          >
                            {jaPossui ? '✓ Adicionado' : (fichaAtual ? '+ Escolher' : '+ Personagem')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {!expandido && (
                      <TouchableOpacity
                        onPress={() => alternarExpandido(item.id)}
                        style={styles.previaContainer}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.descricao}
                        </Text>
                        <Text style={styles.toqueMaisText}>
                          Ver habilidades ({item.habilidades.length}) ▼
                        </Text>
                      </TouchableOpacity>
                    )}

                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        <Text style={styles.cardItemDescricaoFlavor}>
                          "{item.descricao}"
                        </Text>

                        <View style={styles.atributosRow}>
                          <Text style={styles.attrTag}>
                            PV: <Text style={styles.attrTagVal}>{item.pvInicial} (+{item.pvPorNivel}/nv)</Text>
                          </Text>
                          <Text style={styles.attrTag}>
                            PM: <Text style={styles.attrTagVal}>{item.pmInicial && item.pmInicial !== '0' ? `${item.pmInicial} (+${item.pmPorNivel}/nv)` : `+${item.pmPorNivel}/nv`}</Text>
                          </Text>
                          <Text style={styles.attrTag}>
                            BBA: <Text style={styles.attrTagVal}>{item.bba}</Text>
                          </Text>
                        </View>

                        {item.proficiencias ? (
                          <View style={styles.proficienciasBox}>
                            <Text style={styles.beneficioLabel}>
                              Proficiências:
                            </Text>
                            <Text style={styles.beneficioTexto}>
                              {item.proficiencias}
                            </Text>
                          </View>
                        ) : null}

                        {(item.periciasIniciais || (item.periciasDeClasse && item.periciasDeClasse.length > 0)) ? (
                          <View style={styles.proficienciasBox}>
                            <Text style={styles.beneficioLabel}>
                              Perícias de Classe{item.periciasIniciais ? ` (${item.periciasIniciais})` : ''}:
                            </Text>
                            {item.periciasDeClasse && item.periciasDeClasse.length > 0 ? (
                              <Text style={styles.beneficioTexto}>
                                {item.periciasDeClasse.join(', ')}.
                              </Text>
                            ) : null}
                          </View>
                        ) : null}

                        <Text style={styles.secaoTituloInterno}>
                          Habilidades de Classe:
                        </Text>
                        {item.habilidades.map((hab, idx) => (
                          <View key={idx} style={styles.subItemBox}>
                            <Text style={styles.subItemTitulo}>
                              • [Nível {hab.nivel}] {hab.nome}
                            </Text>
                            <Text style={styles.subItemDescricao}>
                              {hab.descricao}
                            </Text>
                          </View>
                        ))}

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'classe', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 5. ABA DE EQUIPAMENTOS */}
          {abaAtiva === 'equipamentos' && (
            <FlatList
              data={equipamentosFiltrados}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhum equipamento encontrado com os filtros selecionados.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const jaPossui = estaNaListaFicha('equipamento', item.nome);

                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View style={styles.badgeEquipTipo}>
                            <Text style={styles.badgeEquipTipoText}>
                              {item.tipo}
                            </Text>
                          </View>
                          {item.categoria && item.categoria !== item.tipo && (
                            <View style={styles.badgeCategoria}>
                              <Text style={styles.badgeCategoriaText}>
                                {item.categoria}
                              </Text>
                            </View>
                          )}
                          <View style={styles.badgeLivro}>
                            <Text style={styles.badgeLivroText}>
                              {item.livroFonte}
                            </Text>
                          </View>
                          {jaPossui && (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>✓ No Inventário</Text>
                            </View>
                          )}
                        </View>

                        <Text style={styles.cardItemNome}>{item.nome}</Text>

                        {/* Estatísticas resumidas de acordo com o tipo */}
                        {isEquipamentoArma(item) && (
                          <Text style={styles.cardItemResumo}>
                            Dano: <Text style={styles.negrito}>{item.dano}</Text>{' '}
                            ({item.tipoDano}) • Crítico:{' '}
                            <Text style={styles.negrito}>{item.critico}</Text>
                            {item.alcance && item.alcance !== '—'
                              ? ` • Alcance: ${item.alcance}`
                              : ' • Corpo a corpo'}
                            {item.tipo === 'Artefato' ? ' • Item único' : ''}
                          </Text>
                        )}

                        {isEquipamentoArmaduraOuEscudo(item) && (
                          <Text style={styles.cardItemResumo}>
                            CA: <Text style={styles.negrito}>+{item.bonusCa}</Text>
                            {item.destrezaMaxima !== undefined && item.destrezaMaxima !== null && item.destrezaMaxima !== ''
                              ? ` • Des Máx: ${
                                  String(item.destrezaMaxima).startsWith('+') ||
                                  String(item.destrezaMaxima).startsWith('-') ||
                                  !/^\d+$/.test(String(item.destrezaMaxima).trim())
                                    ? item.destrezaMaxima
                                    : `+${item.destrezaMaxima}`
                                }`
                              : ''}
                            {item.penalidadeArmadura
                              ? ` • Penalidade: ${item.penalidadeArmadura}`
                              : ' • Sem penalidade'}
                            {item.tipo === 'Artefato' ? ' • Item único' : ''}
                          </Text>
                        )}

                        {(item.tipo === 'Item Geral' ||
                          item.tipo === 'Item Alquímico' ||
                          item.tipo === 'Item Mágico' ||
                          item.tipo === 'Simbionte' ||
                          (item.tipo === 'Objeto Litúrgico' && !isEquipamentoArma(item))) && (
                          <Text style={styles.cardItemResumo}>
                            Preço: {item.preco || '—'} • Peso: {item.peso || '—'}
                            {item.cdOficio !== undefined ? ` • CD Alquimia: ${item.cdOficio}` : ''}
                            {item.bonusCa !== undefined ? ` • CA: +${item.bonusCa}` : ''}
                          </Text>
                        )}

                        {item.tipo === 'Implante' && (
                          <Text style={styles.cardItemResumo}>
                            Preço: {item.preco || '—'}
                            {item.bonusCa !== undefined ? ` • CA: +${item.bonusCa}` : ''}
                          </Text>
                        )}

                        {item.tipo === 'Armadilha' && (
                          <Text style={styles.cardItemResumo}>
                            Matéria-Prima: {item.custoMateriaPrima || item.preco || '—'}
                            {item.tempoFabricacao ? ` • Fabricação: ${item.tempoFabricacao}` : ''}
                          </Text>
                        )}

                        {item.tipo === 'Artefato' && !isEquipamentoArma(item) && !isEquipamentoArmaduraOuEscudo(item) && (
                          <Text style={styles.cardItemResumo}>
                            Item único (sem valor de compra) • Peso: {item.peso || '—'}
                          </Text>
                        )}
                      </View>

                      {podeAdicionarAFicha && (
                        <TouchableOpacity
                          style={[
                            styles.btnAdicionar,
                            jaPossui && styles.btnAdicionarSecundario,
                          ]}
                          onPress={() => handleCliqueAdicionar('equipamento', item)}
                        >
                          <Text
                            style={[
                              styles.btnAdicionarText,
                              jaPossui && styles.btnAdicionarSecundarioText,
                            ]}
                          >
                            {jaPossui ? '✓ Adicionado' : (fichaAtual ? '+ Adicionar' : '+ Personagem')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {!expandido && (
                      <TouchableOpacity
                        onPress={() => alternarExpandido(item.id)}
                        style={styles.previaContainer}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.descricao ||
                            (item.tipo === 'Artefato'
                              ? `Item único • Peso: ${item.peso || '—'}`
                              : `Preço: ${item.preco || '—'} • Peso: ${item.peso || '—'}`)}
                        </Text>
                        <Text style={styles.toqueMaisText}>
                          Toque para ver detalhes ▼
                        </Text>
                      </TouchableOpacity>
                    )}

                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        <View style={styles.equipGridParametros}>
                          <View style={styles.magiaParamItem}>
                            <Text style={styles.paramLabel}>
                              {item.tipo === 'Artefato' ? 'Valor:' : 'Preço:'}
                            </Text>
                            <Text style={styles.paramVal}>
                              {item.tipo === 'Artefato'
                                ? 'Item único (sem valor de compra)'
                                : (item.preco || '—')}
                            </Text>
                          </View>
                          <View style={styles.magiaParamItem}>
                            <Text style={styles.paramLabel}>Peso:</Text>
                            <Text style={styles.paramVal}>{item.peso || '—'}</Text>
                          </View>
                          {item.dano ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Dano:</Text>
                              <Text style={styles.paramVal}>
                                {item.dano} ({item.tipoDano})
                              </Text>
                            </View>
                          ) : null}
                          {item.critico ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Crítico:</Text>
                              <Text style={styles.paramVal}>{item.critico}</Text>
                            </View>
                          ) : null}
                          {item.bonusCa !== undefined ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Bônus na CA:</Text>
                              <Text style={styles.paramVal}>+{item.bonusCa}</Text>
                            </View>
                          ) : null}
                          {item.destrezaMaxima !== undefined && item.destrezaMaxima !== null && item.destrezaMaxima !== '' ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Destreza Máxima:</Text>
                              <Text style={styles.paramVal}>
                                {String(item.destrezaMaxima).startsWith('+') ||
                                String(item.destrezaMaxima).startsWith('-') ||
                                !/^\d+$/.test(String(item.destrezaMaxima).trim())
                                  ? item.destrezaMaxima
                                  : `+${item.destrezaMaxima}`}
                              </Text>
                            </View>
                          ) : null}
                          {item.penalidadeArmadura !== undefined && item.penalidadeArmadura !== null ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Penalidade:</Text>
                              <Text style={styles.paramVal}>
                                {item.penalidadeArmadura}
                              </Text>
                            </View>
                          ) : null}
                          {item.custoMateriaPrima ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Matéria-Prima:</Text>
                              <Text style={styles.paramVal}>{item.custoMateriaPrima}</Text>
                            </View>
                          ) : null}
                          {item.tempoFabricacao ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Fabricação:</Text>
                              <Text style={styles.paramVal}>{item.tempoFabricacao}</Text>
                            </View>
                          ) : null}
                          {item.cdOficio !== undefined ? (
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>CD Ofício (alquimia):</Text>
                              <Text style={styles.paramVal}>{item.cdOficio}</Text>
                            </View>
                          ) : null}
                        </View>

                        {item.preRequisitos ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Pré-requisitos:</Text>
                            <Text style={styles.beneficioTexto}>
                              {item.preRequisitos}
                            </Text>
                          </View>
                        ) : null}

                        {item.descricao ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Descrição:</Text>
                            <Text style={styles.beneficioTexto}>
                              {item.descricao}
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'equipamento', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 6. ABA DE MANOBRAS (POSTURAS E GOLPES) */}
          {abaAtiva === 'manobras' && (
            <FlatList
              data={manobrasFiltradas}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhuma postura ou golpe encontrado com os filtros atuais.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const jaPossui = estaNaListaFicha('manobra', item.nome);
                const ehGolpe = item.tipo === 'Golpe Marcial';
                const golpe = ehGolpe ? (item as GolpeMarcialData) : null;

                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View
                            style={[
                              styles.badgeCategoria,
                              ehGolpe
                                ? { backgroundColor: 'rgba(200, 100, 30, 0.15)' }
                                : { backgroundColor: 'rgba(30, 100, 180, 0.15)' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeCategoriaText,
                                ehGolpe ? { color: '#B25010' } : { color: COLORS.infoText },
                              ]}
                            >
                              {item.tipo}
                            </Text>
                          </View>
                          {golpe && golpe.custo ? (
                            <View style={styles.badgeEscola}>
                              <Text style={styles.badgeEscolaText}>
                                Custo: {golpe.custo}
                              </Text>
                            </View>
                          ) : null}
                          {item.livroFonte ? (
                            <View style={styles.badgeTipo}>
                              <Text style={styles.badgeTipoText}>{item.livroFonte}</Text>
                            </View>
                          ) : null}
                          {jaPossui ? (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>Já na ficha</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.cardItemNome}>{item.nome}</Text>
                      </View>

                      {podeAdicionarAFicha && (
                        <TouchableOpacity
                          style={[
                            styles.btnAdicionar,
                            jaPossui && styles.btnAdicionarSecundario,
                          ]}
                          onPress={() => handleCliqueAdicionar('manobra', item)}
                        >
                          <Text
                            style={[
                              styles.btnAdicionarText,
                              jaPossui && styles.btnAdicionarSecundarioText,
                            ]}
                          >
                            {jaPossui ? '✓ Adicionado' : (fichaAtual ? '+ Adicionar' : '+ Personagem')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {/* Prévia quando recolhido */}
                    {!expandido && (
                      <TouchableOpacity
                        style={styles.previaContainer}
                        onPress={() => alternarExpandido(item.id)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.efeito || item.descricao}
                        </Text>
                        <Text style={styles.toqueMaisText}>Toque para ver mais ▼</Text>
                      </TouchableOpacity>
                    )}

                    {/* Detalhes completos quando expandido */}
                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        {golpe && golpe.custo ? (
                          <View style={styles.equipGridParametros}>
                            <View style={styles.magiaParamItem}>
                              <Text style={styles.paramLabel}>Custo de Energia:</Text>
                              <Text style={styles.paramVal}>{golpe.custo}</Text>
                            </View>
                          </View>
                        ) : null}

                        {item.efeito ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Efeito Mecânico:</Text>
                            <Text style={styles.beneficioTexto}>{item.efeito}</Text>
                          </View>
                        ) : null}

                        {item.descricao ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Descrição Detalhada:</Text>
                            <Text style={styles.beneficioTexto}>{item.descricao}</Text>
                          </View>
                        ) : null}

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'manobra', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 7. ABA DE REGRAS (CONDIÇÕES, PONTOS DE AÇÃO E ARMAS MÁGICAS) */}
          {abaAtiva === 'regras' && (
            <FlatList
              data={regrasFiltradas}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              updateCellsBatchingPeriod={50}
              nestedScrollEnabled={true}
              removeClippedSubviews={Platform.OS === 'android'}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    Nenhuma regra encontrada com os filtros selecionados.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const ehCondicao = item.tipo === 'Condição';
                const ehPontoAcao = item.tipo === 'Pontos de Ação';
                const ehArmaMagica = item.tipo === 'Armas Mágicas';

                return (
                  <View style={styles.cardItem}>
                    <TouchableOpacity
                      style={styles.cardItemHeader}
                      onPress={() => alternarExpandido(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.cardItemTitleCol}>
                        <View style={styles.badgeRow}>
                          <View
                            style={[
                              styles.badgeCategoria,
                              ehCondicao && { backgroundColor: 'rgba(180, 30, 30, 0.15)' },
                              ehPontoAcao && { backgroundColor: 'rgba(25, 118, 210, 0.15)' },
                              ehArmaMagica && { backgroundColor: 'rgba(123, 31, 162, 0.15)' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeCategoriaText,
                                ehCondicao && { color: COLORS.danger },
                                ehPontoAcao && { color: COLORS.infoText },
                                ehArmaMagica && { color: '#6A1B9A' },
                              ]}
                            >
                              {item.tipo}
                            </Text>
                          </View>

                          {item.subtipo ? (
                            <View style={styles.badgeTipo}>
                              <Text style={styles.badgeTipoText}>{item.subtipo}</Text>
                            </View>
                          ) : null}

                          {item.bonusEquivalente ? (
                            <View style={styles.badgeEscola}>
                              <Text style={styles.badgeEscolaText}>
                                Bônus {item.bonusEquivalente}
                              </Text>
                            </View>
                          ) : null}

                          {item.preco ? (
                            <View style={styles.badgePossui}>
                              <Text style={styles.badgePossuiText}>{item.preco}</Text>
                            </View>
                          ) : null}

                          {item.livroFonte ? (
                            <View style={styles.badgeTipo}>
                              <Text style={styles.badgeTipoText}>{item.livroFonte}</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.cardItemNome}>{item.nome}</Text>
                      </View>
                    </TouchableOpacity>

                    {/* Prévia quando recolhido */}
                    {!expandido && (
                      <TouchableOpacity
                        style={styles.previaContainer}
                        onPress={() => alternarExpandido(item.id)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={styles.cardItemBeneficioPrevia}
                          numberOfLines={2}
                        >
                          {item.descricao}
                        </Text>
                        <Text style={styles.toqueMaisText}>Toque para ver mais ▼</Text>
                      </TouchableOpacity>
                    )}

                    {/* Detalhes completos quando expandido */}
                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        <View style={styles.beneficioBox}>
                          <Text style={styles.beneficioLabel}>Descrição:</Text>
                          <Text style={styles.beneficioTexto}>{item.descricao}</Text>
                        </View>

                        {item.detalhes ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Regras e Efeitos Mecânicos:</Text>
                            <Text style={styles.beneficioTexto}>{item.detalhes}</Text>
                          </View>
                        ) : null}

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'regra', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* 8. ABA DE BESTIÁRIO (consulta dos monstros dos manuais) */}
          {abaAtiva === 'bestiario' && (
            <FlatList
              data={bestiarioFiltrado}
              keyExtractor={(item) => item.id}
              style={styles.flatList}
              onScroll={handleScrollLista}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              nestedScrollEnabled={true}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>Nenhum monstro encontrado.</Text>
                </View>
              }
              renderItem={({ item }) => {
                const expandido = !!expandidos[item.id];
                const sinal = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
                const adicionarNaSessaoComFeedback = async () => {
                  if (!onAdicionarMonstroASessao) return;
                  await onAdicionarMonstroASessao(item);
                  setFeedbackBestiario((prev) => ({
                    ...prev,
                    [item.id]: '✓ Na Sessão!',
                  }));
                  setTimeout(() => {
                    setFeedbackBestiario((prev) => {
                      const next = { ...prev };
                      delete next[item.id];
                      return next;
                    });
                  }, 1500);
                };
                return (
                  <View style={styles.cardItem}>
                    <View style={[styles.cardItemHeader, { gap: 8 }]}>
                      <TouchableOpacity
                        style={styles.cardItemTitleCol}
                        onPress={() => alternarExpandido(item.id)}
                        activeOpacity={0.7}
                      >
                        <View style={styles.badgeRow}>
                          <View style={styles.badgeCategoria}>
                            <Text style={styles.badgeCategoriaText}>ND {item.nd}</Text>
                          </View>
                          <View style={styles.badgeTipo}>
                            <Text style={styles.badgeTipoText}>{item.dadosVida || item.tipo}</Text>
                          </View>
                          <View style={styles.badgeTipo}>
                            <Text style={styles.badgeTipoText}>{item.tamanho}</Text>
                          </View>
                          {item.livroFonte ? (
                            <View style={styles.badgeTipo}>
                              <Text style={styles.badgeTipoText}>{item.livroFonte}</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.cardItemNome}>{item.nome}</Text>
                      </TouchableOpacity>
                      {onAdicionarMonstroASessao && (
                        <TouchableOpacity
                          style={[styles.btnAddSessao, { alignSelf: 'center' }]}
                          onPress={adicionarNaSessaoComFeedback}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.btnAddSessaoText}>
                            {feedbackBestiario[item.id] === '✓ Na Sessão!'
                              ? '✓ Na Sessão!'
                              : '+ Sessão'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {!expandido && (
                      <TouchableOpacity
                        style={styles.previaContainer}
                        onPress={() => alternarExpandido(item.id)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.cardItemBeneficioPrevia} numberOfLines={2}>
                          PV {item.pv} • CA {item.ca} • Iniciativa {sinal(item.iniciativa)}
                        </Text>
                        <Text style={styles.toqueMaisText}>Toque para ver mais ▼</Text>
                      </TouchableOpacity>
                    )}

                    {expandido && (
                      <View style={styles.cardItemExpandido}>
                        <View style={styles.bestiarioStatGrid}>
                          <View style={styles.bestiarioStatBox}>
                            <Text style={styles.bestiarioStatLabel}>PV</Text>
                            <Text style={styles.bestiarioStatValue}>{item.pv}</Text>
                          </View>
                          <View style={styles.bestiarioStatBox}>
                            <Text style={styles.bestiarioStatLabel}>CA</Text>
                            <Text style={styles.bestiarioStatValue}>{item.ca}</Text>
                          </View>
                          <View style={styles.bestiarioStatBox}>
                            <Text style={styles.bestiarioStatLabel}>Iniciativa</Text>
                            <Text style={styles.bestiarioStatValue}>{sinal(item.iniciativa)}</Text>
                          </View>
                        </View>

                        <View style={styles.beneficioBox}>
                          <Text style={styles.beneficioLabel}>Ficha:</Text>
                          <Text style={styles.beneficioTexto}>
                            {`${item.dadosVida || item.tipo}, ${item.tamanho}${item.tendencia ? `, ${item.tendencia}` : ''}${item.sentidos ? `\nSentidos: ${item.sentidos}` : ''}\nResistências: Fort ${sinal(item.resistencias.fortitude)}, Ref ${sinal(item.resistencias.reflexos)}, Von ${sinal(item.resistencias.vontade)}${item.deslocamento ? `\nDeslocamento: ${item.deslocamento}` : ''}${item.ataquesCorpoACorpo.length ? `\nAtaques Corpo-a-Corpo: ${item.ataquesCorpoACorpo.map(formatarAtaqueMonstro).join('; ')}` : ''}${item.ataquesDistancia.length ? `\nAtaques à Distância: ${item.ataquesDistancia.map(formatarAtaqueMonstro).join('; ')}` : ''}\nHabilidades: For ${formatarAtributoMonstro(item.atributos.for)}, Des ${formatarAtributoMonstro(item.atributos.des)}, Con ${formatarAtributoMonstro(item.atributos.con)}, Int ${formatarAtributoMonstro(item.atributos.int)}, Sab ${formatarAtributoMonstro(item.atributos.sab)}, Car ${formatarAtributoMonstro(item.atributos.car)}${item.pericias.length ? `\nPerícias: ${item.pericias.join(', ')}` : ''}`}
                          </Text>
                        </View>

                        {[...item.ataquesCorpoACorpo, ...item.ataquesDistancia].flatMap((atk, aIdx) =>
                          typeof atk !== 'string' && atk.efeito_especial?.length
                            ? atk.efeito_especial.map((ef, eIdx) => (
                                <View
                                  key={`${item.id}_atk_${aIdx}_ef_${eIdx}`}
                                  style={styles.beneficioBox}
                                >
                                  <Text style={styles.beneficioLabel}>
                                    {ef.nome} ({atk.nome}):
                                  </Text>
                                  <Text style={styles.beneficioTexto}>{ef.descricao}</Text>
                                </View>
                              ))
                            : []
                        )}

                        {item.habilidadesEspeciais.map((hab, idx) => (
                          <View key={`${item.id}_hab_${idx}`} style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>{hab.nome}:</Text>
                            <Text style={styles.beneficioTexto}>{hab.descricao}</Text>
                          </View>
                        ))}

                        {item.tesouro ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Tesouro:</Text>
                            <Text style={styles.beneficioTexto}>{item.tesouro}</Text>
                          </View>
                        ) : null}

                        {item.descricao ? (
                          <View style={styles.beneficioBox}>
                            <Text style={styles.beneficioLabel}>Descrição:</Text>
                            <Text style={styles.beneficioTexto}>{item.descricao}</Text>
                          </View>
                        ) : null}

                        <View style={[styles.cardActionsRow, { flexWrap: 'wrap' }]}>
                          {onAdicionarMonstroASessao && (
                            <TouchableOpacity
                              style={styles.btnAddSessao}
                              onPress={adicionarNaSessaoComFeedback}
                            >
                              <Text style={styles.btnAddSessaoText}>
                                {feedbackBestiario[item.id] === '✓ Na Sessão!'
                                  ? '✓ Na Sessão!'
                                  : '+ Sessão'}
                              </Text>
                            </TouchableOpacity>
                          )}
                          {onClonarMonstroParaMeusMonstros && (
                            <TouchableOpacity
                              style={styles.btnVerDetalhes}
                              onPress={async () => {
                                await onClonarMonstroParaMeusMonstros(item);
                                setFeedbackBestiario((prev) => ({
                                  ...prev,
                                  [item.id]: '✓ Clonado!',
                                }));
                                setTimeout(() => {
                                  setFeedbackBestiario((prev) => {
                                    const next = { ...prev };
                                    delete next[item.id];
                                    return next;
                                  });
                                }, 1500);
                              }}
                            >
                              <Text style={styles.btnVerDetalhesText}>
                                {feedbackBestiario[item.id] === '✓ Clonado!'
                                  ? '✓ Clonado!'
                                  : '📋 Clonar'}
                              </Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={styles.btnVerDetalhes}
                            onPress={() => setItemDetalheModal({ tipo: 'monstro', dado: item })}
                          >
                            <Text style={styles.btnVerDetalhesText}>🔍 Ver detalhes</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnRecolher}
                            onPress={() => alternarExpandido(item.id)}
                          >
                            <Text style={styles.btnRecolherText}>Recolher ▲</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* Modal de Detalhes Organizados do Compêndio */}
          <ModalDetalheCompendio
            item={itemDetalheModal}
            onFechar={() => setItemDetalheModal(null)}
          />

          {/* Modal de Escolha de Personagem (quando acionado fora da ficha) */}
          {itemParaAdicionar && (
            <Modal
              transparent
              animationType="fade"
              visible={!!itemParaAdicionar}
              onRequestClose={() => setItemParaAdicionar(null)}
            >
              <View style={styles.modalBackdrop}>
                <View style={styles.dialogCard}>
                  <Text style={styles.dialogTitle}>
                    Adicionar ao Personagem
                  </Text>
                  <Text style={styles.dialogSubtitle}>
                    Selecione o personagem para registrar "{itemParaAdicionar.dado.nome}":
                  </Text>

                  <ScrollView style={styles.dialogScroll}>
                    {todasFichas.map((f) => (
                      <TouchableOpacity
                        key={f.id}
                        style={styles.dialogFichaItem}
                        onPress={() => confirmarAdicaoParaFicha(f.id)}
                      >
                        <Text style={styles.dialogFichaNome}>
                          {f.nomePersonagem || 'Personagem sem Nome'}
                        </Text>
                        <Text style={styles.dialogFichaDetalhes}>
                          Nível {f.nivel} • {f.classe || 'Classe não definida'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <TouchableOpacity
                    style={styles.dialogBtnCancelar}
                    onPress={() => setItemParaAdicionar(null)}
                  >
                    <Text style={styles.dialogBtnCancelarText}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          )}

          {/* Modal para Visualizar Detalhes do Talento Pré-requisito Clicado */}
          {talentoDetalheModal && (
            <Modal
              transparent
              animationType="fade"
              visible={!!talentoDetalheModal}
              onRequestClose={() => setTalentoDetalheModal(null)}
            >
              <View style={styles.modalBackdrop}>
                <View style={styles.talentoDetalheDialog}>
                  <View style={styles.talentoDetalheHeader}>
                    <View style={styles.talentoDetalheHeaderCol}>
                      <View style={styles.badgeRow}>
                        <View style={styles.badgeCategoria}>
                          <Text style={styles.badgeCategoriaText}>
                            {talentoDetalheModal.categoria}
                          </Text>
                        </View>
                        {estaNaListaFicha('talento', talentoDetalheModal.nome) && (
                          <View style={styles.badgePossui}>
                            <Text style={styles.badgePossuiText}>✓ Na Ficha</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.talentoDetalheTitulo}>{talentoDetalheModal.nome}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.btnFecharDetalhe}
                      onPress={() => setTalentoDetalheModal(null)}
                    >
                      <Text style={styles.btnFecharDetalheText}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={styles.talentoDetalheScroll}>
                    {talentoDetalheModal.preRequisitos && talentoDetalheModal.preRequisitos !== 'Nenhum.' && (
                      <View style={styles.talentoDetalheSecao}>
                        <Text style={styles.talentoDetalheSecaoLabel}>Pré-requisitos:</Text>
                        <Text style={styles.talentoDetalhePreReqText}>{talentoDetalheModal.preRequisitos}</Text>
                        {(() => {
                          const outrosCitados = identificarTalentosCitadosEmPreRequisitos(
                            talentoDetalheModal.preRequisitos,
                            talentoDetalheModal.id
                          );
                          if (outrosCitados.length === 0) return null;
                          return (
                            <View style={styles.chipsPreReqRow}>
                              <Text style={styles.chipsPreReqLabel}>Ver talento exigido:</Text>
                              {outrosCitados.map((outro) => (
                                <TouchableOpacity
                                  key={outro.id}
                                  style={styles.chipPreReqBtn}
                                  onPress={() => setTalentoDetalheModal(outro)}
                                  activeOpacity={0.7}
                                >
                                  <Text style={styles.chipPreReqBtnText}>🔗 {outro.nome}</Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          );
                        })()}
                      </View>
                    )}

                    <View style={styles.talentoDetalheSecao}>
                      <Text style={styles.talentoDetalheSecaoLabel}>Benefício:</Text>
                      <Text style={styles.talentoDetalheBeneficioText}>{talentoDetalheModal.beneficio}</Text>
                    </View>

                    {talentoDetalheModal.descricao ? (
                      <View style={styles.talentoDetalheSecao}>
                        <Text style={styles.cardItemDescricaoFlavor}>"{talentoDetalheModal.descricao}"</Text>
                      </View>
                    ) : null}
                  </ScrollView>

                  <View style={styles.talentoDetalheFooter}>
                    <TouchableOpacity
                      style={styles.dialogBtnCancelar}
                      onPress={() => setTalentoDetalheModal(null)}
                    >
                      <Text style={styles.dialogBtnCancelarText}>Fechar</Text>
                    </TouchableOpacity>

                    {podeAdicionarAFicha && (
                      <TouchableOpacity
                        style={[
                          styles.btnAdicionar,
                          estaNaListaFicha('talento', talentoDetalheModal.nome) && styles.btnAdicionarSecundario,
                        ]}
                        onPress={() => {
                          handleCliqueAdicionar('talento', talentoDetalheModal);
                          setTalentoDetalheModal(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.btnAdicionarText,
                            estaNaListaFicha('talento', talentoDetalheModal.nome) &&
                              styles.btnAdicionarSecundarioText,
                          ]}
                        >
                          {estaNaListaFicha('talento', talentoDetalheModal.nome)
                            ? '✓ Adicionado (Toque para Remover)'
                            : fichaAtual
                            ? '+ Adicionar à Ficha'
                            : '+ Personagem'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            </Modal>
          )}
        </View>
      </SafeAreaView>
  );

  if (standalone) {
    return conteudoCompendio;
  }

  return (
    <Modal
      visible={visivel}
      animationType="slide"
      onRequestClose={onFechar}
      presentationStyle="pageSheet"
    >
      {conteudoCompendio}
    </Modal>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  innerContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 1100,
    alignSelf: 'center',
    backgroundColor: COLORS.background,
  },
  flatList: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitleCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  headerSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnDestacar: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(200, 157, 60, 0.15)',
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  btnDestacarText: {
    color: COLORS.accentDarkText,
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnFechar: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(139,30,30,0.1)',
  },
  btnFecharText: {
    color: COLORS.accentText,
    fontWeight: 'bold',
    fontSize: 13,
  },
  tabsWrapper: {
    backgroundColor: COLORS.surfaceVariant,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 6,
    gap: 6,
    alignItems: 'center',
  },
  tabsRowScroll: {
    flexDirection: 'row',
    padding: 6,
    gap: 6,
    alignItems: 'center',
  },
  tabBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 6,
    cursor: 'pointer' as any,
  },
  tabBtnAtivo: {
    backgroundColor: COLORS.primary,
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  tabBtnTextAtivo: {
    color: COLORS.white,
  },
  buscaWrap: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.surface,
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  buscaInput: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnLimparBusca: {
    position: 'absolute',
    right: 22,
    top: 16,
    padding: 4,
  },
  btnLimparBuscaText: {
    color: COLORS.textSecondary,
    fontWeight: 'bold',
    fontSize: 14,
  },
  filtrosContainer: {
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  chipsScroll: {
    paddingHorizontal: 12,
    gap: 6,
    alignItems: 'center',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    gap: 6,
    alignItems: 'center',
  },
  subfiltrosRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipAtivo: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  chipTextAtivo: {
    color: COLORS.white,
  },
  magiaFiltrosCol: {
    gap: 4,
  },
  divisorVertical: {
    width: 1,
    height: 20,
    backgroundColor: COLORS.border,
    marginHorizontal: 4,
  },
  contadorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: COLORS.background,
  },
  contadorText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  btnToggleFiltros: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnToggleFiltrosText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.accentText,
  },
  listContent: {
    padding: 12,
    paddingBottom: 36,
  },
  cardItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    overflow: 'hidden',
    elevation: 1,
  },
  cardItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    gap: 8,
  },
  cardItemTitleCol: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  badgeCategoria: {
    backgroundColor: 'rgba(139,30,30,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeCategoriaText: {
    color: COLORS.accentText,
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgeNivel: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeNivelText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgeEscola: {
    backgroundColor: 'rgba(200,157,60,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeEscolaText: {
    color: COLORS.goldText,
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgeTipo: {
    backgroundColor: COLORS.surfaceVariant,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeTipoText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    textTransform: 'capitalize',
  },
  badgeRaca: {
    backgroundColor: 'rgba(139,30,30,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeRacaText: {
    color: COLORS.accentDarkText,
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgeClasseBasica: {
    backgroundColor: 'rgba(25,118,210,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeClasseBasicaText: {
    color: COLORS.infoText,
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgePrestigio: {
    backgroundColor: 'rgba(123,31,162,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgePrestigioText: {
    color: '#6A1B9A',
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgeEquipTipo: {
    backgroundColor: 'rgba(46,125,50,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeEquipTipoText: {
    color: COLORS.successText,
    fontWeight: 'bold',
    fontSize: 11,
  },
  badgeLivro: {
    backgroundColor: COLORS.surfaceVariant,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeLivroText: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  badgePossui: {
    backgroundColor: 'rgba(46,107,62,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgePossuiText: {
    color: COLORS.success,
    fontWeight: 'bold',
    fontSize: 11,
  },
  cardItemNome: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 2,
  },
  cardItemPreReq: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cardItemResumo: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  negrito: {
    fontWeight: 'bold',
    color: COLORS.text,
  },
  atributosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 4,
  },
  attrTag: {
    fontSize: 11,
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceVariant,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontWeight: '600',
  },
  attrTagVal: {
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  btnAdicionar: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnAdicionarSecundario: {
    backgroundColor: COLORS.success,
    borderWidth: 1,
    borderColor: '#245632',
  },
  btnAdicionarSecundarioText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  btnAdicionarText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  previaContainer: {
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  cardItemBeneficioPrevia: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  toqueMaisText: {
    fontSize: 11,
    color: COLORS.accentText,
    fontWeight: '600',
    marginTop: 4,
  },
  cardItemExpandido: {
    padding: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surfaceVariant,
  },
  cardItemDescricaoFlavor: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  beneficioBox: {
    backgroundColor: COLORS.surface,
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  beneficioLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentText,
    marginBottom: 4,
  },
  beneficioTexto: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 18,
  },
  proficienciasBox: {
    backgroundColor: COLORS.surface,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  secaoTituloInterno: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
    marginBottom: 6,
  },
  subItemBox: {
    backgroundColor: COLORS.surface,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 6,
  },
  subItemTitulo: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 2,
  },
  subItemDescricao: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  magiaGridParametros: {
    backgroundColor: COLORS.surface,
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    gap: 4,
  },
  equipGridParametros: {
    backgroundColor: COLORS.surface,
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    gap: 4,
  },
  magiaParamItem: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  paramLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  paramVal: {
    fontSize: 12,
    color: COLORS.textSecondary,
    flex: 1,
  },
  btnRecolher: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  btnRecolherText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: 'bold',
  },
  emptyWrap: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '80%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.accentText,
    marginBottom: 4,
  },
  dialogSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  dialogScroll: {
    maxHeight: 280,
    marginBottom: 12,
  },
  dialogFichaItem: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceVariant,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dialogFichaNome: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  dialogFichaDetalhes: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  dialogBtnCancelar: {
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(139,30,30,0.1)',
  },
  dialogBtnCancelarText: {
    color: COLORS.accentText,
    fontWeight: 'bold',
    fontSize: 14,
  },
  filtroPersonagemRow: {
    paddingHorizontal: 8,
    paddingTop: 6,
  },
  btnFiltroPreReq: {
    backgroundColor: 'rgba(200,157,60,0.12)',
    borderColor: COLORS.gold,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFiltroPreReqAtivo: {
    backgroundColor: COLORS.gold,
    borderColor: '#8A6414',
  },
  btnFiltroPreReqText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.goldText,
  },
  btnFiltroPreReqTextAtivo: {
    color: '#1F1A17',
  },
  badgeReqStatus: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeReqCumpre: {
    backgroundColor: 'rgba(46,125,50,0.15)',
  },
  badgeReqPendente: {
    backgroundColor: 'rgba(211,47,47,0.12)',
  },
  badgeReqStatusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  badgeReqCumpreText: {
    color: COLORS.successText,
  },
  badgeReqPendenteText: {
    color: COLORS.dangerText,
  },
  chipsPreReqRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  chipsPreReqLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  chipPreReqBtn: {
    backgroundColor: 'rgba(30,136,229,0.14)',
    borderColor: '#1E88E5',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  chipPreReqBtnText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.infoText,
  },
  pendenciasBox: {
    backgroundColor: 'rgba(211,47,47,0.08)',
    borderRadius: 6,
    padding: 8,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#C62828',
  },
  pendenciasTitulo: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.dangerText,
    marginBottom: 4,
  },
  pendenciaItem: {
    fontSize: 11,
    color: COLORS.dangerText,
    marginLeft: 4,
    lineHeight: 16,
  },
  talentoDetalheDialog: {
    width: '92%',
    maxWidth: 580,
    maxHeight: '85%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  talentoDetalheHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 10,
    marginBottom: 10,
    gap: 8,
  },
  talentoDetalheHeaderCol: {
    flex: 1,
  },
  talentoDetalheTitulo: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.accentText,
    marginTop: 4,
  },
  btnFecharDetalhe: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFecharDetalheText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  talentoDetalheScroll: {
    maxHeight: 360,
    marginBottom: 12,
  },
  talentoDetalheSecao: {
    marginBottom: 10,
  },
  talentoDetalheSecaoLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  talentoDetalhePreReqText: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 18,
  },
  talentoDetalheBeneficioText: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 19,
  },
  talentoDetalheFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
  },
  cardActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  btnVerDetalhes: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnVerDetalhesText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accentText,
  },
  btnAddSessao: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnAddSessaoText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  bestiarioStatGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  bestiarioStatBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  bestiarioStatLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  bestiarioStatValue: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
});
