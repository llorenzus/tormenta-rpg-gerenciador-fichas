import React, { useEffect, useState } from 'react';
import {
  Alert,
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
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

export type RecursoAjustavelKey = 'pv' | 'pm' | 'pe';

/**
 * Interface genérica de combatente para reaproveitamento do modal tanto nos cards
 * de jogadores quanto em futuros NPCs e Inimigos do Mestre (Fase 4).
 */
export interface AlvoAjusteRecursos {
  nome: string;
  pvAtual: number;
  pvMax: number;
  pmAtual: number;
  pmMax: number;
  peAtual: number;
  peMax: number;
}

export interface ModalAjusteRecursosProps {
  alvo: AlvoAjusteRecursos | null;
  recursoInicial?: RecursoAjustavelKey;
  aplicando?: boolean;
  onAplicarDelta: (recurso: RecursoAjustavelKey, delta: number) => Promise<void> | void;
  onFechar: () => void;
}

const PRESETS_POR_RECURSO: Record<RecursoAjustavelKey, number[]> = {
  pv: [1, 5, 10, 15, 20],
  pm: [1, 2, 3, 5, 10],
  pe: [1, 2, 3, 5],
};

export const ModalAjusteRecursos: React.FC<ModalAjusteRecursosProps> = ({
  alvo,
  recursoInicial = 'pv',
  aplicando = false,
  onAplicarDelta,
  onFechar,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [recurso, setRecurso] = useState<RecursoAjustavelKey>(recursoInicial);
  const [valorInput, setValorInput] = useState<string>('5');

  useEffect(() => {
    if (alvo) {
      setRecurso(recursoInicial);
      setValorInput(recursoInicial === 'pv' ? '5' : '1');
    }
  }, [alvo?.nome, recursoInicial]);

  if (!alvo) return null;

  const handleTrocarRecurso = (novo: RecursoAjustavelKey) => {
    setRecurso(novo);
    setValorInput(novo === 'pv' ? '5' : '1');
  };

  const handleConfirmar = async (sinal: 1 | -1) => {
    if (aplicando) return;
    const valor = Math.abs(Number.parseInt(valorInput, 10) || 0);
    if (valor <= 0) {
      Alert.alert('Valor Inválido', 'Informe um número maior que zero.');
      return;
    }
    await onAplicarDelta(recurso, sinal * valor);
  };

  const atual =
    recurso === 'pv' ? alvo.pvAtual : recurso === 'pm' ? alvo.pmAtual : alvo.peAtual;
  const maximo =
    recurso === 'pv' ? alvo.pvMax : recurso === 'pm' ? alvo.pmMax : alvo.peMax;
  const rotuloRecurso = recurso === 'pv' ? 'PV' : recurso === 'pm' ? 'PM' : 'PE';
  const iconeRecurso = recurso === 'pv' ? '❤️' : recurso === 'pm' ? '✨' : '⚡';
  const textoReduzir =
    recurso === 'pv'
      ? `⚔️ Aplicar Dano (−${valorInput || '0'})`
      : `− Gastar ${rotuloRecurso} (−${valorInput || '0'})`;
  const textoRestaurar =
    recurso === 'pv'
      ? `💚 Aplicar Cura (+${valorInput || '0'})`
      : `+ Restaurar ${rotuloRecurso} (+${valorInput || '0'})`;

  return (
    <Modal
      visible={!!alvo}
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
                <Text style={styles.title} numberOfLines={1}>
                  {iconeRecurso} Ajustar {rotuloRecurso} — {alvo.nome}
                </Text>
              </View>

              <ScrollView
                style={styles.bodyScroll}
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
              >
                {/* Seletor PV / PM / PE (2 linhas compactas para caber com folga no mobile) */}
                <View style={styles.tabsRow}>
                  <TouchableOpacity
                    style={[styles.tabBtn, recurso === 'pv' && styles.tabBtnPvAtiva]}
                    onPress={() => handleTrocarRecurso('pv')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[styles.tabText, recurso === 'pv' && styles.tabTextAtiva]}
                      numberOfLines={1}
                    >
                      ❤️ PV
                    </Text>
                    <Text
                      style={[styles.tabSubText, recurso === 'pv' && styles.tabSubTextAtiva]}
                      numberOfLines={1}
                    >
                      {alvo.pvAtual}/{alvo.pvMax}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.tabBtn, recurso === 'pm' && styles.tabBtnPmAtiva]}
                    onPress={() => handleTrocarRecurso('pm')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[styles.tabText, recurso === 'pm' && styles.tabTextAtiva]}
                      numberOfLines={1}
                    >
                      ✨ PM
                    </Text>
                    <Text
                      style={[styles.tabSubText, recurso === 'pm' && styles.tabSubTextAtiva]}
                      numberOfLines={1}
                    >
                      {alvo.pmAtual}/{alvo.pmMax}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.tabBtn, recurso === 'pe' && styles.tabBtnPeAtiva]}
                    onPress={() => handleTrocarRecurso('pe')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[styles.tabText, recurso === 'pe' && styles.tabTextAtiva]}
                      numberOfLines={1}
                    >
                      ⚡ PE
                    </Text>
                    <Text
                      style={[styles.tabSubText, recurso === 'pe' && styles.tabSubTextAtiva]}
                      numberOfLines={1}
                    >
                      {alvo.peAtual}/{alvo.peMax}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.resumo}>
                  {rotuloRecurso} Atual:{' '}
                  <Text style={styles.destaque}>
                    {atual} / {maximo}
                  </Text>
                </Text>

                <View style={styles.presetsRow}>
                  {PRESETS_POR_RECURSO[recurso].map((val) => (
                    <TouchableOpacity
                      key={`${recurso}-${val}`}
                      style={[
                        styles.presetChip,
                        valorInput === String(val) && styles.presetChipActive,
                      ]}
                      onPress={() => setValorInput(String(val))}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          valorInput === String(val) && styles.presetChipTextActive,
                        ]}
                      >
                        {val}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TextInput
                  style={styles.input}
                  value={valorInput}
                  onChangeText={(txt) => setValorInput(txt.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder={`Quantidade de ${rotuloRecurso}`}
                  placeholderTextColor={COLORS.textSecondary}
                />

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[styles.btnReduzir, aplicando && styles.btnDisabled]}
                    onPress={() => handleConfirmar(-1)}
                    disabled={aplicando}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnActionText}>{textoReduzir}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.btnRestaurar, aplicando && styles.btnDisabled]}
                    onPress={() => handleConfirmar(1)}
                    disabled={aplicando}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnActionText}>{textoRestaurar}</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.btnCancelar}
                  onPress={onFechar}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnCancelarText}>Cancelar</Text>
                </TouchableOpacity>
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
    maxWidth: 440,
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
  },
  title: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: 'bold',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  body: {
    padding: 14,
    gap: 12,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  tabBtnPvAtiva: {
    backgroundColor: COLORS.danger,
    borderColor: COLORS.danger,
  },
  tabBtnPmAtiva: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  tabBtnPeAtiva: {
    backgroundColor: '#B45309',
    borderColor: '#B45309',
  },
  tabText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  tabTextAtiva: {
    color: COLORS.white,
  },
  tabSubText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabSubTextAtiva: {
    color: 'rgba(255, 255, 255, 0.92)',
  },
  resumo: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  destaque: {
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  presetChip: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  presetChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  presetChipTextActive: {
    color: COLORS.white,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.text,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  btnReduzir: {
    flex: 1,
    minHeight: 42,
    backgroundColor: COLORS.danger,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRestaurar: {
    flex: 1,
    minHeight: 42,
    backgroundColor: COLORS.success,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnActionText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12.5,
    textAlign: 'center',
  },
  btnCancelar: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnCancelarText: {
    color: COLORS.textSecondary,
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
