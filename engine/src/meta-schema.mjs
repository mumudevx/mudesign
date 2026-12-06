// meta.json schema for UI examples, and a dependency-free validator for it.
// The same schema is published as engine/schema/meta.schema.json for editors.

export const EXAMPLE_TYPES = ['typography-pairs', 'palettes', 'components', 'sections', 'pages', 'motion'];
export const TAG_FACETS = ['style', 'industry', 'tone', 'density'];

export const META_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://mudesign.dev/schema/meta.schema.json',
  title: 'mudesign UI example metadata',
  type: 'object',
  required: ['type', 'name', 'tags', 'when_to_use', 'when_not_to_use'],
  additionalProperties: false,
  properties: {
    $schema: { type: 'string' },
    type: { enum: EXAMPLE_TYPES, description: 'Example category; must match the folder it lives in.' },
    name: { type: 'string', minLength: 3, maxLength: 80, description: 'Human readable name.' },
    summary: { type: 'string', maxLength: 240, description: 'One sentence on what it is.' },
    tags: {
      type: 'object',
      additionalProperties: false,
      description: 'Facets used for filtering. Lowercase, short, reusable words.',
      properties: Object.fromEntries(
        TAG_FACETS.map((f) => [f, { type: 'array', items: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]*$' }, uniqueItems: true }])
      ),
    },
    when_to_use: { type: 'string', minLength: 10, description: 'Situations where this is a good fit.' },
    when_not_to_use: { type: 'string', minLength: 10, description: 'Situations where it is a poor fit, and what to use instead.' },
    notes: { type: 'string', description: 'Implementation and design notes worth knowing before reusing it.' },
    stack: { type: 'array', items: { enum: ['html', 'css', 'tailwind', 'vue', 'astro', 'motion'] }, uniqueItems: true },
    code: { type: 'string', description: 'Main code file name inside the example folder. Defaults to example.html.' },
    screenshot: { type: 'string', description: 'Screenshot file name inside the example folder, if any.' },
    source: { type: 'string', description: '"original" or an attribution for where the idea came from. Never copied code.' },
    license: { type: 'string' },
  },
};

const isStr = (v) => typeof v === 'string';

/** Returns a list of human-readable error strings; empty means valid. */
export function validateMeta(meta, { folderType } = {}) {
  const errors = [];
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return ['meta.json must be a JSON object'];
  const allowed = new Set(Object.keys(META_SCHEMA.properties));
  for (const k of Object.keys(meta)) if (!allowed.has(k)) errors.push(`unknown field "${k}"`);
  for (const k of META_SCHEMA.required) if (meta[k] === undefined) errors.push(`missing required field "${k}"`);
  if (meta.type !== undefined && !EXAMPLE_TYPES.includes(meta.type))
    errors.push(`"type" must be one of ${EXAMPLE_TYPES.join(', ')} (got "${meta.type}")`);
  if (folderType && meta.type && meta.type !== folderType)
    errors.push(`"type" is "${meta.type}" but the example lives in examples/${folderType}/`);
  if (meta.name !== undefined && (!isStr(meta.name) || meta.name.length < 3 || meta.name.length > 80))
    errors.push('"name" must be a string of 3 to 80 characters');
  if (meta.summary !== undefined && (!isStr(meta.summary) || meta.summary.length > 240))
    errors.push('"summary" must be a string of at most 240 characters');
  for (const k of ['when_to_use', 'when_not_to_use'])
    if (meta[k] !== undefined && (!isStr(meta[k]) || meta[k].trim().length < 10)) errors.push(`"${k}" must be a sentence (10+ characters)`);
  for (const k of ['notes', 'code', 'screenshot', 'source', 'license'])
    if (meta[k] !== undefined && !isStr(meta[k])) errors.push(`"${k}" must be a string`);
  if (meta.tags !== undefined) {
    if (!meta.tags || typeof meta.tags !== 'object' || Array.isArray(meta.tags)) errors.push('"tags" must be an object of facet -> string[]');
    else {
      let count = 0;
      for (const [facet, list] of Object.entries(meta.tags)) {
        if (!TAG_FACETS.includes(facet)) {
          errors.push(`unknown tag facet "${facet}" (use ${TAG_FACETS.join(', ')})`);
          continue;
        }
        if (!Array.isArray(list)) {
          errors.push(`tags.${facet} must be an array of strings`);
          continue;
        }
        for (const t of list) {
          if (!isStr(t) || !/^[a-z0-9][a-z0-9-]*$/.test(t)) errors.push(`tags.${facet}: "${t}" must be lowercase kebab-case`);
          else count++;
        }
        if (new Set(list).size !== list.length) errors.push(`tags.${facet} has duplicates`);
      }
      if (count === 0) errors.push('"tags" needs at least one tag in some facet');
    }
  }
  if (meta.stack !== undefined) {
    const ok = META_SCHEMA.properties.stack.items.enum;
    if (!Array.isArray(meta.stack) || meta.stack.some((s) => !ok.includes(s))) errors.push(`"stack" items must be from ${ok.join(', ')}`);
  }
  return errors;
}

export function flattenTags(tags) {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map(String);
  return Object.values(tags).flat().map(String);
}
