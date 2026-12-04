import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
let Platform: any = { OS: typeof window !== 'undefined' ? 'web' : 'node' };
let Share: any = { share: async () => ({ action: 'dismissedAction' }) };
try {
  const rn = require('react-native');
  if (rn.Platform) Platform = rn.Platform;
  if (rn.Share) Share = rn.Share;
} catch {
  // Ambiente Node / Testes
}
import {
  FichaPersonagem,
  criarPericiasPadrao,
  garantirPericiasPadrao,
  gerarId,
  obterClassesFicha,
  calcularNivelTotal,
  formatarResumoClasses,
  normalizarFicha,
} from '../models/ficha';
import { gerarHtmlFichaPdf } from './fichaPdfGenerator';
import { VERSAO_ATUAL } from '../utils/updateChecker';

export { normalizarFicha };

const STORAGE_KEY = '@tormenta_rpg:fichas_v1';
const USER_CACHE_PREFIX = '@tormenta_rpg:fichas_user_';

/**
 * Salva as fichas no cache exclusivo do usuário autenticado (isolamento por conta)
 */
export async function armazenarCacheUsuario(
  userId: string,
  fichas: FichaPersonagem[]
): Promise<void> {
  if (!userId) return;
  try {
    const normalizadas = fichas.map((f) => normalizarFicha({ ...f, userId }));
    await AsyncStorage.setItem(`${USER_CACHE_PREFIX}${userId}`, JSON.stringify(normalizadas));
  } catch (err) {
    console.warn('Erro ao salvar cache isolado do usuário:', err);
  }
}

/**
 * Carrega as fichas do cache exclusivo do usuário autenticado
 */
export async function carregarCacheUsuario(userId: string): Promise<FichaPersonagem[]> {
  if (!userId) return [];
  try {
    const json = await AsyncStorage.getItem(`${USER_CACHE_PREFIX}${userId}`);
    if (!json) return [];
    const parsed = JSON.parse(json) as FichaPersonagem[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizarFicha)
      .sort((a, b) => (b.updatedAt || b.atualizadoEm || 0) - (a.updatedAt || a.atualizadoEm || 0));
  } catch (err) {
    console.warn('Erro ao carregar cache do usuário:', err);
    return [];
  }
}

/**
 * Limpa com segurança as fichas ativas da sessão local ao deslogar.
 * Se o userId for informado, preserva as fichas no cache dele antes de limpar o espaço compartilhado,
 * garantindo que um próximo usuário NÃO receba as fichas do usuário anterior.
 */
export async function limparFichasAtivasAoDeslogar(userIdDeslogado?: string): Promise<void> {
  try {
    if (userIdDeslogado) {
      const ativas = await carregarFichasLocais();
      if (ativas.length > 0) {
        await armazenarCacheUsuario(userIdDeslogado, ativas);
      }
    }
    // Esvazia as fichas ativas locais da máquina
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([]));
  } catch (err) {
    console.warn('Erro ao limpar fichas ativas no logout:', err);
  }
}

export interface EnvelopeExportacaoFicha {
  tipoArquivo: 'TORMENTA_RPG_FICHA';
  versaoApp: string;
  exportadoEm: string;
  ficha: FichaPersonagem;
}

export interface EnvelopeBackupCompleto {
  tipoArquivo: 'TORMENTA_RPG_BACKUP_COMPLETO';
  versaoApp: string;
  exportadoEm: string;
  totalFichas: number;
  fichas: FichaPersonagem[];
}

export async function carregarFichasLocais(): Promise<FichaPersonagem[]> {
  try {
    const json = await AsyncStorage.getItem(STORAGE_KEY);
    if (!json) return [];
    const parsed = JSON.parse(json) as FichaPersonagem[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizarFicha)
      .sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
  } catch (e) {
    console.warn('Erro ao carregar fichas locais:', e);
    return [];
  }
}

export async function salvarFichaLocal(ficha: FichaPersonagem): Promise<FichaPersonagem[]> {
  const atuais = await carregarFichasLocais();
  const agora = Date.now();
  const atualizada = normalizarFicha({
    ...ficha,
    atualizadoEm: agora,
    updatedAt: agora,
  });
  const index = atuais.findIndex((item) => item.id === atualizada.id);
  let novaLista: FichaPersonagem[];
  if (index >= 0) {
    novaLista = [...atuais];
    novaLista[index] = atualizada;
  } else {
    novaLista = [atualizada, ...atuais];
  }
  novaLista.sort((a, b) => (b.updatedAt || b.atualizadoEm || 0) - (a.updatedAt || a.atualizadoEm || 0));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(novaLista));
  return novaLista;
}

