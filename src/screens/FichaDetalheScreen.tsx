import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AbaAtributos } from '../components/AbaAtributos';
import { AbaDadosCadastrais } from '../components/AbaDadosCadastrais';
import { AbaEquipamentos } from '../components/AbaEquipamentos';
import { AbaHabilidadesRaca } from '../components/AbaHabilidadesRaca';
import { AbaHabilidadesClasse } from '../components/AbaHabilidadesClasse';
import { AbaManobras } from '../components/AbaManobras';
import { AbaTalentos } from '../components/AbaTalentos';
import { AbaMagias } from '../components/AbaMagias';
import { AbaPericias } from '../components/AbaPericias';
import { CompendioModal } from '../components/CompendioModal';
import {
  ModalReordenarAbas,
  AbaKey,
  TODAS_AS_ABAS,
  ORDEM_ABAS_PADRAO,
} from '../components/ModalReordenarAbas';
import {
  ClasseData,
  converterArmaParaItem,
  converterArmaduraParaItem,
  converterItemGeralParaItem,
  converterMagiaParaItem,
  converterTalentoParaItem,
  converterManobraParaItem,
  EquipamentoData,
  isEquipamentoArma,
  isEquipamentoArmaduraOuEscudo,
  MagiaData,
  RacaData,
  TalentoData,
  PosturaData,
  GolpeMarcialData,
} from '../data';
import {
  aplicarClasseNaFicha,
  calcularCaTotal,
  FichaPersonagem,
  gerarId,
  HabilidadeOuTalento,
} from '../models/ficha';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { sincronizarTalentosIniciaisDeClasse } from '../utils/talentosIniciaisClasse';
import { abrirCompendioEmJanelaSeparada } from '../utils/janelaCompendio';
import { OverlayAnimacaoDados } from '../components/OverlayAnimacaoDados';
import { AbaPainelMesa, PainelMesa } from '../components/PainelMesa';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  VisibilidadeFichaSessao,
  ehMembroOnlineEfetivo,
} from '../models/sessao';
import {
  ESTADO_COMBATE_INICIAL,
  ESTADO_COMBATE_PRIVADO_INICIAL,
  EstadoCombatePrivadoMestre,
  EstadoCombateSessao,
} from '../models/combate';
import { EstadoConexaoSessao, PapelNaMesa } from '../services/sessaoAtivaManager';
import { NovaRolagemSessaoInput } from '../services/sessionService';
import {
  PreferenciaAnimacaoDados,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';
import { User } from 'firebase/auth';

interface Props {
  ficha: FichaPersonagem;
  somenteLeitura?: boolean;
  usuarioAtual?: User | null;
  mesaAtiva?: MesaCampanha | null;
  papelNaMesa?: PapelNaMesa | null;
  estadoConexaoSessao?: EstadoConexaoSessao;
  membrosAoVivo?: MembroSessao[];
  rolagensAoVivo?: RolagemSessao[];
  entrouEmTimestampSessao?: number | null;
  rolagemLocalAnimacao?: RolagemSessao | null;
  preferenciaAnimacao?: PreferenciaAnimacaoDados;
  onAlterarPreferenciaAnimacao?: (pref: PreferenciaAnimacaoDados) => void;
  somAtivo?: boolean;
  onAlterarSomAtivo?: (ativo: boolean) => void;
  onAnimarRolagemLocal?: (rolagem: RolagemSessao) => void;
  onRolarRapido?: (solicitacao: SolicitacaoRolagemRapida) => void;
  onEnviarRolagemSessao?: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onIniciarSessao?: () => Promise<void> | void;
  onEncerrarSessao?: () => Promise<void> | void;
  onLimparLogSessao?: () => Promise<void> | void;
  onReconectarSessao?: () => Promise<void> | void;
  onSairDaSessao?: () => void;
  onRegistrarAtividadeSessao?: () => void;
  onAbrirMesas?: () => void;
  onAlterarVisibilidadeFicha?: (
    visibilidade: VisibilidadeFichaSessao,
    autorizadosUids: string[]
  ) => Promise<void> | void;
  onInspecionarFichaMembro?: (membro: MembroSessao) => void;
  fichasDisponiveis?: FichaPersonagem[];
  onTrocarFichaNaSessao?: (novaFicha: FichaPersonagem) => Promise<void> | void;
  rolagensNaoLidas?: number;
  onVisualizarLog?: () => void;
  idsRolagensAnimadasRef?: React.MutableRefObject<Set<string>>;
  onBottomSheetMesaVisivelChange?: (visivel: boolean) => void;
  onAtualizarFichaInspecionada?: () => Promise<void> | void;
  atualizandoFichaInspecionada?: boolean;
  modoTempoRealInspecao?: boolean;
  onAlternarModoTempoRealInspecao?: (ativo: boolean) => void;
  ultimaAtualizacaoInspecaoEm?: number | null;
  combateAoVivo?: EstadoCombateSessao;
  combatePrivadoMestre?: EstadoCombatePrivadoMestre;
  onSalvarCombate?: (estado: EstadoCombateSessao) => Promise<void> | void;
  onSalvarCombatePrivado?: (privado: EstadoCombatePrivadoMestre) => Promise<void> | void;
  onChange: (nova: FichaPersonagem) => void;
  onSalvarManual: () => Promise<boolean> | boolean;
  onExportar: () => void;
  onVoltar: () => void;
  rotuloVoltar?: string;
  modoEmbutido?: boolean;
}

const STORAGE_KEY_ORDEM_PREFERIDA = '@trpg_ordem_abas_preferida';

export const FichaDetalheScreen: React.FC<Props> = ({
  ficha,
  somenteLeitura = false,
  usuarioAtual,
  mesaAtiva = null,
  papelNaMesa = null,
  estadoConexaoSessao = 'desconectado',
  membrosAoVivo = [],
  rolagensAoVivo = [],
  entrouEmTimestampSessao = null,
  rolagemLocalAnimacao = null,
  preferenciaAnimacao = 'todas',
  onAlterarPreferenciaAnimacao,
  somAtivo = true,
  onAlterarSomAtivo,
  onAnimarRolagemLocal,
  onRolarRapido,
  onEnviarRolagemSessao,
  onIniciarSessao,
  onEncerrarSessao,
  onLimparLogSessao,
  onReconectarSessao,
  onSairDaSessao,
  onRegistrarAtividadeSessao,
  onAbrirMesas,
  onAlterarVisibilidadeFicha,
  onInspecionarFichaMembro,
  fichasDisponiveis = [],
  onTrocarFichaNaSessao,
  rolagensNaoLidas = 0,
  onVisualizarLog,
  idsRolagensAnimadasRef,
  onBottomSheetMesaVisivelChange,
  onAtualizarFichaInspecionada,
  atualizandoFichaInspecionada = false,
  modoTempoRealInspecao,
  onAlternarModoTempoRealInspecao,
  ultimaAtualizacaoInspecaoEm = null,
  combateAoVivo = ESTADO_COMBATE_INICIAL,
  combatePrivadoMestre = ESTADO_COMBATE_PRIVADO_INICIAL,
  onSalvarCombate,
  onSalvarCombatePrivado,
  onChange,
  onSalvarManual,
  onExportar,
  onVoltar,
  rotuloVoltar = '← Fichas',
  modoEmbutido = false,
}) => {
  const { colors: COLORS, temaMeta, abrirSeletorTema } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 850;
  const isReadOnly = !!somenteLeitura || !!ficha.isCompartilhadaComigo;

  const [menuMobileFichaAberto, setMenuMobileFichaAberto] = useState(false);

  // Estados de interface da Sessão Online (usados SOMENTE quando houver mesaAtiva)
  const sessaoOnlineAtiva = Boolean(mesaAtiva && estadoConexaoSessao !== 'desconectado');
  const [painelMesaRecolhidoDesktop, setPainelMesaRecolhidoDesktop] = useState(false);
  const [faixaGrupoRecolhidaMobile, setFaixaGrupoRecolhidaMobile] = useState(false);
  const [bottomSheetMesaAberto, setBottomSheetMesaAberto] = useState(false);
  const [abaBottomSheetMesa, setAbaBottomSheetMesa] = useState<AbaPainelMesa>('rolar');

  // Fecha Bottom Sheet automaticamente caso o usuário saia da sessão
  useEffect(() => {
    if (!sessaoOnlineAtiva) {
      setBottomSheetMesaAberto(false);
    }
  }, [sessaoOnlineAtiva]);

  // Informa o App quando o Bottom Sheet mobile está aberto para suprimir o overlay global duplicado
  const bottomSheetEfetivoVisivel = Boolean(!isDesktop && sessaoOnlineAtiva && bottomSheetMesaAberto);
  useEffect(() => {
    onBottomSheetMesaVisivelChange?.(bottomSheetEfetivoVisivel);
    return () => {
      if (bottomSheetEfetivoVisivel) {
        onBottomSheetMesaVisivelChange?.(false);
      }
    };
  }, [bottomSheetEfetivoVisivel, onBottomSheetMesaVisivelChange]);

  // Wrapper seguro para evitar mutações em fichas de somente leitura
  const handleSafeChange = (nova: FichaPersonagem) => {
    if (isReadOnly) return;
    onChange(nova);
  };

  // Bloqueio rigoroso de edição em modo somente leitura no Web e Electron Desktop
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'trpg-readonly-mode-lock';
      let tag = document.getElementById(styleId);
      if (isReadOnly) {
        if (!tag) {
          tag = document.createElement('style');
          tag.id = styleId;
          tag.innerHTML = `
            .trpg-readonly-mode input,
            .trpg-readonly-mode textarea,
            .trpg-readonly-mode select,
            .trpg-readonly-mode [contenteditable="true"] {
              pointer-events: none !important;
              background-color: rgba(0, 0, 0, 0.04) !important;
              cursor: not-allowed !important;
              user-select: text !important;
            }
            .trpg-readonly-mode [role="button"]:not(.trpg-allow-click),
            .trpg-readonly-mode button:not(.trpg-allow-click) {
              opacity: 0.75 !important;
              pointer-events: none !important;
              cursor: not-allowed !important;
            }
          `;
          document.head.appendChild(tag);
        }
      } else if (tag) {
        tag.remove();
      }
      return () => {
        if (tag) tag.remove();
      };
    }
  }, [isReadOnly]);

  // Ordem reordenável das abas (com persistência na ficha e em preferência geral)
  const [ordemAbas, setOrdemAbas] = useState<AbaKey[]>(() => {
    if (Array.isArray(ficha.ordemAbas) && ficha.ordemAbas.length > 0) {
      const salvas = ficha.ordemAbas.filter((k) => k in TODAS_AS_ABAS) as AbaKey[];
      const faltantes = ORDEM_ABAS_PADRAO.filter((k) => !salvas.includes(k));
      return [...salvas, ...faltantes];
    }
    return ORDEM_ABAS_PADRAO;
  });

  // Tenta carregar preferência global caso a ficha não tenha ordem definida
  useEffect(() => {
    if (!ficha.ordemAbas || ficha.ordemAbas.length === 0) {
      AsyncStorage.getItem(STORAGE_KEY_ORDEM_PREFERIDA)
        .then((salva) => {
          if (salva) {
            try {
              const parsed = JSON.parse(salva) as AbaKey[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                const validas = parsed.filter((k) => k in TODAS_AS_ABAS);
                const faltantes = ORDEM_ABAS_PADRAO.filter((k) => !validas.includes(k));
                const completa = [...validas, ...faltantes];
                setOrdemAbas(completa);
                onChange({ ...ficha, ordemAbas: completa });
              }
            } catch {
              // fallback silencioso
            }
          }
        })
        .catch(() => { });
    }
  }, []);

  // Garante que a ordem reaja a mudanças externas na ficha
  useEffect(() => {
    if (Array.isArray(ficha.ordemAbas) && ficha.ordemAbas.length > 0) {
      const salvas = ficha.ordemAbas.filter((k) => k in TODAS_AS_ABAS) as AbaKey[];
      const faltantes = ORDEM_ABAS_PADRAO.filter((k) => !salvas.includes(k));
      const completa = [...salvas, ...faltantes];
      setOrdemAbas(completa);
    }
  }, [ficha.id, JSON.stringify(ficha.ordemAbas)]);

  // Estado das abas selecionadas por Chave
  const [abaMobile, setAbaMobile] = useState<AbaKey>('atributos');
  const [abaEsquerda, setAbaEsquerda] = useState<AbaKey>('atributos');
  const [abaDireita, setAbaDireita] = useState<AbaKey>('habilidades_classe');

  // Modal de Organização de Abas
  const [modalReordenarAberto, setModalReordenarAberto] = useState(false);

  // Split View no Desktop
  const [splitAtivo, setSplitAtivo] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5); // 50% / 50%
  const [isDragging, setIsDragging] = useState(false);
  const [containerWidth, setContainerWidth] = useState(1200);
  const [compendioGeralAberto, setCompendioGeralAberto] = useState(false);
  const scrollRefP1 = useRef<ScrollView | null>(null);
  const scrollRefP2 = useRef<ScrollView | null>(null);
  const scrollPosP1 = useRef(0);
  const scrollPosP2 = useRef(0);

  const atualizarOrdemAbas = (novaOrdem: AbaKey[]) => {
    setOrdemAbas(novaOrdem);
    handleSafeChange({ ...ficha, ordemAbas: novaOrdem });
    AsyncStorage.setItem(STORAGE_KEY_ORDEM_PREFERIDA, JSON.stringify(novaOrdem)).catch(() => { });
  };

  const atualizarAbasOcultas = (novasOcultas: string[]) => {
    handleSafeChange({ ...ficha, abasOcultas: novasOcultas });

    const abasVisiveis = ordemAbas.filter((k) => !novasOcultas.includes(k));
    const fallbackAba = abasVisiveis[0] || 'atributos';

    if (novasOcultas.includes(abaMobile)) {
      setAbaMobile(fallbackAba);
    }
    if (novasOcultas.includes(abaEsquerda)) {
      setAbaEsquerda(fallbackAba);
    }
    if (novasOcultas.includes(abaDireita)) {
      const outraFallback = abasVisiveis.find((k) => k !== fallbackAba) || fallbackAba;
      setAbaDireita(outraFallback);
    }
  };

  const handleAdicionarTalento = (talento: TalentoData) => {
    const novo = converterTalentoParaItem(talento);
    handleSafeChange({ ...ficha, talentos: [...ficha.talentos, novo] });
  };

  const handleAdicionarMagia = (magia: MagiaData) => {
    const nova = converterMagiaParaItem(magia);
    handleSafeChange({ ...ficha, magias: [...ficha.magias, nova] });
  };

  const handleAdicionarManobra = (manobra: PosturaData | GolpeMarcialData) => {
    const nova = converterManobraParaItem(manobra);
    const manobrasAtuais = Array.isArray(ficha.manobras) ? ficha.manobras : [];
    handleSafeChange({ ...ficha, manobras: [...manobrasAtuais, nova] });
  };

  const handleAplicarRaca = (raca: RacaData) => {
    const novosTracos: HabilidadeOuTalento[] = raca.tracosRaciais.map((t) => ({
      id: gerarId(),
      nome: `${t.nome} (${raca.nome})`,
      descricao: t.descricao,
    }));
    handleSafeChange({
      ...ficha,
      raca: raca.nome,
      tamanho: raca.tamanho,
      deslocamento: `${raca.deslocamento}m`,
      habilidadesRaca: [...ficha.habilidadesRaca, ...novosTracos],
    });
  };

  const handleAplicarClasse = (classe: ClasseData) => {
    handleSafeChange(sincronizarTalentosIniciaisDeClasse(aplicarClasseNaFicha(ficha, classe)));
  };

  const handleAdicionarEquipamento = (equip: EquipamentoData) => {
    if (isEquipamentoArma(equip)) {
      const novaArma = converterArmaParaItem(equip);
      handleSafeChange({ ...ficha, armas: [...ficha.armas, novaArma] });
    } else if (isEquipamentoArmaduraOuEscudo(equip)) {
      const novaArmadura = converterArmaduraParaItem(equip);
      handleSafeChange({ ...ficha, armaduras: [...ficha.armaduras, novaArmadura] });
    } else {
      const novoItem = converterItemGeralParaItem(equip);
      handleSafeChange({ ...ficha, itensGerais: [...ficha.itensGerais, novoItem] });
    }
  };

  const caTotal = calcularCaTotal(ficha);

  const handleSalvarClick = async () => {
    const sucesso = await onSalvarManual();
    if (sucesso) {
      if (Platform.OS === 'web') {
        window.alert('Ficha salva com sucesso!');
      } else {
        Alert.alert('Sucesso', 'Ficha salva com sucesso!');
      }
    }
  };

  // Alterna ativação da Split View
  const handleToggleSplit = () => {
    if (!splitAtivo) {
      const proximaDireita = ordemAbas.find((k) => k !== abaEsquerda) || 'habilidades_classe';
      setAbaDireita(proximaDireita);
      setSplitAtivo(true);
    } else {
      setSplitAtivo(false);
    }
  };

  // Seleção de aba no Painel 1 (com swap se já estiver no Painel 2)
  const handleSelecionarAbaEsquerda = (chave: AbaKey) => {
    if (chave === abaEsquerda) return;
    if (splitAtivo && chave === abaDireita) {
      setAbaDireita(abaEsquerda);
    }
    setAbaEsquerda(chave);
  };

  // Seleção de aba no Painel 2 (com swap se já estiver no Painel 1)
  const handleSelecionarAbaDireita = (chave: AbaKey) => {
    if (chave === abaDireita) return;
    if (splitAtivo && chave === abaEsquerda) {
      setAbaEsquerda(abaDireita);
    }
    setAbaDireita(chave);
  };

  // Dragging do Splitter no Web / Electron
  const splitRatioRef = useRef(splitRatio);
  splitRatioRef.current = splitRatio;
  const containerWidthRef = useRef(containerWidth);
  containerWidthRef.current = containerWidth;

  const handleMouseDown = (e: any) => {
    if (Platform.OS !== 'web') return;
    setIsDragging(true);
    const startX = e.clientX;
    const startRatio = splitRatioRef.current;
    const currentContainerWidth = containerWidthRef.current || 1200;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      const newRatio = Math.max(0.2, Math.min(0.8, startRatio + dx / currentContainerWidth));
      setSplitRatio(newRatio);
    };

    const onMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Dragging do Splitter no Touch / Mobile
  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setIsDragging(true);
        },
        onPanResponderMove: (_, gestureState) => {
          const w = containerWidthRef.current || 1200;
          const delta = gestureState.dx / w;
          const novo = Math.max(0.2, Math.min(0.8, splitRatioRef.current + delta));
          setSplitRatio(novo);
        },
        onPanResponderRelease: () => {
          setIsDragging(false);
        },
        onPanResponderTerminate: () => {
          setIsDragging(false);
        },
      }),
    []
  );

  const pvTemp = ficha.buffsTemporarios?.pvTemporario || 0;
  const pvTexto = `PV ${ficha.pvAtual}${pvTemp > 0 ? ` (+${pvTemp} temp)` : ''}/${ficha.pvTotal}`;

  const subtituloDesktop = [
    ficha.raca?.trim(),
    ficha.classe?.trim(),
    `Nível Total: ${ficha.nivel}`,
    ficha.jogador?.trim() && `Jogador: ${ficha.jogador.trim()}`,
    pvTexto,
    `PM ${ficha.pmAtual}/${ficha.pmTotal}`,
    `CA ${caTotal}`,
  ]
    .filter(Boolean)
    .join(' • ');

  // Renderizador centralizado do conteúdo de qualquer aba por chave
  // Em modo somente leitura (inspeção de ficha de outro jogador pelo Mestre ou colegas),
  // bloqueia rolagens 1-toque para impedir rolar dados em nome de outro jogador.
  const onRolarRapidoEfetivo = isReadOnly ? undefined : onRolarRapido;

  const renderConteudoAba = (chave: AbaKey) => {
    let conteudo = null;
    switch (chave) {
      case 'dados_cadastrais':
        conteudo = <AbaDadosCadastrais ficha={ficha} onChange={handleSafeChange} />;
        break;
      case 'atributos':
        conteudo = (
          <AbaAtributos
            ficha={ficha}
            onChange={handleSafeChange}
            onRolarRapido={onRolarRapidoEfetivo}
          />
        );
        break;
      case 'pericias':
        conteudo = (
          <AbaPericias
            ficha={ficha}
            onChange={handleSafeChange}
            onRolarRapido={onRolarRapidoEfetivo}
          />
        );
        break;
      case 'habilidades_raca':
        conteudo = <AbaHabilidadesRaca ficha={ficha} onChange={handleSafeChange} />;
        break;
      case 'habilidades_classe':
        conteudo = <AbaHabilidadesClasse ficha={ficha} onChange={handleSafeChange} />;
        break;
      case 'manobras':
        conteudo = <AbaManobras ficha={ficha} onChange={handleSafeChange} />;
        break;
      case 'talentos':
        conteudo = <AbaTalentos ficha={ficha} onChange={handleSafeChange} />;
        break;
      case 'magias':
        conteudo = <AbaMagias ficha={ficha} onChange={handleSafeChange} />;
        break;
      case 'equipamentos':
        conteudo = (
          <AbaEquipamentos
            ficha={ficha}
            onChange={handleSafeChange}
            onRolarRapido={onRolarRapidoEfetivo}
          />
        );
        break;
      default:
        return null;
    }

    return (
      <View
        style={[styles.abaConteudoWrapper, isReadOnly && styles.abaConteudoReadOnly]}
        // @ts-ignore
        className={isReadOnly ? 'trpg-readonly-mode' : undefined}
      >
        {isReadOnly && (
          <View style={styles.bannerReadOnlyAba}>
            <Text style={styles.bannerReadOnlyAbaIcon}>🔒</Text>
            <Text style={styles.bannerReadOnlyAbaText}>
              Ficha em modo somente leitura (Dono:{' '}
              <Text style={styles.bannerReadOnlyAbaBold}>{ficha.donoNome || 'Outro Jogador'}</Text>
              ). Edição e rolagens diretas desabilitadas.
              {modoTempoRealInspecao
                ? ' • Sincronização em tempo real ativa.'
                : ultimaAtualizacaoInspecaoEm
                ? ` • Atualizada às ${new Date(ultimaAtualizacaoInspecaoEm).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}.`
                : ''}
            </Text>
            {onAlternarModoTempoRealInspecao && (
              <TouchableOpacity
                style={[
                  styles.bannerReadOnlyLiveToggle,
                  modoTempoRealInspecao && styles.bannerReadOnlyLiveToggleAtivo,
                ]}
                onPress={() => onAlternarModoTempoRealInspecao(!modoTempoRealInspecao)}
                activeOpacity={0.8}
                accessibilityRole="switch"
                accessibilityState={{ checked: Boolean(modoTempoRealInspecao) }}
                accessibilityLabel="Alternar atualização em tempo real da ficha inspecionada"
              >
                <Text
                  style={[
                    styles.bannerReadOnlyLiveToggleText,
                    modoTempoRealInspecao && styles.bannerReadOnlyLiveToggleTextAtivo,
                  ]}
                >
                  {modoTempoRealInspecao ? '📡 Tempo real: ON' : '📡 Tempo real: OFF'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        {conteudo}
      </View>
    );
  };

  // Barra de abas reutilizável com botão de Organizar e botões de rolagem lateral rápida
  const renderTabBar = (
    abaSelecionada: AbaKey,
    onSelecionar: (chave: AbaKey) => void,
    outroPainelAba?: AbaKey,
    rotuloPainel?: string,
    onFecharPainel?: () => void
  ) => {
    const isPainel2 = rotuloPainel === 'Painel 2';
    const targetRef = isPainel2 ? scrollRefP2 : scrollRefP1;
    const posRef = isPainel2 ? scrollPosP2 : scrollPosP1;

    const handleRolarEsquerda = () => {
      const novoX = Math.max(0, posRef.current - 240);
      posRef.current = novoX;
      targetRef.current?.scrollTo({ x: novoX, animated: true });
    };

    const handleRolarDireita = () => {
      const novoX = posRef.current + 240;
      posRef.current = novoX;
      targetRef.current?.scrollTo({ x: novoX, animated: true });
    };

    return (
      <View style={styles.tabBarWrap}>
        {/* Botão de navegação para a Esquerda */}
        <TouchableOpacity
          style={styles.tabScrollArrowBtn}
          onPress={handleRolarEsquerda}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityLabel="Rolar abas para a esquerda"
        >
          <Text style={styles.tabScrollArrowText}>◀</Text>
        </TouchableOpacity>

        <ScrollView
          ref={targetRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarScroll}
          keyboardShouldPersistTaps="handled"
          style={styles.tabBarScrollView}
          onScroll={(e) => {
            posRef.current = e.nativeEvent.contentOffset.x;
          }}
          scrollEventThrottle={16}
          // @ts-ignore
          onWheel={(e: any) => {
            if (e.deltaY) {
              const novoX = Math.max(0, posRef.current + e.deltaY * 1.5);
              posRef.current = novoX;
              targetRef.current?.scrollTo({ x: novoX, animated: false });
            }
          }}
        >
          {rotuloPainel && (
            <View style={styles.paneIndicator}>
              <Text style={styles.paneIndicatorText}>{rotuloPainel}</Text>
            </View>
          )}

          {ordemAbas
            .filter((chave) => !ficha.abasOcultas?.includes(chave))
            .map((chave) => {
            const info = TODAS_AS_ABAS[chave];
            if (!info) return null;
            const selecionada = abaSelecionada === chave;
            const abertaNoOutro = splitAtivo && outroPainelAba === chave;

            return (
              <TouchableOpacity
                key={chave}
                style={[
                  styles.tabItem,
                  selecionada && styles.tabItemActive,
                  abertaNoOutro && styles.tabItemNoOutro,
                ]}
                onPress={() => onSelecionar(chave)}
                activeOpacity={0.7}
              >
                <View style={styles.tabItemContent}>
                  <Text style={styles.tabIcon}>{info.icone}</Text>
                  <Text
                    style={[
                      styles.tabText,
                      selecionada && styles.tabTextActive,
                      abertaNoOutro && styles.tabTextNoOutro,
                    ]}
                  >
                    {info.titulo}
                  </Text>
                  {abertaNoOutro && (
                    <View style={styles.badgeOutroPainel}>
                      <Text style={styles.badgeOutroPainelText}>
                        {rotuloPainel === 'Painel 1' ? 'no P2 ⇄' : 'no P1 ⇄'}
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
          {/* Opção no final do scroll das abas */}
          <TouchableOpacity
            style={styles.tabItemOrganizar}
            onPress={() => setModalReordenarAberto(true)}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <View style={styles.tabItemContent}>
              <Text style={styles.tabIcon}>⚙️</Text>
              <Text style={styles.tabTextOrganizar}>Ordem das Abas</Text>
            </View>
          </TouchableOpacity>

          {/* Botão de Fechar no Painel 2 */}
          {onFecharPainel && (
            <TouchableOpacity
              style={styles.btnFecharDivisao}
              onPress={onFecharPainel}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            >
              <Text style={styles.btnFecharDivisaoText}>✕ Fechar</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* Botão de navegação para a Direita */}
        <TouchableOpacity
          style={styles.tabScrollArrowBtn}
          onPress={handleRolarDireita}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityLabel="Rolar abas para a direita"
        >
          <Text style={styles.tabScrollArrowText}>▶</Text>
        </TouchableOpacity>

        {/* Botão fixo no canto da listagem das abas para acesso rápido */}
        <TouchableOpacity
          style={styles.fixedTabOrganizarBtn}
          onPress={() => setModalReordenarAberto(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityLabel="Organizar Ordem das Abas"
        >
          <Text style={styles.fixedTabOrganizarIcon}>⚙️</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Bar Responsiva (ou barra compacta quando embutida dentro da aba da Mesa no mobile) */}
      {modoEmbutido ? (
        <View style={styles.embutidoInfoBar}>
          <View style={styles.embutidoInfoTextCol}>
            <Text style={styles.embutidoInfoTitle} numberOfLines={1}>
              {isReadOnly ? '👁️' : '🛡️'} {ficha.nomePersonagem?.trim() || 'Ficha de Personagem'}
            </Text>
            <Text style={styles.embutidoInfoSub} numberOfLines={1}>
              {pvTexto} • PM {ficha.pmAtual}/{ficha.pmTotal} • CA {caTotal}
            </Text>
          </View>
          <View style={styles.embutidoInfoActions}>
            {!isReadOnly ? (
              <>
                <TouchableOpacity
                  style={styles.embutidoBtnSave}
                  onPress={handleSalvarClick}
                  activeOpacity={0.8}
                >
                  <Text style={styles.embutidoBtnSaveText}>Salvar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.embutidoBtnMenu}
                  onPress={() => setMenuMobileFichaAberto(true)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Abrir menu da ficha"
                >
                  <Text style={styles.embutidoBtnMenuText}>☰</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                {onAtualizarFichaInspecionada && (
                  <TouchableOpacity
                    style={[
                      styles.embutidoBtnRefresh,
                      atualizandoFichaInspecionada && styles.btnActionDisabled,
                    ]}
                    onPress={() => {
                      void onAtualizarFichaInspecionada();
                    }}
                    disabled={atualizandoFichaInspecionada}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Atualizar ficha inspecionada"
                  >
                    <Text style={styles.embutidoBtnRefreshText}>
                      {atualizandoFichaInspecionada ? '⏳...' : '↻ Atualizar'}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.embutidoBtnExport}
                  onPress={onExportar}
                  activeOpacity={0.8}
                >
                  <Text style={styles.embutidoBtnExportText}>Exportar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.embutidoBtnClose}
                  onPress={onVoltar}
                  activeOpacity={0.8}
                  accessibilityLabel="Fechar ficha inspecionada"
                >
                  <Text style={styles.embutidoBtnCloseText}>✕</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      ) : (
        <View style={[styles.topBar, isDesktop ? styles.topBarDesktop : styles.topBarMobile]}>
          <View style={[styles.topBarContent, isDesktop && styles.desktopMaxWidth]}>
            <TouchableOpacity style={styles.backBtn} onPress={onVoltar} activeOpacity={0.8}>
              <Text style={styles.backBtnText}>{rotuloVoltar}</Text>
            </TouchableOpacity>

            <View style={styles.titleCol}>
              <View style={styles.titleWithBadgeRow}>
                <Text style={styles.titleText} numberOfLines={1} ellipsizeMode="tail">
                  {ficha.nomePersonagem?.trim() || 'Ficha de Personagem'}
                </Text>
                {isReadOnly && (
                  <View style={styles.badgeReadOnlyHeader}>
                    <Text style={styles.badgeReadOnlyHeaderText} numberOfLines={1}>
                      👁️ Somente Leitura (Dono: {ficha.donoNome || 'Outro Jogador'})
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.subtitleText} numberOfLines={1} ellipsizeMode="tail">
                {isDesktop
                  ? subtituloDesktop || 'Tormenta RPG'
                  : `${pvTexto} • PM ${ficha.pmAtual}/${ficha.pmTotal} • CA ${caTotal}`}
              </Text>
            </View>

            {isDesktop ? (
              <View style={styles.topRightActions}>
                {/* Botão discreto no cabeçalho para conectar ou ver/alternar status da mesa */}
                {(sessaoOnlineAtiva || (usuarioAtual && onAbrirMesas)) && (
                  <TouchableOpacity
                    style={[
                      styles.mesaHeaderBtn,
                      sessaoOnlineAtiva &&
                        (estadoConexaoSessao === 'conectado'
                          ? styles.mesaHeaderBtnConectada
                          : styles.mesaHeaderBtnPausada),
                    ]}
                    onPress={() => {
                      if (sessaoOnlineAtiva) {
                        onRegistrarAtividadeSessao?.();
                        setPainelMesaRecolhidoDesktop((prev) => !prev);
                      } else {
                        onAbrirMesas?.();
                      }
                    }}
                    activeOpacity={0.8}
                    accessibilityLabel={
                      sessaoOnlineAtiva
                        ? 'Abrir ou recolher painel da mesa online'
                        : 'Conectar a uma mesa online'
                    }
                  >
                    <Text style={styles.mesaHeaderBtnText}>
                      {sessaoOnlineAtiva
                        ? estadoConexaoSessao === 'conectado'
                          ? '🟢 Mesa'
                          : '⏸️ Mesa'
                        : '🎲 Mesa'}
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.compendioTopBtn}
                  onPress={abrirSeletorTema}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Alterar Tema (${temaMeta.nome})`}
                >
                  <Text style={styles.compendioTopBtnText}>🎨</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.compendioTopBtn}
                  onPress={() => {
                    if (Platform.OS === 'web') {
                      abrirCompendioEmJanelaSeparada();
                    } else {
                      setCompendioGeralAberto(true);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.compendioTopBtnText}>📖 Compêndio</Text>
                </TouchableOpacity>

                {/* Botão para Ativar/Desativar Split View no Desktop */}
                <TouchableOpacity
                  style={[styles.splitBtn, splitAtivo && styles.splitBtnActive]}
                  onPress={handleToggleSplit}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.splitBtnText, splitAtivo && styles.splitBtnTextActive]}>
                    {splitAtivo ? '✕ Fechar Divisão' : '◫ Dividir Tela'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.exportBtn} onPress={onExportar} activeOpacity={0.8}>
                  <Text style={styles.exportBtnText}>Exportar</Text>
                </TouchableOpacity>

                {isReadOnly && onAtualizarFichaInspecionada && (
                  <TouchableOpacity
                    style={[
                      styles.refreshInspectBtn,
                      atualizandoFichaInspecionada && styles.btnActionDisabled,
                    ]}
                    onPress={() => {
                      void onAtualizarFichaInspecionada();
                    }}
                    disabled={atualizandoFichaInspecionada}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Atualizar ficha inspecionada"
                  >
                    <Text style={styles.refreshInspectBtnText}>
                      {atualizandoFichaInspecionada ? '⏳ Atualizando...' : '↻ Atualizar'}
                    </Text>
                  </TouchableOpacity>
                )}

                {!isReadOnly && (
                  <TouchableOpacity style={styles.saveBtn} onPress={handleSalvarClick} activeOpacity={0.8}>
                    <Text style={styles.saveBtnText}>Salvar</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.topRightActions}>
                {isReadOnly && onAtualizarFichaInspecionada && (
                  <TouchableOpacity
                    style={[
                      styles.refreshInspectBtn,
                      atualizandoFichaInspecionada && styles.btnActionDisabled,
                    ]}
                    onPress={() => {
                      void onAtualizarFichaInspecionada();
                    }}
                    disabled={atualizandoFichaInspecionada}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Atualizar ficha inspecionada"
                  >
                    <Text style={styles.refreshInspectBtnText}>
                      {atualizandoFichaInspecionada ? '⏳...' : '↻ Atualizar'}
                    </Text>
                  </TouchableOpacity>
                )}
                {!isReadOnly && (
                  <TouchableOpacity style={styles.saveBtn} onPress={handleSalvarClick} activeOpacity={0.8}>
                    <Text style={styles.saveBtnText}>Salvar</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.btnMenuHamburgerFicha}
                  onPress={() => setMenuMobileFichaAberto(true)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Abrir menu da ficha"
                >
                  <Text style={styles.btnMenuHamburgerFichaText}>☰</Text>
                  {sessaoOnlineAtiva && estadoConexaoSessao === 'conectado' && (
                    <View style={styles.hamburgerDotOnline} />
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      )}

      {/* Corpo da Ficha: Mobile (1 Coluna) vs Desktop (Split View Redimensionável ou 1 Coluna) */}
      {!isDesktop ? (
        /* Layout Mobile: 1 Coluna (modo solo 100% inalterado quando não há sessão ativa) */
        <View style={styles.mobileBody}>
          {renderTabBar(abaMobile, setAbaMobile)}

          {/* Faixa fina recolhível (~32px) com PV dos colegas — visível SOMENTE em sessão ativa fora do modo embutido */}
          {sessaoOnlineAtiva && !modoEmbutido && (
            <View style={styles.mobileGrupoStripWrap}>
              {faixaGrupoRecolhidaMobile ? (
                <TouchableOpacity
                  style={styles.mobileGrupoCollapsedBar}
                  onPress={() => {
                    onRegistrarAtividadeSessao?.();
                    setFaixaGrupoRecolhidaMobile(false);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.mobileGrupoCollapsedText}>
                    👥 Grupo ({membrosAoVivo.length}) — {mesaAtiva?.nome} ▼
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.mobileGrupoStripRow}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.mobileGrupoPillsScroll}
                  >
                    {membrosAoVivo.length === 0 ? (
                      <TouchableOpacity
                        style={styles.mobileGrupoPillEmpty}
                        onPress={() => {
                          setAbaBottomSheetMesa('grupo');
                          setBottomSheetMesaAberto(true);
                        }}
                      >
                        <Text style={styles.mobileGrupoPillEmptyText}>
                          👥 Aguardando colegas na mesa...
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      membrosAoVivo.map((membro) => {
                        const pct = membro.pvMax > 0 ? membro.pvAtual / membro.pvMax : 0;
                        const corPv =
                          membro.pvAtual <= 0
                            ? COLORS.danger
                            : pct <= 0.3
                            ? COLORS.danger
                            : pct <= 0.6
                            ? '#D97706'
                            : COLORS.success;

                        return (
                          <TouchableOpacity
                            key={membro.uid}
                            style={styles.mobileGrupoPill}
                            onPress={() => {
                              onRegistrarAtividadeSessao?.();
                              setAbaBottomSheetMesa('grupo');
                              setBottomSheetMesaAberto(true);
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.mobileGrupoDot}>
                              {ehMembroOnlineEfetivo(membro) ? '🟢' : '⚪'}
                            </Text>
                            <Text style={styles.mobileGrupoNome} numberOfLines={1}>
                              {membro.nomePersonagem}
                            </Text>
                            <Text style={[styles.mobileGrupoPv, { color: corPv }]}>
                              {membro.pvAtual}/{membro.pvMax}
                            </Text>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </ScrollView>

                  <TouchableOpacity
                    style={styles.mobileGrupoToggleBtn}
                    onPress={() => setFaixaGrupoRecolhidaMobile(true)}
                    activeOpacity={0.75}
                    accessibilityLabel="Recolher faixa do grupo"
                  >
                    <Text style={styles.mobileGrupoToggleText}>▲</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          <View style={styles.contentWrap}>
            {renderConteudoAba(abaMobile)}
          </View>

          {/* Botão flutuante discreto 🎲 no canto inferior direito — SOMENTE em sessão ativa fora do modo embutido */}
          {sessaoOnlineAtiva && !modoEmbutido && (
            <TouchableOpacity
              style={styles.fabMesaMobile}
              onPress={() => {
                onRegistrarAtividadeSessao?.();
                setAbaBottomSheetMesa(rolagensNaoLidas > 0 ? 'log' : 'rolar');
                setBottomSheetMesaAberto(true);
              }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={
                rolagensNaoLidas > 0
                  ? `Abrir painel da mesa online (${rolagensNaoLidas} novas rolagens)`
                  : 'Abrir painel da mesa online'
              }
            >
              <Text style={styles.fabMesaMobileIcon}>🎲</Text>
              {!bottomSheetMesaAberto && rolagensNaoLidas > 0 && (
                <View style={styles.fabMesaUnreadBadge}>
                  <Text style={styles.fabMesaUnreadBadgeText}>
                    {rolagensNaoLidas > 9 ? '9+' : rolagensNaoLidas}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        </View>
      ) : (
        /* Layout Desktop: Split View 70/30 com PainelMesa à direita quando em sessão ativa; 100% solo caso contrário */
        <View style={styles.desktopWithMesaWrap}>
          <View
            style={[
              styles.desktopSheetArea,
              sessaoOnlineAtiva && !painelMesaRecolhidoDesktop && styles.desktopSheetAreaComMesa,
            ]}
          >
            {splitAtivo ? (
              /* Layout Desktop Interno: 2 Painéis com Divisória Arrastável */
              <View
                style={styles.desktopSplitBody}
                onLayout={(e) => {
                  const w = e.nativeEvent.layout.width;
                  if (w > 0) setContainerWidth(w);
                }}
              >
                {/* Painel 1 (Esquerda) */}
                <View style={[styles.paneWrap, { flex: splitRatio }]}>
                  {renderTabBar(
                    abaEsquerda,
                    handleSelecionarAbaEsquerda,
                    abaDireita,
                    'Painel 1'
                  )}
                  <View style={styles.contentWrap}>
                    {renderConteudoAba(abaEsquerda)}
                  </View>
                </View>

                {/* Barra Divisória Arrastável (Splitter) */}
                <View
                  style={[styles.resizer, isDragging && styles.resizerActive]}
                  {...panResponder.panHandlers}
                  // @ts-ignore
                  onMouseDown={handleMouseDown}
                  // @ts-ignore
                  onDoubleClick={() => setSplitRatio(0.5)}
                >
                  <View style={styles.resizerLine} />
                  <View style={styles.resizerHandle}>
                    <Text style={styles.resizerHandleDots}>⋮</Text>
                  </View>
                  <View style={styles.resizerLine} />
                </View>

                {/* Painel 2 (Direita) */}
                <View style={[styles.paneWrap, { flex: 1 - splitRatio }]}>
                  {renderTabBar(
                    abaDireita,
                    handleSelecionarAbaDireita,
                    abaEsquerda,
                    'Painel 2',
                    () => setSplitAtivo(false)
                  )}
                  <View style={styles.contentWrap}>
                    {renderConteudoAba(abaDireita)}
                  </View>
                </View>
              </View>
            ) : (
              /* Layout Desktop: Painel Único (Padrão) */
              <View style={styles.desktopSingleBody}>
                {renderTabBar(abaEsquerda, setAbaEsquerda)}
                <View style={styles.contentWrap}>
                  {renderConteudoAba(abaEsquerda)}
                </View>
              </View>
            )}
          </View>

          {/* PainelMesa fixo à direita (~30%, recolhível) no Desktop durante sessão ativa */}
          {sessaoOnlineAtiva && mesaAtiva && onEnviarRolagemSessao && (
            painelMesaRecolhidoDesktop ? (
              <TouchableOpacity
                style={styles.desktopMesaExpandStrip}
                onPress={() => {
                  onRegistrarAtividadeSessao?.();
                  setPainelMesaRecolhidoDesktop(false);
                }}
                activeOpacity={0.85}
                accessibilityLabel={
                  rolagensNaoLidas > 0
                    ? `Expandir painel da mesa online (${rolagensNaoLidas} novas rolagens)`
                    : 'Expandir painel da mesa online'
                }
              >
                <Text style={styles.desktopMesaExpandIcon}>«</Text>
                <Text style={styles.desktopMesaExpandDice}>🎲</Text>
                <Text style={styles.desktopMesaExpandLabel}>Mesa</Text>
                {rolagensNaoLidas > 0 && (
                  <View style={styles.desktopMesaUnreadBadge}>
                    <Text style={styles.desktopMesaUnreadBadgeText}>
                      {rolagensNaoLidas > 9 ? '9+' : rolagensNaoLidas}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.desktopMesaSidebar}>
                <PainelMesa
                  mesaAtiva={mesaAtiva}
                  papelNaMesa={papelNaMesa ?? 'jogador'}
                  estadoConexao={estadoConexaoSessao}
                  membrosAoVivo={membrosAoVivo}
                  rolagensAoVivo={rolagensAoVivo}
                  rolagensNaoLidas={rolagensNaoLidas}
                  onVisualizarLog={onVisualizarLog}
                  usuarioAtual={usuarioAtual}
                  fichaAtual={ficha}
                  preferenciaAnimacao={preferenciaAnimacao}
                  onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
                  somAtivo={somAtivo}
                  onAlterarSomAtivo={onAlterarSomAtivo}
                  onAnimarRolagemLocal={onAnimarRolagemLocal}
                  onEnviarRolagem={onEnviarRolagemSessao}
                  onIniciarSessao={onIniciarSessao}
                  onEncerrarSessao={onEncerrarSessao}
                  onLimparLog={onLimparLogSessao}
                  onReconectar={onReconectarSessao}
                  onSairDaSessao={onSairDaSessao}
                  onRecolher={() => setPainelMesaRecolhidoDesktop(true)}
                  onRegistrarAtividade={onRegistrarAtividadeSessao}
                  onAtualizarCondicoes={
                    !isReadOnly
                      ? (novas) =>
                          handleSafeChange({
                            ...ficha,
                            condicoes: novas.length > 0 ? novas : undefined,
                          })
                      : undefined
                  }
                  onAlterarVisibilidadeFicha={!isReadOnly ? onAlterarVisibilidadeFicha : undefined}
                  onInspecionarFichaMembro={onInspecionarFichaMembro}
                  fichasDisponiveis={!isReadOnly ? fichasDisponiveis : []}
                  onTrocarFichaNaSessao={!isReadOnly ? onTrocarFichaNaSessao : undefined}
                  combateAoVivo={combateAoVivo}
                  combatePrivadoMestre={combatePrivadoMestre}
                  onSalvarCombate={onSalvarCombate}
                  onSalvarCombatePrivado={onSalvarCombatePrivado}
                />
              </View>
            )
          )}
        </View>
      )}

      {/* Bottom Sheet Mobile (~60% altura) preservando a aba e posição de scroll da ficha por trás */}
      {!isDesktop && !modoEmbutido && sessaoOnlineAtiva && mesaAtiva && onEnviarRolagemSessao && (
        <Modal
          visible={bottomSheetMesaAberto}
          transparent
          animationType="slide"
          onRequestClose={() => setBottomSheetMesaAberto(false)}
        >
          <View style={styles.bottomSheetOverlay}>
            <TouchableWithoutFeedback onPress={() => setBottomSheetMesaAberto(false)}>
              <View style={styles.bottomSheetBackdrop} />
            </TouchableWithoutFeedback>

            <View style={styles.bottomSheetContainer}>
              <View style={styles.bottomSheetHandleWrap}>
                <View style={styles.bottomSheetHandle} />
              </View>
              <PainelMesa
                mesaAtiva={mesaAtiva}
                papelNaMesa={papelNaMesa ?? 'jogador'}
                estadoConexao={estadoConexaoSessao}
                membrosAoVivo={membrosAoVivo}
                rolagensAoVivo={rolagensAoVivo}
                rolagensNaoLidas={rolagensNaoLidas}
                onVisualizarLog={onVisualizarLog}
                usuarioAtual={usuarioAtual}
                fichaAtual={ficha}
                abaInicial={abaBottomSheetMesa}
                modoCompacto={true}
                preferenciaAnimacao={preferenciaAnimacao}
                onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
                somAtivo={somAtivo}
                onAlterarSomAtivo={onAlterarSomAtivo}
                onAnimarRolagemLocal={onAnimarRolagemLocal}
                onEnviarRolagem={onEnviarRolagemSessao}
                onIniciarSessao={onIniciarSessao}
                onEncerrarSessao={onEncerrarSessao}
                onLimparLog={onLimparLogSessao}
                onReconectar={onReconectarSessao}
                combateAoVivo={combateAoVivo}
                combatePrivadoMestre={combatePrivadoMestre}
                onSalvarCombate={onSalvarCombate}
                onSalvarCombatePrivado={onSalvarCombatePrivado}
                onSairDaSessao={() => {
                  setBottomSheetMesaAberto(false);
                  onSairDaSessao?.();
                }}
                onRecolher={() => setBottomSheetMesaAberto(false)}
                onRegistrarAtividade={onRegistrarAtividadeSessao}
                onAtualizarCondicoes={
                  !isReadOnly
                    ? (novas) =>
                        handleSafeChange({
                          ...ficha,
                          condicoes: novas.length > 0 ? novas : undefined,
                        })
                    : undefined
                }
                onAlterarVisibilidadeFicha={!isReadOnly ? onAlterarVisibilidadeFicha : undefined}
                onInspecionarFichaMembro={onInspecionarFichaMembro}
                fichasDisponiveis={!isReadOnly ? fichasDisponiveis : []}
                onTrocarFichaNaSessao={!isReadOnly ? onTrocarFichaNaSessao : undefined}
              />
            </View>
            {bottomSheetMesaAberto && (
              <OverlayAnimacaoDados
                rolagensSessao={rolagensAoVivo}
                entrouEmTimestamp={entrouEmTimestampSessao}
                rolagemLocalDisparada={rolagemLocalAnimacao}
                usuarioUid={usuarioAtual?.uid || null}
                mestreUid={mesaAtiva?.mestreUid || null}
                preferencia={preferenciaAnimacao}
                somAtivo={somAtivo}
                idsJaAnimadosRef={idsRolagensAnimadasRef}
              />
            )}
          </View>
        </Modal>
      )}

      {/* Menu Hambúrguer Mobile da Ficha */}
      <Modal
        visible={menuMobileFichaAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuMobileFichaAberto(false)}
      >
        <TouchableWithoutFeedback onPress={() => setMenuMobileFichaAberto(false)}>
          <View style={styles.menuFichaOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.menuFichaSheet}>
                <View style={styles.menuFichaHeader}>
                  <Text style={styles.menuFichaTitle}>☰ Opções da Ficha</Text>
                  <TouchableOpacity
                    onPress={() => setMenuMobileFichaAberto(false)}
                    style={styles.menuFichaCloseBtn}
                  >
                    <Text style={styles.menuFichaCloseText}>✕</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.menuFichaList}>
                  {(sessaoOnlineAtiva || (usuarioAtual && onAbrirMesas)) && (
                    <TouchableOpacity
                      style={[
                        styles.menuFichaItem,
                        sessaoOnlineAtiva && styles.menuFichaItemMesaAtiva,
                      ]}
                      onPress={() => {
                        setMenuMobileFichaAberto(false);
                        if (sessaoOnlineAtiva) {
                          onRegistrarAtividadeSessao?.();
                          setAbaBottomSheetMesa('rolar');
                          setBottomSheetMesaAberto(true);
                        } else {
                          onAbrirMesas?.();
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.menuFichaIcon}>
                        {sessaoOnlineAtiva ? '🟢' : '🎲'}
                      </Text>
                      <Text style={styles.menuFichaItemText}>
                        {sessaoOnlineAtiva
                          ? `Mesa Online: ${mesaAtiva?.nome || 'Abrir Painel'}`
                          : 'Conectar a uma Mesa Online'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.menuFichaItem}
                    onPress={() => {
                      setMenuMobileFichaAberto(false);
                      setCompendioGeralAberto(true);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuFichaIcon}>📖</Text>
                    <Text style={styles.menuFichaItemText}>Compêndio de Regras</Text>
                  </TouchableOpacity>

                  {isReadOnly && onAtualizarFichaInspecionada && (
                    <TouchableOpacity
                      style={[
                        styles.menuFichaItem,
                        atualizandoFichaInspecionada && styles.btnActionDisabled,
                      ]}
                      onPress={() => {
                        setMenuMobileFichaAberto(false);
                        void onAtualizarFichaInspecionada();
                      }}
                      disabled={atualizandoFichaInspecionada}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.menuFichaIcon}>↻</Text>
                      <Text style={styles.menuFichaItemText}>
                        {atualizandoFichaInspecionada ? 'Atualizando ficha...' : '↻ Atualizar Ficha'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.menuFichaItem}
                    onPress={() => {
                      setMenuMobileFichaAberto(false);
                      onExportar();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuFichaIcon}>📤</Text>
                    <Text style={styles.menuFichaItemText}>Exportar (PDF / JSON)</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuFichaItem}
                    onPress={() => {
                      setMenuMobileFichaAberto(false);
                      abrirSeletorTema();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuFichaIcon}>🎨</Text>
                    <Text style={styles.menuFichaItemText}>
                      Tema: {temaMeta.nome}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuFichaItem}
                    onPress={() => {
                      setMenuMobileFichaAberto(false);
                      setModalReordenarAberto(true);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuFichaIcon}>⚙️</Text>
                    <Text style={styles.menuFichaItemText}>Organizar Ordem das Abas</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal Reordenador de Abas */}
      <ModalReordenarAbas
        visivel={modalReordenarAberto}
        ordemAtual={ordemAbas}
        abasOcultas={ficha.abasOcultas}
        onFechar={() => setModalReordenarAberto(false)}
        onSalvarOrdem={atualizarOrdemAbas}
        onSalvarAbasOcultas={atualizarAbasOcultas}
      />

      {/* Compêndio Geral Aberto da Top Bar */}
      <CompendioModal
        visivel={compendioGeralAberto}
        onFechar={() => setCompendioGeralAberto(false)}
        abaInicial="talentos"
        fichaAtual={ficha}
        onAtualizarFichaAtual={handleSafeChange}
        onAdicionarTalentoAFicha={handleAdicionarTalento}
        onAdicionarMagiaAFicha={handleAdicionarMagia}
        onAplicarRacaAFicha={handleAplicarRaca}
        onAplicarClasseAFicha={handleAplicarClasse}
        onAdicionarEquipamentoAFicha={handleAdicionarEquipamento}
        onAdicionarManobraAFicha={handleAdicionarManobra}
      />
    </KeyboardAvoidingView>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    backgroundColor: COLORS.primary,
  },
  topBarMobile: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  topBarDesktop: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  topBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 6,
  },
  desktopMaxWidth: {
    maxWidth: 1400,
    alignSelf: 'center',
  },
  backBtn: {
    paddingVertical: 6,
    paddingRight: 4,
    flexShrink: 0,
  },
  backBtnText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 13,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    paddingHorizontal: 4,
  },
  titleWithBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  titleText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 15,
  },
  badgeReadOnlyHeader: {
    backgroundColor: 'rgba(59, 130, 246, 0.25)',
    borderWidth: 1,
    borderColor: '#60A5FA',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  badgeReadOnlyHeaderText: {
    color: '#BFDBFE',
    fontSize: 11,
    fontWeight: 'bold',
  },
  subtitleText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11.5,
    marginTop: 1,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  btnCompartilharTop: {
    backgroundColor: 'rgba(217, 119, 6, 0.25)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  btnCompartilharTopText: {
    color: '#FDE68A',
    fontWeight: 'bold',
    fontSize: 12,
  },
  compendioTopBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  compendioTopBtnText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  compendioJanelaSeparadaBtn: {
    backgroundColor: 'rgba(200,157,60,0.22)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  compendioJanelaSeparadaBtnText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  splitBtn: {
    backgroundColor: 'rgba(200,157,60,0.25)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  splitBtnActive: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  splitBtnText: {
    color: '#FFEAA7',
    fontWeight: 'bold',
    fontSize: 12,
  },
  splitBtnTextActive: {
    color: '#1F1A17',
  },
  exportBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  exportBtnText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  saveBtn: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  saveBtnText: {
    color: '#1F1A17',
    fontWeight: 'bold',
    fontSize: 12,
  },
  refreshInspectBtn: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  refreshInspectBtnText: {
    color: '#1F1A17',
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnActionDisabled: {
    opacity: 0.65,
  },
  mobileBody: {
    flex: 1,
  },
  desktopSplitBody: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  desktopSingleBody: {
    flex: 1,
  },
  tabScrollArrowBtn: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(139,30,30,0.06)',
    borderRightWidth: 1,
    borderLeftWidth: 1,
    borderColor: COLORS.border,
    cursor: 'pointer' as any,
    zIndex: 5,
  },
  tabScrollArrowText: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: 'bold',
  },
  paneWrap: {
    backgroundColor: COLORS.background,
    overflow: 'hidden',
  },
  resizer: {
    width: 14,
    backgroundColor: COLORS.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'col-resize' as any,
    userSelect: 'none' as any,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: COLORS.border,
    zIndex: 10,
  },
  resizerActive: {
    backgroundColor: COLORS.border,
    borderColor: COLORS.gold,
  },
  resizerLine: {
    flex: 1,
    width: 1,
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  resizerHandle: {
    width: 14,
    height: 38,
    borderRadius: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
  resizerHandleDots: {
    fontSize: 13,
    color: COLORS.accentText,
    fontWeight: 'bold',
    lineHeight: 14,
  },
  tabBarWrap: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 6,
  },
  tabBarScrollView: {
    flex: 1,
  },
  tabBarScroll: {
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  paneIndicator: {
    backgroundColor: 'rgba(139,30,30,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 6,
  },
  paneIndicatorText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  tabItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    cursor: 'pointer' as any,
  },
  tabItemActive: {
    borderBottomColor: COLORS.primary,
  },
  tabItemNoOutro: {
    backgroundColor: 'rgba(200,157,60,0.08)',
  },
  tabItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabIcon: {
    fontSize: 13,
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.accentText,
    fontWeight: 'bold',
  },
  tabTextNoOutro: {
    color: COLORS.goldText,
  },
  badgeOutroPainel: {
    backgroundColor: 'rgba(200,157,60,0.25)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  badgeOutroPainelText: {
    fontSize: 9.5,
    color: COLORS.goldText,
    fontWeight: 'bold',
  },
  fixedTabOrganizarBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(139,30,30,0.06)',
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    cursor: 'pointer' as any,
  },
  fixedTabOrganizarIcon: {
    fontSize: 15,
  },
  tabItemOrganizar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginVertical: 4,
    marginHorizontal: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(139,30,30,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(139,30,30,0.2)',
    cursor: 'pointer' as any,
  },
  tabTextOrganizar: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  btnFecharDivisao: {
    marginLeft: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(179,38,30,0.1)',
  },
  btnFecharDivisaoText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: 'bold',
  },
  contentWrap: {
    flex: 1,
  },
  abaConteudoWrapper: {
    flex: 1,
  },
  abaConteudoReadOnly: {
    opacity: 0.96,
  },
  bannerReadOnlyAba: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: COLORS.infoBg,
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
  },
  bannerReadOnlyAbaIcon: {
    fontSize: 16,
  },
  bannerReadOnlyAbaText: {
    flex: 1,
    minWidth: 200,
    fontSize: 13,
    color: '#1E40AF',
    fontWeight: '500',
  },
  bannerReadOnlyAbaBold: {
    fontWeight: 'bold',
    color: '#1E3A8A',
  },
  bannerReadOnlyLiveToggle: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  bannerReadOnlyLiveToggleAtivo: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.success,
  },
  bannerReadOnlyLiveToggleText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: '#1E40AF',
  },
  bannerReadOnlyLiveToggleTextAtivo: {
    color: COLORS.success,
  },
  // Estilos discretos da Sessão Online (Desktop Split 70/30 e Mobile Faixa + FAB + Bottom Sheet)
  mesaHeaderBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },
  mesaHeaderBtnConectada: {
    backgroundColor: 'rgba(46, 107, 62, 0.45)',
    borderColor: '#4ADE80',
  },
  mesaHeaderBtnPausada: {
    backgroundColor: 'rgba(217, 119, 6, 0.35)',
    borderColor: COLORS.gold,
  },
  mesaHeaderBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  desktopWithMesaWrap: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
  },
  desktopSheetArea: {
    flex: 1,
    minWidth: 0,
  },
  desktopSheetAreaComMesa: {
    flex: 7,
  },
  desktopMesaSidebar: {
    flex: 3,
    minWidth: 300,
    maxWidth: 440,
  },
  desktopMesaExpandStrip: {
    width: 38,
    backgroundColor: COLORS.primaryDark,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
  },
  desktopMesaExpandIcon: {
    color: COLORS.gold,
    fontSize: 16,
    fontWeight: 'bold',
  },
  desktopMesaExpandDice: {
    fontSize: 16,
  },
  desktopMesaExpandLabel: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  desktopMesaUnreadBadge: {
    marginTop: 4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: COLORS.danger,
    borderWidth: 1,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopMesaUnreadBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  mobileGrupoStripWrap: {
    backgroundColor: COLORS.surfaceVariant,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  mobileGrupoCollapsedBar: {
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  mobileGrupoCollapsedText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accentText,
  },
  mobileGrupoStripRow: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
  },
  mobileGrupoPillsScroll: {
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  mobileGrupoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 170,
  },
  mobileGrupoDot: {
    fontSize: 8,
  },
  mobileGrupoNome: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
    maxWidth: 90,
  },
  mobileGrupoPv: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  mobileGrupoPillEmpty: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  mobileGrupoPillEmptyText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  mobileGrupoToggleBtn: {
    width: 30,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    backgroundColor: COLORS.surfaceVariant,
  },
  mobileGrupoToggleText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  fabMesaMobile: {
    position: 'absolute',
    right: 16,
    bottom: 18,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
  },
  fabMesaMobileIcon: {
    fontSize: 22,
  },
  fabMesaUnreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: COLORS.danger,
    borderWidth: 1.5,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabMesaUnreadBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  bottomSheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  bottomSheetBackdrop: {
    flex: 1,
  },
  bottomSheetContainer: {
    height: '62%',
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 2,
    borderColor: COLORS.gold,
    overflow: 'hidden',
  },
  bottomSheetHandleWrap: {
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 2,
  },
  bottomSheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  btnMenuHamburgerFicha: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 7,
    width: 36,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  btnMenuHamburgerFichaText: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: 'bold',
    lineHeight: 20,
  },
  hamburgerDotOnline: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ADE80',
    borderWidth: 1,
    borderColor: '#14532D',
  },
  menuFichaOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 52,
    paddingHorizontal: 12,
  },
  menuFichaSheet: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    width: '100%',
    maxWidth: 300,
    borderWidth: 2,
    borderColor: COLORS.gold,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 10,
  },
  menuFichaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  menuFichaTitle: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
  },
  menuFichaCloseBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  menuFichaCloseText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
  },
  menuFichaList: {
    padding: 10,
    gap: 7,
  },
  menuFichaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  menuFichaItemMesaAtiva: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.success,
  },
  menuFichaIcon: {
    fontSize: 16,
  },
  menuFichaItemText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accentText,
  },
  embutidoInfoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.surfaceVariant,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  embutidoInfoTextCol: {
    flex: 1,
    minWidth: 0,
  },
  embutidoInfoTitle: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  embutidoInfoSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  embutidoInfoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  embutidoBtnRefresh: {
    backgroundColor: COLORS.gold,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  embutidoBtnRefreshText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: '#1F1A17',
  },
  embutidoBtnExport: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  embutidoBtnExportText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.accentText,
  },
  embutidoBtnSave: {
    backgroundColor: COLORS.gold,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  embutidoBtnSaveText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: '#1F1A17',
  },
  embutidoBtnMenu: {
    width: 30,
    height: 28,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  embutidoBtnMenuText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
    lineHeight: 17,
  },
  embutidoBtnClose: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  embutidoBtnCloseText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: 'bold',
  },
});
