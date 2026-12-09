import React, { useEffect, useState } from 'react';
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
import { observarFichaPorIdSobDemanda } from '../services/sharingService';
import { COLORS } from '../theme/colors';
import {
  PreferenciaAnimacaoDados,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';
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
  onRolarRapido?: (solicitacao: SolicitacaoRolagemRapida) => void;
  onEnviarRolagemSessao?: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onIniciarSessao?: () => Promise<void> | void;
  onEncerrarSessao?: () => Promise<void> | void;
  onLimparLogSessao?: () => Promise<void> | void;
  onReconectarSessao?: () => Promise<void> | void;
  onSairDaSessao?: () => void;
  onRegistrarAtividadeSessao?: () => void;
  idsRolagensAnimadasRef?: React.MutableRefObject<Set<string>>;
  onBottomSheetMesaVisivelChange?: (visivel: boolean) => void;
  onExportarFicha: (ficha: FichaPersonagem) => void;
  onFechar: () => void;
}

/**
 * Modal sob demanda para visualização somente leitura da ficha completa de um membro da mesa.
 * Abre `onSnapshot` em `characters/{characterId}` exclusivamente enquanto visível,
 * encerrando o listener imediatamente ao fechar para economizar cota do Firestore.
 */
export const ModalInspecionarFicha: React.FC<ModalInspecionarFichaProps> = ({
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
  onRolarRapido,
  onEnviarRolagemSessao,
  onIniciarSessao,
  onEncerrarSessao,
  onLimparLogSessao,
  onReconectarSessao,
  onSairDaSessao,
  onRegistrarAtividadeSessao,
  idsRolagensAnimadasRef,
  onBottomSheetMesaVisivelChange,
  onExportarFicha,
  onFechar,
}) => {
  const [fichaCarregada, setFichaCarregada] = useState<FichaPersonagem | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erroAcesso, setErroAcesso] = useState<string | null>(null);

  const characterId = membro?.characterId?.trim() || '';

  useEffect(() => {
    if (!membro) {
      setFichaCarregada(null);
      setCarregando(false);
      setErroAcesso(null);
      return;
    }

    if (!characterId) {
      setFichaCarregada(null);
      setCarregando(false);
      setErroAcesso('Este jogador ainda não vinculou uma ficha completa à mesa.');
      return;
    }

    // Se a ficha já está nas fichas locais do próprio usuário, usa diretamente sem leitura remota
    const local = fichasLocais.find((f) => f.id === characterId);
    if (local) {
      setFichaCarregada({ ...local, isCompartilhadaComigo: true });
      setCarregando(false);
      setErroAcesso(null);
      return;
    }

    setCarregando(true);
    setErroAcesso(null);
    setFichaCarregada(null);

    const unsub = observarFichaPorIdSobDemanda(
      characterId,
      (fichaRemota) => {
        setCarregando(false);
        if (!fichaRemota) {
          setFichaCarregada(null);
          setErroAcesso(
            'A ficha completa ainda não foi sincronizada na nuvem pelo jogador ou foi removida.'
          );
          return;
        }
        setErroAcesso(null);
        setFichaCarregada(fichaRemota);
      },
      (error) => {
        setCarregando(false);
        setFichaCarregada(null);
        const semPermissao =
          error?.code === 'permission-denied' ||
          error?.message?.toLowerCase().includes('permission');
        setErroAcesso(
          semPermissao
            ? papelNaMesa === 'mestre'
              ? `Sem permissão para ler a ficha completa de ${membro.nomePersonagem}. Peça ao jogador para reconectar ou vincular a ficha novamente na mesa.`
              : `O dono de ${membro.nomePersonagem} não liberou (ou revogou) a visualização desta ficha para você.`
            : error?.message || 'Não foi possível carregar a ficha completa no momento.'
        );
      }
    );

    return () => {
      unsub();
    };
  }, [membro?.uid, characterId, papelNaMesa]);

  return (
    <Modal
      visible={!!membro}
      animationType="slide"
      onRequestClose={onFechar}
    >
      <SafeAreaView style={styles.safeArea}>
        {fichaCarregada ? (
          <FichaDetalheScreen
            ficha={fichaCarregada}
            somenteLeitura={true}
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
            onRolarRapido={onRolarRapido}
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
            idsRolagensAnimadasRef={idsRolagensAnimadasRef}
            onBottomSheetMesaVisivelChange={onBottomSheetMesaVisivelChange}
            onChange={() => {}}
            onSalvarManual={() => true}
            onExportar={() => onExportarFicha(fichaCarregada)}
            onVoltar={onFechar}
          />
        ) : (
          <View style={styles.statusContainer}>
            <View style={styles.statusCard}>
              <Text style={styles.statusTitle}>
                👁️ {membro?.nomePersonagem || 'Inspeção de Ficha'}
              </Text>

              {carregando ? (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator size="large" color={COLORS.primary} />
                  <Text style={styles.statusDesc}>Carregando ficha completa em tempo real...</Text>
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

              <TouchableOpacity
                style={styles.btnFechar}
                onPress={onFechar}
                activeOpacity={0.85}
              >
                <Text style={styles.btnFecharText}>Voltar para a Mesa</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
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
    color: COLORS.primaryDark,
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
