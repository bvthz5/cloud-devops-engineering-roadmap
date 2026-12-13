import { useMemo, useRef, useEffect } from 'react';
import { renderMarkdown, renderInlineMarkdown } from '../utils/markdown';

interface MarkdownContentProps {
  markdown: string;
  inline?: boolean;
  className?: string;
}

export function MarkdownContent({ markdown, inline = false, className = '' }: MarkdownContentProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    return inline ? renderInlineMarkdown(markdown) : renderMarkdown(markdown);
  }, [markdown, inline]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || inline) return;

    const handleClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a') as HTMLAnchorElement | null;
      if (anchor) {
        const rawHref = anchor.getAttribute('href') || '';
        if (rawHref.startsWith('#') && !rawHref.startsWith('#/')) {
          e.preventDefault();
          const rawId = rawHref.slice(1);
          if (rawId) {
            let decodedId = rawId;
            try {
              decodedId = decodeURIComponent(rawId);
            } catch {
              // keep rawId
            }
            const headingEl =
              document.getElementById(decodedId) ||
              document.getElementById(decodedId.toLowerCase());
            if (headingEl) {
              headingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
          return;
        }
        if (rawHref.startsWith('#/')) {
          e.preventDefault();
          if (window.location.hash === rawHref) {
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          } else {
            window.location.hash = rawHref;
          }
          return;
        }
      }

      const btn = target?.closest('.code-copy-btn') as HTMLButtonElement | null;
      if (!btn) return;
      const encoded = btn.getAttribute('data-copy-code');
      if (!encoded) return;
      try {
        await navigator.clipboard.writeText(decodeURIComponent(encoded));
        const original = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => {
          btn.textContent = original || 'Copy';
        }, 1400);
      } catch {
        // clipboard fallback ignored
      }
    };

    el.addEventListener('click', handleClick);
    return () => el.removeEventListener('click', handleClick);
  }, [html, inline]);

  if (inline) {
    return (
      <span
        key={html}
        className={className}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <div
      key={html}
      ref={containerRef}
      className={`prose-qa ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
