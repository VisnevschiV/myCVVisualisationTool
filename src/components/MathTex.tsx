import { useMemo } from 'react';
import katex from 'katex';

interface MathTexProps {
  tex: string;
  display?: boolean;
  className?: string;
  alt?: string;
}

/** Produce clean readable fallback text for aria-label / screen readers / heading extraction */
function texToReadable(tex: string): string {
  return tex
    .replace(/\\textcolor\{[^}]+\}\{([^}]*)\}/g, '$1')
    .replace(/\\boxed\{([^}]*)\}/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\{([^}]*)\}/g, '$1')
    .replace(/\\bar\{([^}]*)\}/g, '$1-bar')
    .replace(/\\hat\{([^}]*)\}/g, '$1-hat')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\top/g, 'ᵀ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\rho/g, 'ρ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\mu/g, 'μ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\approx/g, '≈')
    .replace(/\\implies/g, '⇒')
    .replace(/\\longmapsto/g, '↦')
    .replace(/\\sim/g, '~')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\infty/g, '∞')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function MathTex({ tex, display = false, className = '', alt }: MathTexProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex, display]);

  const label = alt ?? texToReadable(tex);

  if (display) {
    return (
      <div
        role="math"
        aria-label={label}
        className={`overflow-x-auto py-1 ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      role="math"
      aria-label={label}
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
