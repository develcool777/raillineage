import { Color, expression, type Formatted, type FormattedSection, latest } from '@maplibre/maplibre-gl-style-spec';

/**
 * A label as MapLibre writes it, read by the spec's own entry for a label's text: its sections, each
 * with its text and how it is written, the empty ones left out.
 *
 * @param field - The label layer's `text-field`.
 * @param properties - The feature's properties.
 * @returns The label's sections.
 */
export const labelSections = (field: unknown, properties: Record<string, unknown>): FormattedSection[] => {
  // The spec's JSON is typed loosely.
  const parsed = expression.createExpression(field, latest.layout_symbol['text-field'] as never);
  if (parsed.result !== 'success') throw new Error('the label is not an expression MapLibre reads');
  const formatted = parsed.value.evaluate({ zoom: 14 }, { type: 1, properties } as never) as Formatted;
  return formatted.sections.filter(section => section.text !== '');
};

/**
 * How a label's sections are written: the text of each, its font, its size and its colour.
 *
 * @param sections - The sections.
 * @returns Each one's text, font (`''` for the layer's), scale and colour (`''` for the layer's).
 */
export const sectionLooks = (sections: FormattedSection[]): [string, string, number, string][] =>
  sections.map(section => [section.text, section.fontStack ?? '', section.scale ?? 1, section.textColor?.toString() ?? '']);

/**
 * A colour as MapLibre reads it, written back out.
 *
 * @param css - The colour, as CSS writes it.
 * @returns It, as MapLibre writes it.
 */
export const mapColor = (css: string): string => Color.parse(css)?.toString() ?? '';
