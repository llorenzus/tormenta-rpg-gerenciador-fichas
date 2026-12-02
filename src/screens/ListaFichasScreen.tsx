import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  calcularCaTotal,
  FichaPersonagem,
  formatarModificador,
} from '../models/ficha';
import { COLORS } from '../theme/colors';
import { ModalSobre } from '../components/ModalSobre';
import { BannerSessaoAtivaHome } from '../components/BannerSessaoAtiva';
import { MesaCampanha } from '../models/sessao';
import { EstadoConexaoSessao } from '../services/sessaoAtivaManager';
import {
  alterarStatusSessao,
  criarMesaCampanha,
  listarMinhasMesas,
} from '../services/sessionService';
import { abrirCompendioEmJanelaSeparada } from '../utils/janelaCompendio';
import { User } from 'firebase/auth';

export type AbaHomeKey = 'meus' | 'compartilhados' | 'mesas';

interface Props {
  fichas: FichaPersonagem[];
  fichasCompartilhadas?: FichaPersonagem[];
  usuarioAtual?: User | null;
  abaInicial?: AbaHomeKey;
  mesaAtiva?: MesaCampanha | null;
  estadoConexaoSessao?: EstadoConexaoSessao;
  onVoltarParaMesa?: () => void;
  onSairDaSessao?: () => void;
  onEntrarMesa?: (mesa: MesaCampanha, fichaSelecionada?: FichaPersonagem | null) => Promise<void>;
  onEntrarMesaPorCodigo?: (
    codigo: string,
    fichaSelecionada?: FichaPersonagem | null
  ) => Promise<MesaCampanha>;
  onIniciarMesaMestre?: (mesa: MesaCampanha) => Promise<void>;
  onObterUltimaFichaSalva?: (sessionId: string) => Promise<string | null>;
  onAbrirConta?: () => void;
  onCriarNova: () => void;
  onImportarFicha: () => void;
  onExportarFicha: (ficha: FichaPersonagem) => void;
  onAbrirFicha: (ficha: FichaPersonagem) => void;
  onExcluirFicha: (id: string) => void;
  onAbrirCompendio: () => void;
}

