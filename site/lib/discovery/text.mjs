/*
 * Reading the handwritten sources: front matter, front matter values,
 * spec lists, and Markdown links made repo-relative.
 */
import { posix } from "node:path";
import { specName } from "../css-comments.mjs";
import { capitalize } from "../util.mjs";

/** @typedef {{ label: string, url: string }} Spec */

/**
 * Parse simple front matter: `key: value` and `- item` lists only.
 * @param {string} text
 * @returns {{ data: Record<string, string | string[]>, body: string }}
 */
export function parseFrontMatter(text) {
  const m = text.replace(/\r\n?/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  /** @type {Record<string, string | string[]>} */
  const data = {};
  let key = "";
  for (const line of m[1].split("\n")) {
    const item = line.match(/^\s+-\s+(.*)$/) ?? line.match(/^-\s+(.*)$/);
    const pair = line.match(/^([\w-]+):\s*(.*)$/);
    if (item && key) {
      const list = Array.isArray(data[key]) ? data[key] : (data[key] = []);
      /** @type {string[]} */ (list).push(item[1].trim());
    } else if (pair) {
      key = pair[1];
      data[key] = pair[2].trim();
    }
  }
  return { data, body: m[2].trim() };
}

/** A front matter value as one string, "" when absent or a list. @param {unknown} v */
export const str = (v) => (typeof v === "string" ? v : "");

/** A front matter value as a list: a list as-is, one string as one item. @param {unknown} v @returns {string[]} */
export const strList = (v) => {
  if (Array.isArray(v)) return v.map(String);
  return typeof v === "string" && v ? [v] : [];
};

/**
 * Specs from front matter ("Label: https://…") or else from URLs, labelled by host.
 * @param {unknown} declared
 * @param {string[]} urls
 * @returns {Spec[]}
 */
export function specsFrom(declared, urls) {
  if (Array.isArray(declared) && declared.length) {
    return declared.map((line) => {
      const m = String(line).match(/^(.*?):\s+(https?:\/\/\S+)$/);
      return m ? { label: m[1], url: m[2] } : { label: specName(String(line)), url: String(line) };
    });
  }
  return urls.map((url) => ({ label: specName(url), url }));
}

/** "visually-hidden" → "Visually hidden". @param {string} name */
export const titleFromName = (name) => capitalize(name.replace(/[-_]+/g, " ").trim());

/** Inline Markdown links: [label](href). */
export const MD_LINK_RE = /\[([^\]]*)\]\(([^()\s]+)\)/g;

/**
 * Rewrite relative Markdown links in a file under `dir` to repo-root paths.
 * @param {string} md
 * @param {string} dir repo path of the file's directory
 */
export const rootLinks = (md, dir) =>
  md.replace(MD_LINK_RE, (m, label, href) => (/^(?:[a-z]+:|#)/i.test(href) ? m : `[${label}](${posix.normalize(posix.join(dir, href))})`));

/**
 * A repository Markdown file with its links repo-relative: its H1 and the
 * text after it; "" for both when the file is missing.
 * @param {import("./repo.mjs").Repo} repo
 * @param {string} path
 */
export function readMarkdownDoc(repo, path) {
  if (!repo.exists(path)) return { h1: "", body: "" };
  const text = rootLinks(repo.read(path), posix.dirname(path));
  return { h1: text.match(/^#\s+(.+)$/m)?.[1].trim() ?? "", body: text.replace(/^#\s+.+\n+/m, "").trim() };
}
