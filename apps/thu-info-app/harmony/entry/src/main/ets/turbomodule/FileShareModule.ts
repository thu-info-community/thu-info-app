import systemShare from '@hms.collaboration.systemShare';
import utd from '@ohos.data.uniformTypeDescriptor';
import { util } from '@kit.ArkTS';
import { fileIo as fs, fileUri } from '@kit.CoreFileKit';
import { RNShareTurboModule } from '@react-native-ohos/react-native-share/src/main/ets/RNShareTurboModule';
import type { ShareOptions, ShareSingleResult } from '@react-native-ohos/react-native-share/src/main/ets/Types';

const PDF_PREFIX = 'data:application/pdf;base64,';

// RNShare 10.2.2 drops named files during normalization and has no ICS mapping.
// Keep its other methods and use HarmonyOS file URIs for the two app exports.
export class FileShareModule extends RNShareTurboModule {
  static readonly NAME = 'RNShare';

  async open(options: ShareOptions): Promise<ShareSingleResult> {
    const url = options.url;
    if (!url || options.urls || options.saveToFiles) return super.open(options);

    let path: string;
    let type: utd.UniformDataType;
    if (url.startsWith('file:///') && url.endsWith('.ics')) {
      path = url.slice('file://'.length);
      type = utd.UniformDataType.ICS;
    } else if (url.startsWith(PDF_PREFIX)) {
      path = await this.cachePDF(url.slice(PDF_PREFIX.length), options.filename);
      type = utd.UniformDataType.PDF;
    } else {
      return super.open(options);
    }

    const data = new systemShare.SharedData({
      utd: type,
      uri: fileUri.getUriFromPath(path),
      // "Save as" uses the title as the file name and adds the extension.
      title: path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')),
      description: options.title ?? options.subject,
    });
    const controller = new systemShare.ShareController(data);
    let finish!: (result: ShareSingleResult) => void;
    const result = new Promise<ShareSingleResult>((resolve) => {
      finish = resolve;
    });
    const dismiss = () => finish({ success: false, message: 'dismissed' });
    const complete = () => finish({ success: true, message: 'shared' });
    try {
      controller.on('dismiss', dismiss);
      controller.on('shareCompleted', complete);
      await controller.show(this.ctx.uiAbilityContext, {
        previewMode: systemShare.SharePreviewMode.DEFAULT,
        selectionMode: systemShare.SelectionMode.SINGLE,
      });
      return await result;
    } catch {
      throw new Error('Could not open the system share panel');
    } finally {
      controller.off('dismiss', dismiss);
      controller.off('shareCompleted', complete);
    }
  }

  private async cachePDF(base64: string, filename?: string): Promise<string> {
    const name = filename?.replace(/[/\\:*?"<>|]/g, '_').replace(/\.pdf$/i, '') || 'invoice';
    const path = `${this.ctx.uiAbilityContext.cacheDir}/${name}.pdf`;
    try {
      const bytes = await new util.Base64Helper().decode(base64);
      const file = await fs.open(path, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
      try {
        const written = await fs.write(file.fd, bytes.buffer);
        if (!written || written !== bytes.byteLength) throw new Error('Incomplete PDF');
      } finally {
        await fs.close(file);
      }
    } catch {
      // Never forward an invoice path or contents through a native error.
      throw new Error('Could not prepare the invoice PDF');
    }
    return path;
  }
}
