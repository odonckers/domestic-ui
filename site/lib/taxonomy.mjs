/*
 * How the docs are organized: the component groups and the levels.
 */

/** Component groups under css/components/, and the milestone each lands in. */
export const COMPONENT_GROUPS = /** @type {const} */ ([
  { group: "atoms", title: "Atoms", milestone: "M2" },
  { group: "molecules", title: "Molecules", milestone: "M3" },
  { group: "organisms", title: "Organisms", milestone: "M3b" },
]);

/**
 * The levels the docs are organized by, in Docs sidebar order (./nav.mjs).
 * A pattern's `level` front matter (molecule, organism, layout, token)
 * maps to one of these.
 */
export const LEVELS = /** @type {const} */ ([
  { level: "tokens", title: "Tokens", singular: "token" },
  { level: "layouts", title: "Layouts", singular: "layout" },
  { level: "atoms", title: "Atoms", singular: "atom" },
  { level: "molecules", title: "Molecules", singular: "molecule" },
  { level: "organisms", title: "Organisms", singular: "organism" },
]);
