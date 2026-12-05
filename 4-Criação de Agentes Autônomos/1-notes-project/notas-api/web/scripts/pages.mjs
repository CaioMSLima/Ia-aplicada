import { appendFileSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export function normalizeBase(raw) {
  if (typeof raw !== "string") throw new Error("Base Pages ausente.");
  if (raw === "") return "/";
  if (!/^\/(?:[a-zA-Z0-9_.-]+\/?)*$/.test(raw)) throw new Error("Base Pages inválida: use um caminho absoluto, sem URL, query ou fragmento.");
  const segments = raw.split("/").filter(Boolean);
  if (segments.some(part => part === "." || part === "..") || raw.includes("//")) throw new Error("Base Pages inválida.");
  return segments.length ? "/" + segments.join("/") + "/" : "/";
}

export function approvedBase(metadata, approved) {
  if (typeof approved !== "string" || !approved.trim()) throw new Error("Defina a variável do repositório PAGES_BASE_PATH com o caminho público aprovado antes de publicar.");
  const actual = normalizeBase(metadata);
  if (actual !== normalizeBase(approved)) throw new Error("A base informada pelo Pages difere de PAGES_BASE_PATH; revise o destino antes de publicar.");
  return actual;
}

function inside(root, target) {
  const delta = relative(root, target);
  return delta !== ".." && !delta.startsWith(".." + sep) && !isAbsolute(delta);
}

export function validateDist(directory, rawBase) {
  const base = normalizeBase(rawBase);
  if (lstatSync(directory).isSymbolicLink()) throw new Error("Distribuição não pode ser symlink.");
  const root = realpathSync(directory);
  let files = 0;
  function walk(path) {
    for (const name of readdirSync(path)) {
      const entry = join(path, name), stat = lstatSync(entry);
      if (stat.isSymbolicLink() || !inside(root, realpathSync(entry))) throw new Error("Symlink ou caminho externo no artefato.");
      if (/^(?:\.|node_modules$|src$|data$|logs?$)/i.test(name) || /\.(?:sqlite(?:3)?|db|log|map|tsx?|mjs|cjs)(?:-|$)/i.test(name)) throw new Error("Arquivo ou diretório não publicável no artefato.");
      if (stat.isDirectory()) walk(entry);
      else if (stat.isFile()) files++;
      else throw new Error("Tipo de arquivo não publicável.");
    }
  }
  walk(root);
  const index = join(root, "index.html");
  if (!lstatSync(index).isFile()) throw new Error("index.html ausente.");
  const html = readFileSync(index, "utf8");
  const refs = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map(match => match[1]);
  if (!refs.some(ref => /\.js(?:[?#]|$)/.test(ref))) throw new Error("Build sem script JavaScript.");
  for (const ref of refs) {
    if (/^(?:https?:|data:|\/\/)/i.test(ref)) throw new Error("Asset externo inesperado no build.");
    let decoded;
    try { decoded = decodeURIComponent(ref.split(/[?#]/)[0]); } catch { throw new Error("URL de asset inválida."); }
    if (decoded.includes("\\") || decoded.split("/").some(part => part === ".." || part === ".")) throw new Error("Traversal na URL de asset.");
    const url = new URL(ref, "https://pages.invalid" + base);
    if (!url.pathname.startsWith(base)) throw new Error("Asset fora da base Pages aprovada.");
    const target = resolve(root, decodeURIComponent(url.pathname.slice(base.length)));
    if (!inside(root, target) || !lstatSync(target).isFile()) throw new Error("Asset ausente ou fora da distribuição.");
  }
  return { files, assets: refs.length, base };
}

export function eligibleRevision(ref, sha, head, branch = "main") {
  if (!/^[a-f0-9]{40}$/i.test(sha) || !/^[a-f0-9]{40}$/i.test(head)) throw new Error("Revisão remota inválida.");
  return ref === "refs/heads/" + branch && sha === head;
}

export async function checkRevision(env, fetcher = fetch) {
  if (!env.GITHUB_TOKEN || !/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY ?? "")) throw new Error("Contexto GitHub indisponível para conferir a revisão.");
  if (env.GITHUB_REF !== "refs/heads/main") return false;
  const response = await fetcher("https://api.github.com/repos/" + env.GITHUB_REPOSITORY + "/commits/main", {
    headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + env.GITHUB_TOKEN, "User-Agent": "OpsPilot-Pages", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("Não foi possível conferir HEAD remoto; publicação bloqueada.");
  return eligibleRevision(env.GITHUB_REF, env.GITHUB_SHA, (await response.json()).sha);
}

async function main() {
  const command = process.argv[2];
  if (command === "base") {
    const base = approvedBase(process.env.PAGES_METADATA_BASE, process.env.PAGES_BASE_PATH);
    if (!process.env.GITHUB_OUTPUT) throw new Error("GITHUB_OUTPUT ausente.");
    appendFileSync(process.env.GITHUB_OUTPUT, "base=" + base + "\n");
  } else if (command === "validate") {
    const directory = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
    const result = validateDist(directory, process.env.PAGES_BASE_PATH);
    process.stdout.write(`Build validado: ${result.files} arquivos, ${result.assets} assets, base ${result.base}\n`);
  } else if (command === "eligible") {
    const eligible = await checkRevision(process.env);
    if (!process.env.GITHUB_OUTPUT) throw new Error("GITHUB_OUTPUT ausente.");
    appendFileSync(process.env.GITHUB_OUTPUT, "eligible=" + eligible + "\n");
    if (!eligible && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "Publicação ignorada: branch ou revisão diferente do HEAD atual de main.\n");
  } else throw new Error("Use pages.mjs base, validate ou eligible.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error instanceof Error ? error.message : "Falha na validação Pages."); process.exitCode = 1; });
}
