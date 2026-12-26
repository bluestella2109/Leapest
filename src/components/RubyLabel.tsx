import React from 'react';

interface RubyLabelProps {
  /** Primary Japanese text (main label) */
  jp: React.ReactNode;
  /** Secondary English ruby text displayed softly above the Japanese label */
  en: string;
  /** Horizontal alignment inside the inline ruby stack */
  align?: 'start' | 'center' | 'end';
  /** Extra classes for the outer <ruby> element */
  className?: string;
  /** Extra classes for the Japanese main text */
  jpClassName?: string;
  /** Extra classes for the English ruby text */
  enClassName?: string;
}

/**
 * Semantic <ruby> helper that renders Japanese as the primary readable label
 * with subtle English ruby text floating right above it.
 */
export const RubyLabel: React.FC<RubyLabelProps> = ({
  jp,
  en,
  align = 'start',
  className = '',
  jpClassName = '',
  enClassName = '',
}) => {
  const alignClass =
    align === 'center'
      ? 'leapest-ruby-center'
      : align === 'end'
      ? 'leapest-ruby-end'
      : 'leapest-ruby-start';

  return (
    <ruby className={`leapest-ruby ${alignClass} ${className}`}>
      <span className={`leapest-rb ${jpClassName}`}>{jp}</span>
      <rt className={`leapest-rt ${enClassName}`}>{en}</rt>
    </ruby>
  );
};
