import { isIosSafari, type NavigatorLike } from './platform';

export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

interface ShareNavigator extends NavigatorLike {
  canShare?: (data: { files: File[] }) => boolean;
  share?: (data: { files: File[]; title?: string }) => Promise<void>;
}

// iOS has no download folder for web apps (and none at all in the installed app);
// its share sheet offers "In Dateien sichern". Must run synchronously inside the tap.
function wantsShareSheet(nav: ShareNavigator, file: File): boolean {
  const ios = isIosSafari(nav) || (/iPhone|iPad|iPod/.test(nav.userAgent) && nav.standalone === true);
  return ios && typeof nav.share === 'function' && nav.canShare?.({ files: [file] }) === true;
}

export async function saveTextFile(
  name: string,
  text: string,
  // Inside an open modal dialog the rest of the page is inert, so the link belongs into the dialog.
  container: HTMLElement = document.body,
  nav: ShareNavigator = navigator,
): Promise<SaveResult> {
  const file = new File([text], name, { type: 'application/json' });
  if (wantsShareSheet(nav, file)) {
    try {
      await nav.share!({ files: [file], title: name });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  const link = container.ownerDocument.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  container.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
