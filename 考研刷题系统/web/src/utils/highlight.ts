function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlightC(src: string): string {
  const tokens: string[] = [];
  const re =
    /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|^\s*#\s*[a-zA-Z]+|\b(?:auto|break|case|const|continue|default|do|else|enum|extern|for|goto|if|register|return|sizeof|static|struct|switch|typedef|union|volatile|while)\b|\b(?:void|char|short|int|long|float|double|signed|unsigned|FILE|size_t)\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*\b)/gm;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) tokens.push(escHtml(src.slice(last, m.index)));
    const t = m[0];
    let cls = "tok-kw";
    if (t.startsWith("/*") || t.startsWith("//")) cls = "tok-cmt";
    else if (t.startsWith('"') || t.startsWith("'")) cls = "tok-str";
    else if (t.trim().startsWith("#")) cls = "tok-pre";
    else if (/^\d/.test(t)) cls = "tok-num";
    else if (/^(void|char|short|int|long|float|double|signed|unsigned|FILE|size_t)$/.test(t)) cls = "tok-type";
    tokens.push(`<span class="${cls}">${escHtml(t)}</span>`);
    last = re.lastIndex;
  }
  if (last < src.length) tokens.push(escHtml(src.slice(last)));
  return tokens.join("");
}

function highlightSQL(src: string): string {
  const re =
    /(--[^\n]*|'(?:''|[^'])*'|\b(?:SELECT|FROM|WHERE|GROUP|BY|HAVING|ORDER|ASC|DESC|DISTINCT|AS|JOIN|INNER|LEFT|RIGHT|OUTER|ON|IN|NOT|AND|OR|EXISTS|BETWEEN|LIKE|IS|NULL|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|VIEW|INDEX|PRIMARY|KEY|FOREIGN|REFERENCES|CHECK|UNIQUE|DEFAULT|GRANT|REVOKE|TO|WITH|OPTION|BEGIN|TRANSACTION|COMMIT|ROLLBACK|UNION|ALL|COUNT|SUM|AVG|MAX|MIN|INT|INTEGER|CHAR|VARCHAR|DECIMAL|NUMERIC|FLOAT|DATE)\b|\b\d+(?:\.\d+)?\b)/gi;
  const tokens: string[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) tokens.push(escHtml(src.slice(last, m.index)));
    const t = m[0];
    let cls = "tok-kw";
    if (t.startsWith("--")) cls = "tok-cmt";
    else if (t.startsWith("'")) cls = "tok-str";
    else if (/^\d/.test(t)) cls = "tok-num";
    tokens.push(`<span class="${cls}">${escHtml(t)}</span>`);
    last = re.lastIndex;
  }
  if (last < src.length) tokens.push(escHtml(src.slice(last)));
  return tokens.join("");
}

export function highlightCodeBlocks(container: HTMLElement | null) {
  if (!container) return;
  container.querySelectorAll("pre.code-block code").forEach((el) => {
    const codeEl = el as HTMLElement;
    if (codeEl.dataset.hl) return;
    codeEl.dataset.hl = "1";
    const lang = codeEl.parentElement?.dataset.lang || "text";
    const raw = codeEl.textContent || "";
    if (lang === "c") codeEl.innerHTML = highlightC(raw);
    else if (lang === "sql") codeEl.innerHTML = highlightSQL(raw);
  });
}