export async function salvarListaFichasLocais(fichas: FichaPersonagem[]): Promise<FichaPersonagem[]> {
  const normalizadas = fichas
    .map(normalizarFicha)
    .sort((a, b) => (b.updatedAt || b.atualizadoEm || 0) - (a.updatedAt || a.atualizadoEm || 0));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(normalizadas));
  return normalizadas;
}

export async function excluirFichaLocal(fichaId: string): Promise<FichaPersonagem[]> {
  const atuais = await carregarFichasLocais();
  const filtrada = atuais.filter((item) => item.id !== fichaId);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(filtrada));
  return filtrada;
}

export function gerarSlugNome(nome?: string): string {
  return (nome || 'personagem')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/^_+|_+$/g, '') || 'personagem';
}

/**
 * 1. SALVAR PDF LOCALMENTE NO APARELHO / DESKTOP
 */
export async function salvarPdfNoAparelho(ficha: FichaPersonagem): Promise<boolean> {
  const html = gerarHtmlFichaPdf(ficha);

  // No ambiente Web / Desktop Windows
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const janela = window.open('', '_blank');
    if (janela) {
      janela.opener = null;
      janela.document.write(html);
      janela.document.close();
      janela.focus();
      setTimeout(() => {
        janela.print();
      }, 400);
      return true;
    }
  }

  const slug = gerarSlugNome(ficha.nomePersonagem || 'personagem');
  const nomeArquivo = `ficha_tormenta_${slug}_${Date.now()}`;

  const resultado = await Print.printToFileAsync({
    html,
    base64: true,
  });

  if (!resultado.base64) {
    throw new Error('Não foi possível gerar os dados do PDF.');
  }

  // No Android, usa StorageAccessFramework para o usuário escolher a pasta de destino
  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    const permissao = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permissao.granted) {
      return false;
    }

    const safUri = await FileSystem.StorageAccessFramework.createFileAsync(
      permissao.directoryUri,
      nomeArquivo,
      'application/pdf'
    );

    await FileSystem.writeAsStringAsync(safUri, resultado.base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return true;
  }

  // Fallback (iOS ou SAF indisponível)
  const diretorio = FileSystem.documentDirectory || FileSystem.cacheDirectory;
  if (diretorio) {
    const fileUri = `${diretorio}${nomeArquivo}.pdf`;
    await FileSystem.writeAsStringAsync(fileUri, resultado.base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/pdf',
      dialogTitle: `Salvar PDF - ${ficha.nomePersonagem || 'Personagem'}`,
      UTI: 'com.adobe.pdf',
    });
    return true;
  }

  return false;
}

/**
 * 2. SALVAR JSON LOCALMENTE NO APARELHO / DESKTOP
 */
export async function salvarJsonNoAparelho(ficha: FichaPersonagem): Promise<boolean> {
  const payload: EnvelopeExportacaoFicha = {
    tipoArquivo: 'TORMENTA_RPG_FICHA',
    versaoApp: VERSAO_ATUAL,
    exportadoEm: new Date().toISOString(),
    ficha: normalizarFicha(ficha),
  };

  const conteudoJson = JSON.stringify(payload, null, 2);
  const slug = gerarSlugNome(ficha.nomePersonagem || 'personagem');
  const nomeArquivo = `ficha_tormenta_${slug}_${Date.now()}`;

  // No ambiente Web / Desktop Windows: download direto do arquivo .json
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([conteudoJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${nomeArquivo}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  }

  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    const permissao = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permissao.granted) {
      return false;
    }

    const safUri = await FileSystem.StorageAccessFramework.createFileAsync(
      permissao.directoryUri,
      nomeArquivo,
      'application/json'
    );

    await FileSystem.writeAsStringAsync(safUri, conteudoJson, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    return true;
  }

  const diretorio = FileSystem.documentDirectory || FileSystem.cacheDirectory;
  if (diretorio) {
    const fileUri = `${diretorio}${nomeArquivo}.json`;
    await FileSystem.writeAsStringAsync(fileUri, conteudoJson, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: `Salvar JSON - ${ficha.nomePersonagem || 'Personagem'}`,
      UTI: 'public.json',
    });
    return true;
  }

  return false;
}

