import { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement: new (
          options: {
            pageLanguage: string;
            autoDisplay?: boolean;
          },
          elementId: string
        ) => unknown;
      };
    };
  }
}

const SCRIPT_ID = 'google-translate-element-script';

export function GoogleTranslate() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = document.getElementById('google_translate_element');
    if (!container) return;

    const initWidget = () => {
      if (!window.google?.translate?.TranslateElement) return;
      if (container.childElementCount > 0) return;
      new window.google.translate.TranslateElement(
        {
          pageLanguage: 'en',
          autoDisplay: false,
        },
        'google_translate_element'
      );
    };

    window.googleTranslateElementInit = initWidget;

    if (window.google?.translate?.TranslateElement) {
      initWidget();
      return;
    }

    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('error', () => setFailed(true), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onerror = () => setFailed(true);
    document.body.appendChild(script);
  }, []);

  if (failed) {
    return null;
  }

  return (
    <div
      className="notranslate flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 hover:border-slate-300 transition-colors shrink-0 min-h-[34px]"
      translate="no"
      title="Translate page language"
    >
      <Languages className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <div id="google_translate_element" className="gt-widget-host min-w-[74px] sm:min-w-[96px]" />
    </div>
  );
}
