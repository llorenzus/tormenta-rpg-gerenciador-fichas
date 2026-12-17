import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Modal,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CompendioModal } from './src/components/CompendioModal';
import { ModalAtualizacao } from './src/components/ModalAtualizacao';
import { ModalLogin } from './src/components/ModalLogin';
import { ModalExportarFicha } from './src/components/ModalExportarFicha';
import { BannerEstadoConexaoSessao } from './src/components/BannerSessaoAtiva';
import { OverlayAnimacaoDados } from './src/components/OverlayAnimacaoDados';
import { PainelMesa } from './src/components/PainelMesa';
import { ModalInspecionarFicha } from './src/components/ModalInspecionarFicha';
import { useSessaoAtiva } from './src/hooks/useSessaoAtiva';
import { aplicarAjusteMestreNaFicha } from './src/services/sessaoAtivaManager';
import {
  PreferenciaAnimacaoDados,
  SolicitacaoRolagemRapida,
  carregarPreferenciaAnimacaoDados,
  salvarPreferenciaAnimacaoDados,
} from './src/utils/animacaoDadosUtils';
import { rolarFormula } from './src/utils/diceRoller';
import {
  carregarPreferenciaSomDados,
  salvarPreferenciaSomDados,
} from './src/utils/diceSound';
import { sincronizarTalentosIniciaisDeClasse } from './src/utils/talentosIniciaisClasse';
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
  MonstroData,
  converterMonstroParaCombatenteNpc,
} from './src/data';
import {
  ordenarCombatentesPorIniciativa,
  recalcularIndiceTurnoAposEdicao,
  sincronizarNpcNoPublico,
} from './src/models/combate';
import {
  carregarMonstrosCustomizados,
  carregarMonstrosSessao,
  clonarMonstroParaCustomizado,
  excluirMonstroCustomizado,
  salvarMonstroCustomizado,
  salvarMonstrosSessao,
} from './src/storage/bestiarioStorage';
import {
  aplicarClasseNaFicha,
  criarNovaFichaPadrao,
  FichaPersonagem,
  gerarId,
  gerarProximoNomePadrao,
  HabilidadeOuTalento,
} from './src/models/ficha';
import { FichaDetalheScreen } from './src/screens/FichaDetalheScreen';
import { AbaHomeKey, ListaFichasScreen } from './src/screens/ListaFichasScreen';
import { MesaJogadorMobileScreen } from './src/screens/MesaJogadorMobileScreen';
import { PainelMestreScreen } from './src/screens/PainelMestreScreen';
import { TelaInicialScreen } from './src/screens/TelaInicialScreen';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  VisibilidadeFichaSessao,
  contarRolagensNaoLidas,
  normalizarVisibilidadeFicha,
} from './src/models/sessao';
import {
  atualizarResumoMembroSessao,
  invalidarCacheMembrosMesa,
  invalidarCacheMinhasMesas,
  limparHistoricoRolagensSessao,
} from './src/services/sessionService';
import {
  carregarFichasLocais,
  compartilharJson,
  compartilharPdf,
  excluirFichaLocal,
  imprimirFichaDireto,
  importarFichaArquivoJson,
  limparFichasAtivasAoDeslogar,
  salvarFichaLocal,
  salvarJsonNoAparelho,
  salvarPdfNoAparelho,
} from './src/storage/fichaStorage';
import { ThemeColors } from './src/theme/colors';
import { ThemeProvider, useTheme, useThemedStyles } from './src/theme/ThemeContext';
import { checarAtualizacaoOnline, InfoAtualizacao } from './src/utils/updateChecker';
import { User } from 'firebase/auth';
import {
  CHAVE_MANTER_CONECTADO,
  CHAVE_USUARIO_CONECTADO_UID,
  decidirTransicaoEstadoAuth,
  fazerLogout,
  observarEstadoAuth,
  obterUsuarioAtual,
  podeAcessarAplicativo,
} from './src/services/authService';
import {
  sincronizarPrimeiroLogin,
  enviarFichaParaNuvem,
  gerarHashFichaParaNuvem,
  DEBOUNCE_NUVEM_FICHA_MS,
  excluirFichaDaNuvem,
} from './src/services/syncService';
import {
  aplicarRevogacaoAcessoDaMesa,
  aplicarVisibilidadeFichaNaMesa,
  invalidarCacheFichasInspecionadas,
  registrarPerfilUsuario,
} from './src/services/sharingService';

const obterNomeJogadorAtual = (user: User | null): string => {
  if (!user) return '';
  return user.displayName?.trim() || user.email?.split('@')[0]?.trim() || '';
};

type TipoItemCompendioAplicavel =
  | 'talento'
  | 'magia'
  | 'raca'
  | 'classe'
  | 'equipamento'
  | 'manobra';

type DadoItemCompendioAplicavel =
  | TalentoData
  | MagiaData
  | RacaData
  | ClasseData
  | EquipamentoData
  | PosturaData
  | GolpeMarcialData;

function aplicarItemCompendioEmFicha(
  alvo: FichaPersonagem,
  tipo: TipoItemCompendioAplicavel,
  item: DadoItemCompendioAplicavel
): { fichaModificada: FichaPersonagem; foiRemovido: boolean } {
  const limpo = (s: string) => s.replace(/\s*\[.*?\]/g, '').trim().toLowerCase();
  const nomeLimpo = limpo(item.nome);
  const nomeNorm = item.nome.trim().toLowerCase();

  let fichaModificada: FichaPersonagem;
  let foiRemovido = false;

  if (tipo === 'talento') {
    const existe = (alvo.talentos || []).some(
      (t) => limpo(t.nome) === nomeLimpo || t.nome.trim().toLowerCase() === nomeNorm
    );
    if (existe) {
      fichaModificada = {
        ...alvo,
        talentos: (alvo.talentos || []).filter(
          (t) => limpo(t.nome) !== nomeLimpo && t.nome.trim().toLowerCase() !== nomeNorm
        ),
      };
      foiRemovido = true;
    } else {
      const novoTalento = converterTalentoParaItem(item as TalentoData);
      fichaModificada = {
        ...alvo,
        talentos: [...alvo.talentos, novoTalento],
      };
    }
  } else if (tipo === 'magia') {
    const existe = (alvo.magias || []).some(
      (m) => limpo(m.nome) === nomeLimpo || m.nome.trim().toLowerCase() === nomeNorm
    );
    if (existe) {
      fichaModificada = {
        ...alvo,
        magias: (alvo.magias || []).filter(
          (m) => limpo(m.nome) !== nomeLimpo && m.nome.trim().toLowerCase() !== nomeNorm
        ),
      };
      foiRemovido = true;
    } else {
      const novaMagia = converterMagiaParaItem(item as MagiaData);
      fichaModificada = {
        ...alvo,
        magias: [...alvo.magias, novaMagia],
      };
    }
  } else if (tipo === 'raca') {
    const raca = item as RacaData;
    const novosTracos: HabilidadeOuTalento[] = raca.tracosRaciais.map((t) => ({
      id: gerarId(),
      nome: `${t.nome} (${raca.nome})`,
      descricao: t.descricao,
    }));
    fichaModificada = {
      ...alvo,
      raca: raca.nome,
      tamanho: raca.tamanho,
      deslocamento: `${raca.deslocamento}m`,
      habilidadesRaca: [...alvo.habilidadesRaca, ...novosTracos],
    };
  } else if (tipo === 'classe') {
    const classe = item as ClasseData;
    fichaModificada = sincronizarTalentosIniciaisDeClasse(aplicarClasseNaFicha(alvo, classe));
  } else if (tipo === 'manobra') {
    const manobra = item as PosturaData | GolpeMarcialData;
    const manobrasAtuais = Array.isArray(alvo.manobras) ? alvo.manobras : [];
    const existe = manobrasAtuais.some(
      (m) => limpo(m.nome) === nomeLimpo || m.nome.trim().toLowerCase() === nomeNorm
    );
    if (existe) {
      fichaModificada = {
        ...alvo,
        manobras: manobrasAtuais.filter(
          (m) => limpo(m.nome) !== nomeLimpo && m.nome.trim().toLowerCase() !== nomeNorm
        ),
      };
      foiRemovido = true;
    } else {
      const novaManobra = converterManobraParaItem(manobra);
      fichaModificada = {
        ...alvo,
        manobras: [...manobrasAtuais, novaManobra],
      };
    }
  } else {
    const equip = item as EquipamentoData;
    if (isEquipamentoArma(equip)) {
      const existe = (alvo.armas || []).some(
        (a) => limpo(a.nome) === nomeLimpo || a.nome.trim().toLowerCase() === nomeNorm
      );
      if (existe) {
        fichaModificada = {
          ...alvo,
          armas: (alvo.armas || []).filter(
            (a) => limpo(a.nome) !== nomeLimpo && a.nome.trim().toLowerCase() !== nomeNorm
          ),
        };
        foiRemovido = true;
      } else {
        const novaArma = converterArmaParaItem(equip);
        fichaModificada = {
          ...alvo,
          armas: [...alvo.armas, novaArma],
        };
      }
    } else if (isEquipamentoArmaduraOuEscudo(equip)) {
      const existe = (alvo.armaduras || []).some(
        (a) => limpo(a.nome) === nomeLimpo || a.nome.trim().toLowerCase() === nomeNorm
      );
      if (existe) {
        fichaModificada = {
          ...alvo,
          armaduras: (alvo.armaduras || []).filter(
            (a) => limpo(a.nome) !== nomeLimpo && a.nome.trim().toLowerCase() !== nomeNorm
          ),
        };
        foiRemovido = true;
      } else {
        const novaArmadura = converterArmaduraParaItem(equip);
        fichaModificada = {
          ...alvo,
          armaduras: [...alvo.armaduras, novaArmadura],
        };
      }
    } else {
      const existe = (alvo.itensGerais || []).some(
        (i) => limpo(i.nome) === nomeLimpo || i.nome.trim().toLowerCase() === nomeNorm
      );
      if (existe) {
        fichaModificada = {
          ...alvo,
          itensGerais: (alvo.itensGerais || []).filter(
            (i) => limpo(i.nome) !== nomeLimpo && i.nome.trim().toLowerCase() !== nomeNorm
          ),
        };
        foiRemovido = true;
      } else {
        const novoItem = converterItemGeralParaItem(equip);
        fichaModificada = {
          ...alvo,
          itensGerais: [...alvo.itensGerais, novoItem],
        };
      }
    }
  }

  return { fichaModificada, foiRemovido };
}

/**
 * Janela dedicada do Compêndio (Windows/Web com `?janela=compendio`).
 * Montada diretamente no componente raiz `App` sem inicializar Auth, Firestore,
 * `sincronizarPrimeiroLogin`, `registrarPerfilUsuario` ou listeners de sessão.
 * Lê/grava fichas exclusivamente no armazenamento local, mantendo sincronia com a janela principal.
 */
