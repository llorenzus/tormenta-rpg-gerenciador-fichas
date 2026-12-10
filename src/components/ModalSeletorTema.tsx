import React, { useMemo } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { TemaApp, TEMAS_DISPONIVEIS, ThemeColors } from '../theme/colors';

interface Props {
  visivel: boolean;
  temaAtual: TemaApp;
  colors: ThemeColors;
  onSelecionarTema: (novoTema: TemaApp) => void;
  onFechar: () => void;
}

export const ModalSeletorTema: React.FC<Props> = ({
  visivel,
  temaAtual,
  colors,
  onSelecionarTema,
  onFechar,
}) => {
  const styles = useMemo(() => criarStyles(colors), [colors]);

  const handleSelecionar = (id: TemaApp) => {
    onSelecionarTema(id);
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
                <View style={styles.headerTitleCol}>
                  <Text style={styles.title}>🎨 Aparência e Temas</Text>
                  <Text style={styles.subtitle}>
                    Escolha o tema visual do aplicativo (salvo automaticamente)
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.btnFecharX}
                  onPress={onFechar}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar seletor de temas"
                >
                  <Text style={styles.btnFecharXText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.listaScroll}
                contentContainerStyle={styles.listaContent}
                showsVerticalScrollIndicator={false}
              >
                {TEMAS_DISPONIVEIS.map((opcao) => {
                  const ativo = temaAtual === opcao.id;
                  const c = opcao.cores;
                  return (
                    <TouchableOpacity
                      key={opcao.id}
                      style={[
                        styles.opcaoCard,
                        ativo && styles.opcaoCardAtivo,
                      ]}
                      onPress={() => handleSelecionar(opcao.id)}
                      activeOpacity={0.82}
                      accessibilityRole="button"
                      accessibilityLabel={`Selecionar tema ${opcao.nome}`}
                    >
                      {/* Mini prévia fiel da paleta do tema */}
                      <View
                        style={[
                          styles.previewBox,
                          {
                            backgroundColor: c.background,
                            borderColor: c.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.previewHeader,
                            { backgroundColor: c.primaryDark },
                          ]}
                        />
                        <View style={styles.previewBody}>
                          <View
                            style={[
                              styles.previewDot,
                              { backgroundColor: c.primary },
                            ]}
                          />
                          <View
                            style={[
                              styles.previewDot,
                              { backgroundColor: c.gold },
                            ]}
                          />
                          <View
                            style={[
                              styles.previewDot,
                              { backgroundColor: c.accentText },
                            ]}
                          />
                        </View>
                      </View>

                      <View style={styles.opcaoInfo}>
                        <View style={styles.opcaoTitleRow}>
                          <Text style={styles.opcaoIcon}>{opcao.icone}</Text>
                          <Text style={styles.opcaoNome} numberOfLines={1}>
                            {opcao.nome}
                          </Text>
                        </View>
                        <Text style={styles.opcaoSub} numberOfLines={1}>
                          {opcao.subtitulo}
                        </Text>
                      </View>

                      {ativo && (
                        <View style={styles.badgeAtivo}>
                          <Text style={styles.badgeAtivoText}>✓ Ativo</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={styles.btnConcluir}
                  onPress={onFechar}
                  activeOpacity={0.85}
                >
                  <Text style={styles.btnConcluirText}>Concluir</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const criarStyles = (COLORS: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 18,
    },
    card: {
      width: '100%',
      maxWidth: 460,
      maxHeight: '86%',
      backgroundColor: COLORS.surface,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: COLORS.gold,
      overflow: 'hidden',
      elevation: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
    },
    header: {
      backgroundColor: COLORS.primaryDark,
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      borderBottomWidth: 2,
      borderBottomColor: COLORS.gold,
    },
    headerTitleCol: {
      flex: 1,
    },
    title: {
      color: COLORS.white,
      fontSize: 17,
      fontWeight: 'bold',
    },
    subtitle: {
      color: '#FFEAA7',
      fontSize: 12,
      marginTop: 2,
    },
    btnFecharX: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnFecharXText: {
      color: COLORS.white,
      fontSize: 15,
      fontWeight: 'bold',
    },
    listaScroll: {
      flexGrow: 0,
    },
    listaContent: {
      padding: 14,
      gap: 10,
    },
    opcaoCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 10,
      borderRadius: 10,
      backgroundColor: COLORS.surfaceSubtle,
      borderWidth: 1.5,
      borderColor: COLORS.border,
    },
    opcaoCardAtivo: {
      backgroundColor: COLORS.surfaceVariant,
      borderColor: COLORS.gold,
      borderWidth: 2,
    },
    previewBox: {
      width: 52,
      height: 40,
      borderRadius: 7,
      borderWidth: 1,
      overflow: 'hidden',
    },
    previewHeader: {
      height: 13,
      width: '100%',
    },
    previewBody: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-evenly',
      paddingHorizontal: 4,
    },
    previewDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    opcaoInfo: {
      flex: 1,
      minWidth: 0,
    },
    opcaoTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    opcaoIcon: {
      fontSize: 15,
    },
    opcaoNome: {
      color: COLORS.text,
      fontSize: 14,
      fontWeight: 'bold',
      flexShrink: 1,
    },
    opcaoSub: {
      color: COLORS.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    badgeAtivo: {
      backgroundColor: COLORS.primary,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.gold,
    },
    badgeAtivoText: {
      color: COLORS.white,
      fontSize: 11,
      fontWeight: 'bold',
    },
    footer: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: COLORS.border,
      backgroundColor: COLORS.surfaceVariant,
    },
    btnConcluir: {
      backgroundColor: COLORS.primary,
      paddingVertical: 11,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnConcluirText: {
      color: COLORS.white,
      fontSize: 14,
      fontWeight: 'bold',
    },
  });
