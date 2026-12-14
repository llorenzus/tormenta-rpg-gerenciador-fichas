import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { User } from 'firebase/auth';
import { FichaPersonagem } from '../models/ficha';
import { MesaCampanha, MembroSessao, RolagemSessao } from '../models/sessao';
import { EstadoConexaoSessao, PapelNaMesa } from '../services/sessaoAtivaManager';
import { NovaRolagemSessaoInput } from '../services/sessionService';
import {
  observarFichaPorIdSobDemanda,
  obterFichaPorIdSobDemanda,
} from '../services/sharingService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import {
  PreferenciaAnimacaoDados,
} from '../utils/animacaoDadosUtils';
import { OverlayAnimacaoDados } from './OverlayAnimacaoDados';
import { FichaDetalheScreen } from '../screens/FichaDetalheScreen';

export interface ModalInspecionarFichaProps {
  membro: MembroSessao | null;
  fichasLocais?: FichaPersonagem[];
  usuarioAtual: User | null;
  mesaAtiva: MesaCampanha | null;
  papelNaMesa: PapelNaMesa;
  estadoConexao: EstadoConexaoSessao;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo: RolagemSessao[];
  entrouEmTimestampSessao?: number | null;
  rolagemLocalAnimacao?: RolagemSessao | null;
  preferenciaAnimacao: PreferenciaAnimacaoDados;
  onAlterarPreferenciaAnimacao?: (pref: PreferenciaAnimacaoDados) => void;
  somAtivo?: boolean;
  onAlterarSomAtivo?: (ativo: boolean) => void;
  onAnimarRolagemLocal?: (rolagem: RolagemSessao) => void;
  onEnviarRolagemSessao?: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onIniciarSessao?: () => Promise<void> | void;
  onEncerrarSessao?: () => Promise<void> | void;
  onLimparLogSessao?: () => Promise<void> | void;
  onReconectarSessao?: () => Promise<void> | void;
  onSairDaSessao?: () => void;
  onRegistrarAtividadeSessao?: () => void;
  rolagensNaoLidas?: number;
  onVisualizarLog?: () => void;
  idsRolagensAnimadasRef?: React.MutableRefObject<Set<string>>;
  onBottomSheetMesaVisivelChange?: (visivel: boolean) => void;
  onExportarFicha: (ficha: FichaPersonagem) => void;
  onFechar: () => void;
  modoEmbutido?: boolean;
  /** Quando true, inicia a inspeção com `onSnapshot` em tempo real; por padrão (`false`), usa `getDoc` + botão `↻ Atualizar` */
  modoTempoRealInicial?: boolean;
}

function traduzirErroInspecaoFicha(
  error: any,
  nomePersonagem: string,
  papelNaMesa: PapelNaMesa
): string {
  const semPermissao =
    error?.code === 'permission-denied' ||
    error?.message?.toLowerCase().includes('permission');
  if (semPermissao) {
    return papelNaMesa === 'mestre'
      ? `Sem permissão para ler a ficha completa de ${nomePersonagem}. Peça ao jogador para reconectar ou vincular a ficha novamente na mesa.`
      : `O dono de ${nomePersonagem} não liberou (ou revogou) a visualização desta ficha para você.`;
  }
  return error?.message || 'Não foi possível carregar a ficha completa no momento.';
}

const MENSAGEM_FICHA_NAO_SINCRONIZADA =
  'A ficha completa ainda não foi sincronizada na nuvem pelo jogador ou foi removida.';

/**
 * Conteúdo reutilizável de inspeção sob demanda da ficha completa (modo somente leitura).
 * Por padrão realiza leitura pontual via `getDoc` (`obterFichaPorIdSobDemanda`) com botão `↻ Atualizar`,
 * mantendo `onSnapshot` (`observarFichaPorIdSobDemanda`) opcional caso o usuário ative o modo tempo real.
 */
