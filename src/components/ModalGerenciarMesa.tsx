import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { MesaCampanha, MembroSessao } from '../models/sessao';
import {
  excluirMesaCampanha,
  listarMembrosMesa,
  regenerarCodigoMesa,
  removerParticipanteMesa,
  renomearMesaCampanha,
  sairDefinitivamenteDaMesa,
} from '../services/sessionService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { copiarOuCompartilharCodigoMesa } from '../utils/copiarCodigoMesa';

export interface ModalGerenciarMesaProps {
  mesa: MesaCampanha | null;
  usuarioUid: string;
  onFechar: () => void;
  onMesaAtualizada: (mesaAtualizada: MesaCampanha) => void;
  onMesaRemovidaDaLista: (mesaId: string, motivo: 'excluida' | 'saiu') => void;
}

export const ModalGerenciarMesa: React.FC<ModalGerenciarMesaProps> = ({
  mesa,
  usuarioUid,
  onFechar,
  onMesaAtualizada,
  onMesaRemovidaDaLista,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [nomeInput, setNomeInput] = useState('');
  const [membros, setMembros] = useState<MembroSessao[]>([]);
  const [carregandoMembros, setCarregandoMembros] = useState(false);
  const [acaoEmAndamento, setAcaoEmAndamento] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [codigoCopiado, setCodigoCopiado] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  const ehMestre = Boolean(mesa && usuarioUid && mesa.mestreUid === usuarioUid);

  useEffect(() => {
    if (!mesa) {
      setMembros([]);
      setFeedback(null);
      setConfirmandoExclusao(false);
      setConfirmandoSaida(false);
      return;
    }

    setNomeInput(mesa.nome);
    setFeedback(null);
    setConfirmandoExclusao(false);
    setConfirmandoSaida(false);

    if (mesa.mestreUid === usuarioUid) {
      setCarregandoMembros(true);
      listarMembrosMesa(mesa.id)
        .then((lista) => setMembros(lista))
        .catch(() => setMembros([]))
        .finally(() => setCarregandoMembros(false));
    }
  }, [mesa?.id, usuarioUid]);

  if (!mesa) return null;

  const handleRenomear = async () => {
    if (acaoEmAndamento) return;
    const limpo = nomeInput.trim();
    if (!limpo || limpo === mesa.nome) return;
    setAcaoEmAndamento(true);
    setFeedback(null);
    try {
      const novoNome = await renomearMesaCampanha(mesa.id, limpo, mesa.codigoConvite);
      onMesaAtualizada({ ...mesa, nome: novoNome, atualizadaEm: Date.now() });
      setFeedback({ tipo: 'ok', texto: 'Nome da mesa atualizado com sucesso.' });
    } catch (err: any) {
      setFeedback({ tipo: 'erro', texto: err?.message || 'Não foi possível renomear a mesa.' });
    } finally {
      setAcaoEmAndamento(false);
    }
  };

  const handleRegenerarCodigo = async () => {
    if (acaoEmAndamento) return;
    setAcaoEmAndamento(true);
    setFeedback(null);
    try {
      const { codigoConvite } = await regenerarCodigoMesa(mesa.id);
      onMesaAtualizada({ ...mesa, codigoConvite, atualizadaEm: Date.now() });
      setFeedback({
        tipo: 'ok',
        texto: `Novo código gerado: ${codigoConvite}. O código anterior foi invalidado.`,
      });
    } catch (err: any) {
      setFeedback({
        tipo: 'erro',
        texto: err?.message || 'Não foi possível gerar um novo código de convite.',
      });
    } finally {
      setAcaoEmAndamento(false);
    }
  };

  const handleCopiarCodigo = async () => {
    const res = await copiarOuCompartilharCodigoMesa(mesa.codigoConvite, mesa.nome);
    if (res === 'copiado') {
      setCodigoCopiado(true);
      setTimeout(() => setCodigoCopiado(false), 1800);
    }
  };

  const handleExpulsarParticipante = async (uidAlvo: string) => {
    if (acaoEmAndamento) return;
    setAcaoEmAndamento(true);
    setFeedback(null);
    try {
      await removerParticipanteMesa(mesa.id, uidAlvo);
      setMembros((prev) => prev.filter((m) => m.uid !== uidAlvo));
      onMesaAtualizada({
        ...mesa,
        participantesUids: mesa.participantesUids.filter((u) => u !== uidAlvo),
        atualizadaEm: Date.now(),
      });
      setFeedback({ tipo: 'ok', texto: 'Participante removido da mesa.' });
    } catch (err: any) {
      setFeedback({
        tipo: 'erro',
        texto: err?.message || 'Não foi possível remover o participante.',
      });
    } finally {
      setAcaoEmAndamento(false);
    }
  };

  const handleExcluirMesa = async () => {
    if (acaoEmAndamento) return;
    setAcaoEmAndamento(true);
    setFeedback(null);
    try {
      await excluirMesaCampanha(mesa.id, mesa.codigoConvite);
      onMesaRemovidaDaLista(mesa.id, 'excluida');
      onFechar();
    } catch (err: any) {
      setFeedback({
        tipo: 'erro',
        texto: err?.message || 'Não foi possível excluir a mesa.',
      });
    } finally {
      setAcaoEmAndamento(false);
    }
  };

  const handleSairCampanha = async () => {
    if (acaoEmAndamento) return;
    setAcaoEmAndamento(true);
    setFeedback(null);
    try {
      await sairDefinitivamenteDaMesa(mesa.id, usuarioUid);
      onMesaRemovidaDaLista(mesa.id, 'saiu');
      onFechar();
    } catch (err: any) {
      setFeedback({
        tipo: 'erro',
        texto: err?.message || 'Não foi possível sair da campanha.',
      });
    } finally {
      setAcaoEmAndamento(false);
    }
  };

  // Combina membros com ficha vinculada + eventuais participantes que entraram sem vincular ficha
  const participantesSemMembro = mesa.participantesUids.filter(
    (uid) => uid !== mesa.mestreUid && !membros.some((m) => m.uid === uid)
  );

  return (
    <Modal
      visible={!!mesa}
      transparent
      animationType="fade"
      onRequestClose={onFechar}
    >
      <TouchableWithoutFeedback onPress={onFechar}>
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.header}>
                <View style={styles.headerCol}>
                  <Text style={styles.title} numberOfLines={1}>
                    ⚙️ {ehMestre ? 'Gerenciar Mesa' : 'Opções da Campanha'}
                  </Text>
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {mesa.nome}
                  </Text>
                </View>
                <TouchableOpacity style={styles.btnClose} onPress={onFechar} activeOpacity={0.8}>
                  <Text style={styles.btnCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.bodyScroll}
                contentContainerStyle={styles.bodyContent}
                keyboardShouldPersistTaps="handled"
              >
                {feedback && (
                  <View
                    style={[
                      styles.feedbackBox,
                      feedback.tipo === 'ok' ? styles.feedbackOk : styles.feedbackErro,
                    ]}
                  >
                    <Text
                      style={[
                        styles.feedbackText,
                        feedback.tipo === 'ok' ? styles.feedbackTextOk : styles.feedbackTextErro,
                      ]}
                    >
                      {feedback.tipo === 'ok' ? '✓ ' : '⚠️ '}
                      {feedback.texto}
                    </Text>
                  </View>
                )}

                {ehMestre ? (
                  <>
                    {/* Renomear Mesa */}
                    <View style={styles.section}>
                      <Text style={styles.sectionTitle}>✏️ Nome da Mesa</Text>
                      <View style={styles.rowGap}>
                        <TextInput
                          style={styles.input}
                          value={nomeInput}
                          onChangeText={setNomeInput}
                          maxLength={100}
                          placeholder="Nome da campanha"
                          placeholderTextColor={COLORS.textSecondary}
                        />
                        <TouchableOpacity
                          style={[
                            styles.btnPrimary,
                            (!nomeInput.trim() ||
                              nomeInput.trim() === mesa.nome ||
                              acaoEmAndamento) &&
                              styles.btnDisabled,
                          ]}
                          onPress={handleRenomear}
                          disabled={
                            !nomeInput.trim() ||
                            nomeInput.trim() === mesa.nome ||
                            acaoEmAndamento
                          }
                          activeOpacity={0.85}
                        >
                          <Text style={styles.btnPrimaryText}>Salvar</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Código de Convite */}
                    <View style={styles.section}>
                      <Text style={styles.sectionTitle}>🔑 Código de Convite</Text>
                      <View style={styles.codeBox}>
                        <Text style={styles.codeValue}>{mesa.codigoConvite}</Text>
                        <View style={styles.codeBtnsRow}>
                          <TouchableOpacity
                            style={styles.btnOutline}
                            onPress={handleCopiarCodigo}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnOutlineText}>
                              {codigoCopiado ? '✓ Copiado' : '📋 Copiar'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.btnOutline, acaoEmAndamento && styles.btnDisabled]}
                            onPress={handleRegenerarCodigo}
                            disabled={acaoEmAndamento}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnOutlineText}>↻ Novo Código</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.hint}>
                        Gerar um novo código invalida imediatamente o convite anterior (quem já está
                        na mesa permanece conectado).
                      </Text>
                    </View>

                    {/* Participantes */}
                    <View style={styles.section}>
                      <Text style={styles.sectionTitle}>
                        👥 Participantes ({mesa.participantesUids.length})
                      </Text>
                      {carregandoMembros ? (
                        <ActivityIndicator size="small" color={COLORS.primary} />
                      ) : membros.length === 0 && participantesSemMembro.length === 0 ? (
                        <Text style={styles.emptyText}>Nenhum jogador entrou nesta mesa ainda.</Text>
                      ) : (
                        <View style={styles.listGap}>
                          {membros.map((m) => (
                            <View key={m.uid} style={styles.memberRow}>
                              <View style={styles.memberInfo}>
                                <Text style={styles.memberName} numberOfLines={1}>
                                  {m.nomePersonagem}
                                </Text>
                                <Text style={styles.memberSub} numberOfLines={1}>
                                  Jogador: {m.jogadorNome}
                                </Text>
                              </View>
                              <TouchableOpacity
                                style={styles.btnKick}
                                onPress={() => handleExpulsarParticipante(m.uid)}
                                disabled={acaoEmAndamento}
                                activeOpacity={0.8}
                              >
                                <Text style={styles.btnKickText}>Remover</Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                          {participantesSemMembro.map((uid) => (
                            <View key={uid} style={styles.memberRow}>
                              <View style={styles.memberInfo}>
                                <Text style={styles.memberName} numberOfLines={1}>
                                  Jogador sem ficha vinculada
                                </Text>
                                <Text style={styles.memberSub} numberOfLines={1}>
                                  UID: {uid.slice(0, 10)}...
                                </Text>
                              </View>
                              <TouchableOpacity
                                style={styles.btnKick}
                                onPress={() => handleExpulsarParticipante(uid)}
                                disabled={acaoEmAndamento}
                                activeOpacity={0.8}
                              >
                                <Text style={styles.btnKickText}>Remover</Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>

                    {/* Zona de Perigo: Excluir Mesa */}
                    <View style={[styles.section, styles.dangerSection]}>
                      <Text style={styles.dangerTitle}>🗑️ Excluir Mesa Permanentemente</Text>
                      <Text style={styles.hint}>
                        Remove o código de convite, o histórico de rolagens e desvincula todos os
                        jogadores. As fichas pessoais dos jogadores não são apagadas.
                      </Text>

                      {!confirmandoExclusao ? (
                        <TouchableOpacity
                          style={styles.btnDangerOutline}
                          onPress={() => setConfirmandoExclusao(true)}
                          disabled={acaoEmAndamento}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.btnDangerOutlineText}>Excluir Mesa...</Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.confirmRow}>
                          <TouchableOpacity
                            style={styles.btnOutline}
                            onPress={() => setConfirmandoExclusao(false)}
                            disabled={acaoEmAndamento}
                          >
                            <Text style={styles.btnOutlineText}>Cancelar</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.btnDangerSolid, acaoEmAndamento && styles.btnDisabled]}
                            onPress={handleExcluirMesa}
                            disabled={acaoEmAndamento}
                            activeOpacity={0.85}
                          >
                            <Text style={styles.btnDangerSolidText}>
                              {acaoEmAndamento ? 'Excluindo...' : 'Confirmar Exclusão'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </>
                ) : (
                  /* Opções para Jogador: Sair definitivamente da campanha */
                  <View style={[styles.section, styles.dangerSection]}>
                    <Text style={styles.dangerTitle}>🚪 Sair Definitivamente da Campanha</Text>
                    <Text style={styles.hint}>
                      Remove esta mesa da sua lista "Mesas Online", desvincula seu personagem da
                      sessão e revoga o acesso de leitura da sua ficha para o Mestre e colegas desta
                      mesa. Sua ficha pessoal permanece salva normalmente.
                    </Text>

                    {!confirmandoSaida ? (
                      <TouchableOpacity
                        style={styles.btnDangerOutline}
                        onPress={() => setConfirmandoSaida(true)}
                        disabled={acaoEmAndamento}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.btnDangerOutlineText}>Sair da Campanha...</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.confirmRow}>
                        <TouchableOpacity
                          style={styles.btnOutline}
                          onPress={() => setConfirmandoSaida(false)}
                          disabled={acaoEmAndamento}
                        >
                          <Text style={styles.btnOutlineText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.btnDangerSolid, acaoEmAndamento && styles.btnDisabled]}
                          onPress={handleSairCampanha}
                          disabled={acaoEmAndamento}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.btnDangerSolidText}>
                            {acaoEmAndamento ? 'Saindo...' : 'Confirmar Saída'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#FFEAA7',
    fontSize: 12,
    marginTop: 2,
  },
  btnClose: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCloseText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  bodyScroll: {
    maxHeight: 500,
  },
  bodyContent: {
    padding: 14,
    gap: 12,
  },
  feedbackBox: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.success,
  },
  feedbackErro: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.danger,
  },
  feedbackText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  feedbackTextOk: {
    color: COLORS.success,
  },
  feedbackTextErro: {
    color: COLORS.danger,
  },
  section: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 8,
  },
  dangerSection: {
    backgroundColor: COLORS.dangerBgSoft,
    borderColor: COLORS.dangerBorder,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  dangerTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.danger,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: COLORS.text,
  },
  btnPrimary: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  btnPrimaryText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: 'bold',
  },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  codeValue: {
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 1,
    color: COLORS.accentDarkText,
  },
  codeBtnsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  btnOutline: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  btnOutlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  hint: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  emptyText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  listGap: {
    gap: 6,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  memberInfo: {
    flex: 1,
    minWidth: 0,
  },
  memberName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  memberSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  btnKick: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  btnKickText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.danger,
  },
  btnDangerOutline: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  btnDangerOutlineText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: 'bold',
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  btnDangerSolid: {
    backgroundColor: COLORS.danger,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  btnDangerSolidText: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: 'bold',
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
