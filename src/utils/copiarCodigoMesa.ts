import { Alert, Platform, Share } from 'react-native';

export type ResultadoCopiaCodigo = 'copiado' | 'compartilhado' | 'alerta' | 'vazio';

/**
 * Copia ou compartilha o código de convite da mesa em todas as plataformas:
 * - Web / Electron Desktop: `navigator.clipboard.writeText` com fallback para `execCommand('copy')` e `Alert`.
 * - Mobile (Android / iOS): folha nativa `Share.share` (permite copiar ou enviar por WhatsApp/Discord)
 *   com fallback automático para `Alert.alert`.
 */
export async function copiarOuCompartilharCodigoMesa(
  codigo: string | null | undefined,
  nomeMesa?: string
): Promise<ResultadoCopiaCodigo> {
  const codigoLimpo = typeof codigo === 'string' ? codigo.trim() : '';
  if (!codigoLimpo) {
    return 'vazio';
  }

  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codigoLimpo);
        return 'copiado';
      }
    } catch {
      // Tenta fallback via textarea abaixo
    }

    try {
      if (typeof document !== 'undefined') {
        const el = document.createElement('textarea');
        el.value = codigoLimpo;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(el);
        if (ok) {
          return 'copiado';
        }
      }
    } catch {
      // Fallback para Alert abaixo
    }

    Alert.alert(
      'Código de Convite da Mesa',
      `Compartilhe este código com seus jogadores:\n\n${codigoLimpo}`
    );
    return 'alerta';
  }

  // Mobile (Android / iOS): abre compartilhamento nativo (inclui opção "Copiar" do sistema)
  const mensagem = nomeMesa?.trim()
    ? `Entre na minha mesa de Tormenta RPG "${nomeMesa.trim()}" usando o código: ${codigoLimpo}`
    : `Código de convite da mesa de Tormenta RPG: ${codigoLimpo}`;

  try {
    await Share.share({
      title: 'Código de Convite da Mesa',
      message: mensagem,
    });
    return 'compartilhado';
  } catch {
    Alert.alert(
      'Código de Convite da Mesa',
      `Compartilhe este código com seus jogadores:\n\n${codigoLimpo}`
    );
    return 'alerta';
  }
}