export const InspecionarFichaConteudo: React.FC<ModalInspecionarFichaProps> = ({
  membro,
  fichasLocais = [],
  usuarioAtual,
  mesaAtiva,
  papelNaMesa,
  estadoConexao,
  membrosAoVivo,
  rolagensAoVivo,
  entrouEmTimestampSessao,
  rolagemLocalAnimacao,
  preferenciaAnimacao,
  onAlterarPreferenciaAnimacao,
  somAtivo,
  onAlterarSomAtivo,
  onAnimarRolagemLocal,
  onEnviarRolagemSessao,
  onIniciarSessao,
  onEncerrarSessao,
  onLimparLogSessao,
  onReconectarSessao,
  onSairDaSessao,
  onRegistrarAtividadeSessao,
  rolagensNaoLidas = 0,
  onVisualizarLog,
  idsRolagensAnimadasRef,
  onBottomSheetMesaVisivelChange,
  onExportarFicha,
  onFechar,
  modoEmbutido = false,
  modoTempoRealInicial = false,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [fichaCarregada, setFichaCarregada] = useState<FichaPersonagem | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [atualizandoManual, setAtualizandoManual] = useState(false);
  const [erroAcesso, setErroAcesso] = useState<string | null>(null);
  const [modoTempoReal, setModoTempoReal] = useState<boolean>(Boolean(modoTempoRealInicial));
  const [ultimaLeituraEm, setUltimaLeituraEm] = useState<number | null>(null);
  const atualizandoRef = useRef(false);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const characterId = membro?.characterId?.trim() || '';
  const leitorUid = usuarioAtual?.uid || '';
  const fichaLocalPropria = characterId
    ? fichasLocais.find((f) => f.id === characterId) ?? null
    : null;

  const handleAtualizarFichaManual = useCallback(async () => {
    if (!membro || !characterId || fichaLocalPropria || atualizandoRef.current) {
      return;
    }

    onRegistrarAtividadeSessao?.();
    atualizandoRef.current = true;
    setAtualizandoManual(true);
    setErroAcesso(null);

    try {
      const fichaRemota = await obterFichaPorIdSobDemanda(characterId, {
        forcarAtualizacao: true,
        leitorUid,
      });
      if (!montadoRef.current) return;

      if (!fichaRemota) {
        setFichaCarregada(null);
        setErroAcesso(MENSAGEM_FICHA_NAO_SINCRONIZADA);
        return;
      }

      setErroAcesso(null);
      setFichaCarregada(fichaRemota);
      setUltimaLeituraEm(Date.now());
    } catch (error: any) {
      if (!montadoRef.current) return;
      console.warn('Erro ao atualizar ficha inspecionada sob demanda:', error?.code, error?.message);
      setErroAcesso(traduzirErroInspecaoFicha(error, membro.nomePersonagem, papelNaMesa));
    } finally {
      atualizandoRef.current = false;
      if (montadoRef.current) {
        setAtualizandoManual(false);
        setCarregando(false);
      }
    }
  }, [membro, characterId, fichaLocalPropria, leitorUid, papelNaMesa, onRegistrarAtividadeSessao]);

  useEffect(() => {
    if (!membro) {
      setFichaCarregada(null);
      setCarregando(false);
      setAtualizandoManual(false);
      setErroAcesso(null);
      setUltimaLeituraEm(null);
      return;
    }

    if (!characterId) {
      setFichaCarregada(null);
      setCarregando(false);
      setAtualizandoManual(false);
      setUltimaLeituraEm(null);
      setErroAcesso('Este jogador ainda não vinculou uma ficha completa à mesa.');
      return;
    }

    // Se a ficha já está nas fichas locais do próprio usuário, usa diretamente sem leitura remota
    if (fichaLocalPropria) {
      setFichaCarregada({ ...fichaLocalPropria, isCompartilhadaComigo: true });
      setCarregando(false);
      setAtualizandoManual(false);
      setErroAcesso(null);
      setUltimaLeituraEm(null);
      return;
    }

    // Modo opcional em tempo real (`onSnapshot`) — ativado apenas se o usuário optar
    if (modoTempoReal) {
      setCarregando((prev) => (fichaCarregada?.id === characterId ? prev : true));
      setErroAcesso(null);

      const unsub = observarFichaPorIdSobDemanda(
        characterId,
        (fichaRemota) => {
          setCarregando(false);
          if (!fichaRemota) {
            setFichaCarregada(null);
            setErroAcesso(MENSAGEM_FICHA_NAO_SINCRONIZADA);
            return;
          }
          setErroAcesso(null);
          setFichaCarregada(fichaRemota);
          setUltimaLeituraEm(Date.now());
        },
        (error) => {
          setCarregando(false);
          setFichaCarregada(null);
          setErroAcesso(traduzirErroInspecaoFicha(error, membro.nomePersonagem, papelNaMesa));
        },
        leitorUid
      );

      return () => {
        unsub();
      };
    }

    // Modo padrão econômico: 1 única leitura sob demanda (`getDoc`) ao abrir a ficha
    let cancelado = false;
    setCarregando(true);
    setErroAcesso(null);
    setFichaCarregada((atual) => (atual?.id === characterId ? atual : null));

    obterFichaPorIdSobDemanda(characterId, { leitorUid })
      .then((fichaRemota) => {
        if (cancelado) return;
        setCarregando(false);
        if (!fichaRemota) {
          setFichaCarregada(null);
          setErroAcesso(MENSAGEM_FICHA_NAO_SINCRONIZADA);
          return;
        }
        setErroAcesso(null);
        setFichaCarregada(fichaRemota);
        setUltimaLeituraEm(Date.now());
      })
      .catch((error: any) => {
        if (cancelado) return;
        console.warn('Erro ao carregar ficha sob demanda (getDoc):', error?.code, error?.message);
        setCarregando(false);
        setFichaCarregada(null);
        setErroAcesso(traduzirErroInspecaoFicha(error, membro.nomePersonagem, papelNaMesa));
      });

    return () => {
      cancelado = true;
    };
  }, [membro?.uid, characterId, papelNaMesa, modoTempoReal, leitorUid, fichaLocalPropria]);

  if (!membro) return null;

  if (fichaCarregada) {
    return (
      <FichaDetalheScreen
        ficha={fichaCarregada}
        somenteLeitura={true}
        modoEmbutido={modoEmbutido}
        usuarioAtual={usuarioAtual}
        mesaAtiva={mesaAtiva}
        papelNaMesa={papelNaMesa}
        estadoConexaoSessao={estadoConexao}
        membrosAoVivo={membrosAoVivo}
        rolagensAoVivo={rolagensAoVivo}
        entrouEmTimestampSessao={entrouEmTimestampSessao}
        rolagemLocalAnimacao={rolagemLocalAnimacao}
        preferenciaAnimacao={preferenciaAnimacao}
        onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
        somAtivo={somAtivo}
        onAlterarSomAtivo={onAlterarSomAtivo}
        onAnimarRolagemLocal={onAnimarRolagemLocal}
        onEnviarRolagemSessao={onEnviarRolagemSessao}
        onIniciarSessao={onIniciarSessao}
        onEncerrarSessao={onEncerrarSessao}
        onLimparLogSessao={onLimparLogSessao}
        onReconectarSessao={onReconectarSessao}
        onSairDaSessao={() => {
          onFechar();
          onSairDaSessao?.();
        }}
        onRegistrarAtividadeSessao={onRegistrarAtividadeSessao}
        rolagensNaoLidas={rolagensNaoLidas}
        onVisualizarLog={onVisualizarLog}
        idsRolagensAnimadasRef={idsRolagensAnimadasRef}
        onBottomSheetMesaVisivelChange={onBottomSheetMesaVisivelChange}
        onAtualizarFichaInspecionada={!fichaLocalPropria ? handleAtualizarFichaManual : undefined}
        atualizandoFichaInspecionada={atualizandoManual}
        modoTempoRealInspecao={!fichaLocalPropria ? modoTempoReal : undefined}
        onAlternarModoTempoRealInspecao={!fichaLocalPropria ? setModoTempoReal : undefined}
        ultimaAtualizacaoInspecaoEm={ultimaLeituraEm}
        onChange={() => {}}
        onSalvarManual={() => true}
        onExportar={() => onExportarFicha(fichaCarregada)}
        onVoltar={onFechar}
        rotuloVoltar="← Mesa"
      />
    );
  }

  return (
    <View style={styles.statusContainer}>
      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>
          👁️ {membro?.nomePersonagem || 'Inspeção de Ficha'}
        </Text>

        {carregando ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.statusDesc}>
              {modoTempoReal
                ? 'Carregando ficha completa em tempo real...'
                : 'Carregando ficha completa...'}
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.statusDesc}>
              {erroAcesso || 'Ficha indisponível no momento.'}
            </Text>
            <Text style={styles.statusHint}>
              💡 Enquanto isso, os dados de combate (PV, PM, PE, CA, Resistências, Percepção
              e Condições) continuam visíveis ao vivo no card da mesa.
            </Text>
          </>
        )}

        {!carregando && Boolean(characterId) && !fichaLocalPropria && (
          <TouchableOpacity
            style={[styles.btnAtualizarStatus, atualizandoManual && styles.btnStatusDisabled]}
            onPress={() => {
              void handleAtualizarFichaManual();
            }}
            disabled={atualizandoManual}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Atualizar ficha inspecionada"
          >
            <Text style={styles.btnAtualizarStatusText}>
              {atualizandoManual ? '⏳ Atualizando...' : '↻ Atualizar'}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.btnFechar}
          onPress={onFechar}
          activeOpacity={0.85}
        >
          <Text style={styles.btnFecharText}>Voltar para a Mesa</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

/**
 * Modal sob demanda para visualização somente leitura da ficha completa de um membro da mesa.
 * Abre `onSnapshot` em `characters/{characterId}` exclusivamente enquanto visível,
 * encerrando o listener imediatamente ao fechar para economizar cota do Firestore.
 */
export const ModalInspecionarFicha: React.FC<ModalInspecionarFichaProps> = (props) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [bottomSheetInternoAberto, setBottomSheetInternoAberto] = useState(false);

  return (
    <Modal
      visible={!!props.membro}
      animationType="slide"
      onRequestClose={props.onFechar}
    >
      <SafeAreaView style={styles.safeArea}>
        <InspecionarFichaConteudo
          {...props}
          modoEmbutido={false}
          onBottomSheetMesaVisivelChange={(visivel) => {
            setBottomSheetInternoAberto(visivel);
            props.onBottomSheetMesaVisivelChange?.(visivel);
          }}
        />

        {/* Overlay de animação de dados montado dentro do Modal para sempre aparecer acima da ficha inspecionada */}
        {!!props.membro && !bottomSheetInternoAberto && (
          <OverlayAnimacaoDados
            rolagensSessao={props.rolagensAoVivo}
            entrouEmTimestamp={props.entrouEmTimestampSessao}
            rolagemLocalDisparada={props.rolagemLocalAnimacao}
            usuarioUid={props.usuarioAtual?.uid || null}
            mestreUid={props.mesaAtiva?.mestreUid || null}
            preferencia={props.preferenciaAnimacao}
            somAtivo={props.somAtivo}
            idsJaAnimadosRef={props.idsRolagensAnimadasRef}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primaryDark,
  },
  statusContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  statusCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    gap: 14,
    alignItems: 'center',
  },
  statusTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
    textAlign: 'center',
  },
  loadingWrap: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  statusDesc: {
    fontSize: 13.5,
    color: COLORS.text,
    textAlign: 'center',
    lineHeight: 20,
  },
  statusHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 10,
  },
  btnAtualizarStatus: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    width: '100%',
    alignItems: 'center',
  },
  btnAtualizarStatusText: {
    color: COLORS.accentDarkText,
    fontWeight: 'bold',
    fontSize: 14,
  },
  btnStatusDisabled: {
    opacity: 0.6,
  },
  btnFechar: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    width: '100%',
    alignItems: 'center',
  },
  btnFecharText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 14,
  },
});
