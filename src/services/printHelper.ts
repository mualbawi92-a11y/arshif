/**
 * مساعد الطباعة الموحد لضمان جاهزية الصور وتحميلها بالكامل قبل فتح نافذة طابعات النظام
 */
export async function triggerBrowserPrintWhenReady(pages: string[] = []): Promise<void> {
  if (typeof window === 'undefined') return;

  // انتظر تحميل وفك تشفير جميع الصور لضمان عدم ظهور صفحة بيضاء عند فتح معاينة الطابعات
  if (pages.length > 0) {
    await Promise.all(
      pages.map(
        (src) =>
          new Promise<void>((resolve) => {
            if (!src) {
              resolve();
              return;
            }
            const img = new Image();
            let settled = false;
            const done = () => {
              if (!settled) {
                settled = true;
                resolve();
              }
            };
            const timer = setTimeout(done, 2500);
            img.onload = async () => {
              try {
                if (typeof img.decode === 'function') {
                  await img.decode();
                }
              } catch {}
              clearTimeout(timer);
              done();
            };
            img.onerror = () => {
              clearTimeout(timer);
              done();
            };
            img.src = src;
          })
      )
    );
  }

  // امنح المتصفح دورتي رسم DOM لظهور طبقة print-only قبل الطباعة
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

  try {
    window.focus();
  } catch {}
  window.print();
}
