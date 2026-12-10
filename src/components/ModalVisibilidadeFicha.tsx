import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { MembroSessao, VisibilidadeFichaSessao } from '../models/sessao';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

export interface ModalVisibilidadeFichaProps {
  visivel: boolean;
  nomePersonagem?: string;
  visibilidadeAtual: VisibilidadeFichaSessao;
  autorizadosAtuais: string[];
  colegasMesa: MembroSessao[];
  salvando?: boolean;
  onSalvar: (
    visibilidade: VisibilidadeFichaSessao,
    autorizadosUids: string[]
  ) => Promise<void> | void;
  onFechar: () => void;
}

export const ModalVisibilidadeFicha: React.FC<ModalVisibilidadeFichaProps> = ({
  visivel,
  nomePersonagem,
  visibilidadeAtual,
  autorizadosAtuais,
  colegasMesa,
  salvando = false,
  onSalvar,
  onFechar,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [modo, setModo] = useState<VisibilidadeFichaSessao>(visibilidadeAtual);
  const [selecionados, setSelecionados] = useState<string[]>(autorizadosAtuais);

  useEffect(() => {
    if (visivel) {
      setModo(visibilidadeAtual);
      setSelecionados(Array.isArray(autorizadosAtuais) ? [...autorizadosAtuais] : []);
    }
  }, [visivel, visibilidadeAtual, autorizadosAtuais]);

  const handleToggleColega = (uid: string) => {
    setSelecionados((prev) =>
      prev.includes(uid) ? prev.filter((item) => item !== uid) : [...prev, uid]
    );
  };

  const handleConfirmar = async () => {
    if (salvando) return;
    const autorizadosFinais = modo === 'selecionados' ? selecionados : [];
    await onSalvar(modo, autorizadosFinais);
  };

  return (
    <Modal
      visible={visivel}
      transparent
      animationType="fade"
      onRequestClose={onFechar}
    >
      <TouchableWithoutFeedback onPress={onFechar}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.header}>
                <View style={styles.headerTextCol}>
                  <Text style={styles.title} numberOfLines={1}>
                    👁️ Visibilidade da Ficha na Mesa
                  </Text>
                  {nomePersonagem ? (
                    <Text style={styles.subtitle} numberOfLines={1}>
                      {nomePersonagem} • Acesso sempre somente leitura
                    </Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  style={styles.btnClose}
                  onPress={onFechar}
                  activeOpacity={0.8}
                  accessibilityLabel="Fechar configuração de visibilidade"
                >
                  <Text style={styles.btnCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.bodyScroll}
                contentContainerStyle={styles.bodyContent}
              >
                <Text style={styles.helperIntro}>
                  O Mestre da mesa sempre pode inspecionar sua ficha vinculada. Escolha abaixo se
                  outros jogadores desta sessão também podem visualizá-la (somente leitura) para
                  ajudar na montagem ou durante o jogo:
                </Text>

                {/* Opção 1: Apenas o Mestre (Padrão) */}
                <TouchableOpacity
                  style={[styles.optionCard, modo === 'mestre' && styles.optionCardAtiva]}
                  onPress={() => setModo('mestre')}
                  activeOpacity={0.85}
                >
                  <View style={styles.optionHeader}>
                    <Text style={[styles.optionTitle, modo === 'mestre' && styles.optionTitleAtiva]}>
                      {modo === 'mestre' ? '● ' : '○ '}🔒 Apenas o Mestre (Padrão)
                    </Text>
                  </View>
                  <Text style={styles.optionDesc}>
                    Outros jogadores veem somente seu card de combate (PV, PM, PE, CA, resistências
                    e condições).
                  </Text>
                </TouchableOpacity>

                {/* Opção 2: Jogadores selecionados */}
                <TouchableOpacity
                  style={[styles.optionCard, modo === 'selecionados' && styles.optionCardAtiva]}
                  onPress={() => setModo('selecionados')}
                  activeOpacity={0.85}
                >
                  <View style={styles.optionHeader}>
                    <Text
                      style={[
                        styles.optionTitle,
                        modo === 'selecionados' && styles.optionTitleAtiva,
                      ]}
                    >
                      {modo === 'selecionados' ? '● ' : '○ '}👤 Jogadores selecionados
                    </Text>
                  </View>
                  <Text style={styles.optionDesc}>
                    Libera visualização somente leitura apenas para os colegas que você marcar abaixo.
                  </Text>
                </TouchableOpacity>

                {modo === 'selecionados' && (
                  <View style={styles.colegasBox}>
                    {colegasMesa.length === 0 ? (
                      <Text style={styles.colegasEmpty}>
                        Nenhum outro jogador vinculou ficha nesta mesa ainda. Assim que colegas
                        entrarem, eles aparecerão aqui para seleção.
                      </Text>
                    ) : (
                      colegasMesa.map((colega) => {
                        const marcado = selecionados.includes(colega.uid);
                        return (
                          <TouchableOpacity
                            key={colega.uid}
                            style={[styles.colegaRow, marcado && styles.colegaRowMarcado]}
                            onPress={() => handleToggleColega(colega.uid)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.colegaCheck}>{marcado ? '☑' : '☐'}</Text>
                            <View style={styles.colegaInfo}>
                              <Text style={styles.colegaNome} numberOfLines={1}>
                                {colega.nomePersonagem}
                              </Text>
                              <Text style={styles.colegaJogador} numberOfLines={1}>
                                Jogador: {colega.jogadorNome}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </View>
                )}

                {/* Opção 3: Todos na mesa */}
                <TouchableOpacity
                  style={[styles.optionCard, modo === 'grupo' && styles.optionCardAtiva]}
                  onPress={() => setModo('grupo')}
                  activeOpacity={0.85}
                >
                  <View style={styles.optionHeader}>
                    <Text style={[styles.optionTitle, modo === 'grupo' && styles.optionTitleAtiva]}>
                      {modo === 'grupo' ? '● ' : '○ '}👥 Todos os jogadores da mesa
                    </Text>
                  </View>
                  <Text style={styles.optionDesc}>
                    Qualquer participante desta mesa pode abrir sua ficha completa (somente leitura)
                    pela aba Grupo. Você pode revogar a qualquer momento.
                  </Text>
                </TouchableOpacity>
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={styles.btnCancelar}
                  onPress={onFechar}
                  disabled={salvando}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnCancelarText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btnSalvar, salvando && styles.btnDisabled]}
                  onPress={handleConfirmar}
                  disabled={salvando}
                  activeOpacity={0.85}
                >
                  <Text style={styles.btnSalvarText}>
                    {salvando ? 'Salvando...' : '✓ Salvar Visibilidade'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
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
    maxWidth: 500,
    maxHeight: '86%',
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
  headerTextCol: {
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
    fontSize: 11.5,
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
    maxHeight: 420,
  },
  bodyContent: {
    padding: 14,
    gap: 10,
  },
  helperIntro: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  optionCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    gap: 4,
  },
  optionCardAtiva: {
    backgroundColor: COLORS.warningBgSoft,
    borderColor: COLORS.primary,
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionTitle: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  optionTitleAtiva: {
    color: COLORS.accentText,
  },
  optionDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  colegasBox: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 6,
  },
  colegasEmpty: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    lineHeight: 17,
  },
  colegaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  colegaRowMarcado: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.dangerBg,
  },
  colegaCheck: {
    fontSize: 16,
    color: COLORS.accentText,
  },
  colegaInfo: {
    flex: 1,
    minWidth: 0,
  },
  colegaNome: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  colegaJogador: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceVariant,
  },
  btnCancelar: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  btnCancelarText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  btnSalvar: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  btnSalvarText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