function JanelaCompendioStandalone() {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [fichasLocais, setFichasLocais] = useState<FichaPersonagem[]>([]);

  useEffect(() => {
    let ativo = true;

    const carregar = () => {
      carregarFichasLocais()
        .then((lista) => {
          if (ativo) setFichasLocais(lista);
        })
        .catch(() => { });
    };

    carregar();

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('storage', carregar);
      window.addEventListener('focus', carregar);
    }

    return () => {
      ativo = false;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('storage', carregar);
        window.removeEventListener('focus', carregar);
      }
    };
  }, []);

  const handleAtualizarFichaLocal = async (editada: FichaPersonagem) => {
    if (editada.isCompartilhadaComigo) return;
    const listaAtualizada = await salvarFichaLocal(editada);
    setFichasLocais(listaAtualizada);
  };

  const handleAdicionarItemLocal = async (
    fichaId: string,
    tipo: TipoItemCompendioAplicavel,
    item: DadoItemCompendioAplicavel
  ) => {
    const alvo = fichasLocais.find((f) => f.id === fichaId);
    if (!alvo) return;

    const { fichaModificada, foiRemovido } = aplicarItemCompendioEmFicha(alvo, tipo, item);
    const listaAtualizada = await salvarFichaLocal(fichaModificada);
    setFichasLocais(listaAtualizada);

    Alert.alert(
      foiRemovido ? 'Removido da Ficha' : 'Registrado com Sucesso!',
      foiRemovido
        ? `"${item.nome}" foi removido da ficha de "${alvo.nomePersonagem || 'Personagem'}".`
        : `"${item.nome}" foi aplicado à ficha de "${alvo.nomePersonagem || 'Personagem'}".`
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primaryDark} />
      <View style={styles.container}>
        <CompendioModal
          visivel={true}
          onFechar={() => {
            if (typeof window !== 'undefined' && typeof window.close === 'function') {
              window.close();
            }
          }}
          todasFichas={fichasLocais}
          fichaAtual={fichasLocais.length === 1 ? fichasLocais[0] : null}
          onAtualizarFichaAtual={handleAtualizarFichaLocal}
          onAdicionarItemParaFichaEspecifica={handleAdicionarItemLocal}
          standalone={true}
        />
      </View>
    </SafeAreaView>
  );
}

