import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة بيانات الملف.'));
    reader.readAsDataURL(blob);
  });
}

function sanitizeFilename(name: string): string {
  const cleaned = String(name || 'document')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  return cleaned || 'document';
}

export async function shareDocumentFile(params: {
  blob: Blob;
  filename: string;
  mime: string;
  title: string;
  text: string;
}): Promise<{ ok: boolean; notice: string }> {
  const safeName = sanitizeFilename(params.filename);

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(params.blob);
    const cacheName = `${Date.now()}_${safeName}`;
    const saved = await Filesystem.writeFile({
      path: cacheName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: params.title,
      text: params.text,
      files: [saved.uri],
      dialogTitle: 'مشاركة المستند عبر واتساب أو تطبيق آخر',
    });
    return { ok: true, notice: 'تم فتح نافذة المشاركة بالهاتف.' };
  }

  try {
    const file = new File([params.blob], safeName, { type: params.mime });
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: params.title,
        text: params.text,
      });
      return { ok: true, notice: 'تمت مشاركة الملف بنجاح.' };
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({
        title: params.title,
        text: params.text,
      });
      return { ok: true, notice: 'تمت المشاركة بنجاح.' };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, notice: '' };
    }
  }

  // Desktop browser fallback: download file cleanly
  const dl = await downloadDocumentFile(params.blob, safeName);
  return {
    ok: dl.ok,
    notice:
      'تم تنزيل الملف على جهازك — في تطبيق الموبايل تفتح نافذة المشاركة لإرسال الملف مباشرة عبر واتساب.',
  };
}

export async function downloadDocumentFile(
  blob: Blob,
  filename: string
): Promise<{ ok: boolean; notice: string }> {
  const safeName = sanitizeFilename(filename);

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    try {
      const targetName = `CLIENIX_${Date.now()}_${safeName}`;
      await Filesystem.writeFile({
        path: `CLIENIX/${targetName}`,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });
      return { ok: true, notice: `تم حفظ الملف في مجلد المستندات (Documents/CLIENIX): ${targetName}` };
    } catch {
      // Fallback on strict Android scoped storage: cache + share/save sheet
      const saved = await Filesystem.writeFile({
        path: `${Date.now()}_${safeName}`,
        data: base64,
        directory: Directory.Cache,
      });
      await Share.share({
        title: safeName,
        files: [saved.uri],
        dialogTitle: 'حفظ أو فتح المستند',
      });
      return { ok: true, notice: 'اختر حفظ أو فتح الملف من القائمة.' };
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { ok: true, notice: `بدأ تنزيل الملف: ${safeName}` };
}