/**
 * 2.1 EXPORTAR BACKUP COMPLETO (.JSON) DE TODAS AS FICHAS LOCAIS
 */
export async function exportarBackupCompletoLocal(): Promise<boolean> {
  const fichas = await carregarFichasLocais();
  const payload: EnvelopeBackupCompleto = {
    tipoArquivo: 'TORMENTA_RPG_BACKUP_COMPLETO',
    versaoApp: VERSAO_ATUAL,
    exportadoEm: new Date().toISOString(),
    totalFichas: fichas.length,
    fichas,
  };

  const conteudoJson = JSON.stringify(payload, null, 2);
  const dataFormatada = new Date().toISOString().replace(/[:.]/g, '-');
  const nomeArquivo = `backup_fichas_tormenta_rpg_${dataFormatada}`;

  // No Web / Desktop Windows
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([conteudoJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${nomeArquivo}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  }

  // No Android usando SAF
  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    const permissao = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permissao.granted) {
      return false;
    }

    const safUri = await FileSystem.StorageAccessFramework.createFileAsync(
      permissao.directoryUri,
      nomeArquivo,
      'application/json'
    );

    await FileSystem.writeAsStringAsync(safUri, conteudoJson, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    return true;
  }

  // Fallback com Sharing nativo
  const diretorio = FileSystem.documentDirectory || FileSystem.cacheDirectory;
  if (diretorio) {
    const fileUri = `${diretorio}${nomeArquivo}.json`;
    await FileSystem.writeAsStringAsync(fileUri, conteudoJson, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: 'Exportar Backup Completo de Fichas',
      UTI: 'public.json',
    });
    return true;
  }

  return false;
}

/**
 * 3. COMPARTILHAR PDF
 */
export async function compartilharPdf(ficha: FichaPersonagem): Promise<void> {
  const html = gerarHtmlFichaPdf(ficha);

  if (Platform.OS === 'web') {
    await salvarPdfNoAparelho(ficha);
    return;
  }

  const slug = gerarSlugNome(ficha.nomePersonagem || 'personagem');
  const resultado = await Print.printToFileAsync({
    html,
    base64: true,
  });

  const diretorio = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!diretorio || !resultado.base64) {
    throw new Error('Falha ao processar o arquivo PDF temporário.');
  }

  const randomSuffix = Math.random().toString(36).substring(2, 7);
  const nomeArquivo = `ficha_tormenta_${slug}_${Date.now()}_${randomSuffix}.pdf`;
  const destinoUri = `${diretorio}${nomeArquivo}`;

  await FileSystem.writeAsStringAsync(destinoUri, resultado.base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const podeCompartilhar = await Sharing.isAvailableAsync();
  if (podeCompartilhar) {
    await Sharing.shareAsync(destinoUri, {
      mimeType: 'application/pdf',
      dialogTitle: `Compartilhar Ficha (PDF) - ${ficha.nomePersonagem || 'Personagem'}`,
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}

/**
 * 4. COMPARTILHAR JSON
 */
export async function compartilharJson(ficha: FichaPersonagem): Promise<void> {
  if (Platform.OS === 'web') {
    await salvarJsonNoAparelho(ficha);
    return;
  }

  const payload: EnvelopeExportacaoFicha = {
    tipoArquivo: 'TORMENTA_RPG_FICHA',
    versaoApp: VERSAO_ATUAL,
    exportadoEm: new Date().toISOString(),
    ficha: normalizarFicha(ficha),
  };

  const conteudoJson = JSON.stringify(payload, null, 2);
  const slug = gerarSlugNome(ficha.nomePersonagem || 'personagem');
  const diretorio = FileSystem.cacheDirectory || FileSystem.documentDirectory;

  if (diretorio) {
    const randomSuffix = Math.random().toString(36).substring(2, 7);
    const nomeArquivo = `ficha_tormenta_${slug}_${Date.now()}_${randomSuffix}.json`;
    const fileUri = `${diretorio}${nomeArquivo}`;

    await FileSystem.writeAsStringAsync(fileUri, conteudoJson, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    const podeCompartilhar = await Sharing.isAvailableAsync();
    if (podeCompartilhar) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/json',
        dialogTitle: `Compartilhar Ficha (JSON) - ${ficha.nomePersonagem || 'Personagem'}`,
        UTI: 'public.json',
      });
      return;
    }
  }

  await Share.share({
    title: `Ficha Tormenta RPG - ${ficha.nomePersonagem || 'Personagem'}`,
    message: conteudoJson,
  });
}

/**
 * 5. IMPRESSÃO DIRETA
 */
export async function imprimirFichaDireto(ficha: FichaPersonagem): Promise<void> {
  const html = gerarHtmlFichaPdf(ficha);

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const janela = window.open('', '_blank');
    if (janela) {
      janela.opener = null;
      janela.document.write(html);
      janela.document.close();
      janela.focus();
      setTimeout(() => {
        janela.print();
      }, 400);
      return;
    }
  }

  await Print.printAsync({ html });
}

