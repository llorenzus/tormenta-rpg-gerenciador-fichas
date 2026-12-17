import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  formatarAtaqueMonstro,
  HabilidadeEspecialMonstro,
  MonstroData,
  normalizarEntradaAtaque,
} from '../data/bestiario';
import {
  criarMonstroCustomizadoPadrao,
  normalizarMonstro,
} from '../storage/bestiarioStorage';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

interface Props {
  visivel: boolean;
  monstroInicial?: MonstroData | null;
  onFechar: () => void;
  onSalvar: (monstro: MonstroData) => Promise<void> | void;
}

export const ModalEditorMonstro: React.FC<Props> = ({
  visivel,
  monstroInicial,
  onFechar,
  onSalvar,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(criarEstilos);

  const [id, setId] = useState('');
  const [nome, setNome] = useState('');
  const [nd, setNd] = useState('1');
  const [tipo, setTipo] = useState('Monstro');
  const [dadosVida, setDadosVida] = useState('');
  const [tamanho, setTamanho] = useState('Médio');
  const [tendencia, setTendencia] = useState('Neutro');
  const [pv, setPv] = useState('15');
  const [ca, setCa] = useState('12');
  const [iniciativa, setIniciativa] = useState('0');
  const [deslocamento, setDeslocamento] = useState('9m');
  const [sentidos, setSentidos] = useState('');
  const [fortitude, setFortitude] = useState('2');
  const [reflexos, setReflexos] = useState('2');
  const [vontade, setVontade] = useState('0');

  const [atrFor, setAtrFor] = useState('10');
  const [atrDes, setAtrDes] = useState('10');
  const [atrCon, setAtrCon] = useState('10');
  const [atrInt, setAtrInt] = useState('10');
  const [atrSab, setAtrSab] = useState('10');
  const [atrCar, setAtrCar] = useState('10');

  const [ataquesCorpoText, setAtaquesCorpoText] = useState('');
  const [ataquesDistText, setAtaquesDistText] = useState('');
  const [periciasText, setPericiasText] = useState('');
  const [habilidades, setHabilidades] = useState<HabilidadeEspecialMonstro[]>([]);
  const [tesouro, setTesouro] = useState('nenhum');
  const [descricao, setDescricao] = useState('');
  const [criadoEm, setCriadoEm] = useState<number>(Date.now());
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!visivel) return;
    const base = monstroInicial
      ? normalizarMonstro(monstroInicial)
      : criarMonstroCustomizadoPadrao();

    setId(base.id);
    setNome(base.nome);
    setNd(String(base.nd));
    setTipo(base.tipo);
    setDadosVida(base.dadosVida || '');
    setTamanho(base.tamanho);
    setTendencia(base.tendencia || '');
    setPv(String(base.pv));
    setCa(String(base.ca));
    setIniciativa(String(base.iniciativa));
    setDeslocamento(base.deslocamento || '');
    setSentidos(base.sentidos || '');
    setFortitude(String(base.resistencias.fortitude));
    setReflexos(String(base.resistencias.reflexos));
    setVontade(String(base.resistencias.vontade));
    setAtrFor(base.atributos.for === null ? '—' : String(base.atributos.for));
    setAtrDes(base.atributos.des === null ? '—' : String(base.atributos.des));
    setAtrCon(base.atributos.con === null ? '—' : String(base.atributos.con));
    setAtrInt(base.atributos.int === null ? '—' : String(base.atributos.int));
    setAtrSab(base.atributos.sab === null ? '—' : String(base.atributos.sab));
    setAtrCar(base.atributos.car === null ? '—' : String(base.atributos.car));
    setAtaquesCorpoText((base.ataquesCorpoACorpo || []).map(formatarAtaqueMonstro).join('\n'));
    setAtaquesDistText((base.ataquesDistancia || []).map(formatarAtaqueMonstro).join('\n'));
    setPericiasText((base.pericias || []).join(', '));
    setHabilidades(base.habilidadesEspeciais ? [...base.habilidadesEspeciais] : []);
    setTesouro(base.tesouro || '');
    setDescricao(base.descricao || '');
    setCriadoEm(base.criadoEm || Date.now());
  }, [visivel, monstroInicial]);

  const handleAdicionarHabilidade = () => {
    setHabilidades((prev) => [...prev, { nome: '', descricao: '' }]);
  };

  const handleAtualizarHabilidade = (
    index: number,
    campo: 'nome' | 'descricao',
    valor: string
  ) => {
    setHabilidades((prev) =>
      prev.map((h, i) => (i === index ? { ...h, [campo]: valor } : h))
    );
  };

  const handleRemoverHabilidade = (index: number) => {
    setHabilidades((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConfirmar = async () => {
    if (salvando) return;
    setSalvando(true);
    try {
      const ndNum = Number(nd.replace(',', '.'));
      const ndFinal =
        nd.trim() !== '' && Number.isFinite(ndNum) ? ndNum : nd.trim() || 1;

      const monstroFinal = normalizarMonstro({
        id,
        nome: nome.trim() || 'Novo Monstro',
        nd: ndFinal,
        tipo: tipo.trim() || 'Monstro',
        dadosVida: dadosVida.trim(),
        tamanho: tamanho.trim() || 'Médio',
        tendencia: tendencia.trim(),
        pv: Math.max(1, parseInt(pv, 10) || 1),
        ca: Math.max(1, parseInt(ca, 10) || 10),
        iniciativa: parseInt(iniciativa, 10) || 0,
        deslocamento: deslocamento.trim(),
        sentidos: sentidos.trim(),
        resistencias: {
          fortitude: parseInt(fortitude, 10) || 0,
          reflexos: parseInt(reflexos, 10) || 0,
          vontade: parseInt(vontade, 10) || 0,
        },
        atributos: {
          for: atrFor.trim() === '—' || atrFor.trim() === '-' ? null : parseInt(atrFor, 10) || 10,
          des: atrDes.trim() === '—' || atrDes.trim() === '-' ? null : parseInt(atrDes, 10) || 10,
          con: atrCon.trim() === '—' || atrCon.trim() === '-' ? null : parseInt(atrCon, 10) || 10,
          int: atrInt.trim() === '—' || atrInt.trim() === '-' ? null : parseInt(atrInt, 10) || 10,
          sab: atrSab.trim() === '—' || atrSab.trim() === '-' ? null : parseInt(atrSab, 10) || 10,
          car: atrCar.trim() === '—' || atrCar.trim() === '-' ? null : parseInt(atrCar, 10) || 10,
        },
        ataquesCorpoACorpo: ataquesCorpoText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .map(normalizarEntradaAtaque),
        ataquesDistancia: ataquesDistText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .map(normalizarEntradaAtaque),
        pericias: periciasText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        habilidadesEspeciais: habilidades
          .map((h) => ({ nome: h.nome.trim(), descricao: h.descricao.trim() }))
          .filter((h) => h.nome || h.descricao),
        tesouro: tesouro.trim(),
        descricao: descricao.trim(),
        livroFonte: 'Criação do Mestre',
        customizado: true,
        criadoEm,
        atualizadoEm: Date.now(),
      });

      await onSalvar(monstroFinal);
      onFechar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={onFechar}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onFechar} style={styles.headerBtn}>
            <Text style={styles.headerBtnText}>Cancelar</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {monstroInicial ? 'Editar Monstro' : 'Novo Monstro'}
          </Text>
          <TouchableOpacity
            onPress={handleConfirmar}
            style={[styles.headerBtn, styles.headerBtnSave]}
            disabled={salvando}
          >
            <Text style={styles.headerBtnSaveText}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.sectionTitle}>Identificação</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Nome da Criatura</Text>
            <TextInput
              style={styles.input}
              value={nome}
              onChangeText={setNome}
              placeholder="Ex: Goblin Saqueador"
              placeholderTextColor={colors.placeholder}
            />

            <View style={styles.row}>
              <View style={styles.colSmall}>
                <Text style={styles.label}>ND</Text>
                <TextInput
                  style={styles.input}
                  value={nd}
                  onChangeText={setNd}
                  placeholder="1"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Tipo</Text>
                <TextInput
                  style={styles.input}
                  value={tipo}
                  onChangeText={setTipo}
                  placeholder="Ex: Animal, Humanoide, Monstro"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Dados de Vida / Nível</Text>
                <TextInput
                  style={styles.input}
                  value={dadosVida}
                  onChangeText={setDadosVida}
                  placeholder="Ex: Animal 4"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Tamanho</Text>
                <TextInput
                  style={styles.input}
                  value={tamanho}
                  onChangeText={setTamanho}
                  placeholder="Ex: Grande (comprido)"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Tendência</Text>
                <TextInput
                  style={styles.input}
                  value={tendencia}
                  onChangeText={setTendencia}
                  placeholder="Ex: Neutro"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Combate e Defesas</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.colFlex}>
                <Text style={styles.label}>PV</Text>
                <TextInput
                  style={styles.input}
                  value={pv}
                  onChangeText={setPv}
                  keyboardType="numeric"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>CA</Text>
                <TextInput
                  style={styles.input}
                  value={ca}
                  onChangeText={setCa}
                  keyboardType="numeric"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Iniciativa</Text>
                <TextInput
                  style={styles.input}
                  value={iniciativa}
                  onChangeText={setIniciativa}
                  keyboardType="numbers-and-punctuation"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Fortitude</Text>
                <TextInput
                  style={styles.input}
                  value={fortitude}
                  onChangeText={setFortitude}
                  keyboardType="numbers-and-punctuation"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Reflexos</Text>
                <TextInput
                  style={styles.input}
                  value={reflexos}
                  onChangeText={setReflexos}
                  keyboardType="numbers-and-punctuation"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
              <View style={styles.colFlex}>
                <Text style={styles.label}>Vontade</Text>
                <TextInput
                  style={styles.input}
                  value={vontade}
                  onChangeText={setVontade}
                  keyboardType="numbers-and-punctuation"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
            </View>

            <Text style={styles.label}>Deslocamento</Text>
            <TextInput
              style={styles.input}
              value={deslocamento}
              onChangeText={setDeslocamento}
              placeholder="Ex: 12m, escalar 12m"
              placeholderTextColor={colors.placeholder}
            />

            <Text style={styles.label}>Sentidos</Text>
            <TextInput
              style={styles.input}
              value={sentidos}
              onChangeText={setSentidos}
              placeholder="Ex: Percepção +2, visão na penumbra."
              placeholderTextColor={colors.placeholder}
            />
          </View>

          <Text style={styles.sectionTitle}>Atributos (Habilidades)</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              {[
                { label: 'FOR', val: atrFor, set: setAtrFor },
                { label: 'DES', val: atrDes, set: setAtrDes },
                { label: 'CON', val: atrCon, set: setAtrCon },
                { label: 'INT', val: atrInt, set: setAtrInt },
                { label: 'SAB', val: atrSab, set: setAtrSab },
                { label: 'CAR', val: atrCar, set: setAtrCar },
              ].map((item) => (
                <View key={item.label} style={styles.colFlex}>
                  <Text style={styles.label}>{item.label}</Text>
                  <TextInput
                    style={[styles.input, styles.inputCenter]}
                    value={item.val}
                    onChangeText={item.set}
                    keyboardType="numeric"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
              ))}
            </View>
          </View>

          <Text style={styles.sectionTitle}>Ataques e Perícias</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Ataques Corpo-a-Corpo (1 por linha)</Text>
            <TextInput
              style={[styles.input, styles.inputMultiline]}
              value={ataquesCorpoText}
              onChangeText={setAtaquesCorpoText}
              multiline
              placeholder="Ex: mordida +5 (1d8+4 mais veneno)"
              placeholderTextColor={colors.placeholder}
            />

            <Text style={styles.label}>Ataques à Distância (1 por linha)</Text>
            <TextInput
              style={[styles.input, styles.inputMultiline]}
              value={ataquesDistText}
              onChangeText={setAtaquesDistText}
              multiline
              placeholder="Ex: teia +5 toque (enredado)"
              placeholderTextColor={colors.placeholder}
            />

            <Text style={styles.label}>Perícias (separadas por vírgula)</Text>
            <TextInput
              style={styles.input}
              value={periciasText}
              onChangeText={setPericiasText}
              placeholder="Ex: Furtividade +10, Atletismo +6"
              placeholderTextColor={colors.placeholder}
            />
          </View>

          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Habilidades Especiais</Text>
            <TouchableOpacity
              style={styles.btnAddSmall}
              onPress={handleAdicionarHabilidade}
            >
              <Text style={styles.btnAddSmallText}>+ Adicionar</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.card}>
            {habilidades.length === 0 ? (
              <Text style={styles.emptyHint}>
                Nenhuma habilidade especial adicionada.
              </Text>
            ) : (
              habilidades.map((hab, idx) => (
                <View key={`hab_${idx}`} style={styles.habBox}>
                  <View style={styles.habHeader}>
                    <TextInput
                      style={[styles.input, styles.habNomeInput]}
                      value={hab.nome}
                      onChangeText={(v) => handleAtualizarHabilidade(idx, 'nome', v)}
                      placeholder="Nome (ex: Teia, Veneno)"
                      placeholderTextColor={colors.placeholder}
                    />
                    <TouchableOpacity
                      style={styles.habRemoveBtn}
                      onPress={() => handleRemoverHabilidade(idx)}
                    >
                      <Text style={styles.habRemoveText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={[styles.input, styles.inputMultiline]}
                    value={hab.descricao}
                    onChangeText={(v) => handleAtualizarHabilidade(idx, 'descricao', v)}
                    multiline
                    placeholder="Descrição mecânica da habilidade..."
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
              ))
            )}
          </View>

          <Text style={styles.sectionTitle}>Tesouro e Descrição</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Tesouro</Text>
            <TextInput
              style={styles.input}
              value={tesouro}
              onChangeText={setTesouro}
              placeholder="Ex: nenhum, padrão, dobro"
              placeholderTextColor={colors.placeholder}
            />

            <Text style={styles.label}>Descrição / Táticas</Text>
            <TextInput
              style={[styles.input, styles.inputLarge]}
              value={descricao}
              onChangeText={setDescricao}
              multiline
              placeholder="História, comportamento em combate e observações do mestre..."
              placeholderTextColor={colors.placeholder}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const criarEstilos = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.primaryDark,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitle: {
      flex: 1,
      textAlign: 'center',
      color: colors.white,
      fontSize: 16,
      fontWeight: '700',
      marginHorizontal: 8,
    },
    headerBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },
    headerBtnText: {
      color: colors.white,
      fontSize: 14,
      fontWeight: '600',
    },
    headerBtnSave: {
      backgroundColor: colors.gold,
    },
    headerBtnSaveText: {
      color: '#1F1A17',
      fontSize: 14,
      fontWeight: '800',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: 14,
      paddingBottom: 40,
      maxWidth: 820,
      width: '100%',
      alignSelf: 'center',
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
      marginBottom: 6,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.accentText,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginTop: 12,
      marginBottom: 6,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 8,
    },
    row: {
      flexDirection: 'row',
      gap: 8,
    },
    colFlex: {
      flex: 1,
    },
    colSmall: {
      width: 66,
    },
    label: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 3,
    },
    input: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: Platform.OS === 'web' ? 8 : 7,
      fontSize: 14,
      color: colors.text,
    },
    inputCenter: {
      textAlign: 'center',
    },
    inputMultiline: {
      minHeight: 56,
      textAlignVertical: 'top',
    },
    inputLarge: {
      minHeight: 110,
      textAlignVertical: 'top',
    },
    btnAddSmall: {
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
    },
    btnAddSmallText: {
      color: colors.white,
      fontSize: 12,
      fontWeight: '700',
    },
    emptyHint: {
      color: colors.textSecondary,
      fontSize: 13,
      fontStyle: 'italic',
    },
    habBox: {
      padding: 8,
      borderRadius: 8,
      backgroundColor: colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    habHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    habNomeInput: {
      flex: 1,
      fontWeight: '700',
    },
    habRemoveBtn: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.dangerBg,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    habRemoveText: {
      color: colors.dangerText,
      fontWeight: '700',
      fontSize: 13,
    },
  });