function AppConteudo() {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { width: windowWidth } = useWindowDimensions();
  const isDesktopLayout = windowWidth >= 850;
  const [iniciado, setIniciado] = useState(false);
  const [verificandoAuth, setVerificandoAuth] = useState(true);
  const [fichas, setFichas] = useState<FichaPersonagem[]>([]);
  const [fichaAberta, setFichaAberta] = useState<FichaPersonagem | null>(null);
  const [membroInspecionadoNaMesa, setMembroInspecionadoNaMesa] =
    useState<MembroSessao | null>(null);
  const [compendioGeralAberto, setCompendioGeralAberto] = useState(false);
  const [fichaParaExportar, setFichaParaExportar] = useState<FichaPersonagem | null>(null);
  const [infoAtualizacao, setInfoAtualizacao] = useState<InfoAtualizacao | null>(null);
  const [modalAtualizacaoVisivel, setModalAtualizacaoVisivel] = useState(false);
  const [usuarioAtual, setUsuarioAtual] = useState<User | null>(null);
  const [modalContaVisivel, setModalContaVisivel] = useState(false);
  const [abaHomeInicial, setAbaHomeInicial] = useState<AbaHomeKey>('meus');
  const [monstrosCustomizados, setMonstrosCustomizados] = useState<MonstroData[]>([]);
  const [versaoMonstrosSessao, setVersaoMonstrosSessao] = useState(0);
  const [painelMesaStandaloneAberto, setPainelMesaStandaloneAberto] = useState(false);
  const [preferenciaAnimacao, setPreferenciaAnimacao] =
    useState<PreferenciaAnimacaoDados>('todas');
  const [somDadosAtivo, setSomDadosAtivo] = useState<boolean>(true);
  const [rolagemLocalAnimacao, setRolagemLocalAnimacao] =
    useState<RolagemSessao | null>(null);
  const [bottomSheetMesaAbertoMobile, setBottomSheetMesaAbertoMobile] = useState(false);
  const [modalInspecaoMestreAberto, setModalInspecaoMestreAberto] = useState(false);
  const [avisoAjusteMestre, setAvisoAjusteMestre] = useState<string | null>(null);
  const [ultimoLogVistoEm, setUltimoLogVistoEm] = useState<number>(0);

  // Gerenciador global de Sessão Online ativa com as 3 travas de economia de cota
  const sessaoAtiva = useSessaoAtiva(usuarioAtual);

  useEffect(() => {
    void carregarMonstrosCustomizados(usuarioAtual?.uid).then(setMonstrosCustomizados);
  }, [usuarioAtual?.uid]);

  const handleSalvarMonstroCustomizado = useCallback(
    async (monstro: MonstroData) => {
      const atualizada = await salvarMonstroCustomizado(monstro, usuarioAtual?.uid);
      setMonstrosCustomizados(atualizada);
    },
    [usuarioAtual?.uid]
  );

  const handleExcluirMonstroCustomizado = useCallback(
    async (id: string) => {
      const atualizada = await excluirMonstroCustomizado(id, usuarioAtual?.uid);
      setMonstrosCustomizados(atualizada);
    },
    [usuarioAtual?.uid]
  );

  const handleClonarMonstroDoCompendio = useCallback(
    async (monstro: MonstroData) => {
      const clone = clonarMonstroParaCustomizado(monstro);
      await handleSalvarMonstroCustomizado(clone);
    },
    [handleSalvarMonstroCustomizado]
  );

  const ehMestreSessaoAtiva = Boolean(
    sessaoAtiva.mesaAtiva &&
      usuarioAtual?.uid &&
      sessaoAtiva.mesaAtiva.mestreUid === usuarioAtual.uid
  );

  const handleAdicionarMonstroNaListaSessaoDoCompendio = useCallback(
    async (monstro: MonstroData) => {
      if (!ehMestreSessaoAtiva || !sessaoAtiva.mesaAtiva?.id) return;
      const mesaId = sessaoAtiva.mesaAtiva.id;
      const atuais = await carregarMonstrosSessao(mesaId);
      const jaExiste = atuais.some((m) => m.id === monstro.id);
      if (!jaExiste) {
        await salvarMonstrosSessao(mesaId, [monstro, ...atuais]);
        setVersaoMonstrosSessao((v) => v + 1);
      }
    },
    [ehMestreSessaoAtiva, sessaoAtiva.mesaAtiva?.id]
  );

  const handleAdicionarMonstroNaSessao = useCallback(
    async (monstro: MonstroData) => {
      if (!ehMestreSessaoAtiva) return;
      const agora = Date.now();
      const npc = converterMonstroParaCombatenteNpc(monstro);
      const iniciativa = (rolarFormula('1d20')?.total ?? 10) + npc.iniciativaBonus;
      const npcPublico = sincronizarNpcNoPublico(npc, iniciativa);
      const novaOrdem = ordenarCombatentesPorIniciativa([
        ...sessaoAtiva.combateAoVivo.ordemCombatentes,
        npcPublico,
      ]);
      const indices = recalcularIndiceTurnoAposEdicao(
        novaOrdem,
        sessaoAtiva.combateAoVivo.combatenteAtivoId,
        sessaoAtiva.combateAoVivo.turnoIndex
      );

      await Promise.all([
        sessaoAtiva.salvarCombateSessao({
          ...sessaoAtiva.combateAoVivo,
          ordemCombatentes: novaOrdem,
          turnoIndex: indices.turnoIndex,
          combatenteAtivoId: indices.combatenteAtivoId,
          atualizadoEm: agora,
        }),
        sessaoAtiva.salvarCombatePrivadoSessao({
          npcs: [...sessaoAtiva.combatePrivadoMestre.npcs, npc],
          atualizadoEm: agora,
        }),
      ]);
    },
    [ehMestreSessaoAtiva, sessaoAtiva]
  );
  const rolagensAoVivoRef = useRef<RolagemSessao[]>([]);
  rolagensAoVivoRef.current = sessaoAtiva.rolagensAoVivo;
  const ultimoToqueAtividadeRef = useRef<number>(0);
  const idsRolagensAnimadasRef = useRef<Set<string>>(new Set());
  const idsAjustesMestreVistosRef = useRef<Set<string>>(new Set());
  const chaveSessaoAjustesInicializadaRef = useRef<string | null>(null);
  const timerAvisoAjusteMestreRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fichasRef = useRef<FichaPersonagem[]>([]);
  const fichaAbertaRef = useRef<FichaPersonagem | null>(null);
  fichasRef.current = fichas;
  fichaAbertaRef.current = fichaAberta;

  // Debounce e ref para persistência assíncrona fluída no mobile sem travar a thread JS
  const salvarDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const fichaPendenteSalvarRef = useRef<FichaPersonagem | null>(null);

  // Debounce de 2.5s para economizar as 20.000 escritas diárias gratuitas do Cloud Firestore
  const salvarNuvemDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const fichaPendenteNuvemRef = useRef<FichaPersonagem | null>(null);
  const ultimoHashSalvoNuvemRef = useRef<Map<string, string>>(new Map());

  // Refs de controle de ciclo de vida de autenticação (evitam race conditions e stale closures)
  const ultimoUsuarioUidRef = useRef<string | null>(null);
  const primeiraRespostaAuthRef = useRef(false);
  const authEventSeqRef = useRef(0);
  const ultimoUidSincronizadoRef = useRef<string | null>(null);

  // Limpa timers se desmontar
  useEffect(() => {
    return () => {
      if (salvarDebounceRef.current) {
        clearTimeout(salvarDebounceRef.current);
      }
      if (salvarNuvemDebounceRef.current) {
        clearTimeout(salvarNuvemDebounceRef.current);
      }
      if (timerAvisoAjusteMestreRef.current) {
        clearTimeout(timerAvisoAjusteMestreRef.current);
      }
    };
  }, []);

  // Flush automático e resiliente para evitar qualquer perda de dados ao fechar ou minimizar o app
  useEffect(() => {
    // Salva localmente (barato) e, opcionalmente, envia à nuvem o que ainda estiver aguardando o debounce
    const flushDadosPendentes = async (incluirNuvem = true) => {
      if (fichaPendenteSalvarRef.current) {
        const pendente = fichaPendenteSalvarRef.current;
        await salvarFichaLocal(pendente);
      }

      if (!incluirNuvem) return;
      const user = usuarioAtual || obterUsuarioAtual();
      const pendenteNuvem = fichaPendenteNuvemRef.current;
      if (user && pendenteNuvem) {
        const serial = gerarHashFichaParaNuvem(pendenteNuvem);
        if (ultimoHashSalvoNuvemRef.current.get(pendenteNuvem.id) !== serial) {
          ultimoHashSalvoNuvemRef.current.set(pendenteNuvem.id, serial);
          fichaPendenteNuvemRef.current = null;
          if (salvarNuvemDebounceRef.current) {
            clearTimeout(salvarNuvemDebounceRef.current);
            salvarNuvemDebounceRef.current = null;
          }
          enviarFichaParaNuvem(user.uid, pendenteNuvem).catch(() => { });
        }
      }
    };

    const flushCompleto = () => {
      flushDadosPendentes(true);
    };
    // Perda de foco (Alt+Tab) apenas garante a gravação local; a nuvem segue o debounce
    const flushSomenteLocal = () => {
      flushDadosPendentes(false);
    };
    const aoMudarVisibilidade = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        flushCompleto();
      }
    };

    // Mobile Android/iOS: salva imediatamente ao pausar ou colocar o app em background
    const subAppState = AppState.addEventListener('change', (estado) => {
      if (estado === 'background' || estado === 'inactive') {
        flushCompleto();
      }
    });

    // Windows Desktop / Web: envia tudo ao fechar/ocultar a janela; ao perder foco só grava local
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('beforeunload', flushCompleto);
      window.addEventListener('blur', flushSomenteLocal);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', aoMudarVisibilidade);
      }
    }

    return () => {
      subAppState.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', flushCompleto);
        window.removeEventListener('blur', flushSomenteLocal);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', aoMudarVisibilidade);
        }
      }
    };
  }, [usuarioAtual]);

  useEffect(() => {
    let ativo = true;

    carregarPreferenciaAnimacaoDados(AsyncStorage).then(setPreferenciaAnimacao);
    carregarPreferenciaSomDados(AsyncStorage).then(setSomDadosAtivo);

    // Checa discretamente se há uma nova versão online ao iniciar (intervalo de 24h)
    checarAtualizacaoOnline(false)
      .then((info) => {
        if (ativo && info && info.temAtualizacao) {
          setInfoAtualizacao(info);
          setModalAtualizacaoVisivel(true);
        }
      })
      .catch(() => { });

    // Sincroniza fichas entre janelas no Windows/Web (Electron e browser) apenas com usuário autenticado
    const sincronizarFichas = () => {
      const uidAtivo = ultimoUsuarioUidRef.current || obterUsuarioAtual()?.uid;
      if (!uidAtivo) return;
      carregarFichasLocais().then((lista) => {
        if (!ativo) return;
        const uidAtual = ultimoUsuarioUidRef.current || obterUsuarioAtual()?.uid;
        if (!uidAtual || uidAtual !== uidAtivo) return;
        setFichas(lista);
        setFichaAberta((atual) => {
          if (!atual) return atual;
          // Evita sobrescrever edições locais recém-feitas que ainda aguardam debounce de gravação
          if (fichaPendenteSalvarRef.current && fichaPendenteSalvarRef.current.id === atual.id) {
            return atual;
          }
          const remota = lista.find((f) => f.id === atual.id);
          if (!remota) return atual;
          const timeAtual = Number(atual.updatedAt || atual.atualizadoEm) || 0;
          const timeRemota = Number(remota.updatedAt || remota.atualizadoEm) || 0;
          return timeRemota > timeAtual ? remota : atual;
        });
      });
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('storage', sincronizarFichas);
      window.addEventListener('focus', sincronizarFichas);
    }

    // Fallback defensivo: caso o Firebase Auth demore excessivamente na inicialização,
    // libera a TelaInicialScreen (mantendo usuarioAtual = null e iniciado = false, exigindo login).
    const timeoutVerificacaoAuth = setTimeout(() => {
      if (ativo && !primeiraRespostaAuthRef.current) {
        primeiraRespostaAuthRef.current = true;
        setVerificandoAuth(false);
      }
    }, 5000);

    // Observa o estado de autenticação do usuário (login/logout e restauração de sessão)
    // Nunca libera acesso otimista antes da confirmação real do Firebase Auth.
    const unsubAuth = observarEstadoAuth(async (user) => {
      const seq = ++authEventSeqRef.current;
      const ehRestauracaoInicial = !primeiraRespostaAuthRef.current;
      primeiraRespostaAuthRef.current = true;
      clearTimeout(timeoutVerificacaoAuth);

      let manterConectado = true;
      if (user && ehRestauracaoInicial) {
        try {
          const pref = await AsyncStorage.getItem(CHAVE_MANTER_CONECTADO);
          if (pref === 'false') {
            manterConectado = false;
          }
        } catch { }
      }

      if (!ativo || seq !== authEventSeqRef.current) return;

      const decisao = decidirTransicaoEstadoAuth({
        usuario: user,
        ehRestauracaoInicial,
        manterConectado,
      });

      if (decisao.acao === 'encerrar_sessao_nao_persistida') {
        // Usuário desmarcou "Permanecer conectado": encerra a sessão ao reabrir sem liberar o app
        const uidAnterior = ultimoUsuarioUidRef.current || user?.uid || undefined;
        ultimoUsuarioUidRef.current = null;
        ultimoUidSincronizadoRef.current = null;
        setUsuarioAtual(null);
        setIniciado(false);
        setFichaAberta(null);
        setFichas([]);
        setPainelMesaStandaloneAberto(false);
        setVerificandoAuth(false);
        invalidarCacheMinhasMesas();
        invalidarCacheMembrosMesa();
        invalidarCacheFichasInspecionadas();
        await AsyncStorage.removeItem(CHAVE_USUARIO_CONECTADO_UID).catch(() => { });
        await limparFichasAtivasAoDeslogar(uidAnterior).catch(() => { });
        await fazerLogout().catch(() => { });
        return;
      }

      if (decisao.acao === 'autenticar' && decisao.usuarioValido) {
        const userValido = decisao.usuarioValido;
        ultimoUsuarioUidRef.current = userValido.uid;
        ultimoUidSincronizadoRef.current = userValido.uid;
        setUsuarioAtual(userValido);
        setIniciado(decisao.deveIniciarApp);
        setVerificandoAuth(false);
        AsyncStorage.setItem(CHAVE_USUARIO_CONECTADO_UID, userValido.uid).catch(() => { });

        const nomeJogador = obterNomeJogadorAtual(userValido);

        // Ao abrir a aplicação, se logado ou ao logar, busca os dados do usuário e carrega para o app
        sincronizarPrimeiroLogin(userValido.uid)
          .then((listaConsolidada) => {
            if (!ativo || ultimoUsuarioUidRef.current !== userValido.uid) return;
            const listaComJogador = nomeJogador
              ? listaConsolidada.map((f) => ({ ...f, jogador: nomeJogador }))
              : listaConsolidada;
            setFichas(listaComJogador);
            setFichaAberta((atual) => {
              if (!atual) return atual;
              const fEncontrada = listaComJogador.find((f) => f.id === atual.id);
              return fEncontrada || (nomeJogador ? { ...atual, jogador: nomeJogador } : atual);
            });
          })
          .catch((err) => {
            console.warn('Erro ao mesclar dados com a nuvem:', err);
          });
        return;
      }

      // Se deslogou ou e-mail não está confirmado, cancela gravações pendentes e volta para a tela inicial
      if (salvarNuvemDebounceRef.current) {
        clearTimeout(salvarNuvemDebounceRef.current);
        salvarNuvemDebounceRef.current = null;
      }
      fichaPendenteNuvemRef.current = null;
      const uidAnterior = ultimoUsuarioUidRef.current || undefined;
      ultimoUsuarioUidRef.current = null;
      ultimoUidSincronizadoRef.current = null;
      setUsuarioAtual(null);
      setIniciado(false);
      setFichaAberta(null);
      setFichas([]); // Limpa as fichas da tela imediatamente para evitar vazamento entre usuários
      setPainelMesaStandaloneAberto(false);
      setVerificandoAuth(false);
      invalidarCacheFichasInspecionadas();
      AsyncStorage.removeItem(CHAVE_USUARIO_CONECTADO_UID).catch(() => { });
      limparFichasAtivasAoDeslogar(uidAnterior).catch(() => { });
    });

    // No Windows Desktop (Electron) e Web, garante o cursor de mãozinha (pointer) em abas e botões
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'trpg-pointer-cursor-fix';
      if (!document.getElementById(styleId)) {
        const style = document.createElement('style');
        style.id = styleId;
        style.innerHTML = `
          [role="button"], button, [role="tab"], [data-focusable="true"], .r-cursor-pointer {
            cursor: pointer !important;
          }
        `;
        document.head.appendChild(style);
      }
    }

    return () => {
      ativo = false;
      clearTimeout(timeoutVerificacaoAuth);
      unsubAuth();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('storage', sincronizarFichas);
        window.removeEventListener('focus', sincronizarFichas);
      }
    };
  }, []);

  // Registra perfil público do usuário autenticado (sem listener global permanente de fichas compartilhadas)
  useEffect(() => {
    if (!usuarioAtual) return;
    registrarPerfilUsuario(usuarioAtual).catch(() => { });
  }, [usuarioAtual]);

  // Caso a sessão reconecte (após background/inatividade) com a ficha vinculada aberta,
  // sincroniza eventuais mudanças de combate ocorridas enquanto estava pausada (comparando hash).
  useEffect(() => {
    if (
      sessaoAtiva.estadoConexao === 'conectado' &&
      fichaAberta &&
      !fichaAberta.isCompartilhadaComigo &&
      sessaoAtiva.fichaVinculadaId === fichaAberta.id
    ) {
      sessaoAtiva.agendarEspelhamentoFicha(fichaAberta);
    }
  }, [
    sessaoAtiva.estadoConexao,
    sessaoAtiva.fichaVinculadaId,
    fichaAberta?.id,
    sessaoAtiva.agendarEspelhamentoFicha,
  ]);

  // Limpa IDs de animação e modais auxiliares ao sair/trocar de sessão
  useEffect(() => {
    if (!sessaoAtiva.mesaAtiva) {
      idsRolagensAnimadasRef.current.clear();
      idsAjustesMestreVistosRef.current.clear();
      chaveSessaoAjustesInicializadaRef.current = null;
      setBottomSheetMesaAbertoMobile(false);
      setMembroInspecionadoNaMesa(null);
    }
  }, [sessaoAtiva.mesaAtiva?.id]);

  // Sincronização bidirecional: aplica ajustes do Mestre (PV e Condições) de volta na ficha do jogador
  useEffect(() => {
    const mesaId = sessaoAtiva.mesaAtiva?.id;
    const fichaVinculadaId = sessaoAtiva.fichaVinculadaId;
    const uid = usuarioAtual?.uid;

    if (
      !mesaId ||
      !fichaVinculadaId ||
      !uid ||
      sessaoAtiva.papelNaMesa !== 'jogador' ||
      sessaoAtiva.estadoConexao !== 'conectado'
    ) {
      return;
    }

    const membroProprio = sessaoAtiva.membrosAoVivo.find((m) => m.uid === uid);
    if (!membroProprio) return;

    const chaveSessao = `${mesaId}:${fichaVinculadaId}`;
    const ehPrimeiraLeituraSessao = chaveSessaoAjustesInicializadaRef.current !== chaveSessao;
    if (ehPrimeiraLeituraSessao) {
      chaveSessaoAjustesInicializadaRef.current = chaveSessao;
    }

    const ajuste = membroProprio.ajusteMestre;
    if (!ajuste || !ajuste.id || idsAjustesMestreVistosRef.current.has(ajuste.id)) {
      return;
    }

    const fichaAtualAlvo =
      (fichaAbertaRef.current &&
        !fichaAbertaRef.current.isCompartilhadaComigo &&
        fichaAbertaRef.current.id === fichaVinculadaId
        ? fichaAbertaRef.current
        : fichasRef.current.find(
          (f) => f.id === fichaVinculadaId && !f.isCompartilhadaComigo
        )) ?? null;

    if (!fichaAtualAlvo) {
      idsAjustesMestreVistosRef.current.add(ajuste.id);
      return;
    }

    const atualizadoLocal = Number(fichaAtualAlvo.updatedAt || fichaAtualAlvo.atualizadoEm) || 0;
    // Na primeira carga da sessão, ignora ajustes antigos anteriores à última edição local da ficha
    if (ehPrimeiraLeituraSessao && ajuste.criadoEm <= atualizadoLocal) {
      idsAjustesMestreVistosRef.current.add(ajuste.id);
      return;
    }

    idsAjustesMestreVistosRef.current.add(ajuste.id);

    const { fichaAtualizada, mudou, mensagem } = aplicarAjusteMestreNaFicha(
      fichaAtualAlvo,
      ajuste,
      membroProprio
    );

    if (mudou) {
      // Atualiza hash de combate imediatamente para impedir sobrescrita em debounce pendente
      sessaoAtiva.sincronizarHashCombateAtual(fichaAtualizada);

      if (fichaPendenteSalvarRef.current?.id === fichaAtualizada.id) {
        fichaPendenteSalvarRef.current = fichaAtualizada;
      }
      if (fichaPendenteNuvemRef.current?.id === fichaAtualizada.id) {
        fichaPendenteNuvemRef.current = fichaAtualizada;
      }

      if (fichaAbertaRef.current?.id === fichaAtualizada.id) {
        setFichaAberta(fichaAtualizada);
      }

      setFichas((prev) =>
        prev.map((f) => (f.id === fichaAtualizada.id ? fichaAtualizada : f))
      );

      salvarFichaLocal(fichaAtualizada).catch(() => { });

      const userAuth = usuarioAtual || obterUsuarioAtual();
      if (userAuth) {
        ultimoHashSalvoNuvemRef.current.set(
          fichaAtualizada.id,
          gerarHashFichaParaNuvem(fichaAtualizada)
        );
        enviarFichaParaNuvem(userAuth.uid, fichaAtualizada).catch(() => { });
      }
    }

    setAvisoAjusteMestre(mensagem);
    if (timerAvisoAjusteMestreRef.current) {
      clearTimeout(timerAvisoAjusteMestreRef.current);
    }
    timerAvisoAjusteMestreRef.current = setTimeout(() => {
      setAvisoAjusteMestre(null);
      timerAvisoAjusteMestreRef.current = null;
    }, 4500);
  }, [
    sessaoAtiva.mesaAtiva?.id,
    sessaoAtiva.fichaVinculadaId,
    sessaoAtiva.papelNaMesa,
    sessaoAtiva.estadoConexao,
    sessaoAtiva.membrosAoVivo,
    sessaoAtiva.sincronizarHashCombateAtual,
    usuarioAtual?.uid,
  ]);

  // Controle 100% local (custo zero no Firestore) do contador de rolagens não lidas no Log
  useEffect(() => {
    if (!sessaoAtiva.mesaAtiva?.id) {
      setUltimoLogVistoEm(0);
      return;
    }
    setUltimoLogVistoEm(sessaoAtiva.entrouEmTimestamp ?? Date.now());
  }, [sessaoAtiva.mesaAtiva?.id, sessaoAtiva.entrouEmTimestamp]);

  const handleMarcarLogVisualizado = useCallback(() => {
    const maiorTimestampRolagem = rolagensAoVivoRef.current.reduce(
      (max, r) => Math.max(max, Number(r.criadoEm) || 0),
      0
    );
    const novoMarco = Math.max(Date.now(), maiorTimestampRolagem);
    setUltimoLogVistoEm((prev) => (novoMarco > prev ? novoMarco : prev));
  }, []);

  const rolagensNaoLidas = sessaoAtiva.mesaAtiva
    ? contarRolagensNaoLidas(
      sessaoAtiva.rolagensAoVivo,
      ultimoLogVistoEm,
      usuarioAtual?.uid
    )
    : 0;

  const membrosJogadoresAoVivo = sessaoAtiva.mesaAtiva
    ? sessaoAtiva.membrosAoVivo.filter((m) => m.uid !== sessaoAtiva.mesaAtiva!.mestreUid)
    : [];

  const handleRegistrarInteracaoSessao = () => {
    if (sessaoAtiva.estadoConexao !== 'conectado') return;
    const agora = Date.now();
    if (agora - ultimoToqueAtividadeRef.current < 30_000) return;
    ultimoToqueAtividadeRef.current = agora;
    sessaoAtiva.registrarAtividade();
  };

  const abrirFichaComNomeJogador = (ficha: FichaPersonagem) => {
    if (ficha.isCompartilhadaComigo) {
      setFichaAberta(ficha);
      return;
    }
    const user = usuarioAtual || obterUsuarioAtual();
    const nomeJogador = obterNomeJogadorAtual(user);
    const fichaComJogador =
      nomeJogador && ficha.jogador !== nomeJogador ? { ...ficha, jogador: nomeJogador } : ficha;
    setFichaAberta(fichaComJogador);
  };

  const sincronizarAcessoFichaNaMesa = async (
    fichaAlvo: FichaPersonagem,
    mesa: MesaCampanha,
    visibilidade: VisibilidadeFichaSessao = 'mestre',
    autorizadosUids: string[] = [],
    preservarColegasExistentes: boolean = false
  ): Promise<{ fichaAtualizada: FichaPersonagem; uidsAutorizadosMesa: string[] }> => {
    const user = usuarioAtual || obterUsuarioAtual();
    if (!user?.uid || fichaAlvo.isCompartilhadaComigo) {
      return { fichaAtualizada: fichaAlvo, uidsAutorizadosMesa: [] };
    }

    const { fichaAtualizada, mudou, uidsAutorizadosMesa } = aplicarVisibilidadeFichaNaMesa({
      dono: {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
      },
      ficha: fichaAlvo,
      mestreUid: mesa.mestreUid,
      mestreNome: mesa.mestreNome,
      visibilidade,
      autorizadosUids,
      participantesMesaUids: mesa.participantesUids,
      preservarColegasExistentes,
    });

    if (mudou) {
      if (fichaAbertaRef.current?.id === fichaAtualizada.id) {
        setFichaAberta(fichaAtualizada);
      }
      setFichas((prev) =>
        prev.map((f) => (f.id === fichaAtualizada.id ? fichaAtualizada : f))
      );
      await salvarFichaLocal(fichaAtualizada).catch(() => { });
      ultimoHashSalvoNuvemRef.current.set(
        fichaAtualizada.id,
        gerarHashFichaParaNuvem(fichaAtualizada)
      );
      await enviarFichaParaNuvem(user.uid, fichaAtualizada).catch(() => { });
    }

    return { fichaAtualizada, uidsAutorizadosMesa };
  };

  // Mantém acesso de grupo atualizado automaticamente caso um novo jogador entre na mesa
  // enquanto o dono está com visibilidadeFicha === 'grupo'.
  useEffect(() => {
    const mesa = sessaoAtiva.mesaAtiva;
    const fichaVinculadaId = sessaoAtiva.fichaVinculadaId;
    const uid = usuarioAtual?.uid;
    if (
      !mesa ||
      !fichaVinculadaId ||
      !uid ||
      sessaoAtiva.papelNaMesa !== 'jogador' ||
      sessaoAtiva.estadoConexao !== 'conectado'
    ) {
      return;
    }

    const membroProprio = sessaoAtiva.membrosAoVivo.find((m) => m.uid === uid);
    if (!membroProprio || normalizarVisibilidadeFicha(membroProprio.visibilidadeFicha) !== 'grupo') {
      return;
    }

    const fichaAtualAlvo =
      (fichaAbertaRef.current?.id === fichaVinculadaId
        ? fichaAbertaRef.current
        : fichasRef.current.find((f) => f.id === fichaVinculadaId)) ?? null;
    if (!fichaAtualAlvo || fichaAtualAlvo.isCompartilhadaComigo) return;

    const sharedSet = new Set(fichaAtualAlvo.sharedWithUids || []);
    const precisaAtualizar = mesa.participantesUids.some(
      (pUid) => pUid && pUid !== uid && !sharedSet.has(pUid)
    );
    if (precisaAtualizar) {
      void sincronizarAcessoFichaNaMesa(fichaAtualAlvo, mesa, 'grupo', []);
    }
  }, [
    sessaoAtiva.mesaAtiva?.id,
    sessaoAtiva.mesaAtiva?.participantesUids.join(','),
    sessaoAtiva.fichaVinculadaId,
    sessaoAtiva.papelNaMesa,
    sessaoAtiva.estadoConexao,
    sessaoAtiva.membrosAoVivo,
    usuarioAtual?.uid,
  ]);

  const handleAlterarVisibilidadeFicha = async (
    visibilidade: VisibilidadeFichaSessao,
    autorizadosUids: string[]
  ) => {
    const mesa = sessaoAtiva.mesaAtiva;
    const user = usuarioAtual || obterUsuarioAtual();
    const fichaIdAlvo = sessaoAtiva.fichaVinculadaId || fichaAbertaRef.current?.id;
    if (!mesa || !user?.uid || !fichaIdAlvo) return;

    const fichaAlvo =
      (fichaAbertaRef.current?.id === fichaIdAlvo
        ? fichaAbertaRef.current
        : fichasRef.current.find((f) => f.id === fichaIdAlvo)) ?? null;
    if (!fichaAlvo || fichaAlvo.isCompartilhadaComigo) return;

    const { uidsAutorizadosMesa } = await sincronizarAcessoFichaNaMesa(
      fichaAlvo,
      mesa,
      visibilidade,
      autorizadosUids
    );

    await atualizarResumoMembroSessao(mesa.id, user.uid, {
      visibilidadeFicha: visibilidade,
      autorizadosVerFichaUids: visibilidade === 'selecionados' ? uidsAutorizadosMesa : [],
      atualizadoEm: Date.now(),
    });

    const msg =
      visibilidade === 'grupo'
        ? '👥 Ficha liberada (somente leitura) para todos os jogadores da mesa.'
        : visibilidade === 'selecionados'
          ? uidsAutorizadosMesa.length > 0
            ? `👤 Ficha liberada (somente leitura) para ${uidsAutorizadosMesa.length} colega(s) da mesa.`
            : '🔒 Visibilidade mantida apenas para o Mestre.'
          : '🔒 Ficha visível apenas para o Mestre da mesa.';

    setAvisoAjusteMestre(msg);
    if (timerAvisoAjusteMestreRef.current) {
      clearTimeout(timerAvisoAjusteMestreRef.current);
    }
    timerAvisoAjusteMestreRef.current = setTimeout(() => {
      setAvisoAjusteMestre(null);
      timerAvisoAjusteMestreRef.current = null;
    }, 4000);
  };

  const handleEntrarMesa = async (
    mesa: MesaCampanha,
    fichaSelecionada?: FichaPersonagem | null
  ) => {
    const ehMestreDaMesa = Boolean(usuarioAtual?.uid && mesa.mestreUid === usuarioAtual.uid);
    let fichaAlvo = ehMestreDaMesa ? null : fichaSelecionada ?? null;
    if (fichaAlvo && !fichaAlvo.isCompartilhadaComigo && !ehMestreDaMesa) {
      const { fichaAtualizada } = await sincronizarAcessoFichaNaMesa(
        fichaAlvo,
        mesa,
        'mestre',
        [],
        true
      );
      fichaAlvo = fichaAtualizada;
    }

    await sessaoAtiva.entrarNaSessao(mesa, {
      fichaSelecionada: fichaAlvo,
      fichasLocais: ehMestreDaMesa ? [] : fichas,
    });

    // Caso entrou restaurando a última ficha salva localmente, garante acesso automático ao Mestre
    if (!fichaAlvo && !ehMestreDaMesa) {
      const ultimaId = await sessaoAtiva.obterUltimaFichaSalva(mesa.id);
      const restaurada = ultimaId
        ? fichas.find((f) => f.id === ultimaId && !f.isCompartilhadaComigo) ?? null
        : null;
      if (restaurada) {
        fichaAlvo = restaurada;
        void sincronizarAcessoFichaNaMesa(restaurada, mesa, 'mestre', [], true);
      }
    }

    if (!ehMestreDaMesa && fichaAlvo && !fichaAlvo.isCompartilhadaComigo) {
      // No mobile, abre SEMPRE na tela da Mesa primeiro (com aba "Minha Ficha" a 1 toque);
      // no desktop, abre direto o Split View 70/30 (Ficha + Mesa lado a lado).
      setPainelMesaStandaloneAberto(!isDesktopLayout);
      abrirFichaComNomeJogador(fichaAlvo);
    } else {
      setPainelMesaStandaloneAberto(true);
    }
  };

  const handleEntrarMesaPorCodigo = async (
    codigo: string,
    fichaSelecionada?: FichaPersonagem | null
  ): Promise<MesaCampanha> => {
    const mesa = await sessaoAtiva.entrarNaSessaoPorCodigo(codigo, fichaSelecionada);
    const ehMestreDaMesa = Boolean(usuarioAtual?.uid && mesa.mestreUid === usuarioAtual.uid);

    let fichaAlvo = ehMestreDaMesa ? null : fichaSelecionada ?? null;
    if (fichaAlvo && !fichaAlvo.isCompartilhadaComigo && !ehMestreDaMesa) {
      const { fichaAtualizada } = await sincronizarAcessoFichaNaMesa(
        fichaAlvo,
        mesa,
        'mestre',
        [],
        true
      );
      fichaAlvo = fichaAtualizada;
    }

    if (!ehMestreDaMesa && fichaAlvo && !fichaAlvo.isCompartilhadaComigo) {
      setPainelMesaStandaloneAberto(!isDesktopLayout);
      abrirFichaComNomeJogador(fichaAlvo);
    } else {
      setPainelMesaStandaloneAberto(true);
    }

    return mesa;
  };

  const handleIniciarMesaMestre = async (mesa: MesaCampanha) => {
    await sessaoAtiva.iniciarSessaoComoMestre(mesa);
    setPainelMesaStandaloneAberto(true);
  };

  const handleLimparLogSessao = async () => {
    if (!sessaoAtiva.mesaAtiva || sessaoAtiva.papelNaMesa !== 'mestre') return;
    await limparHistoricoRolagensSessao(sessaoAtiva.mesaAtiva.id);
  };

  const handleVoltarParaMesa = () => {
    if (!sessaoAtiva.mesaAtiva) return;

    if (sessaoAtiva.estadoConexao !== 'conectado') {
      sessaoAtiva.reconectar().catch(() => { });
    } else {
      sessaoAtiva.registrarAtividade();
    }

    if (sessaoAtiva.papelNaMesa === 'jogador' && sessaoAtiva.fichaVinculadaId) {
      const fichaVinculada = fichas.find((f) => f.id === sessaoAtiva.fichaVinculadaId);
      if (fichaVinculada) {
        setPainelMesaStandaloneAberto(!isDesktopLayout);
        abrirFichaComNomeJogador(fichaVinculada);
        return;
      }
    }

    setPainelMesaStandaloneAberto(true);
  };

  const handleSairDaSessao = () => {
    setPainelMesaStandaloneAberto(false);
    setMembroInspecionadoNaMesa(null);
    sessaoAtiva.sairDaSessao().catch(() => { });
  };

  const handleTrocarFichaNaSessao = async (novaFicha: FichaPersonagem) => {
    const mesa = sessaoAtiva.mesaAtiva;
    if (
      !mesa ||
      novaFicha.isCompartilhadaComigo ||
      sessaoAtiva.papelNaMesa === 'mestre' ||
      mesa.mestreUid === usuarioAtual?.uid
    ) {
      return;
    }

    let fichaFinal = novaFicha;
    if (mesa.mestreUid !== usuarioAtual?.uid) {
      const { fichaAtualizada } = await sincronizarAcessoFichaNaMesa(
        novaFicha,
        mesa,
        'mestre',
        [],
        true
      );
      fichaFinal = fichaAtualizada;
    }

    await sessaoAtiva.vincularFichaNaSessao(fichaFinal);
    setPainelMesaStandaloneAberto(!isDesktopLayout);
    abrirFichaComNomeJogador(fichaFinal);
  };

  const handleMesaRemovidaDefinitivamente = (
    mesaRemovida: MesaCampanha,
    motivo: 'excluida' | 'saiu',
    mesasRestantes: MesaCampanha[]
  ) => {
    if (sessaoAtiva.mesaAtiva?.id === mesaRemovida.id) {
      handleSairDaSessao();
    }

    const user = usuarioAtual || obterUsuarioAtual();
    if (motivo === 'saiu' && user?.uid) {
      const uidsParaRevogar = [mesaRemovida.mestreUid, ...mesaRemovida.participantesUids];
      const uidsProtegidos = mesasRestantes.flatMap((m) => [m.mestreUid, ...m.participantesUids]);

      for (const fichaItem of fichasRef.current) {
        if (fichaItem.isCompartilhadaComigo) continue;
        const { fichaAtualizada, mudou } = aplicarRevogacaoAcessoDaMesa(
          { uid: user.uid },
          fichaItem,
          uidsParaRevogar,
          uidsProtegidos
        );
        if (mudou) {
          setFichas((prev) =>
            prev.map((f) => (f.id === fichaAtualizada.id ? fichaAtualizada : f))
          );
          if (fichaAbertaRef.current?.id === fichaAtualizada.id) {
            setFichaAberta(fichaAtualizada);
          }
          salvarFichaLocal(fichaAtualizada).catch(() => { });
          ultimoHashSalvoNuvemRef.current.set(
            fichaAtualizada.id,
            gerarHashFichaParaNuvem(fichaAtualizada)
          );
          enviarFichaParaNuvem(user.uid, fichaAtualizada).catch(() => { });
        }
      }
    }
  };

  const handleAbrirMesasDaFicha = async () => {
    setAbaHomeInicial('mesas');
    await handleVoltarDaFicha();
  };

  const handleAlterarPreferenciaAnimacao = (novaPref: PreferenciaAnimacaoDados) => {
    setPreferenciaAnimacao(novaPref);
    salvarPreferenciaAnimacaoDados(novaPref, AsyncStorage).catch(() => { });
  };

  const handleAlterarSomDados = (ativo: boolean) => {
    setSomDadosAtivo(ativo);
    salvarPreferenciaSomDados(ativo, AsyncStorage).catch(() => { });
  };

  /**
   * Rolagem rápida com 1 toque direto na ficha (Perícias, Resistências, Iniciativa, Armas):
   * - Em sessão ativa conectada: envia para a mesa via sessionService (animando para todos).
   * - Em modo solo/offline: roda e anima localmente sem tocar no Firebase.
   */
  const handleRolarRapido = (solicitacao: SolicitacaoRolagemRapida) => {
    let resultado;
    try {
      resultado = rolarFormula(solicitacao.formula);
    } catch (err: any) {
      Alert.alert('Erro na Rolagem', err?.message || 'Fórmula de dados inválida.');
      return;
    }

    const user = usuarioAtual || obterUsuarioAtual();
    const autorNome =
      obterNomeJogadorAtual(user) || fichaAberta?.jogador?.trim() || 'Jogador';
    const personagemNome =
      solicitacao.personagemNome?.trim() ||
      (sessaoAtiva.papelNaMesa === 'mestre'
        ? 'Mestre'
        : fichaAberta?.nomePersonagem?.trim() || autorNome);
    const agora = Date.now();

    if (
      sessaoAtiva.estadoConexao === 'conectado' &&
      sessaoAtiva.mesaAtiva &&
      user?.uid
    ) {
      sessaoAtiva
        .enviarRolagemNaSessao({
          autorUid: user.uid,
          autorNome,
          personagemNome,
          origem: solicitacao.origem,
          formula: resultado.formulaNormalizada,
          dados: resultado.dados,
          modificador: resultado.modificador,
          total: resultado.total,
          critico: resultado.critico,
          falhaCritica: resultado.falhaCritica,
          secreta: Boolean(solicitacao.secreta),
        })
        .catch((err: any) => {
          Alert.alert(
            'Erro ao Enviar Rolagem',
            err?.message || 'Não foi possível enviar a rolagem para a mesa.'
          );
        });
      return;
    }

    // Modo solo/offline (zero chamadas ao Firebase)
    setRolagemLocalAnimacao({
      id: `solo-${agora}-${Math.random().toString(36).slice(2, 7)}`,
      autorUid: user?.uid || 'local-solo',
      autorNome,
      personagemNome,
      origem: solicitacao.origem,
      formula: resultado.formulaNormalizada,
      dados: resultado.dados,
      modificador: resultado.modificador,
      total: resultado.total,
      critico: resultado.critico,
      falhaCritica: resultado.falhaCritica,
      secreta: Boolean(solicitacao.secreta),
      criadoEm: agora,
    });
  };

  const handleVoltarDaFicha = async () => {
    if (salvarDebounceRef.current) {
      clearTimeout(salvarDebounceRef.current);
      salvarDebounceRef.current = null;
    }
    if (salvarNuvemDebounceRef.current) {
      clearTimeout(salvarNuvemDebounceRef.current);
      salvarNuvemDebounceRef.current = null;
    }

    const fichaAlvo = fichaPendenteSalvarRef.current || fichaAberta;
    fichaPendenteSalvarRef.current = null;
    fichaPendenteNuvemRef.current = null;

    if (!fichaAlvo) {
      setFichaAberta(null);
      return;
    }

    // Se a ficha é compartilhada (somente leitura), apenas fecha sem sobrescrever fichas locais
    if (fichaAlvo.isCompartilhadaComigo) {
      setFichaAberta(null);
      return;
    }

    const nomeTrim = fichaAlvo.nomePersonagem?.trim();
    let fichaFinal: FichaPersonagem;

    // Se o nome ficou vazio ao sair, gera o próximo nome padrão
    if (!nomeTrim) {
      const nomePadrao = gerarProximoNomePadrao(fichas, fichaAlvo.id);
      fichaFinal = { ...fichaAlvo, nomePersonagem: nomePadrao };
    } else {
      fichaFinal = fichaAlvo;
    }

    const listaAtualizada = await salvarFichaLocal(fichaFinal);
    setFichas(listaAtualizada);

    // Se logado, envia a versão final imediata para o Firestore
    const userAuth = usuarioAtual || obterUsuarioAtual();
    if (userAuth) {
      ultimoHashSalvoNuvemRef.current.set(fichaFinal.id, gerarHashFichaParaNuvem(fichaFinal));
      enviarFichaParaNuvem(userAuth.uid, fichaFinal).catch(() => { });
    }

    // Se há sessão online conectada e esta é a ficha vinculada, envia resumo pendente (se houve mudança)
    if (
      sessaoAtiva.estadoConexao === 'conectado' &&
      sessaoAtiva.fichaVinculadaId === fichaFinal.id
    ) {
      sessaoAtiva.flushEspelhamentoFicha(fichaFinal).catch(() => { });
    }

    setFichaAberta(null);
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (painelMesaStandaloneAberto) {
        setPainelMesaStandaloneAberto(false);
        return true;
      }
      if (compendioGeralAberto) {
        setCompendioGeralAberto(false);
        return true;
      }
      if (fichaParaExportar) {
        setFichaParaExportar(null);
        return true;
      }
      if (fichaAberta) {
        handleVoltarDaFicha();
        return true;
      }
      if (iniciado) {
        setIniciado(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [painelMesaStandaloneAberto, compendioGeralAberto, fichaParaExportar, fichaAberta, iniciado, fichas]);

  const handleCriarNova = () => {
    // Cria ficha nova com nome vazio conforme especificação
    const nova = criarNovaFichaPadrao();
    const user = usuarioAtual || obterUsuarioAtual();
    if (user?.uid) {
      nova.ownerId = user.uid;
      nova.userId = user.uid;
    }
    const nomeJogador = obterNomeJogadorAtual(user);
    if (nomeJogador) {
      nova.jogador = nomeJogador;
    }
    setFichaAberta(nova);
  };

  const handleAtualizarFicha = (editada: FichaPersonagem) => {
    // Fichas compartilhadas por outros jogadores são estritamente somente leitura
    if (editada.isCompartilhadaComigo) {
      return;
    }

    const user = usuarioAtual || obterUsuarioAtual();
    if (user?.uid && !editada.ownerId) {
      editada.ownerId = user.uid;
    }
    if (user?.uid && !editada.userId) {
      editada.userId = user.uid;
    }
    const nomeJogador = obterNomeJogadorAtual(user);
    if (nomeJogador && editada.jogador !== nomeJogador) {
      editada.jogador = nomeJogador;
    }

    // 1. Atualização imediata em memória para digitação e cliques fluidos a 60 FPS
    setFichaAberta(editada);
    fichaPendenteSalvarRef.current = editada;

    // 2. Gravação no AsyncStorage com debounce de 600ms para evitar travar o SQLite e a bridge nativa
    if (salvarDebounceRef.current) {
      clearTimeout(salvarDebounceRef.current);
    }
    salvarDebounceRef.current = setTimeout(async () => {
      salvarDebounceRef.current = null;
      if (fichaPendenteSalvarRef.current) {
        const fichaParaSalvar = fichaPendenteSalvarRef.current;
        fichaPendenteSalvarRef.current = null;
        const listaAtualizada = await salvarFichaLocal(fichaParaSalvar);
        setFichas(listaAtualizada);
      }
    }, 600);

    // 3. Envio para a nuvem no Firestore com debounce de 2.5s para economizar cota diária
    const userAuth = usuarioAtual || obterUsuarioAtual();
    if (userAuth) {
      fichaPendenteNuvemRef.current = editada;
      if (salvarNuvemDebounceRef.current) {
        clearTimeout(salvarNuvemDebounceRef.current);
      }
      salvarNuvemDebounceRef.current = setTimeout(async () => {
        salvarNuvemDebounceRef.current = null;
        const currentUser = obterUsuarioAtual();
        if (fichaPendenteNuvemRef.current && currentUser) {
          const alvoNuvem = fichaPendenteNuvemRef.current;
          fichaPendenteNuvemRef.current = null;
          const serial = gerarHashFichaParaNuvem(alvoNuvem);
          if (ultimoHashSalvoNuvemRef.current.get(alvoNuvem.id) === serial) {
            return; // Sem alteração real nos dados; evita conexão desnecessária com o Firestore
          }
          ultimoHashSalvoNuvemRef.current.set(alvoNuvem.id, serial);
          await enviarFichaParaNuvem(currentUser.uid, alvoNuvem);
        }
      }, DEBOUNCE_NUVEM_FICHA_MS);
    }

    // 4. Espelhamento de resumo de combate na Sessão Online (debounce 1,5s + hash)
    // SOMENTE quando conectado à sessão ativa e a ficha aberta for a ficha vinculada à mesa.
    // Fora de sessão, zero chamadas ao sessionService.
    if (
      sessaoAtiva.estadoConexao === 'conectado' &&
      sessaoAtiva.fichaVinculadaId === editada.id
    ) {
      sessaoAtiva.agendarEspelhamentoFicha(editada);
    }
  };

  const handleSalvarManual = async (): Promise<boolean> => {
    if (salvarDebounceRef.current) {
      clearTimeout(salvarDebounceRef.current);
      salvarDebounceRef.current = null;
    }
    if (salvarNuvemDebounceRef.current) {
      clearTimeout(salvarNuvemDebounceRef.current);
      salvarNuvemDebounceRef.current = null;
    }

    const fichaAlvo = fichaPendenteSalvarRef.current || fichaAberta;
    fichaPendenteSalvarRef.current = null;
    fichaPendenteNuvemRef.current = null;

    if (!fichaAlvo) return false;
    if (fichaAlvo.isCompartilhadaComigo) return true;

    let fichaFinal: FichaPersonagem;
    const nomeTrim = fichaAlvo.nomePersonagem?.trim();

    // Se o nome não foi alterado (está vazio), atribui 'Novo Personagem', 'Novo Personagem 2'...
    if (!nomeTrim) {
      const nomePadrao = gerarProximoNomePadrao(fichas, fichaAlvo.id);
      fichaFinal = { ...fichaAlvo, nomePersonagem: nomePadrao };
    } else {
      fichaFinal = { ...fichaAlvo, nomePersonagem: nomeTrim };
    }

    setFichaAberta(fichaFinal);
    const listaAtualizada = await salvarFichaLocal(fichaFinal);
    setFichas(listaAtualizada);

    // Sincroniza imediatamente na nuvem ao acionar salvamento manual
    const userManual = usuarioAtual || obterUsuarioAtual();
    const nomeJogadorManual = obterNomeJogadorAtual(userManual);
    if (nomeJogadorManual && fichaFinal.jogador !== nomeJogadorManual) {
      fichaFinal.jogador = nomeJogadorManual;
    }
    if (userManual) {
      ultimoHashSalvoNuvemRef.current.set(fichaFinal.id, gerarHashFichaParaNuvem(fichaFinal));
      enviarFichaParaNuvem(userManual.uid, fichaFinal).catch(() => { });
    }

    if (
      sessaoAtiva.estadoConexao === 'conectado' &&
      sessaoAtiva.fichaVinculadaId === fichaFinal.id
    ) {
      sessaoAtiva.flushEspelhamentoFicha(fichaFinal).catch(() => { });
    }

    return true;
  };

  const handleIniciar = () => {
    const user = usuarioAtual || obterUsuarioAtual();
    if (!user || !user.emailVerified) {
      setModalContaVisivel(true);
    } else {
      if (!usuarioAtual) {
        ultimoUsuarioUidRef.current = user.uid;
        setUsuarioAtual(user);
      }
      setIniciado(true);
    }
  };

  const handleExcluirFicha = async (id: string) => {
    const listaAtualizada = await excluirFichaLocal(id);
    setFichas(listaAtualizada);

    // Se logado, remove a ficha correspondente da nuvem
    const userDel = usuarioAtual || obterUsuarioAtual();
    if (userDel) {
      excluirFichaDaNuvem(userDel.uid, id).catch(() => { });
    }

    if (fichaAberta?.id === id) {
      setFichaAberta(null);
    }
  };

  const handleExportarFicha = (ficha: FichaPersonagem) => {
    setFichaParaExportar(ficha);
  };

  const handleSalvarPdfLocal = async (ficha: FichaPersonagem) => {
    try {
      const salvou = await salvarPdfNoAparelho(ficha);
      if (salvou) {
        setFichaParaExportar(null);
        Alert.alert(
          'PDF Salvo com Sucesso!',
          `A ficha de "${ficha.nomePersonagem || 'Personagem'}" foi gravada no seu aparelho.`
        );
      }
    } catch (e: any) {
      Alert.alert(
        'Erro ao Salvar PDF',
        e?.message || 'Não foi possível gravar o arquivo PDF no aparelho.'
      );
    }
  };

  const handleSalvarJsonLocal = async (ficha: FichaPersonagem) => {
    try {
      const salvou = await salvarJsonNoAparelho(ficha);
      if (salvou) {
        setFichaParaExportar(null);
        Alert.alert(
          'JSON Salvo com Sucesso!',
          `O arquivo JSON de "${ficha.nomePersonagem || 'Personagem'}" foi gravado no seu aparelho.`
        );
      }
    } catch (e: any) {
      Alert.alert(
        'Erro ao Salvar JSON',
        e?.message || 'Não foi possível gravar o arquivo JSON no aparelho.'
      );
    }
  };

  const handleCompartilharPdf = async (ficha: FichaPersonagem) => {
    try {
      setFichaParaExportar(null);
      await compartilharPdf(ficha);
    } catch (e: any) {
      Alert.alert(
        'Erro ao Compartilhar PDF',
        e?.message || 'Não foi possível compartilhar o PDF da ficha.'
      );
    }
  };

  const handleCompartilharJson = async (ficha: FichaPersonagem) => {
    try {
      setFichaParaExportar(null);
      await compartilharJson(ficha);
    } catch (e: any) {
      Alert.alert(
        'Erro ao Compartilhar JSON',
        e?.message || 'Não foi possível compartilhar a ficha em JSON.'
      );
    }
  };

  const handleImprimirDireto = async (ficha: FichaPersonagem) => {
    try {
      setFichaParaExportar(null);
      await imprimirFichaDireto(ficha);
    } catch (e: any) {
      Alert.alert(
        'Erro ao Imprimir',
        e?.message || 'Não foi possível acionar o serviço de impressão.'
      );
    }
  };

  const handleImportarFicha = async () => {
    try {
      const resultado = await importarFichaArquivoJson();
      if (!resultado) return;
      setFichas(resultado.lista);
      Alert.alert(
        'Ficha Importada!',
        `A ficha de "${resultado.fichaImportada.nomePersonagem}" foi importada com sucesso!`,
        [
          { text: 'Ficar na Lista', style: 'cancel' },
          {
            text: 'Abrir Ficha',
            onPress: () => setFichaAberta(resultado.fichaImportada),
          },
        ]
      );
    } catch (e: any) {
      Alert.alert(
        'Erro ao Importar Ficha',
        e?.message || 'O arquivo selecionado não é uma ficha válida do Tormenta RPG em formato JSON.'
      );
    }
  };

  const handleAdicionarItemParaFichaEspecifica = async (
    fichaId: string,
    tipo: TipoItemCompendioAplicavel,
    item: DadoItemCompendioAplicavel
  ) => {
    const alvo = fichas.find((f) => f.id === fichaId);
    if (!alvo) return;

    const { fichaModificada, foiRemovido } = aplicarItemCompendioEmFicha(alvo, tipo, item);

    const listaAtualizada = await salvarFichaLocal(fichaModificada);
    setFichas(listaAtualizada);
    if (fichaAberta?.id === fichaId) {
      setFichaAberta(fichaModificada);
    }

    if (
      sessaoAtiva.estadoConexao === 'conectado' &&
      sessaoAtiva.fichaVinculadaId === fichaModificada.id
    ) {
      sessaoAtiva.agendarEspelhamentoFicha(fichaModificada);
    }

    Alert.alert(
      foiRemovido ? 'Removido da Ficha' : 'Registrado com Sucesso!',
      foiRemovido
        ? `"${item.nome}" foi removido da ficha de "${alvo.nomePersonagem || 'Personagem'}".`
        : `"${item.nome}" foi aplicado à ficha de "${alvo.nomePersonagem || 'Personagem'}".`
    );
  };

  const appLiberado = podeAcessarAplicativo({
    verificandoAuth,
    iniciado,
    usuarioAtual,
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <View
        style={styles.container}
        onTouchStart={handleRegistrarInteracaoSessao}
      >
        {/* Toast discreto quando o Mestre ajusta PV ou Condições do personagem */}
        {appLiberado && avisoAjusteMestre && (
          <TouchableOpacity
            style={styles.toastAjusteMestre}
            onPress={() => setAvisoAjusteMestre(null)}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel="Aviso de ajuste do Mestre. Toque para fechar."
          >
            <Text style={styles.toastAjusteMestreText}>{avisoAjusteMestre}</Text>
            <Text style={styles.toastAjusteMestreClose}>✕</Text>
          </TouchableOpacity>
        )}

        {/* Banner global de travas de cota (inatividade, segundo plano ou sessão encerrada pelo Mestre) */}
        {appLiberado && (
          <BannerEstadoConexaoSessao
            mesaAtiva={sessaoAtiva.mesaAtiva}
            estadoConexao={sessaoAtiva.estadoConexao}
            ehMestre={sessaoAtiva.papelNaMesa === 'mestre'}
            avisoSessao={sessaoAtiva.avisoSessao}
            onReconectar={() => {
              if (
                sessaoAtiva.papelNaMesa === 'mestre' &&
                sessaoAtiva.estadoConexao === 'encerrada_mestre' &&
                sessaoAtiva.mesaAtiva
              ) {
                sessaoAtiva.iniciarSessaoComoMestre(sessaoAtiva.mesaAtiva).catch((err: any) => {
                  const msg = err?.message || 'Não foi possível retomar a sessão.';
                  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
                    window.alert(`Erro ao Retomar Sessão\n\n${msg}`);
                  } else {
                    Alert.alert('Erro ao Retomar Sessão', msg);
                  }
                });
                return;
              }
              sessaoAtiva.reconectar().catch(() => { });
            }}
            onSairDaSessao={handleSairDaSessao}
          />
        )}

        {verificandoAuth ? (
          <View style={styles.authLoadingContainer}>
            <Text style={styles.authLoadingTitle}>TORMENTA RPG</Text>
            <ActivityIndicator size="large" color={COLORS.primary} style={styles.authLoadingSpinner} />
            <Text style={styles.authLoadingText}>Verificando sessão...</Text>
          </View>
        ) : !appLiberado ? (
          <TelaInicialScreen
            onIniciar={handleIniciar}
            usuarioAtual={usuarioAtual}
            onAbrirConta={() => setModalContaVisivel(true)}
          />
        ) : painelMesaStandaloneAberto &&
          sessaoAtiva.mesaAtiva &&
          sessaoAtiva.papelNaMesa === 'mestre' ? (
          <PainelMestreScreen
            mesaAtiva={sessaoAtiva.mesaAtiva}
            estadoConexao={sessaoAtiva.estadoConexao}
            membrosAoVivo={membrosJogadoresAoVivo}
            rolagensAoVivo={sessaoAtiva.rolagensAoVivo}
            entrouEmTimestampSessao={sessaoAtiva.entrouEmTimestamp}
            rolagemLocalAnimacao={rolagemLocalAnimacao}
            rolagensNaoLidas={rolagensNaoLidas}
            onVisualizarLog={handleMarcarLogVisualizado}
            usuarioAtual={usuarioAtual}
            fichasLocais={fichas}
            preferenciaAnimacao={preferenciaAnimacao}
            onAlterarPreferenciaAnimacao={handleAlterarPreferenciaAnimacao}
            somAtivo={somDadosAtivo}
            onAlterarSomAtivo={handleAlterarSomDados}
            onAnimarRolagemLocal={setRolagemLocalAnimacao}
            onRolarRapido={handleRolarRapido}
            onEnviarRolagem={sessaoAtiva.enviarRolagemNaSessao}
            onIniciarSessao={async () => {
              if (sessaoAtiva.mesaAtiva) {
                await sessaoAtiva.iniciarSessaoComoMestre(sessaoAtiva.mesaAtiva);
              }
            }}
            onEncerrarSessao={sessaoAtiva.encerrarSessaoComoMestre}
            onLimparLog={handleLimparLogSessao}
            onReconectar={sessaoAtiva.reconectar}
            onExportarFicha={handleExportarFicha}
            onVoltarHome={() => setPainelMesaStandaloneAberto(false)}
            onSairDaSessao={handleSairDaSessao}
            onRegistrarAtividade={sessaoAtiva.registrarAtividade}
            idsRolagensAnimadasRef={idsRolagensAnimadasRef}
            onBottomSheetMesaVisivelChange={setBottomSheetMesaAbertoMobile}
            onModalInspecaoVisivelChange={setModalInspecaoMestreAberto}
            combateAoVivo={sessaoAtiva.combateAoVivo}
            combatePrivadoMestre={sessaoAtiva.combatePrivadoMestre}
            onSalvarCombate={sessaoAtiva.salvarCombateSessao}
            onSalvarCombatePrivado={sessaoAtiva.salvarCombatePrivadoSessao}
            versaoMonstrosSessao={versaoMonstrosSessao}
          />
        ) : painelMesaStandaloneAberto &&
          sessaoAtiva.mesaAtiva &&
          sessaoAtiva.papelNaMesa === 'jogador' &&
          !isDesktopLayout ? (
          <MesaJogadorMobileScreen
            mesaAtiva={sessaoAtiva.mesaAtiva}
            estadoConexao={sessaoAtiva.estadoConexao}
            membrosAoVivo={membrosJogadoresAoVivo}
            rolagensAoVivo={sessaoAtiva.rolagensAoVivo}
            entrouEmTimestampSessao={sessaoAtiva.entrouEmTimestamp}
            rolagemLocalAnimacao={rolagemLocalAnimacao}
            usuarioAtual={usuarioAtual}
            fichaVinculada={
              fichaAberta &&
                !fichaAberta.isCompartilhadaComigo &&
                fichaAberta.id === sessaoAtiva.fichaVinculadaId
                ? fichaAberta
                : sessaoAtiva.fichaVinculadaId
                  ? fichas.find(
                    (f) => f.id === sessaoAtiva.fichaVinculadaId && !f.isCompartilhadaComigo
                  ) ?? null
                  : null
            }
            fichasDisponiveis={fichas}
            preferenciaAnimacao={preferenciaAnimacao}
            onAlterarPreferenciaAnimacao={handleAlterarPreferenciaAnimacao}
            somAtivo={somDadosAtivo}
            onAlterarSomAtivo={handleAlterarSomDados}
            onAnimarRolagemLocal={setRolagemLocalAnimacao}
            onRolarRapido={handleRolarRapido}
            onEnviarRolagem={sessaoAtiva.enviarRolagemNaSessao}
            onReconectar={sessaoAtiva.reconectar}
            onSairDaSessao={handleSairDaSessao}
            onVoltarHome={() => {
              setPainelMesaStandaloneAberto(false);
              void handleVoltarDaFicha();
            }}
            onRegistrarAtividade={sessaoAtiva.registrarAtividade}
            combateAoVivo={sessaoAtiva.combateAoVivo}
            onAtualizarFicha={handleAtualizarFicha}
            onSalvarManual={handleSalvarManual}
            onExportarFicha={handleExportarFicha}
            onAtualizarCondicoes={
              sessaoAtiva.fichaVinculadaId
                ? (novas) => {
                  const alvo =
                    (fichaAberta && fichaAberta.id === sessaoAtiva.fichaVinculadaId
                      ? fichaAberta
                      : fichas.find(
                        (f) =>
                          f.id === sessaoAtiva.fichaVinculadaId && !f.isCompartilhadaComigo
                      )) ?? null;
                  if (!alvo || alvo.isCompartilhadaComigo) return;
                  handleAtualizarFicha({
                    ...alvo,
                    condicoes: novas.length > 0 ? novas : undefined,
                    atualizadoEm: Date.now(),
                    updatedAt: Date.now(),
                  });
                }
                : undefined
            }
            onAlterarVisibilidadeFicha={
              sessaoAtiva.fichaVinculadaId ? handleAlterarVisibilidadeFicha : undefined
            }
            onTrocarFichaNaSessao={handleTrocarFichaNaSessao}
            rolagensNaoLidas={rolagensNaoLidas}
            onVisualizarLog={handleMarcarLogVisualizado}
            idsRolagensAnimadasRef={idsRolagensAnimadasRef}
          />
        ) : fichaAberta ? (
          <FichaDetalheScreen
            ficha={fichaAberta}
            somenteLeitura={!!fichaAberta.isCompartilhadaComigo}
            usuarioAtual={usuarioAtual}
            mesaAtiva={sessaoAtiva.mesaAtiva}
            papelNaMesa={sessaoAtiva.papelNaMesa}
            estadoConexaoSessao={sessaoAtiva.estadoConexao}
            membrosAoVivo={membrosJogadoresAoVivo}
            rolagensAoVivo={sessaoAtiva.rolagensAoVivo}
            entrouEmTimestampSessao={sessaoAtiva.entrouEmTimestamp}
            rolagemLocalAnimacao={rolagemLocalAnimacao}
            preferenciaAnimacao={preferenciaAnimacao}
            onAlterarPreferenciaAnimacao={handleAlterarPreferenciaAnimacao}
            somAtivo={somDadosAtivo}
            onAlterarSomAtivo={handleAlterarSomDados}
            onAnimarRolagemLocal={setRolagemLocalAnimacao}
            onRolarRapido={handleRolarRapido}
            onEnviarRolagemSessao={sessaoAtiva.enviarRolagemNaSessao}
            onIniciarSessao={() =>
              sessaoAtiva.mesaAtiva
                ? sessaoAtiva.iniciarSessaoComoMestre(sessaoAtiva.mesaAtiva)
                : undefined
            }
            onEncerrarSessao={sessaoAtiva.encerrarSessaoComoMestre}
            onLimparLogSessao={handleLimparLogSessao}
            onReconectarSessao={sessaoAtiva.reconectar}
            onSairDaSessao={handleSairDaSessao}
            onRegistrarAtividadeSessao={sessaoAtiva.registrarAtividade}
            onAbrirMesas={handleAbrirMesasDaFicha}
            onAlterarVisibilidadeFicha={
              sessaoAtiva.papelNaMesa === 'jogador' ? handleAlterarVisibilidadeFicha : undefined
            }
            onInspecionarFichaMembro={setMembroInspecionadoNaMesa}
            fichasDisponiveis={fichas}
            onTrocarFichaNaSessao={
              sessaoAtiva.papelNaMesa === 'jogador' ? handleTrocarFichaNaSessao : undefined
            }
            rolagensNaoLidas={rolagensNaoLidas}
            onVisualizarLog={handleMarcarLogVisualizado}
            idsRolagensAnimadasRef={idsRolagensAnimadasRef}
            onBottomSheetMesaVisivelChange={setBottomSheetMesaAbertoMobile}
            combateAoVivo={sessaoAtiva.combateAoVivo}
            combatePrivadoMestre={sessaoAtiva.combatePrivadoMestre}
            onSalvarCombate={sessaoAtiva.salvarCombateSessao}
            onSalvarCombatePrivado={sessaoAtiva.salvarCombatePrivadoSessao}
            onChange={handleAtualizarFicha}
            onSalvarManual={handleSalvarManual}
            onExportar={() => handleExportarFicha(fichaAberta)}
            onVoltar={handleVoltarDaFicha}
          />
        ) : (
          <ListaFichasScreen
            fichas={fichas}
            usuarioAtual={usuarioAtual}
            abaInicial={abaHomeInicial}
            mesaAtiva={sessaoAtiva.mesaAtiva}
            estadoConexaoSessao={sessaoAtiva.estadoConexao}
            onVoltarParaMesa={handleVoltarParaMesa}
            onSairDaSessao={handleSairDaSessao}
            onEntrarMesa={handleEntrarMesa}
            onEntrarMesaPorCodigo={handleEntrarMesaPorCodigo}
            onIniciarMesaMestre={handleIniciarMesaMestre}
            onObterUltimaFichaSalva={sessaoAtiva.obterUltimaFichaSalva}
            onMesaRemovidaDefinitivamente={handleMesaRemovidaDefinitivamente}
            onAbrirConta={() => setModalContaVisivel(true)}
            onCriarNova={handleCriarNova}
            onImportarFicha={handleImportarFicha}
            onExportarFicha={handleExportarFicha}
            onAbrirFicha={(f) => {
              setAbaHomeInicial('meus');
              abrirFichaComNomeJogador(f);
            }}
            onExcluirFicha={handleExcluirFicha}
            onAbrirCompendio={() => setCompendioGeralAberto(true)}
            monstrosCustomizados={monstrosCustomizados}
            onSalvarMonstroCustomizado={handleSalvarMonstroCustomizado}
            onExcluirMonstroCustomizado={handleExcluirMonstroCustomizado}
            podeAdicionarMonstroNaSessao={ehMestreSessaoAtiva}
            onAdicionarMonstroNaSessao={handleAdicionarMonstroNaSessao}
          />
        )}

        {/* Visão dedicada da Mesa Online em modal apenas para espectador no Desktop (no Mobile usa MesaJogadorMobileScreen) */}
        <Modal
          visible={
            appLiberado &&
            isDesktopLayout &&
            painelMesaStandaloneAberto &&
            !!sessaoAtiva.mesaAtiva &&
            sessaoAtiva.papelNaMesa !== 'mestre'
          }
          animationType="slide"
          onRequestClose={() => setPainelMesaStandaloneAberto(false)}
        >
          <SafeAreaView style={styles.safeArea}>
            {sessaoAtiva.mesaAtiva && (
              <PainelMesa
                mesaAtiva={sessaoAtiva.mesaAtiva}
                papelNaMesa={sessaoAtiva.papelNaMesa ?? 'jogador'}
                estadoConexao={sessaoAtiva.estadoConexao}
                membrosAoVivo={membrosJogadoresAoVivo}
                rolagensAoVivo={sessaoAtiva.rolagensAoVivo}
                rolagensNaoLidas={rolagensNaoLidas}
                onVisualizarLog={handleMarcarLogVisualizado}
                usuarioAtual={usuarioAtual}
                fichaAtual={fichaAberta}
                modoCompacto={true}
                preferenciaAnimacao={preferenciaAnimacao}
                onAlterarPreferenciaAnimacao={handleAlterarPreferenciaAnimacao}
                somAtivo={somDadosAtivo}
                onAlterarSomAtivo={handleAlterarSomDados}
                onAnimarRolagemLocal={setRolagemLocalAnimacao}
                onEnviarRolagem={sessaoAtiva.enviarRolagemNaSessao}
                onIniciarSessao={() =>
                  sessaoAtiva.mesaAtiva
                    ? sessaoAtiva.iniciarSessaoComoMestre(sessaoAtiva.mesaAtiva)
                    : undefined
                }
                onEncerrarSessao={sessaoAtiva.encerrarSessaoComoMestre}
                onLimparLog={handleLimparLogSessao}
                onReconectar={sessaoAtiva.reconectar}
                onSairDaSessao={handleSairDaSessao}
                onRecolher={() => setPainelMesaStandaloneAberto(false)}
                onRegistrarAtividade={sessaoAtiva.registrarAtividade}
                combateAoVivo={sessaoAtiva.combateAoVivo}
                combatePrivadoMestre={sessaoAtiva.combatePrivadoMestre}
                onSalvarCombate={sessaoAtiva.salvarCombateSessao}
                onSalvarCombatePrivado={sessaoAtiva.salvarCombatePrivadoSessao}
                onAtualizarCondicoes={
                  sessaoAtiva.fichaVinculadaId
                    ? (novas) => {
                      const alvo = fichas.find(
                        (f) => f.id === sessaoAtiva.fichaVinculadaId && !f.isCompartilhadaComigo
                      );
                      if (!alvo) return;
                      const atualizada: FichaPersonagem = {
                        ...alvo,
                        condicoes: novas.length > 0 ? novas : undefined,
                        atualizadoEm: Date.now(),
                        updatedAt: Date.now(),
                      };
                      if (fichaAberta?.id === alvo.id) {
                        handleAtualizarFicha(atualizada);
                        return;
                      }
                      setFichas((prev) =>
                        prev.map((f) => (f.id === atualizada.id ? atualizada : f))
                      );
                      salvarFichaLocal(atualizada).catch(() => { });
                      const userAuth = usuarioAtual || obterUsuarioAtual();
                      if (userAuth) {
                        ultimoHashSalvoNuvemRef.current.set(
                          atualizada.id,
                          gerarHashFichaParaNuvem(atualizada)
                        );
                        enviarFichaParaNuvem(userAuth.uid, atualizada).catch(() => { });
                      }
                      if (sessaoAtiva.estadoConexao === 'conectado') {
                        sessaoAtiva.agendarEspelhamentoFicha(atualizada);
                      }
                    }
                    : undefined
                }
                onAlterarVisibilidadeFicha={
                  sessaoAtiva.papelNaMesa === 'jogador' && sessaoAtiva.fichaVinculadaId
                    ? handleAlterarVisibilidadeFicha
                    : undefined
                }
                onInspecionarFichaMembro={setMembroInspecionadoNaMesa}
                fichasDisponiveis={fichas}
                onTrocarFichaNaSessao={
                  sessaoAtiva.papelNaMesa === 'jogador' ? handleTrocarFichaNaSessao : undefined
                }
              />
            )}
            {isDesktopLayout && painelMesaStandaloneAberto && sessaoAtiva.papelNaMesa !== 'mestre' && (
              <OverlayAnimacaoDados
                rolagensSessao={sessaoAtiva.rolagensAoVivo}
                entrouEmTimestamp={sessaoAtiva.entrouEmTimestamp}
                rolagemLocalDisparada={rolagemLocalAnimacao}
                usuarioUid={usuarioAtual?.uid || null}
                mestreUid={sessaoAtiva.mesaAtiva?.mestreUid || null}
                preferencia={preferenciaAnimacao}
                somAtivo={somDadosAtivo}
                idsJaAnimadosRef={idsRolagensAnimadasRef}
              />
            )}
          </SafeAreaView>
        </Modal>

        {/* Inspeção sob demanda da ficha completa de um colega da mesa (somente leitura) */}
        <ModalInspecionarFicha
          membro={membroInspecionadoNaMesa}
          fichasLocais={fichas}
          usuarioAtual={usuarioAtual}
          mesaAtiva={sessaoAtiva.mesaAtiva}
          papelNaMesa={sessaoAtiva.papelNaMesa ?? 'jogador'}
          estadoConexao={sessaoAtiva.estadoConexao}
          membrosAoVivo={membrosJogadoresAoVivo}
          rolagensAoVivo={sessaoAtiva.rolagensAoVivo}
          entrouEmTimestampSessao={sessaoAtiva.entrouEmTimestamp}
          rolagemLocalAnimacao={rolagemLocalAnimacao}
          preferenciaAnimacao={preferenciaAnimacao}
          onAlterarPreferenciaAnimacao={handleAlterarPreferenciaAnimacao}
          somAtivo={somDadosAtivo}
          onAlterarSomAtivo={handleAlterarSomDados}
          onAnimarRolagemLocal={setRolagemLocalAnimacao}
          onEnviarRolagemSessao={sessaoAtiva.enviarRolagemNaSessao}
          onIniciarSessao={() =>
            sessaoAtiva.mesaAtiva
              ? sessaoAtiva.iniciarSessaoComoMestre(sessaoAtiva.mesaAtiva)
              : undefined
          }
          onEncerrarSessao={sessaoAtiva.encerrarSessaoComoMestre}
          onLimparLogSessao={handleLimparLogSessao}
          onReconectarSessao={sessaoAtiva.reconectar}
          onSairDaSessao={handleSairDaSessao}
          onRegistrarAtividadeSessao={sessaoAtiva.registrarAtividade}
          rolagensNaoLidas={rolagensNaoLidas}
          onVisualizarLog={handleMarcarLogVisualizado}
          idsRolagensAnimadasRef={idsRolagensAnimadasRef}
          onBottomSheetMesaVisivelChange={setBottomSheetMesaAbertoMobile}
          onExportarFicha={handleExportarFicha}
          onFechar={() => setMembroInspecionadoNaMesa(null)}
        />

        {/* Overlay global não-intrusivo de animação de dados (pointerEvents="box-none") */}
        {!(isDesktopLayout && painelMesaStandaloneAberto && sessaoAtiva.papelNaMesa !== 'mestre') &&
          !bottomSheetMesaAbertoMobile &&
          !membroInspecionadoNaMesa &&
          !modalInspecaoMestreAberto && (
            <OverlayAnimacaoDados
              rolagensSessao={sessaoAtiva.rolagensAoVivo}
              entrouEmTimestamp={sessaoAtiva.entrouEmTimestamp}
              rolagemLocalDisparada={rolagemLocalAnimacao}
              usuarioUid={usuarioAtual?.uid || null}
              mestreUid={sessaoAtiva.mesaAtiva?.mestreUid || null}
              preferencia={preferenciaAnimacao}
              somAtivo={somDadosAtivo}
              idsJaAnimadosRef={idsRolagensAnimadasRef}
            />
          )}

        <CompendioModal
          visivel={compendioGeralAberto}
          onFechar={() => setCompendioGeralAberto(false)}
          todasFichas={fichas}
          fichaAtual={fichaAberta}
          onAdicionarItemParaFichaEspecifica={handleAdicionarItemParaFichaEspecifica}
          onAdicionarMonstroASessao={
            ehMestreSessaoAtiva ? handleAdicionarMonstroNaListaSessaoDoCompendio : undefined
          }
          onClonarMonstroParaMeusMonstros={handleClonarMonstroDoCompendio}
        />

        <ModalExportarFicha
          visivel={!!fichaParaExportar}
          ficha={fichaParaExportar}
          onFechar={() => setFichaParaExportar(null)}
          onSalvarPdf={handleSalvarPdfLocal}
          onSalvarJson={handleSalvarJsonLocal}
          onCompartilharPdf={handleCompartilharPdf}
          onCompartilharJson={handleCompartilharJson}
          onImprimirDireto={handleImprimirDireto}
        />

        <ModalAtualizacao
          visivel={modalAtualizacaoVisivel}
          info={infoAtualizacao}
          onFechar={() => setModalAtualizacaoVisivel(false)}
        />

        <ModalLogin
          visivel={modalContaVisivel}
          usuarioAtual={usuarioAtual}
          onFechar={() => setModalContaVisivel(false)}
          onLoginSucesso={(user) => {
            if (!user || !user.emailVerified) return;
            primeiraRespostaAuthRef.current = true;
            ultimoUsuarioUidRef.current = user.uid;
            setUsuarioAtual(user);
            setIniciado(true);
            setVerificandoAuth(false);
            setModalContaVisivel(false);
            AsyncStorage.setItem(CHAVE_USUARIO_CONECTADO_UID, user.uid).catch(() => { });

            if (ultimoUidSincronizadoRef.current !== user.uid) {
              ultimoUidSincronizadoRef.current = user.uid;
              const nomeJogador = obterNomeJogadorAtual(user);
              sincronizarPrimeiroLogin(user.uid)
                .then((listaConsolidada) => {
                  if (ultimoUsuarioUidRef.current !== user.uid) return;
                  const listaComJogador = nomeJogador
                    ? listaConsolidada.map((f) => ({ ...f, jogador: nomeJogador }))
                    : listaConsolidada;
                  setFichas(listaComJogador);
                })
                .catch((err) => {
                  console.warn('Erro ao mesclar dados com a nuvem:', err);
                });
            }
          }}
          onLogoutSucesso={() => {
            setPainelMesaStandaloneAberto(false);
            setAbaHomeInicial('meus');
            sessaoAtiva.sairDaSessao().catch(() => { });
            invalidarCacheMinhasMesas();
            invalidarCacheMembrosMesa();
            ultimoUidSincronizadoRef.current = null;
            setUsuarioAtual(null);
            setIniciado(false);
            setFichaAberta(null);
            setFichas([]);
            if (salvarNuvemDebounceRef.current) {
              clearTimeout(salvarNuvemDebounceRef.current);
              salvarNuvemDebounceRef.current = null;
            }
            fichaPendenteNuvemRef.current = null;
          }}
        />
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  const isJanelaCompendio =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('janela') === 'compendio';

  return (
    <ThemeProvider>
      {isJanelaCompendio ? <JanelaCompendioStandalone /> : <AppConteudo />}
    </ThemeProvider>
  );
}

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primaryDark,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  authLoadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  authLoadingTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.accentText,
    letterSpacing: 1.5,
    marginBottom: 20,
  },
  authLoadingSpinner: {
    marginBottom: 14,
  },
  authLoadingText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  toastAjusteMestre: {
    backgroundColor: '#3B0764',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gold,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toastAjusteMestreText: {
    flex: 1,
    color: '#FEF3C7',
    fontSize: 13,
    fontWeight: '700',
  },
  toastAjusteMestreClose: {
    color: '#FFEAA7',
    fontSize: 13,
    fontWeight: 'bold',
    paddingHorizontal: 4,
  },
});