export const exportarFichaArquivoPdf = compartilharPdf;
export const exportarFichaArquivoJson = compartilharJson;

/**
 * 6. IMPORTAR FICHA JSON
 */
export async function importarFichaArquivoJson(): Promise<{
  lista: FichaPersonagem[];
  fichaImportada: FichaPersonagem;
} | null> {
  // No ambiente Web / Desktop Windows: seletor de arquivo nativo do navegador/Electron
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      document.body.appendChild(input);

      input.onchange = async (e: any) => {
        const file = e.target.files?.[0];
        document.body.removeChild(input);
        if (!file) {
          return resolve(null);
        }

        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const conteudo = reader.result as string;
            const parsed = JSON.parse(conteudo);

            let dadosFicha: any;
            if (parsed.tipoArquivo === 'TORMENTA_RPG_FICHA' && parsed.ficha) {
              dadosFicha = parsed.ficha;
            } else if (parsed.nomePersonagem !== undefined || parsed.forca !== undefined) {
              dadosFicha = parsed;
            } else {
              throw new Error('O arquivo JSON não corresponde à estrutura de uma ficha do Tormenta RPG.');
            }

            const nomeCandidato =
              typeof dadosFicha.nomePersonagem === 'string' && dadosFicha.nomePersonagem.trim()
                ? dadosFicha.nomePersonagem.trim()
                : 'Personagem Importado';

            const fichaImportada: FichaPersonagem = normalizarFicha({
              ...dadosFicha,
              id: gerarId(),
              atualizadoEm: Date.now(),
              nomePersonagem: nomeCandidato,
            });

            const lista = await salvarFichaLocal(fichaImportada);
            resolve({ lista, fichaImportada });
          } catch (err) {
            reject(err);
          }
        };

        reader.onerror = () => {
          reject(new Error('Falha ao ler o arquivo selecionado.'));
        };

        reader.readAsText(file, 'UTF-8');
      };

      input.click();
    });
  }

  const resultado = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/json', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (resultado.canceled || !resultado.assets || resultado.assets.length === 0) {
    return null;
  }

  const arquivo = resultado.assets[0];

  if (arquivo.name && !arquivo.name.toLowerCase().endsWith('.json')) {
    throw new Error('Apenas arquivos no formato .json são aceitos para importação de ficha.');
  }

  const conteudo = await FileSystem.readAsStringAsync(arquivo.uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  let parsed: any;
  try {
    parsed = JSON.parse(conteudo);
  } catch {
    throw new Error('O arquivo selecionado não contém um JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Formato do arquivo de ficha inválido.');
  }

  let dadosFicha: any;
  if (parsed.tipoArquivo === 'TORMENTA_RPG_FICHA' && parsed.ficha) {
    dadosFicha = parsed.ficha;
  } else if (parsed.nomePersonagem !== undefined || parsed.forca !== undefined) {
    dadosFicha = parsed;
  } else {
    throw new Error('O arquivo JSON não corresponde à estrutura de uma ficha do Tormenta RPG.');
  }

  const nomeCandidato =
    typeof dadosFicha.nomePersonagem === 'string' && dadosFicha.nomePersonagem.trim()
      ? dadosFicha.nomePersonagem.trim()
      : 'Personagem Importado';

  const fichaImportada: FichaPersonagem = normalizarFicha({
    ...dadosFicha,
    id: gerarId(),
    atualizadoEm: Date.now(),
    nomePersonagem: nomeCandidato,
  });

  const lista = await salvarFichaLocal(fichaImportada);
  return { lista, fichaImportada };
}