export const ListaFichasScreen: React.FC<Props> = ({
  fichas,
  fichasCompartilhadas = [],
  usuarioAtual,
  abaInicial = 'meus',
  mesaAtiva = null,
  estadoConexaoSessao = 'desconectado',
  onVoltarParaMesa,
  onSairDaSessao,
  onEntrarMesa,
  onEntrarMesaPorCodigo,
  onIniciarMesaMestre,
  onObterUltimaFichaSalva,
  onAbrirConta,
  onCriarNova,
  onImportarFicha,
  onExportarFicha,
  onAbrirFicha,
  onExcluirFicha,
  onAbrirCompendio,
}) => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 800;
  const numColumns = width >= 1200 ? 3 : width >= 800 ? 2 : 1;

  const [abaAtiva, setAbaAtiva] = useState<AbaHomeKey>(abaInicial);
  const [filtroCompartilhados, setFiltroCompartilhados] = useState('');
  const [fichaParaExcluir, setFichaParaExcluir] = useState<FichaPersonagem | null>(null);
  const [sobreVisivel, setSobreVisivel] = useState(false);
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);

  // Estado exclusivo da aba Mesas Online (carregado sob demanda para economizar cota)
  const [minhasMesas, setMinhasMesas] = useState<MesaCampanha[]>([]);
  const [carregandoMesas, setCarregandoMesas] = useState(false);
  const [erroMesas, setErroMesas] = useState<string | null>(null);
  const [acaoMesaEmAndamento, setAcaoMesaEmAndamento] = useState(false);

  // Modal Criar Mesa (Mestre)
  const [modalCriarMesaVisivel, setModalCriarMesaVisivel] = useState(false);
  const [nomeNovaMesa, setNomeNovaMesa] = useState('');
  const [erroCriarMesa, setErroCriarMesa] = useState<string | null>(null);

  // Modal Entrar com Código
  const [modalEntrarCodigoVisivel, setModalEntrarCodigoVisivel] = useState(false);
  const [codigoConviteInput, setCodigoConviteInput] = useState('');
  const [fichaSelecionadaCodigoId, setFichaSelecionadaCodigoId] = useState<string | null>(null);
  const [erroEntrarCodigo, setErroEntrarCodigo] = useState<string | null>(null);

  // Modal Rápido de Seleção de Personagem (1ª entrada ou troca de ficha na campanha)
  const [mesaParaSelecionarFicha, setMesaParaSelecionarFicha] = useState<MesaCampanha | null>(null);
  const [ultimaFichaMesaSelecionadaId, setUltimaFichaMesaSelecionadaId] = useState<string | null>(null);

  useEffect(() => {
    setAbaAtiva(abaInicial);
  }, [abaInicial]);

  const carregarMesas = useCallback(async () => {
    if (!usuarioAtual?.uid) {
      setMinhasMesas([]);
      setErroMesas(null);
      return;
    }
    setCarregandoMesas(true);
    setErroMesas(null);
    try {
      const lista = await listarMinhasMesas(usuarioAtual.uid);
      setMinhasMesas(lista);
    } catch (err: any) {
      setErroMesas(err?.message || 'Não foi possível carregar suas mesas online.');
    } finally {
      setCarregandoMesas(false);
    }
  }, [usuarioAtual?.uid]);

  useEffect(() => {
    if (abaAtiva === 'mesas' && usuarioAtual?.uid) {
      carregarMesas();
    }
  }, [abaAtiva, usuarioAtual?.uid, carregarMesas]);

  const handleCriarMesa = async () => {
    if (!usuarioAtual?.uid) return;
    const nomeLimpo = nomeNovaMesa.trim();
    if (!nomeLimpo) {
      setErroCriarMesa('Digite um nome para a mesa de campanha.');
      return;
    }
    setAcaoMesaEmAndamento(true);
    setErroCriarMesa(null);
    try {
      const novaMesa = await criarMesaCampanha(usuarioAtual, nomeLimpo);
      setMinhasMesas((prev) => [novaMesa, ...prev.filter((m) => m.id !== novaMesa.id)]);
      setNomeNovaMesa('');
      setModalCriarMesaVisivel(false);
      if (onIniciarMesaMestre) {
        await onIniciarMesaMestre(novaMesa);
      }
    } catch (err: any) {
      setErroCriarMesa(err?.message || 'Não foi possível criar a mesa.');
    } finally {
      setAcaoMesaEmAndamento(false);
    }
  };

  const handleEntrarPorCodigo = async () => {
    if (!usuarioAtual?.uid || !onEntrarMesaPorCodigo) return;
    const codigoLimpo = codigoConviteInput.trim();
    if (!codigoLimpo) {
      setErroEntrarCodigo('Informe o código de convite fornecido pelo Mestre.');
      return;
    }
    setAcaoMesaEmAndamento(true);
    setErroEntrarCodigo(null);
    try {
      const fichaEscolhida = fichaSelecionadaCodigoId
        ? fichas.find((f) => f.id === fichaSelecionadaCodigoId) ?? null
        : null;
      const mesaEntrou = await onEntrarMesaPorCodigo(codigoLimpo, fichaEscolhida);
      setMinhasMesas((prev) => [mesaEntrou, ...prev.filter((m) => m.id !== mesaEntrou.id)]);
      setCodigoConviteInput('');
      setFichaSelecionadaCodigoId(null);
      setModalEntrarCodigoVisivel(false);
    } catch (err: any) {
      setErroEntrarCodigo(err?.message || 'Código inválido ou não encontrado.');
    } finally {
      setAcaoMesaEmAndamento(false);
    }
  };

  const handleAbrirMesaCard = async (mesa: MesaCampanha, forcarTrocaFicha = false) => {
    if (!usuarioAtual?.uid || acaoMesaEmAndamento) return;
    const ehMestre = mesa.mestreUid === usuarioAtual.uid;

    if (ehMestre) {
      setAcaoMesaEmAndamento(true);
      try {
        if (mesa.status === 'pausada' && onIniciarMesaMestre) {
          await onIniciarMesaMestre(mesa);
          setMinhasMesas((prev) =>
            prev.map((m) => (m.id === mesa.id ? { ...m, status: 'ao_vivo' } : m))
          );
        } else if (onEntrarMesa) {
          await onEntrarMesa(mesa, null);
        }
      } catch (err: any) {
        Alert.alert('Erro na Mesa', err?.message || 'Não foi possível abrir a mesa.');
      } finally {
        setAcaoMesaEmAndamento(false);
      }
      return;
    }

    // Jogador: verifica se já existe última ficha salva para esta mesa
    const ultimaSalvaId = onObterUltimaFichaSalva
      ? await onObterUltimaFichaSalva(mesa.id)
      : null;
    const fichaSalva = ultimaSalvaId
      ? fichas.find((f) => f.id === ultimaSalvaId && !f.isCompartilhadaComigo) ?? null
      : null;

    if (forcarTrocaFicha || !fichaSalva) {
      setUltimaFichaMesaSelecionadaId(ultimaSalvaId);
      setMesaParaSelecionarFicha(mesa);
      return;
    }

    if (onEntrarMesa) {
      setAcaoMesaEmAndamento(true);
      try {
        await onEntrarMesa(mesa, fichaSalva);
      } catch (err: any) {
        Alert.alert('Erro ao Entrar', err?.message || 'Não foi possível conectar à mesa.');
      } finally {
        setAcaoMesaEmAndamento(false);
      }
    }
  };

  const handleConfirmarFichaNaMesa = async (fichaEscolhida: FichaPersonagem | null) => {
    const mesa = mesaParaSelecionarFicha;
    if (!mesa || !onEntrarMesa) return;
    setAcaoMesaEmAndamento(true);
    try {
      setMesaParaSelecionarFicha(null);
      await onEntrarMesa(mesa, fichaEscolhida);
    } catch (err: any) {
      Alert.alert('Erro ao Entrar', err?.message || 'Não foi possível vincular a ficha à mesa.');
    } finally {
      setAcaoMesaEmAndamento(false);
    }
  };

  const handlePausarMesaCard = async (mesa: MesaCampanha) => {
    if (!usuarioAtual?.uid || mesa.mestreUid !== usuarioAtual.uid) return;
    setAcaoMesaEmAndamento(true);
    try {
      await alterarStatusSessao(mesa.id, 'pausada');
      setMinhasMesas((prev) =>
        prev.map((m) => (m.id === mesa.id ? { ...m, status: 'pausada' } : m))
      );
    } catch (err: any) {
      Alert.alert('Erro ao Pausar', err?.message || 'Não foi possível pausar a mesa.');
    } finally {
      setAcaoMesaEmAndamento(false);
    }
  };

  // Filtro exclusivo para a aba de personagens compartilhados
  const listaCompartilhadosFiltrada = React.useMemo(() => {
    const termo = filtroCompartilhados.trim().toLowerCase();
    if (!termo) return fichasCompartilhadas;
    return fichasCompartilhadas.filter((f) => {
      const nome = (f.nomePersonagem || '').toLowerCase();
      const dono = (f.donoNome || '').toLowerCase();
      const jogador = (f.jogador || '').toLowerCase();
      const campanha = (f.campanha || '').toLowerCase();
      return (
        nome.includes(termo) ||
        dono.includes(termo) ||
        jogador.includes(termo) ||
        campanha.includes(termo)
      );
    });
  }, [fichasCompartilhadas, filtroCompartilhados]);

  const confirmarExclusao = (ficha: FichaPersonagem) => {
    setFichaParaExcluir(ficha);
  };

  const handleExecutarExclusao = () => {
    if (fichaParaExcluir) {
      onExcluirFicha(fichaParaExcluir.id);
      setFichaParaExcluir(null);
    }
  };


  return (
    <View style={styles.container}>
      {/* Banner persistente de Sessão Online ativa caso o usuário volte para a Home sem sair */}
      <BannerSessaoAtivaHome
        mesaAtiva={mesaAtiva}
        estadoConexao={estadoConexaoSessao}
        onVoltarParaMesa={onVoltarParaMesa}
        onSairDaSessao={onSairDaSessao}
      />

      {/* Top Bar Responsiva: Perfeita em Mobile e Desktop */}
      <View style={[styles.topBar, isDesktop ? styles.topBarDesktop : styles.topBarMobile]}>
        <View style={[styles.topBarContent, isDesktop && styles.desktopMaxWidth]}>
          <View style={styles.topBarLeft}>
            <Text
              style={isDesktop ? styles.titleDesktop : styles.titleMobile}
              numberOfLines={1}
            >
              Tormenta RPG
            </Text>
            <Text
              style={isDesktop ? styles.subtitleDesktop : styles.subtitleMobile}
              numberOfLines={1}
            >
              {isDesktop ? 'Gerenciador de Fichas de Personagem' : 'Gerenciador de Fichas'}
            </Text>
          </View>

          {isDesktop ? (
            <View style={[styles.topActionsRow, styles.actionsDesktop]}>
              {onAbrirConta && (
                <TouchableOpacity
                  style={[
                    styles.btnAction,
                    styles.btnUserBadge,
                    styles.btnUserBadgeDesktop,
                  ]}
                  onPress={onAbrirConta}
                  activeOpacity={0.8}
                  accessibilityLabel="Conta e Perfil"
                >
                  <Text style={styles.btnUserIcon}>{usuarioAtual ? '👤' : '🔑'}</Text>
                  <Text style={styles.btnUserText} numberOfLines={1}>
                    {usuarioAtual
                      ? usuarioAtual.displayName || usuarioAtual.email?.split('@')[0] || 'Usuário'
                      : 'Entrar'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.btnAction, styles.btnSobreAction]}
                onPress={() => setSobreVisivel(true)}
                activeOpacity={0.8}
                accessibilityLabel="Informações do Aplicativo"
              >
                <Text style={styles.btnSobreActionText}>ℹ️</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btnAction, styles.btnCompendioDesktop]}
                onPress={() => {
                  if (Platform.OS === 'web') {
                    abrirCompendioEmJanelaSeparada();
                  } else {
                    onAbrirCompendio();
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.btnText, styles.btnTextCompendioDesktop]}>
                  📖 Compêndio
                </Text>
              </TouchableOpacity>

              {abaAtiva === 'meus' && (
                <>
                  <TouchableOpacity
                    style={[styles.btnAction, styles.btnImportarDesktop]}
                    onPress={onImportarFicha}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.btnText, styles.btnTextWhiteDesktop]}>
                      Importar JSON
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.btnAction, styles.btnNovaDesktop]}
                    onPress={onCriarNova}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.btnText, styles.btnTextDarkDesktop]}>
                      + Nova Ficha
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          ) : (
            <View style={[styles.topActionsRow, styles.actionsMobile]}>
              <TouchableOpacity
                style={styles.btnMenuHamburger}
                onPress={() => setMenuMobileAberto(true)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Abrir menu principal"
              >
                <Text style={styles.btnMenuHamburgerText}>☰</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {/* Abas: Meus Personagens | Compartilhados | Mesas Online */}
      <View style={[styles.tabsBarWrap, isDesktop && styles.tabsBarWrapDesktop]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.tabsBarContent, isDesktop && styles.desktopMaxWidth]}
        >
          <TouchableOpacity
            style={[styles.mainTabBtn, abaAtiva === 'meus' && styles.mainTabBtnActive]}
            onPress={() => setAbaAtiva('meus')}
            activeOpacity={0.8}
          >
            <Text style={[styles.mainTabText, abaAtiva === 'meus' && styles.mainTabTextActive]}>
              🛡️ {isDesktop ? 'Meus Personagens' : 'Personagens'} ({fichas.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, abaAtiva === 'compartilhados' && styles.mainTabBtnActive]}
            onPress={() => setAbaAtiva('compartilhados')}
            activeOpacity={0.8}
          >
            <Text style={[styles.mainTabText, abaAtiva === 'compartilhados' && styles.mainTabTextActive]}>
              👥 {isDesktop ? 'Personagens Compartilhados' : 'Compartilhados'} ({fichasCompartilhadas.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, abaAtiva === 'mesas' && styles.mainTabBtnActive]}
            onPress={() => setAbaAtiva('mesas')}
            activeOpacity={0.8}
          >
            <Text style={[styles.mainTabText, abaAtiva === 'mesas' && styles.mainTabTextActive]}>
              🎲 Mesas Online{usuarioAtual ? ` (${minhasMesas.length})` : ''}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Barra de Busca e Filtro (Exclusiva para a aba de Personagens Compartilhados) */}
      {abaAtiva === 'compartilhados' && fichasCompartilhadas.length > 0 && (
        <View style={[styles.filterBarWrap, isDesktop && styles.filterBarWrapDesktop]}>
          <View style={[styles.filterBarContent, isDesktop && styles.desktopMaxWidth]}>
            <View style={styles.filterInputRow}>
              <Text style={styles.filterIcon}>🔍</Text>
              <TextInput
                style={styles.filterInput}
                value={filtroCompartilhados}
                onChangeText={setFiltroCompartilhados}
                placeholder="Filtrar por nome de personagem, jogador ou campanha..."
                placeholderTextColor={COLORS.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {filtroCompartilhados.length > 0 && (
                <TouchableOpacity
                  onPress={() => setFiltroCompartilhados('')}
                  style={styles.filterClearBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.filterClearBtnText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      )}

      {abaAtiva === 'mesas' ? (
        !usuarioAtual ? (
          <View style={styles.emptyWrap}>
            <View style={[styles.emptyCard, isDesktop && styles.emptyCardDesktop]}>
              <Text style={styles.emptyTitle}>🎲 Mesas Online de Tormenta RPG</Text>
              <Text style={styles.emptyDesc}>
                Faça login na sua conta para criar mesas como Mestre, entrar com código de convite,
                acompanhar o grupo ao vivo e rolar dados compartilhados.
              </Text>
              {onAbrirConta && (
                <TouchableOpacity
                  style={styles.btnCriarGrande}
                  onPress={onAbrirConta}
                  activeOpacity={0.85}
                >
                  <Text style={styles.btnCriarGrandeText}>🔑 Entrar na Conta</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : (
          <ScrollView
            style={styles.mesasScroll}
            contentContainerStyle={[
              styles.listContent,
              isDesktop && styles.listContentDesktop,
              styles.mesasContentGap,
            ]}
          >
            {/* Ações Principais de Mesas Online */}
            <View style={styles.mesasActionsBar}>
              <TouchableOpacity
                style={styles.btnCriarMesa}
                onPress={() => {
                  setErroCriarMesa(null);
                  setNomeNovaMesa('');
                  setModalCriarMesaVisivel(true);
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.btnCriarMesaText}>+ Criar Mesa (Mestre)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnEntrarCodigo}
                onPress={() => {
                  setErroEntrarCodigo(null);
                  setCodigoConviteInput('');
                  setFichaSelecionadaCodigoId(fichas.length === 1 ? fichas[0].id : null);
                  setModalEntrarCodigoVisivel(true);
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.btnEntrarCodigoText}>🔑 Entrar com Código</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnAtualizarMesas}
                onPress={carregarMesas}
                disabled={carregandoMesas}
                activeOpacity={0.8}
              >
                <Text style={styles.btnAtualizarMesasText}>
                  {carregandoMesas ? '...' : '↻ Atualizar'}
                </Text>
              </TouchableOpacity>
            </View>

            {erroMesas && (
              <View style={styles.mesasErroBox}>
                <Text style={styles.mesasErroText}>⚠️ {erroMesas}</Text>
              </View>
            )}

            {carregandoMesas && minhasMesas.length === 0 ? (
              <View style={styles.mesasLoadingBox}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.mesasLoadingText}>Carregando suas mesas...</Text>
              </View>
            ) : minhasMesas.length === 0 ? (
              <View style={styles.emptyWrapMesas}>
                <View style={[styles.emptyCard, isDesktop && styles.emptyCardDesktop]}>
                  <Text style={styles.emptyTitle}>Nenhuma mesa cadastrada ainda</Text>
                  <Text style={styles.emptyDesc}>
                    Crie uma nova mesa como Mestre para gerar um código de convite (ex: TRPG-4F9K)
                    ou entre em uma campanha existente usando o código enviado pelo seu Mestre.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={[styles.mesasGrid, isDesktop && styles.mesasGridDesktop]}>
                {minhasMesas.map((mesa) => {
                  const ehMestre = mesa.mestreUid === usuarioAtual.uid;
                  const aoVivo = mesa.status === 'ao_vivo';
                  const ehMesaConectada =
                    mesaAtiva?.id === mesa.id && estadoConexaoSessao === 'conectado';

                  return (
                    <View
                      key={mesa.id}
                      style={[
                        styles.mesaCard,
                        isDesktop && styles.mesaCardDesktop,
                        ehMesaConectada && styles.mesaCardAtiva,
                      ]}
                    >
                      <View style={styles.mesaCardHeader}>
                        <View style={styles.mesaBadgesRow}>
                          <View
                            style={[
                              styles.mesaRoleBadge,
                              ehMestre ? styles.mesaRoleMestre : styles.mesaRoleJogador,
                            ]}
                          >
                            <Text style={styles.mesaRoleText}>
                              {ehMestre ? '👑 Mestre' : '🛡️ Jogador'}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.mesaStatusBadge,
                              aoVivo ? styles.mesaStatusAoVivo : styles.mesaStatusPausada,
                            ]}
                          >
                            <Text
                              style={[
                                styles.mesaStatusText,
                                aoVivo ? styles.mesaStatusTextAoVivo : styles.mesaStatusTextPausada,
                              ]}
                            >
                              {aoVivo ? '🟢 Ao Vivo' : '⚪ Pausada'}
                            </Text>
                          </View>

                          {ehMesaConectada && (
                            <View style={styles.mesaConectadaBadge}>
                              <Text style={styles.mesaConectadaText}>Conectado</Text>
                            </View>
                          )}
                        </View>

                        <Text style={styles.mesaNomeCard} numberOfLines={1}>
                          {mesa.nome}
                        </Text>
                        <Text style={styles.mesaMetaCard} numberOfLines={1}>
                          Mestre: {mesa.mestreNome} • Código: {mesa.codigoConvite}
                        </Text>
                      </View>

                      <View style={styles.mesaActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.btnAbrirMesa,
                            ehMestre && !aoVivo && styles.btnIniciarMesaCard,
                          ]}
                          onPress={() => handleAbrirMesaCard(mesa, false)}
                          disabled={acaoMesaEmAndamento}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.btnAbrirMesaText}>
                            {ehMesaConectada
                              ? '🎲 Abrir Mesa'
                              : ehMestre
                              ? aoVivo
                                ? '🎲 Abrir Mesa'
                                : '▶️ Iniciar Sessão'
                              : aoVivo
                              ? '🎲 Entrar na Mesa'
                              : 'Abrir Mesa'}
                          </Text>
                        </TouchableOpacity>

                        {ehMestre && aoVivo && (
                          <TouchableOpacity
                            style={styles.btnSecundarioMesa}
                            onPress={() => handlePausarMesaCard(mesa)}
                            disabled={acaoMesaEmAndamento}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnSecundarioMesaText}>⏸️ Pausar</Text>
                          </TouchableOpacity>
                        )}

                        {!ehMestre && fichas.length > 0 && (
                          <TouchableOpacity
                            style={styles.btnSecundarioMesa}
                            onPress={() => handleAbrirMesaCard(mesa, true)}
                            disabled={acaoMesaEmAndamento}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnSecundarioMesaText}>🔄 Trocar Ficha</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )
      ) : abaAtiva === 'meus' && fichas.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyCard, isDesktop && styles.emptyCardDesktop]}>
            <Text style={styles.emptyTitle}>Nenhuma ficha salva ainda</Text>
            <Text style={styles.emptyDesc}>
              Toque em "+ Nova Ficha" para criar seu personagem de Tormenta RPG
              ou importe um arquivo .json enviado por um amigo.
            </Text>
            <View style={styles.emptyActionsCol}>
              <TouchableOpacity
                style={styles.btnCriarGrande}
                onPress={onCriarNova}
              >
                <Text style={styles.btnCriarGrandeText}>
                  + Criar Personagem
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnCompendioGrande}
                onPress={onAbrirCompendio}
              >
                <Text style={styles.btnCompendioGrandeText}>
                  📖 Consultar Compêndio de Regras
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnImportarGrande}
                onPress={onImportarFicha}
              >
                <Text style={styles.btnImportarGrandeText}>
                  Importar Arquivo JSON
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : abaAtiva === 'compartilhados' && fichasCompartilhadas.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyCard, isDesktop && styles.emptyCardDesktop]}>
            <Text style={styles.emptyTitle}>Nenhum personagem compartilhado</Text>
            <Text style={styles.emptyDesc}>
              Personagens compartilhados por outros jogadores aparecerão aqui para você acompanhar em tempo real.
            </Text>
            <View style={styles.infoBoxShared}>
              <Text style={styles.infoBoxSharedText}>
                💡 Para receber acesso, peça para o dono da ficha clicar no botão "👥 Compartilhar" dentro da ficha dele e informar seu username (
                <Text style={styles.negrito}>
                  {usuarioAtual?.displayName || usuarioAtual?.email?.split('@')[0] || 'seu usuário'}
                </Text>
                ) ou seu e-mail.
              </Text>
            </View>
          </View>
        </View>
      ) : abaAtiva === 'compartilhados' && listaCompartilhadosFiltrada.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyCard, isDesktop && styles.emptyCardDesktop]}>
            <Text style={styles.emptyTitle}>Nenhum personagem encontrado</Text>
            <Text style={styles.emptyDesc}>
              Nenhum personagem compartilhado corresponde à busca "{filtroCompartilhados}".
            </Text>
            <TouchableOpacity
              style={styles.btnLimparFiltro}
              onPress={() => setFiltroCompartilhados('')}
            >
              <Text style={styles.btnLimparFiltroText}>Limpar Filtro</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          key={`lista-fichas-grid-${numColumns}-${abaAtiva}`}
          data={abaAtiva === 'meus' ? fichas : listaCompartilhadosFiltrada}
          keyExtractor={(item) => item.id}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.gridRow : undefined}
          contentContainerStyle={[styles.listContent, isDesktop && styles.listContentDesktop]}
          renderItem={({ item }) => {
            const ca = calcularCaTotal(item);
            const isCompartilhada = abaAtiva === 'compartilhados' || !!item.isCompartilhadaComigo;
            const subtitulo = [
              item.raca?.trim(),
              item.classe?.trim(),
              `Nível ${item.nivel}`,
            ]
              .filter(Boolean)
              .join(' • ');

            return (
              <TouchableOpacity
                style={[
                  styles.fichaCard,
                  numColumns > 1 && styles.fichaCardGrid,
                  isCompartilhada && styles.fichaCardShared,
                ]}
                onPress={() => onAbrirFicha(item)}
                activeOpacity={0.85}
              >
                {/* Badges de compartilhamento, dono e campanha */}
                {isCompartilhada && (
                  <View style={styles.sharedBadgesRow}>
                    <View style={styles.badgeReadOnly}>
                      <Text style={styles.badgeReadOnlyText}>👁️ Apenas Leitura</Text>
                    </View>
                    <View style={styles.badgeOwner}>
                      <Text style={styles.badgeOwnerText} numberOfLines={1}>
                        👤 Dono: {item.donoNome || item.jogador || 'Outro Jogador'}
                      </Text>
                    </View>
                    {item.campanha ? (
                      <View style={styles.badgeCampanha}>
                        <Text style={styles.badgeCampanhaText} numberOfLines={1}>
                          🎲 {item.campanha}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}

                <View style={styles.fichaCardTop}>
                  <View style={styles.fichaTitleCol}>
                    <Text style={styles.fichaNome} numberOfLines={1}>
                      {item.nomePersonagem?.trim() || 'Personagem Sem Nome'}
                    </Text>
                    <Text style={styles.fichaSub} numberOfLines={1}>
                      {subtitulo || 'Sem detalhes cadastrados'}
                    </Text>
                  </View>
                  <View style={styles.cardActionsRow}>
                    <TouchableOpacity
                      style={styles.btnExport}
                      onPress={() => onExportarFicha(item)}
                    >
                      <Text style={styles.btnExportText}>Exportar</Text>
                    </TouchableOpacity>

                    {!isCompartilhada ? (
                      <TouchableOpacity
                        style={styles.btnDelete}
                        onPress={() => confirmarExclusao(item)}
                      >
                        <Text style={styles.btnDeleteText}>Excluir</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.btnVer}>
                        <Text style={styles.btnVerText}>Ver →</Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.badgesRow}>
                  <View style={styles.badge}>
                    <Text style={styles.badgeLabel}>PV </Text>
                    <Text style={styles.badgeValue}>
                      {item.pvAtual}/{item.pvTotal}
                    </Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeLabel}>PM </Text>
                    <Text style={styles.badgeValue}>
                      {item.pmAtual}/{item.pmTotal}
                    </Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeLabel}>CA </Text>
                    <Text style={styles.badgeValue}>{ca}</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeLabel}>BBA </Text>
                    <Text style={styles.badgeValue}>
                      {formatarModificador(item.bba)}
                    </Text>
                  </View>
                </View>

                {isDesktop && (
                  <View style={styles.desktopOpenHint}>
                    <Text style={styles.desktopOpenHintText}>
                      {isCompartilhada
                        ? 'Clique para visualizar a ficha em tempo real (somente leitura) →'
                        : 'Clique para abrir e editar a ficha →'}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Modal de Confirmação de Exclusão (100% compatível com Web, Electron e Mobile) */}
      <Modal
        visible={!!fichaParaExcluir}
        transparent
        animationType="fade"
        onRequestClose={() => setFichaParaExcluir(null)}
      >
        <TouchableWithoutFeedback onPress={() => setFichaParaExcluir(null)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitulo}>Excluir Personagem?</Text>
                </View>

                <View style={styles.modalBody}>
                  <Text style={styles.modalTexto}>
                    Tem certeza de que deseja excluir a ficha de{' '}
                    <Text style={styles.modalNomeDestaque}>
                      "{fichaParaExcluir?.nomePersonagem?.trim() || 'Sem Nome'}"
                    </Text>
                    ?
                  </Text>
                  <Text style={styles.modalAviso}>
                    ⚠️ Esta ação removerá a ficha deste aparelho e não poderá ser desfeita.
                  </Text>

                  <View style={styles.modalAcoesRow}>
                    <TouchableOpacity
                      style={styles.btnModalCancelar}
                      onPress={() => setFichaParaExcluir(null)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.btnModalCancelarText}>Cancelar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.btnModalExcluir}
                      onPress={handleExecutarExclusao}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.btnModalExcluirText}>Sim, Excluir</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
      {/* Modal Criar Mesa (Mestre) */}
      <Modal
        visible={modalCriarMesaVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setModalCriarMesaVisivel(false)}
      >
        <TouchableWithoutFeedback onPress={() => setModalCriarMesaVisivel(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCardMesa}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitulo}>👑 Criar Nova Mesa (Mestre)</Text>
                </View>
                <View style={styles.modalBody}>
                  <Text style={styles.modalMesaLabel}>Nome da Campanha / Mesa</Text>
                  <TextInput
                    style={styles.modalMesaInput}
                    value={nomeNovaMesa}
                    onChangeText={(txt) => {
                      setNomeNovaMesa(txt);
                      setErroCriarMesa(null);
                    }}
                    placeholder="Ex: Guerra Artoniana, Coração de Rubi..."
                    placeholderTextColor={COLORS.textSecondary}
                    maxLength={100}
                    autoFocus
                  />
                  {erroCriarMesa && (
                    <Text style={styles.modalMesaErro}>⚠️ {erroCriarMesa}</Text>
                  )}
                  <Text style={styles.modalMesaHint}>
                    Um código curto (ex: TRPG-4F9K) será gerado automaticamente para compartilhar com seus jogadores.
                  </Text>
                  <View style={styles.modalAcoesRow}>
                    <TouchableOpacity
                      style={styles.btnModalCancelar}
                      onPress={() => setModalCriarMesaVisivel(false)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.btnModalCancelarText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnModalConfirmarMesa}
                      onPress={handleCriarMesa}
                      disabled={acaoMesaEmAndamento}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.btnModalConfirmarMesaText}>
                        {acaoMesaEmAndamento ? 'Criando...' : 'Criar e Iniciar'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal Entrar com Código */}
      <Modal
        visible={modalEntrarCodigoVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setModalEntrarCodigoVisivel(false)}
      >
        <TouchableWithoutFeedback onPress={() => setModalEntrarCodigoVisivel(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCardMesa}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitulo}>🔑 Entrar em Mesa por Código</Text>
                </View>
                <View style={styles.modalBody}>
                  <Text style={styles.modalMesaLabel}>Código de Convite</Text>
                  <TextInput
                    style={[styles.modalMesaInput, styles.modalCodigoInput]}
                    value={codigoConviteInput}
                    onChangeText={(txt) => {
                      setCodigoConviteInput(txt.toUpperCase());
                      setErroEntrarCodigo(null);
                    }}
                    placeholder="TRPG-4F9K"
                    placeholderTextColor={COLORS.textSecondary}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={16}
                    autoFocus
                  />

                  {fichas.length > 0 && (
                    <>
                      <Text style={styles.modalMesaLabel}>Escolha seu Personagem</Text>
                      <ScrollView style={styles.modalFichasScroll}>
                        {fichas.map((f) => {
                          const selecionada = fichaSelecionadaCodigoId === f.id;
                          return (
                            <TouchableOpacity
                              key={f.id}
                              style={[
                                styles.fichaSelectRow,
                                selecionada && styles.fichaSelectRowAtiva,
                              ]}
                              onPress={() => setFichaSelecionadaCodigoId(f.id)}
                              activeOpacity={0.8}
                            >
                              <View style={styles.fichaSelectInfo}>
                                <Text style={styles.fichaSelectNome} numberOfLines={1}>
                                  {selecionada ? '✓ ' : ''}
                                  {f.nomePersonagem?.trim() || 'Personagem Sem Nome'}
                                </Text>
                                <Text style={styles.fichaSelectSub} numberOfLines={1}>
                                  {[f.raca, f.classe, `Nív. ${f.nivel}`].filter(Boolean).join(' • ')}
                                </Text>
                              </View>
                              <Text style={styles.fichaSelectStats}>
                                PV {f.pvAtual}/{f.pvTotal}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </>
                  )}

                  {erroEntrarCodigo && (
                    <Text style={styles.modalMesaErro}>⚠️ {erroEntrarCodigo}</Text>
                  )}

                  <View style={styles.modalAcoesRow}>
                    <TouchableOpacity
                      style={styles.btnModalCancelar}
                      onPress={() => setModalEntrarCodigoVisivel(false)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.btnModalCancelarText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnModalConfirmarMesa}
                      onPress={handleEntrarPorCodigo}
                      disabled={acaoMesaEmAndamento}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.btnModalConfirmarMesaText}>
                        {acaoMesaEmAndamento ? 'Entrando...' : 'Entrar na Mesa'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal Rápido de Seleção de Personagem (1ª entrada ou troca de ficha na campanha) */}
      <Modal
        visible={!!mesaParaSelecionarFicha}
        transparent
        animationType="fade"
        onRequestClose={() => setMesaParaSelecionarFicha(null)}
      >
        <TouchableWithoutFeedback onPress={() => setMesaParaSelecionarFicha(null)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCardMesa}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitulo}>🛡️ Escolher Ficha para a Mesa</Text>
                </View>
                <View style={styles.modalBody}>
                  <Text style={styles.modalMesaSubtitulo}>
                    Selecione qual personagem você vai usar em{' '}
                    <Text style={styles.modalNomeDestaque}>
                      "{mesaParaSelecionarFicha?.nome}"
                    </Text>
                    :
                  </Text>

                  {fichas.length === 0 ? (
                    <Text style={styles.modalMesaHint}>
                      Você ainda não tem fichas criadas. Você pode entrar como espectador agora e
                      vincular uma ficha depois.
                    </Text>
                  ) : (
                    <ScrollView style={styles.modalFichasScroll}>
                      {fichas.map((f) => {
                        const ehUltima = ultimaFichaMesaSelecionadaId === f.id;
                        return (
                          <TouchableOpacity
                            key={f.id}
                            style={[
                              styles.fichaSelectRow,
                              ehUltima && styles.fichaSelectRowAtiva,
                            ]}
                            onPress={() => handleConfirmarFichaNaMesa(f)}
                            activeOpacity={0.8}
                          >
                            <View style={styles.fichaSelectInfo}>
                              <Text style={styles.fichaSelectNome} numberOfLines={1}>
                                {f.nomePersonagem?.trim() || 'Personagem Sem Nome'}
                                {ehUltima ? ' (Atual)' : ''}
                              </Text>
                              <Text style={styles.fichaSelectSub} numberOfLines={1}>
                                {[f.raca, f.classe, `Nível ${f.nivel}`].filter(Boolean).join(' • ')}
                              </Text>
                            </View>
                            <Text style={styles.fichaSelectStats}>
                              PV {f.pvAtual}/{f.pvTotal} • CA {calcularCaTotal(f)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}

                  <View style={styles.modalAcoesRow}>
                    <TouchableOpacity
                      style={styles.btnModalCancelar}
                      onPress={() => setMesaParaSelecionarFicha(null)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.btnModalCancelarText}>Cancelar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.btnModalEspectador}
                      onPress={() => handleConfirmarFichaNaMesa(null)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.btnModalEspectadorText}>Entrar sem Ficha</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Menu Hambúrguer Mobile (evita cortes na barra superior em telas pequenas) */}
      <Modal
        visible={menuMobileAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuMobileAberto(false)}
      >
        <TouchableWithoutFeedback onPress={() => setMenuMobileAberto(false)}>
          <View style={styles.menuOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.menuSheet}>
                <View style={styles.menuSheetHeader}>
                  <Text style={styles.menuSheetTitle}>☰ Menu</Text>
                  <TouchableOpacity
                    onPress={() => setMenuMobileAberto(false)}
                    style={styles.menuCloseBtn}
                    accessibilityLabel="Fechar menu"
                  >
                    <Text style={styles.menuCloseBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.menuItemsList}>
                  {onAbrirConta && (
                    <TouchableOpacity
                      style={styles.menuItemRow}
                      onPress={() => {
                        setMenuMobileAberto(false);
                        onAbrirConta();
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.menuItemIcon}>{usuarioAtual ? '👤' : '🔑'}</Text>
                      <Text style={styles.menuItemText}>
                        {usuarioAtual
                          ? `Conta: ${usuarioAtual.displayName || usuarioAtual.email?.split('@')[0] || 'Usuário'}`
                          : 'Entrar na Conta'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.menuItemRow, styles.menuItemHighlight]}
                    onPress={() => {
                      setMenuMobileAberto(false);
                      onCriarNova();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuItemIcon}>➕</Text>
                    <Text style={[styles.menuItemText, styles.menuItemTextHighlight]}>
                      Nova Ficha
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuItemRow}
                    onPress={() => {
                      setMenuMobileAberto(false);
                      onImportarFicha();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuItemIcon}>📥</Text>
                    <Text style={styles.menuItemText}>Importar JSON</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuItemRow}
                    onPress={() => {
                      setMenuMobileAberto(false);
                      onAbrirCompendio();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuItemIcon}>📖</Text>
                    <Text style={styles.menuItemText}>Compêndio de Regras</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuItemRow}
                    onPress={() => {
                      setMenuMobileAberto(false);
                      setAbaAtiva('mesas');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuItemIcon}>🎲</Text>
                    <Text style={styles.menuItemText}>Mesas Online</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuItemRow}
                    onPress={() => {
                      setMenuMobileAberto(false);
                      setSobreVisivel(true);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.menuItemIcon}>ℹ️</Text>
                    <Text style={styles.menuItemText}>Sobre o Aplicativo</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal Sobre o Aplicativo & Isenção Legal */}
      <ModalSobre
        visivel={sobreVisivel}
        onFechar={() => setSobreVisivel(false)}
      />
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    backgroundColor: COLORS.primary,
  },
  topBarMobile: {
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  topBarDesktop: {
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  topBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  desktopMaxWidth: {
    maxWidth: 1300,
    alignSelf: 'center',
  },
  topBarLeft: {
    flexShrink: 0,
    marginRight: 6,
  },
  titleMobile: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: 'bold',
    letterSpacing: 0.3,
  },
  titleDesktop: {
    color: COLORS.white,
    fontSize: 21,
    fontWeight: 'bold',
    letterSpacing: 0.6,
  },
  subtitleMobile: {
    color: '#FFEAA7',
    fontSize: 10.5,
    marginTop: 1,
  },
  subtitleDesktop: {
    color: '#FFEAA7',
    fontSize: 12,
    marginTop: 2,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  actionsMobile: {
    gap: 5,
  },
  actionsDesktop: {
    gap: 10,
  },
  btnAction: {
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSobreAction: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  btnUserBadge: {
    backgroundColor: 'rgba(200, 157, 60, 0.18)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  btnUserBadgeMobile: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    maxWidth: 120,
  },
  btnUserBadgeDesktop: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 220,
  },
  btnUserIcon: {
    fontSize: 12,
  },
  btnUserText: {
    fontSize: 12,
    color: '#FFEAA7',
    fontWeight: '700',
  },
  btnSobreActionText: {
    fontSize: 12,
    color: COLORS.white,
    fontWeight: 'bold',
  },
  btnCompendioMobile: {
    backgroundColor: 'rgba(200,157,60,0.25)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 7,
    paddingVertical: 6,
  },
  btnCompendioDesktop: {
    backgroundColor: 'rgba(200,157,60,0.25)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  btnJanelaSeparadaAction: {
    backgroundColor: 'rgba(200,157,60,0.18)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  btnJanelaSeparadaActionText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnImportarMobile: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 7,
    paddingVertical: 6,
  },
  btnImportarDesktop: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  btnNovaMobile: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  btnNovaDesktop: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  btnText: {
    fontWeight: 'bold',
  },
  btnTextCompendioMobile: {
    color: '#FFEAA7',
    fontSize: 11,
  },
  btnTextCompendioDesktop: {
    color: '#FFEAA7',
    fontSize: 13,
  },
  btnTextWhiteMobile: {
    color: COLORS.white,
    fontSize: 11,
  },
  btnTextWhiteDesktop: {
    color: COLORS.white,
    fontSize: 13,
  },
  btnTextDarkMobile: {
    color: '#1F1A17',
    fontSize: 11.5,
  },
  btnTextDarkDesktop: {
    color: '#1F1A17',
    fontSize: 13.5,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    width: '100%',
  },
  emptyCardDesktop: {
    maxWidth: 500,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 18,
    lineHeight: 20,
  },
  emptyActionsCol: {
    width: '100%',
    gap: 10,
  },
  btnCriarGrande: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnCriarGrandeText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 15,
  },
  btnCompendioGrande: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnCompendioGrandeText: {
    color: '#8A6414',
    fontWeight: 'bold',
    fontSize: 14,
  },
  btnImportarGrande: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnImportarGrandeText: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: 15,
  },
  listContent: {
    padding: 12,
    paddingBottom: 32,
  },
  listContentDesktop: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    maxWidth: 1300,
    alignSelf: 'center',
    width: '100%',
  },
  gridRow: {
    gap: 14,
  },
  fichaCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 3,
    elevation: 2,
  },
  fichaCardGrid: {
    flex: 1,
    marginBottom: 14,
  },
  fichaCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  fichaTitleCol: {
    flex: 1,
    paddingRight: 8,
  },
  fichaNome: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  fichaSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btnExport: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnExportText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnDelete: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: 'rgba(179,38,30,0.1)',
  },
  btnDeleteText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: 'bold',
  },
  badgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceVariant,
    paddingTop: 10,
    gap: 6,
  },
  badge: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  badgeValue: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  desktopOpenHint: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F0E8D4',
    alignItems: 'flex-end',
  },
  desktopOpenHintText: {
    fontSize: 11,
    color: COLORS.gold,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FAF6EE',
    borderRadius: 12,
    maxWidth: 440,
    width: '100%',
    borderWidth: 2,
    borderColor: '#C43030',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    backgroundColor: '#8B1E1E',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#6B1414',
  },
  modalTitulo: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  modalBody: {
    padding: 18,
  },
  modalTexto: {
    fontSize: 15,
    color: '#2C2416',
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 10,
  },
  modalNomeDestaque: {
    fontWeight: 'bold',
    color: '#8B1E1E',
  },
  modalAviso: {
    fontSize: 12,
    color: '#886B3E',
    textAlign: 'center',
    marginBottom: 20,
    fontStyle: 'italic',
  },
  modalAcoesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  btnModalCancelar: {
    flex: 1,
    backgroundColor: '#EFE7D8',
    borderWidth: 1,
    borderColor: '#D4C4A8',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnModalCancelarText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#5C4A28',
  },
  btnModalExcluir: {
    flex: 1,
    backgroundColor: '#B3261E',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#8C1D18',
  },
  btnModalExcluirText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  // Abas principais (Meus Personagens vs Compartilhados)
  tabsBarWrap: {
    backgroundColor: COLORS.primaryDark,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  tabsBarWrapDesktop: {
    paddingHorizontal: 32,
  },
  tabsBarContent: {
    flexDirection: 'row',
    gap: 8,
  },
  mainTabBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  mainTabBtnActive: {
    borderBottomColor: COLORS.gold,
  },
  mainTabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F5E6D3',
    textShadowColor: '#FFFFFF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 2,
  },
  mainTabTextActive: {
    color: COLORS.gold,
    fontWeight: 'bold',
    textShadowColor: '#FFFFFF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 2.5,
  },
  // Estilos de ficha compartilhada e badges
  fichaCardShared: {
    borderColor: '#4A5568',
  },
  sharedBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  badgeReadOnly: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderWidth: 1,
    borderColor: '#3B82F6',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeReadOnlyText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#93C5FD',
  },
  badgeOwner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 220,
  },
  badgeOwnerText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#78350F',
  },
  badgeCampanha: {
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#9333EA',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 220,
  },
  badgeCampanhaText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#6B21A8',
  },
  // Barra de filtro da aba compartilhados
  filterBarWrap: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  filterBarWrapDesktop: {
    paddingHorizontal: 32,
  },
  filterBarContent: {
    width: '100%',
  },
  filterInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 40,
  },
  filterIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  filterInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    paddingVertical: 0,
    height: '100%',
  },
  filterClearBtn: {
    padding: 4,
    marginLeft: 6,
  },
  filterClearBtnText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: 'bold',
  },
  btnLimparFiltro: {
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 6,
  },
  btnLimparFiltroText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnVer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderWidth: 1,
    borderColor: '#3B82F6',
    borderRadius: 6,
  },
  btnVerText: {
    color: '#93C5FD',
    fontSize: 12,
    fontWeight: 'bold',
  },
  infoBoxShared: {
    marginTop: 16,
    backgroundColor: 'rgba(255, 215, 0, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.3)',
    borderRadius: 8,
    padding: 12,
  },
  infoBoxSharedText: {
    fontSize: 13,
    color: COLORS.textLight,
    lineHeight: 18,
    textAlign: 'center',
  },
  negrito: {
    fontWeight: 'bold',
    color: COLORS.gold,
  },
  // Estilos da Aba Mesas Online
  mesasScroll: {
    flex: 1,
  },
  mesasContentGap: {
    gap: 14,
  },
  mesasActionsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  btnCriarMesa: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  btnCriarMesaText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 13.5,
  },
  btnEntrarCodigo: {
    backgroundColor: COLORS.gold,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  btnEntrarCodigoText: {
    color: '#1F1A17',
    fontWeight: 'bold',
    fontSize: 13.5,
  },
  btnAtualizarMesas: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  btnAtualizarMesasText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  mesasErroBox: {
    backgroundColor: 'rgba(179, 38, 30, 0.1)',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 8,
    padding: 10,
  },
  mesasErroText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  mesasLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  mesasLoadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyWrapMesas: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  mesasGrid: {
    gap: 12,
  },
  mesasGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  mesaCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 3,
    elevation: 2,
  },
  mesaCardDesktop: {
    width: '48.5%',
  },
  mesaCardAtiva: {
    borderColor: COLORS.success,
    borderWidth: 2,
  },
  mesaCardHeader: {
    gap: 4,
  },
  mesaBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  mesaRoleBadge: {
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  mesaRoleMestre: {
    backgroundColor: '#FEF3C7',
    borderColor: COLORS.gold,
  },
  mesaRoleJogador: {
    backgroundColor: COLORS.surfaceVariant,
    borderColor: COLORS.border,
  },
  mesaRoleText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  mesaStatusBadge: {
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  mesaStatusAoVivo: {
    backgroundColor: '#DCFCE7',
    borderColor: COLORS.success,
  },
  mesaStatusPausada: {
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
  },
  mesaStatusText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  mesaStatusTextAoVivo: {
    color: '#166534',
  },
  mesaStatusTextPausada: {
    color: '#4B5563',
  },
  mesaConectadaBadge: {
    backgroundColor: COLORS.success,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  mesaConectadaText: {
    color: COLORS.white,
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  mesaNomeCard: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  mesaMetaCard: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  mesaActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceVariant,
    paddingTop: 10,
  },
  btnAbrirMesa: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  btnIniciarMesaCard: {
    backgroundColor: COLORS.success,
  },
  btnAbrirMesaText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnSecundarioMesa: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  btnSecundarioMesaText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 12.5,
  },
  modalCardMesa: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    maxWidth: 460,
    width: '100%',
    borderWidth: 2,
    borderColor: COLORS.gold,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalMesaLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 6,
  },
  modalMesaSubtitulo: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 12,
    lineHeight: 20,
  },
  modalMesaInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 12,
  },
  modalCodigoInput: {
    fontSize: 17,
    fontWeight: 'bold',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  modalMesaHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 16,
    lineHeight: 17,
  },
  modalMesaErro: {
    fontSize: 12.5,
    color: COLORS.danger,
    fontWeight: '600',
    marginBottom: 12,
  },
  modalFichasScroll: {
    maxHeight: 220,
    marginBottom: 14,
  },
  fichaSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  fichaSelectRowAtiva: {
    backgroundColor: '#FFF8E7',
    borderColor: COLORS.gold,
    borderWidth: 1.5,
  },
  fichaSelectInfo: {
    flex: 1,
    minWidth: 0,
  },
  fichaSelectNome: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  fichaSelectSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  fichaSelectStats: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  btnModalConfirmarMesa: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnModalConfirmarMesaText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  btnModalEspectador: {
    flex: 1,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnModalEspectadorText: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  // Menu Hambúrguer Mobile
  btnMenuHamburger: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 8,
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnMenuHamburgerText: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: 'bold',
    lineHeight: 22,
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 52,
    paddingHorizontal: 12,
  },
  menuSheet: {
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
  menuSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  menuSheetTitle: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
  },
  menuCloseBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  menuCloseBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
  },
  menuItemsList: {
    padding: 10,
    gap: 7,
  },
  menuItemRow: {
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
  menuItemHighlight: {
    backgroundColor: COLORS.gold,
    borderColor: '#A67C22',
  },
  menuItemIcon: {
    fontSize: 16,
  },
  menuItemText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  menuItemTextHighlight: {
    color: '#1F1A17',
  },
});

