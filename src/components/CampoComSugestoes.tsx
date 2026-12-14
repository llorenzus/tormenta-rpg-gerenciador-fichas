import React, { useMemo, useState } from 'react';
import {
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import {
  buscarEquipamentosSugeridos,
  buscarMagiasSugeridas,
  buscarTalentosSugeridos,
  buscarManobrasSugeridas,
  EquipamentoData,
  MagiaData,
  TalentoData,
  PosturaData,
  GolpeMarcialData,
} from '../data';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

export type ItemSugestaoCompendio =
  | TalentoData
  | MagiaData
  | PosturaData
  | GolpeMarcialData
  | EquipamentoData;

export type TipoCampoSugestao =
  | 'talento'
  | 'magia'
  | 'manobra'
  | 'arma'
  | 'armadura'
  | 'escudo'
  | 'item_geral';

interface Props {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  tipo: TipoCampoSugestao;
  nivelMagia?: number | null;
  onSelecionarSugestao: (item: ItemSugestaoCompendio) => void;
  onAbrirCompendio?: () => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
}

export const CampoComSugestoes: React.FC<Props> = ({
  label,
  value,
  onChangeText,
  tipo,
  nivelMagia = null,
  onSelecionarSugestao,
  onAbrirCompendio,
  placeholder,
  style,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [focado, setFocado] = useState(false);

  // Calcula sugestões baseadas no texto digitado
  const sugestoes = useMemo(() => {
    if (!focado || !value || value.trim().length < 2) return [];

    if (tipo === 'talento') {
      return buscarTalentosSugeridos(value, undefined, 6);
    } else if (tipo === 'manobra') {
      return buscarManobrasSugeridas(value, undefined, 6);
    } else if (
      tipo === 'arma' ||
      tipo === 'armadura' ||
      tipo === 'escudo' ||
      tipo === 'item_geral'
    ) {
      return buscarEquipamentosSugeridos(value, tipo, 6);
    } else {
      return buscarMagiasSugeridas(value, nivelMagia, 6);
    }
  }, [focado, value, tipo, nivelMagia]);

  const handleEscolher = (item: ItemSugestaoCompendio) => {
    onSelecionarSugestao(item);
    setFocado(false);
  };

  return (
    <View style={[styles.container, style]}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {onAbrirCompendio && (
          <TouchableOpacity
            style={styles.btnAbrirCompendio}
            onPress={onAbrirCompendio}
          >
            <Text style={styles.btnAbrirCompendioText}>📖 Buscar no Compêndio</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, focado && styles.inputFocado]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textSecondary}
          onFocus={() => setFocado(true)}
          onBlur={() => {
            // Pequeno delay para permitir o toque na sugestão antes de fechar
            setTimeout(() => setFocado(false), 250);
          }}
          autoCorrect={false}
        />
      </View>

      {/* Caixa de Sugestões Autocomplete */}
      {sugestoes.length > 0 && focado && (
        <View style={styles.sugestoesContainer}>
          <Text style={styles.sugestoesHeader}>
            {tipo === 'talento'
              ? 'Talentos encontrados na base (toque para preencher):'
              : tipo === 'manobra'
              ? 'Manobras / Posturas encontradas na base (toque para preencher):'
              : tipo === 'arma'
              ? 'Armas encontradas no compêndio (toque para preencher):'
              : tipo === 'armadura'
              ? 'Armaduras encontradas no compêndio (toque para preencher):'
              : tipo === 'escudo'
              ? 'Escudos encontrados no compêndio (toque para preencher):'
              : tipo === 'item_geral'
              ? 'Itens encontrados no compêndio (toque para preencher):'
              : 'Magias encontradas na base (toque para preencher):'}
          </Text>
          {sugestoes.map((item) => {
            let detalhe = '';
            if (
              tipo === 'arma' ||
              tipo === 'armadura' ||
              tipo === 'escudo' ||
              tipo === 'item_geral'
            ) {
              const eq = item as EquipamentoData;
              if (tipo === 'arma') {
                detalhe = `${eq.categoria || eq.tipo} • Dano ${eq.dano || '—'} (${eq.critico || '—'})`;
              } else if (tipo === 'armadura' || tipo === 'escudo') {
                const desTxt =
                  eq.destrezaMaxima && eq.destrezaMaxima !== ''
                    ? ` • Des Máx ${
                        String(eq.destrezaMaxima).startsWith('+') ||
                        String(eq.destrezaMaxima).startsWith('-') ||
                        !/^\d+$/.test(String(eq.destrezaMaxima).trim())
                          ? eq.destrezaMaxima
                          : `+${eq.destrezaMaxima}`
                      }`
                    : '';
                detalhe = `CA +${eq.bonusCa ?? 0}${desTxt}`;
              } else {
                detalhe = `${eq.tipo}${eq.preco ? ` • ${eq.preco}` : ''}`;
              }
            } else if ('categoria' in item) {
              detalhe = item.categoria;
            } else if ('escola' in item) {
              const magia = item as MagiaData;
              detalhe = `${magia.nivel === 0 ? 'Nível 0' : magia.nivel + 'º Nível'} • ${magia.escola}`;
            } else if ('tipo' in item) {
              const manobra = item as PosturaData | GolpeMarcialData;
              detalhe =
                'custo' in manobra && manobra.custo
                  ? `${manobra.tipo} • Custo: ${manobra.custo}`
                  : manobra.tipo;
            }

            return (
              <TouchableOpacity
                key={item.id}
                style={styles.sugestaoItem}
                onPress={() => handleEscolher(item)}
              >
                <View style={styles.sugestaoInfo}>
                  <Text style={styles.sugestaoNome}>{item.nome}</Text>
                  <Text style={styles.sugestaoDetalhe}>{detalhe}</Text>
                </View>
                <View style={styles.badgePreencher}>
                  <Text style={styles.badgePreencherText}>Preencher ➔</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  container: {
    marginBottom: 8,
    position: 'relative',
    zIndex: 10,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 22,
    marginBottom: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  btnAbrirCompendio: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(200,157,60,0.15)',
  },
  btnAbrirCompendioText: {
    fontSize: 11,
    color: COLORS.goldText,
    fontWeight: 'bold',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'android' ? 6 : 8,
    height: 42,
    fontSize: 14,
    color: COLORS.text,
  },
  inputFocado: {
    borderColor: COLORS.primary,
  },
  sugestoesContainer: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 8,
    marginTop: 4,
    padding: 6,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  sugestoesHeader: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginBottom: 4,
    fontStyle: 'italic',
  },
  sugestaoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceVariant,
  },
  sugestaoInfo: {
    flex: 1,
  },
  sugestaoNome: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  sugestaoDetalhe: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  badgePreencher: {
    backgroundColor: 'rgba(139,30,30,0.1)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  badgePreencherText: {
    fontSize: 11,
    color: COLORS.accentText,
    fontWeight: 'bold',
  },
});
