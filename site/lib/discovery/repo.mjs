/*
 * The repository as discovery reads it: one reader per build, every read
 * memoized, paths repo-relative with "/" separators. Discovery is the only
 * part of site/lib that touches the filesystem; everything after it works
 * on the model it returns.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { byString } from "../util.mjs";

/**
 * @typedef {object} Repo
 * @property {string} root  absolute path of the repository root
 * @property {(path: string) => string} read      a file's text
 * @property {(path: string) => boolean} exists   a file or directory is there
 * @property {(path: string) => boolean} isDir
 * @property {(dir: string, ext: string) => string[]} list  names of the files in dir ending in ext, sorted; [] when dir is missing
 * @property {(dir: string) => string[]} dirs     names of the directories in dir, sorted; [] when dir is missing
 * @property {(dir: string, ext: string) => string[]} walk  repo paths of every file under dir ending in ext, at any depth, sorted
 * @property {(path: string) => unknown} json     a JSON file, parsed; throws "<path>: not valid JSON: …"
 */

/**
 * @template T
 * @param {(key: string) => T} fn
 * @returns {(key: string) => T}
 */
function memo(fn) {
  /** @type {Map<string, T>} */
  const cache = new Map();
  return (key) => {
    if (!cache.has(key)) cache.set(key, fn(key));
    return /** @type {T} */ (cache.get(key));
  };
}

/**
 * @param {string} root repository root (a fixture root in tests)
 * @returns {Repo}
 */
export function createRepo(root) {
  const at = (/** @type {string} */ path) => join(root, path);
  const exists = memo((path) => existsSync(at(path)));
  const isDir = memo((path) => exists(path) && statSync(at(path)).isDirectory());
  const entries = memo((dir) => (isDir(dir) ? readdirSync(at(dir), { withFileTypes: true }) : []));
  const read = memo((path) => readFileSync(at(path), "utf8"));
  /** @param {string} dir @param {string} ext */
  const list = (dir, ext) =>
    entries(dir)
      .filter((e) => e.isFile() && e.name.endsWith(ext))
      .map((e) => e.name)
      .sort(byString);
  /** @param {string} dir */
  const dirs = (dir) =>
    entries(dir)
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort(byString);
  /** @param {string} dir @param {string} ext @returns {string[]} */
  const walk = (dir, ext) => [...list(dir, ext).map((f) => `${dir}/${f}`), ...dirs(dir).flatMap((d) => walk(`${dir}/${d}`, ext))].sort(byString);
  const json = memo((path) => {
    try {
      return JSON.parse(read(path));
    } catch (error) {
      throw new Error(`${path}: not valid JSON: ${/** @type {Error} */ (error).message}`, { cause: error });
    }
  });
  return { root, read, exists, isDir, list, dirs, walk, json };
}
