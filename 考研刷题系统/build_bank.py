#!/usr/bin/env python3
"""
构建「湖南农业大学考研刷题系统」题库数据。
自动解析仓库内 341 农业综合知识三（C语言、数据库、计算机网络）与 842 信息化概论（信息系统导论）
全部 55 套练习册/模拟卷及对应答案册，以及历年真题文本，生成：
  - 考研刷题系统/data/bank_data.json
  - 考研刷题系统/data/bank_data.js   （支持直接 file:// 打开 index.html，无需后端）
"""

import html
import json
import os
import re
from pathlib import Path

from import_xlsx_bank import import_objective_xlsx

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(__file__).resolve().parent / "data"
SOURCE_DIR = OUT_DIR / "sources"
OUT_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Low-level balanced brace & LaTeX helpers
# ---------------------------------------------------------------------------

def read_brace_arg(s: str, pos: int):
    """If s[pos] == '{', return (inner_content, next_pos_after_closing_brace)."""
    n = len(s)
    while pos < n and s[pos] in " \t\r\n":
        pos += 1
    if pos >= n or s[pos] != "{":
        return None, pos
    depth = 0
    start = pos + 1
    i = pos
    while i < n:
        ch = s[i]
        if ch == "\\" and i + 1 < n:
            i += 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return s[start:i], i + 1
        i += 1
    return s[start:], n


def read_bracket_arg(s: str, pos: int):
    """If s[pos] == '[', return (inner_content, next_pos)."""
    n = len(s)
    while pos < n and s[pos] in " \t\r\n":
        pos += 1
    if pos >= n or s[pos] != "[":
        return None, pos
    depth = 0
    start = pos + 1
    i = pos
    while i < n:
        ch = s[i]
        if ch == "\\" and i + 1 < n:
            i += 2
            continue
        if ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                return s[start:i], i + 1
        i += 1
    return s[start:], n


def strip_comments(tex: str) -> str:
    """Remove unescaped LaTeX % comments outside lstlisting."""
    blocks = []
    def _save(m):
        blocks.append(m.group(0))
        return f"@@LST_PROTECT_{len(blocks)-1}@@"

    tex = re.sub(r"\\begin\{lstlisting\}.*?\\end\{lstlisting\}", _save, tex, flags=re.S)
    out_lines = []
    for line in tex.splitlines():
        res = []
        i = 0
        while i < len(line):
            if line[i] == "\\" and i + 1 < len(line):
                res.append(line[i:i+2])
                i += 2
            elif line[i] == "%":
                break
            else:
                res.append(line[i])
                i += 1
        out_lines.append("".join(res))
    tex = "\n".join(out_lines)
    for idx, b in enumerate(blocks):
        tex = tex.replace(f"@@LST_PROTECT_{idx}@@", b)
    return tex


def unescape_code(raw: str) -> str:
    """Convert LaTeX escapes inside \\code{...} into literal source text."""
    s = raw
    # Handle fillblanks inside \code{...}
    s = re.sub(r"\\fillblanks(?:\[[^\]]*\])?", "______", s)
    s = re.sub(r"\\fillblank(?:\{\})?", "______", s)
    s = re.sub(r"\\textbackslash\s*\{\s*\}", r"\\", s)
    s = re.sub(r"\\textbackslash\s*", r"\\", s)
    s = re.sub(r"\\textasciitilde\s*\{\s*\}", "~", s)
    s = re.sub(r"\\textasciitilde\s*", "~", s)
    s = re.sub(r"\\textasciicircum\s*\{\s*\}", "^", s)
    s = re.sub(r"\\textasciicircum\s*", "^", s)
    s = re.sub(r"\\_", "_", s)
    s = re.sub(r"\\%", "%", s)
    s = re.sub(r"\\&", "&", s)
    s = re.sub(r"\\#", "#", s)
    s = re.sub(r"\\\{", "{", s)
    s = re.sub(r"\\\}", "}", s)
    s = re.sub(r"\\\$", "$", s)
    s = re.sub(r"\\,", " ", s)
    s = re.sub(r"\\;", " ", s)
    s = re.sub(r"\\quad\b", "  ", s)
    s = re.sub(r"\\\\(?![0-9a-zA-Z])", r"\\", s)
    return s


MATH_SYMBOLS = [
    (r"\\not\s*\\rightarrow(?![a-zA-Z])", "↛"),
    (r"\\not\s*\\Rightarrow(?![a-zA-Z])", "⇏"),
    (r"\\not\s*\\to(?=[A-Z]|[^a-zA-Z]|$)", "↛"),
    (r"\\not\s*\\in(?![a-zA-Z])", "∉"),
    (r"\\not\s*\\subseteq(?![a-zA-Z])", "⊈"),
    (r"\\not\s*\\subset(?![a-zA-Z])", "⊄"),
    (r"\\not\s*=", "≠"),
    (r"\\not(?![a-zA-Z])", "¬"),
    (r"\\leftrightarrow(?![a-zA-Z])", "↔"),
    (r"\\Leftrightarrow(?![a-zA-Z])", "⇔"),
    (r"\\rightarrow(?![a-zA-Z])", "→"),
    (r"\\Rightarrow(?![a-zA-Z])", "⇒"),
    (r"\\leftarrow(?![a-zA-Z])", "←"),
    (r"\\Leftarrow(?![a-zA-Z])", "⇐"),
    (r"\\mapsto(?![a-zA-Z])", "↦"),
    (r"\\to(?=[A-Z]|[^a-zA-Z]|$)", "→"),
    (r"\\leq(?![a-zA-Z])", "≤"),
    (r"\\le(?![a-zA-Z])", "≤"),
    (r"\\geq(?![a-zA-Z])", "≥"),
    (r"\\ge(?![a-zA-Z])", "≥"),
    (r"\\neq(?![a-zA-Z])", "≠"),
    (r"\\ne(?![a-zA-Z])", "≠"),
    (r"\\approx(?![a-zA-Z])", "≈"),
    (r"\\equiv(?![a-zA-Z])", "≡"),
    (r"\\times(?![a-zA-Z])", "×"),
    (r"\\div(?![a-zA-Z])", "÷"),
    (r"\\cdot(?![a-zA-Z])", "·"),
    (r"\\pm(?![a-zA-Z])", "±"),
    (r"\\mp(?![a-zA-Z])", "∓"),
    (r"\\cdots(?![a-zA-Z])", "…"),
    (r"\\ldots(?![a-zA-Z])", "…"),
    (r"\\dots(?![a-zA-Z])", "…"),
    (r"\\infty(?![a-zA-Z])", "∞"),
    (r"\\bowtie(?=[A-Z]|[^a-zA-Z]|$)", "⋈"),
    (r"\\cap(?![a-zA-Z])", "∩"),
    (r"\\cup(?![a-zA-Z])", "∪"),
    (r"\\subseteq(?![a-zA-Z])", "⊆"),
    (r"\\subset(?![a-zA-Z])", "⊂"),
    (r"\\supseteq(?![a-zA-Z])", "⊇"),
    (r"\\supset(?![a-zA-Z])", "⊃"),
    (r"\\notin(?![a-zA-Z])", "∉"),
    (r"\\in(?![a-zA-Z])", "∈"),
    (r"\\emptyset(?![a-zA-Z])", "∅"),
    (r"\\varnothing(?![a-zA-Z])", "∅"),
    (r"\\forall(?![a-zA-Z])", "∀"),
    (r"\\exists(?![a-zA-Z])", "∃"),
    (r"\\neg(?![a-zA-Z])", "¬"),
    (r"\\wedge(?![a-zA-Z])", "∧"),
    (r"\\vee(?![a-zA-Z])", "∨"),
    (r"\\land(?![a-zA-Z])", "∧"),
    (r"\\lor(?![a-zA-Z])", "∨"),
    (r"\\oplus(?![a-zA-Z])", "⊕"),
    (r"\\sigma(?![a-zA-Z])", "σ"),
    (r"\\pi(?![a-zA-Z])", "π"),
    (r"\\rho(?![a-zA-Z])", "ρ"),
    (r"\\varphi(?![a-zA-Z])", "φ"),
    (r"\\phi(?![a-zA-Z])", "φ"),
    (r"\\tau(?![a-zA-Z])", "τ"),
    (r"\\mu(?=[sA-Z]|[^a-zA-Z]|$)", "μ"),
    (r"\\alpha(?![a-zA-Z])", "α"),
    (r"\\beta(?![a-zA-Z])", "β"),
    (r"\\gamma(?![a-zA-Z])", "γ"),
    (r"\\delta(?![a-zA-Z])", "δ"),
    (r"\\Delta(?![a-zA-Z])", "Δ"),
    (r"\\lambda(?![a-zA-Z])", "λ"),
    (r"\\theta(?![a-zA-Z])", "θ"),
    (r"\\omega(?![a-zA-Z])", "ω"),
    (r"\\Omega(?![a-zA-Z])", "Ω"),
    (r"\\Sigma(?![a-zA-Z])", "Σ"),
    (r"\\Pi(?![a-zA-Z])", "Π"),
    (r"\\circ(?![a-zA-Z])", "°"),
    (r"\\sim(?![a-zA-Z])", "~"),
    (r"\\log(?![a-zA-Z])", "log"),
    (r"\\ln(?![a-zA-Z])", "ln"),
    (r"\\min(?![a-zA-Z])", "min"),
    (r"\\max(?![a-zA-Z])", "max"),
    (r"\\mod(?![a-zA-Z])", " mod "),
    (r"\\bmod(?![a-zA-Z])", " mod "),
    (r"\\lfloor(?![a-zA-Z])", "⌊"),
    (r"\\rfloor(?![a-zA-Z])", "⌋"),
    (r"\\lceil(?![a-zA-Z])", "⌈"),
    (r"\\rceil(?![a-zA-Z])", "⌉"),
    (r"\\langle(?![a-zA-Z])", "⟨"),
    (r"\\rangle(?![a-zA-Z])", "⟩"),
    (r"\\left(?![a-zA-Z])", ""),
    (r"\\right(?![a-zA-Z])", ""),
    (r"\\allowbreak(?![a-zA-Z])", ""),
    (r"\\,", " "),
    (r"\\;", " "),
    (r"\\:", " "),
    (r"\\!", ""),
    (r"\\ ", " "),
    (r"\\quad(?![a-zA-Z])", " "),
    (r"\\qquad(?![a-zA-Z])", "  "),
    (r"\\_", "_"),
    (r"\\%", "%"),
    (r"\\\{", "{"),
    (r"\\\}", "}"),
]


def render_math(expr: str, display: bool = False) -> str:
    """Convert inline or display LaTeX math into clean offline HTML."""
    s = expr.strip()

    # Replace \underbrace{a}_{b} -> a (b)
    while True:
        m = re.search(r"\\underbrace\s*\{", s)
        if not m:
            break
        inner, p1 = read_brace_arg(s, m.end() - 1)
        note = ""
        if p1 < len(s) and s[p1] == "_":
            sub, p2 = read_brace_arg(s, p1 + 1)
            if sub is not None:
                note = f"({sub})"
                p1 = p2
        s = s[:m.start()] + inner + note + s[p1:]

    # Replace \pmod{x} -> (mod x)
    while True:
        m = re.search(r"\\pmod\s*\{", s)
        if not m:
            break
        inner, end_pos = read_brace_arg(s, m.end() - 1)
        s = s[:m.start()] + f" (mod {inner})" + s[end_pos:]

    # Replace \text{...}, \mathrm{...}, \mathbf{...}, \operatorname{...}
    for cmd in ("text", "mathrm", "mathbf", "mathit", "mathsf", "operatorname"):
        while True:
            m = re.search(rf"\\{cmd}\s*\{{", s)
            if not m:
                break
            inner, end_pos = read_brace_arg(s, m.end() - 1)
            s = s[:m.start()] + inner + s[end_pos:]

    # Replace \sqrt{...}
    while True:
        m = re.search(r"\\sqrt\s*\{", s)
        if not m:
            break
        inner, end_pos = read_brace_arg(s, m.end() - 1)
        s = s[:m.start()] + f"√({inner})" + s[end_pos:]

    # Replace \frac{a}{b}, \dfrac{a}{b}, \tfrac{a}{b}, and shorthand \dfrac{T}{...} or \dfracT{...}
    frac_placeholders = []
    while True:
        m = re.search(r"\\[dt]?frac\s*(?:\{|([A-Za-z0-9]))", s)
        if not m:
            break
        if m.group(1):
            num = m.group(1)
            p1 = m.end()
        else:
            num, p1 = read_brace_arg(s, m.end() - 1)
        # denominator may be {..} or single char
        while p1 < len(s) and s[p1] in " \t":
            p1 += 1
        if p1 < len(s) and s[p1] == "{":
            den, p2 = read_brace_arg(s, p1)
        elif p1 < len(s):
            den, p2 = s[p1], p1 + 1
        else:
            break
        rendered = f'<span class="frac"><span class="frac-num">{render_math(num)}</span><span class="frac-den">{render_math(den)}</span></span>'
        ph = f"@@FRAC_{len(frac_placeholders)}@@"
        frac_placeholders.append(rendered)
        s = s[:m.start()] + ph + s[p2:]

    # Replace symbols
    for pat, repl in MATH_SYMBOLS:
        s = re.sub(pat, repl, s)

    # Escape HTML first (before injecting <sup>/<sub>)
    s = html.escape(s)

    # Handle ^{...} and _{...}
    def replace_scripts(text: str) -> str:
        out = []
        i = 0
        n = len(text)
        while i < n:
            if text[i] in ("^", "_") and i + 1 < n:
                tag = "sup" if text[i] == "^" else "sub"
                if text[i + 1] == "{":
                    # find matching brace
                    depth = 0
                    j = i + 1
                    while j < n:
                        if text[j] == "{":
                            depth += 1
                        elif text[j] == "}":
                            depth -= 1
                            if depth == 0:
                                break
                        j += 1
                    inner = replace_scripts(text[i + 2:j])
                    # special case °
                    if tag == "sup" and inner.strip() == "°":
                        out.append("°")
                    else:
                        out.append(f"<{tag}>{inner}</{tag}>")
                    i = j + 1
                    continue
                else:
                    ch = text[i + 1]
                    if tag == "sup" and ch == "°":
                        out.append("°")
                    else:
                        out.append(f"<{tag}>{ch}</{tag}>")
                    i += 2
                    continue
            out.append(text[i])
            i += 1
        return "".join(out)

    s = replace_scripts(s)
    # Restore fractions
    for idx, fhtml in enumerate(frac_placeholders):
        s = s.replace(f"@@FRAC_{idx}@@", fhtml)
    # Clean leftover standalone braces
    s = s.replace("{", "").replace("}", "")
    cls = "math math-display" if display else "math"
    return f'<span class="{cls}">{s}</span>'


def render_tabular(body: str) -> str:
    """Convert a LaTeX tabular body to a clean HTML table."""
    # Strip leading column spec {...}
    col_spec, pos = read_brace_arg(body, 0)
    if col_spec is not None:
        body = body[pos:]
    # Clean booktabs / rules
    body = re.sub(r"\\(?:toprule|midrule|bottomrule|hline|cline\{[^}]*\})", "", body)
    # Split rows by \\ (optionally followed by [dim])
    raw_rows = re.split(r"\\\\(?:\s*\[[^\]]*\])?", body)
    rows = []
    for r in raw_rows:
        r = r.strip()
        if not r:
            continue
        # Split cells by unescaped &
        cells = re.split(r"(?<!\\)&", r)
        rows.append([latex_to_html(c.strip(), inline=True) for c in cells])
    if not rows:
        return ""
    out = ['<div class="table-wrap"><table class="q-table">']
    for ridx, cells in enumerate(rows):
        tag = "th" if ridx == 0 else "td"
        row_html = "".join(f"<{tag}>{c}</{tag}>" for c in cells)
        if ridx == 0:
            out.append(f"<thead><tr>{row_html}</tr></thead><tbody>")
        else:
            out.append(f"<tr>{row_html}</tr>")
    out.append("</tbody></table></div>")
    return "".join(out)


def latex_to_html(tex: str, inline: bool = False) -> str:
    """Convert a LaTeX fragment to clean, self-contained HTML."""
    if not tex:
        return ""
    s = tex.strip()
    placeholders = []

    def stash(html_str: str) -> str:
        key = f"@@PH_{len(placeholders)}@@"
        placeholders.append(html_str)
        return key

    # 1. Code blocks \begin{lstlisting}...\end{lstlisting}
    def _lst(m):
        opts = m.group(1) or ""
        code = m.group(2)
        lang = "text"
        if re.search(r"\bC\b", opts, re.I):
            lang = "c"
        elif re.search(r"SQL", opts, re.I):
            lang = "sql"
        else:
            # heuristic detect
            if re.search(r"#include|int main|printf\(|scanf\(|struct |void ", code):
                lang = "c"
            elif re.search(r"\b(SELECT|CREATE TABLE|INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE|GRANT)\b", code, re.I):
                lang = "sql"
        code_clean = code.strip("\r\n")
        return stash(f'<pre class="code-block" data-lang="{lang}"><code>{html.escape(code_clean)}</code></pre>')

    s = re.sub(r"\\begin\{lstlisting\}(?:\[([^\]]*)\])?(.*?)\\end\{lstlisting\}", _lst, s, flags=re.S)

    # 2. Tabular environments
    def _tab(m):
        return stash(render_tabular(m.group(1)))

    s = re.sub(r"\\begin\{tabular\}(.*?)\\end\{tabular\}", _tab, s, flags=re.S)
    # Remove wrapper center
    s = re.sub(r"\\begin\{center\}|\\end\{center\}", "", s)

    # 3. Enumerate & Itemize (innermost first to support nesting)
    def _list(m):
        kind = m.group(1)
        body = m.group(2)
        body = re.sub(r"^\s*\[[^\]]*\]", "", body)
        items = re.split(r"\\item\b", body)
        tag = "ol" if kind == "enumerate" else "ul"
        lis = []
        for it in items:
            it = it.strip()
            if it:
                lis.append(f"<li>{latex_to_html(it, inline=True)}</li>")
        return stash(f'<{tag} class="q-list">{"".join(lis)}</{tag}>')

    innermost_list_re = re.compile(
        r"\\begin\{(enumerate|itemize)\}((?:(?!\\begin\{(?:enumerate|itemize)\}).)*?)\\end\{\1\}",
        flags=re.S,
    )
    for _ in range(5):
        new_s = innermost_list_re.sub(_list, s)
        if new_s == s:
            break
        s = new_s

    # 4. Inline \code{...}
    while True:
        m = re.search(r"\\code\s*\{", s)
        if not m:
            break
        inner, end_pos = read_brace_arg(s, m.end() - 1)
        code_txt = unescape_code(inner)
        key = stash(f'<code class="inline-code">{html.escape(code_txt)}</code>')
        s = s[:m.start()] + key + s[end_pos:]

    # 5. Display math \[...\] and $$...$$, then inline math \(...\) and $...$ (ignoring escaped \$)
    s = s.replace(r"\$", "@@DOLLAR_LIT@@")
    s = re.sub(r"\\\[(.*?)\\\]", lambda m: stash(render_math(m.group(1), display=True)), s, flags=re.S)
    s = re.sub(r"\$\$(.*?)\$\$", lambda m: stash(render_math(m.group(1), display=True)), s, flags=re.S)
    s = re.sub(r"\\\((.*?)\\\)", lambda m: stash(render_math(m.group(1), display=False)), s, flags=re.S)
    s = re.sub(r"\$([^$]+)\$", lambda m: stash(render_math(m.group(1), display=False)), s)

    # Bare math symbols outside $...$ (e.g. \allowbreak, \rightarrow, \times)
    s = re.sub(r"\\allowbreak\b", "", s)
    s = re.sub(r"\\rightarrow\b", "→", s)
    s = re.sub(r"\\times\b", "×", s)

    # 6. Formatting macros with brace args: \textbf, \underline, \emph, \textit, \texttt, \textcolor
    for cmd, tag in [
        ("textbf", "strong"),
        ("underline", "u"),
        ("emph", "em"),
        ("textit", "em"),
        ("texttt", "code"),
    ]:
        while True:
            m = re.search(rf"\\{cmd}\s*\{{", s)
            if not m:
                break
            inner, end_pos = read_brace_arg(s, m.end() - 1)
            rendered = latex_to_html(inner, inline=True)
            key = stash(f"<{tag}>{rendered}</{tag}>")
            s = s[:m.start()] + key + s[end_pos:]

    # \fillblank / \fillblanks
    s = re.sub(r"\\fillblanks(?:\[[^\]]*\])?", lambda _: stash('<span class="blank-slot">______</span>'), s)
    s = re.sub(r"\\fillblank(?:\{\})?", lambda _: stash('<span class="blank-slot">______</span>'), s)

    # Strip layout-only macros
    s = re.sub(r"\\anslines\{[^}]*\}", "", s)
    s = re.sub(r"\\fixblank\b", "", s)
    s = re.sub(r"\\needspace\{[^}]*\}", "", s)
    s = re.sub(r"\\vspace\*?\{[^}]*\}", "", s)
    s = re.sub(r"\\hspace\*?\{[^}]*\}", " ", s)
    s = re.sub(r"\\fontsize\{[^}]*\}\{[^}]*\}", "", s)
    s = re.sub(r"\\color\{[^}]*\}", "", s)
    s = re.sub(r"\\setcounter\{[^}]*\}\{[^}]*\}", "", s)
    s = re.sub(r"\\(?:newpage|noindent|small|normalsize|large|bfseries|selectfont|hfill|scorebox|ignorespaces)\b", "", s)

    # Spacing & line breaks
    s = re.sub(r"\\\\(?:\s*\[[^\]]*\])?", lambda _: stash("<br>"), s)
    s = re.sub(r"\\par\b", "\n\n", s)
    s = re.sub(r"\\qquad\b", "　　", s)
    s = re.sub(r"\\quad\b", " ", s)

    # Unescape common LaTeX text escapes
    s = re.sub(r"\\textbackslash\s*\{\s*\}", r"\\", s)
    s = re.sub(r"\\textbackslash\s*", r"\\", s)
    s = re.sub(r"\\textasciitilde\s*\{\s*\}", "~", s)
    s = re.sub(r"\\textasciitilde\s*", "~", s)
    s = re.sub(r"\\textasciicircum\s*\{\s*\}", "^", s)
    s = re.sub(r"\\textasciicircum\s*", "^", s)
    s = s.replace(r"\_", "_").replace(r"\%", "%").replace(r"\&", "&").replace(r"\#", "#")
    s = s.replace(r"\{", "{").replace(r"\}", "}").replace(r"\,", " ").replace(r"\;", " ")
    s = s.replace("@@DOLLAR_LIT@@", "$")

    # Escape remaining HTML
    s = html.escape(s)

    # Convert paragraph breaks if not inline
    if not inline:
        paras = [p.strip() for p in re.split(r"\n\s*\n", s) if p.strip()]
        if len(paras) > 1:
            s = "".join(f"<p>{p}</p>" for p in paras)
        else:
            s = paras[0] if paras else ""
    else:
        s = re.sub(r"\s*\n\s*", " ", s)

    # Restore placeholders (iteratively for nested ones)
    for _ in range(5):
        changed = False
        for idx, val in enumerate(placeholders):
            key = f"@@PH_{idx}@@"
            if key in s:
                s = s.replace(key, val)
                changed = True
        if not changed:
            break

    # Clean up redundant <br> right after block elements
    s = re.sub(r"(<br>\s*)+$", "", s)
    s = re.sub(r"^(<br>\s*)+", "", s)
    s = re.sub(r"<p>\s*</p>", "", s)
    return s.strip()


def html_to_plain(h: str) -> str:
    """Strip HTML tags for search index / plain text."""
    t = re.sub(r"<[^>]+>", " ", h)
    t = html.unescape(t)
    return re.sub(r"\s+", " ", t).strip()


# ---------------------------------------------------------------------------
# Section / Question Type Parsing
# ---------------------------------------------------------------------------

def normalize_qtype(section_title: str) -> str:
    t = re.sub(r"^[一二三四五六七八九十]+、", "", section_title).strip()
    if "单项选择" in t or "单选题" in t:
        return "single"
    if "多项选择" in t or "多选题" in t:
        return "multi"
    if "判断" in t:
        return "judge"
    if "填空" in t:
        return "fill"
    if "配对" in t:
        return "match"
    if "名词解释" in t:
        return "term"
    if "程序阅读" in t:
        return "code_read"
    if "计算" in t:
        return "calc"
    if "简答" in t:
        return "short"
    if "程序设计" in t or "编程" in t:
        return "programming"
    if "论述" in t:
        return "essay"
    return "comprehensive"


QTYPE_LABELS = {
    "single": "单选题",
    "multi": "多选题",
    "judge": "判断题",
    "fill": "填空题",
    "match": "配对题",
    "term": "名词解释",
    "code_read": "程序阅读",
    "calc": "计算题",
    "short": "简答题",
    "programming": "编程题",
    "essay": "论述题",
    "comprehensive": "综合题",
}


def extract_per_q_score(meta_str: str):
    """Extract per-question score from e.g. '10 题，每题 2 分，共 20 分'."""
    m = re.search(r"每[题空对]\s*([0-9]+(?:\.[0-9]+)?)\s*分", meta_str)
    if m:
        val = float(m.group(1))
        return int(val) if val.is_integer() else val
    m2 = re.search(r"共\s*([0-9]+(?:\.[0-9]+)?)\s*分", meta_str)
    if m2:
        # e.g. "1 题，共 20 分"
        if re.search(r"1\s*题", meta_str):
            val = float(m2.group(1))
            return int(val) if val.is_integer() else val
    return None


def parse_choices_macro(body: str):
    """Extract \\choices{A}{B}{C}{D} or \\choicesline{A}{B}{C}{D} from question body."""
    m = re.search(r"\\choices(?:line)?\s*\{", body)
    if not m:
        return body, None
    pos = m.end() - 1
    opts = []
    for _ in range(4):
        arg, pos = read_brace_arg(body, pos)
        if arg is None:
            break
        opts.append(arg.strip())
    if len(opts) != 4:
        return body, None
    stem = (body[:m.start()] + body[pos:]).strip()
    cleaned_opts = []
    labels = ["A", "B", "C", "D"]
    for idx, opt in enumerate(opts):
        # Strip leading "A. " / "A、" / "A．"
        opt_no_lbl = re.sub(r"^[A-D]\s*[\.、．]\s*", "", opt)
        cleaned_opts.append({
            "key": labels[idx],
            "html": latex_to_html(opt_no_lbl, inline=True),
            "text": html_to_plain(latex_to_html(opt_no_lbl, inline=True)),
        })
    return stem, cleaned_opts


def parse_matching_table(body: str):
    """Extract left/right columns from a matching question tabular."""
    m = re.search(r"\\begin\{tabular\}(.*?)\\end\{tabular\}", body, flags=re.S)
    if not m:
        return body, None
    tab_body = m.group(1)
    col_spec, pos = read_brace_arg(tab_body, 0)
    if col_spec is not None:
        tab_body = tab_body[pos:]
    raw_rows = re.split(r"\\\\(?:\s*\[[^\]]*\])?", tab_body)
    left_items = []
    right_items = []
    for r in raw_rows:
        r = r.strip()
        if not r or "&" not in r:
            continue
        parts = re.split(r"(?<!\\)&", r)
        if len(parts) < 2:
            continue
        l_raw = parts[0].strip()
        r_raw = parts[1].strip()
        # Left: （1）香农 \hfill（\quad）
        lm = re.match(r"^[（(]([0-9]+)[）)]\s*(.*)", l_raw)
        if lm:
            num = lm.group(1)
            l_txt = re.sub(r"\\hfill.*$", "", lm.group(2)).strip()
            l_txt = re.sub(r"[（(]\s*(?:\\quad)?\s*[）)]\s*$", "", l_txt).strip()
            left_items.append({"num": num, "html": latex_to_html(l_txt, inline=True)})
        # Right: A. 感觉器官
        rm = re.match(r"^([A-Z])\s*[\.、．]\s*(.*)", r_raw)
        if rm:
            key = rm.group(1)
            r_txt = rm.group(2).strip()
            right_items.append({"key": key, "html": latex_to_html(r_txt, inline=True)})
    if not left_items or not right_items:
        return body, None
    stem = (body[:m.start()] + body[m.end():]).strip()
    return stem, {"left": left_items, "right": right_items}


def split_questions_with_sections(tex: str, is_answer: bool = False):
    """
    Walk through document body, tracking \\parttitle, \\qtypename / \\answerpart,
    and splitting every \\q / \\pq block.
    """
    # Extract between \begin{document} and \end{document}
    m = re.search(r"\\begin\{document\}(.*?)\\end\{document\}", tex, flags=re.S)
    body = m.group(1) if m else tex

    # Remove cover & knowledge blocks in question files
    for env in ("knowmap", "keyterms", "contrast"):
        body = re.sub(rf"\\begin\{{{env}\}}.*?\\end\{{{env}\}}", "", body, flags=re.S)

    # Protect lstlisting from \q regex matches inside code
    lst_blocks = []
    def _save_lst(m):
        lst_blocks.append(m.group(0))
        return f"@@LST_Q_{len(lst_blocks)-1}@@"
    body = re.sub(r"\\begin\{lstlisting\}.*?\\end\{lstlisting\}", _save_lst, body, flags=re.S)

    # Tokenize by \parttitle, \qtypename, \answerpart, \q, \pq
    token_re = re.compile(
        r"\\parttitle\s*\{|\\qtypename\s*\{|\\answerpart\s*\{|(?<!\\)\\(?:p?q)(?![a-zA-Z])"
    )

    tokens = []
    pos = 0
    for tm in token_re.finditer(body):
        tok = tm.group(0)
        start = tm.start()
        if tok.startswith("\\parttitle"):
            arg1, end = read_brace_arg(body, tm.end() - 1)
            tokens.append(("part", start, end, arg1, ""))
        elif tok.startswith("\\qtypename"):
            arg1, p1 = read_brace_arg(body, tm.end() - 1)
            arg2, end = read_brace_arg(body, p1)
            tokens.append(("section", start, end, arg1 or "", arg2 or ""))
        elif tok.startswith("\\answerpart"):
            arg1, end = read_brace_arg(body, tm.end() - 1)
            tokens.append(("section", start, end, arg1 or "", ""))
        else:
            tokens.append(("q", start, tm.end(), "", ""))

    items = []
    cur_part = ""
    cur_section = ""
    cur_meta = ""

    for idx, (kind, start, end, a1, a2) in enumerate(tokens):
        if kind == "part":
            cur_part = a1.strip()
        elif kind == "section":
            cur_section = a1.strip()
            cur_meta = a2.strip()
        elif kind == "q":
            next_start = tokens[idx + 1][1] if idx + 1 < len(tokens) else len(body)
            content = body[end:next_start]
            # Strip trailing \end{qgroup} or \begin{qgroup} or \newpage
            content = re.sub(r"\\(?:begin|end)\{qgroup\}", "", content)
            # Restore lstlisting
            for li, lb in enumerate(lst_blocks):
                content = content.replace(f"@@LST_Q_{li}@@", lb)
            items.append({
                "part": cur_part,
                "section": cur_section,
                "meta": cur_meta,
                "raw": content.strip(),
            })
    return items


def extract_knowledge_blocks(tex: str):
    """Extract knowmap, keyterms, and contrast tables from a workbook .tex file."""
    knowmap_items = []
    km_m = re.search(r"\\begin\{knowmap\}(.*?)\\end\{knowmap\}", tex, flags=re.S)
    if km_m:
        raw_km = km_m.group(1).strip()
        lines = re.split(r"\\\\(?:\s*\[[^\]]*\])?", raw_km)
        for ln in lines:
            ln = ln.strip()
            if ln:
                knowmap_items.append(latex_to_html(ln, inline=True))

    keyterms = []
    kt_m = re.search(r"\\begin\{keyterms\}(.*?)\\end\{keyterms\}", tex, flags=re.S)
    if kt_m:
        raw_kt = kt_m.group(1).strip()
        lines = re.split(r"\\\\(?:\s*\[[^\]]*\])?", raw_kt)
        for ln in lines:
            ln = ln.strip()
            if not ln:
                continue
            # Usually \textbf{术语}：解释
            tm = re.match(r"\\textbf\s*\{", ln)
            if tm:
                term_raw, after = read_brace_arg(ln, tm.end() - 1)
                rest = ln[after:].lstrip("：: \t")
                keyterms.append({
                    "term": html_to_plain(latex_to_html(term_raw, inline=True)),
                    "termHtml": latex_to_html(term_raw, inline=True),
                    "defHtml": latex_to_html(rest, inline=True),
                    "defText": html_to_plain(latex_to_html(rest, inline=True)),
                })

    contrasts = []
    for cm in re.finditer(r"\\begin\{contrast\}\s*\{", tex):
        title_raw, pos = read_brace_arg(tex, cm.end() - 1)
        end_m = re.search(r"\\end\{contrast\}", tex[pos:])
        if not end_m:
            continue
        cbody = tex[pos:pos + end_m.start()]
        rows = []
        cpos = 0
        while True:
            im = re.search(r"\\citem\s*\{", cbody[cpos:])
            if not im:
                break
            p = cpos + im.end() - 1
            cols = []
            for _ in range(4):
                arg, p = read_brace_arg(cbody, p)
                if arg is None:
                    break
                cols.append(latex_to_html(arg.strip(), inline=True))
            if len(cols) == 4:
                rows.append(cols)
            cpos = p
        if rows:
            # Parse header hint from title if present: （每行依次为：A·B·C）
            headers = ["概念", "要点一", "要点二", "要点三"]
            hm = re.search(r"每行依次为[：:]\s*([^）)]+)", title_raw)
            if hm:
                parts = [p.strip() for p in re.split(r"[·・/、]", hm.group(1)) if p.strip()]
                if len(parts) == 3:
                    headers = ["概念"] + parts
            contrasts.append({
                "title": html_to_plain(latex_to_html(title_raw, inline=True)),
                "headers": headers,
                "rows": rows,
            })

    return knowmap_items, keyterms, contrasts


def parse_answer_entry(raw: str, qtype: str):
    """Extract answer text, analysis HTML, and structured answer key from an answer \\q block."""
    # Extract all \begin{analysis}...\end{analysis} blocks
    analyses = []
    def _save_ana(m):
        analyses.append(latex_to_html(m.group(1).strip()))
        return ""
    ans_raw = re.sub(r"\\begin\{analysis\}(.*?)\\end\{analysis\}", _save_ana, raw, flags=re.S).strip()

    analysis_html = "".join(f'<div class="analysis-block">{a}</div>' for a in analyses if a)
    ans_html = latex_to_html(ans_raw)
    ans_plain = html_to_plain(ans_html)

    answer_key = None
    correction_html = ""
    blanks = None

    if qtype == "single":
        m = re.match(r"^\s*([A-D])\b", ans_plain)
        if m:
            answer_key = m.group(1)
    elif qtype == "multi":
        m = re.match(r"^\s*([A-D]{2,4})\b", ans_plain.replace("、", "").replace(",", "").replace(" ", ""))
        if m:
            answer_key = sorted(set(m.group(1)))
    elif qtype == "judge":
        if ans_plain.startswith("√") or ans_plain.startswith("对") or ans_plain.startswith("正确"):
            answer_key = True
        elif ans_plain.startswith("×") or ans_plain.startswith("错"):
            answer_key = False
            # Extract 改正：...
            cm = re.search(r"改正[：:]\s*(.*)", ans_raw, flags=re.S)
            if cm:
                correction_html = latex_to_html(cm.group(1).strip(), inline=True)
    elif qtype == "match":
        # e.g. （1）—C （2）—D ...
        pairs = re.findall(r"[（(](\d+)[）)]\s*[—\-－–→=:]\s*([A-Z])", ans_plain)
        if pairs:
            answer_key = {num: letter for num, letter in pairs}
    elif qtype == "fill":
        # Try splitting by （1）...（2）... or ；
        numbered = re.findall(r"[（(]\d+[）)]\s*([^；;。]+)", ans_plain)
        if numbered:
            blanks = [b.strip(" 。；;") for b in numbered]
        else:
            parts = [p.strip(" 。；;") for p in re.split(r"[；;]", ans_plain) if p.strip(" 。；;")]
            if parts:
                blanks = parts

    return {
        "answerKey": answer_key,
        "answerHtml": ans_html,
        "answerPlain": ans_plain,
        "correctionHtml": correction_html,
        "blanks": blanks,
        "analysisHtml": analysis_html,
    }


def fix_341_diagnostic_answers(ans_items):
    """
    Special handler for 341农业综合知识三/answers-01.tex where 5 fill-in-the-blank answers
    in Part 2 & Part 3 were grouped into a single \\q, and the last 2 DB questions were combined.
    """
    fixed = []
    for item in ans_items:
        raw = item["raw"]
        part = item["part"]
        # Part 2 fill-in-the-blanks: "7；32；IP；可靠；MAC。"
        if "计算机网络" in part and raw.startswith("7；32；IP；可靠；MAC"):
            for sub in ["7。", "32。", "IP。", "可靠。", "MAC。"]:
                fixed.append({**item, "raw": sub})
            continue
        # Part 3 fill-in-the-blanks: "DBMS；元组；\code{HAVING}；持久性；2NF。"
        if "数据库" in part and raw.startswith("DBMS；元组；"):
            for sub in ["DBMS。", "元组。", r"\code{HAVING}。", "持久性。", "2NF。"]:
                fixed.append({**item, "raw": sub})
            continue
        # Part 3 last two questions combined
        if "数据库" in part and "SELECT Sname FROM S" in raw and "候选键为" in raw:
            idx = raw.index("候选键为")
            fixed.append({**item, "raw": raw[:idx].strip()})
            fixed.append({**item, "raw": raw[idx:].strip()})
            continue
        fixed.append(item)
    return fixed


# ---------------------------------------------------------------------------
# Discover & Categorize All 55 Sets
# ---------------------------------------------------------------------------

def classify_file(rel_path: str):
    """Return (subjectId, subjectName, examKind, setTitle, orderTuple)."""
    p = rel_path.replace("\\", "/")
    fname = os.path.basename(p)[:-4]

    if p.startswith("341农业综合知识三/程序设计/"):
        subj_id, subj_name = "341-c", "341 · C语言程序设计"
        if "分章练习" in p:
            m = re.match(r"第(\d+)章-(.+)", fname)
            chap = int(m.group(1)) if m else 99
            sub = 2 if fname.endswith("-2") else 1
            title = fname.replace("-1", "（上）").replace("-2", "（下）")
            return subj_id, subj_name, "chapter", title, (1, 1, chap, sub, fname)
        else:
            num = int(re.search(r"(\d+)", fname).group(1))
            return subj_id, subj_name, "mock", f"程序设计 · 模拟试卷（{'一二三四五'[num-1]}）", (1, 2, num, 0, fname)

    if p.startswith("341农业综合知识三/数据库/"):
        subj_id, subj_name = "341-db", "341 · 数据库技术"
        if "分章练习" in p:
            m = re.match(r"练习-(\d+)-(.+)", fname)
            chap = int(m.group(1)) if m else 99
            title = f"第{chap:02d}章-{m.group(2)}" if m else fname
            return subj_id, subj_name, "chapter", title, (2, 1, chap, 0, fname)
        else:
            num = int(re.search(r"(\d+)", fname).group(1))
            return subj_id, subj_name, "mock", f"数据库技术 · 模拟试卷（{'一二三四五'[num-1]}）", (2, 2, num, 0, fname)

    if p.startswith("341农业综合知识三/计算机网络/"):
        subj_id, subj_name = "341-net", "341 · 计算机网络"
        if "分章练习" in p:
            m = re.match(r"练习-(\d+)-(.+)", fname)
            chap = int(m.group(1)) if m else 99
            title = f"第{chap:02d}章-{m.group(2)}" if m else fname
            return subj_id, subj_name, "chapter", title, (3, 1, chap, 0, fname)
        else:
            num = int(re.search(r"(\d+)", fname).group(1))
            return subj_id, subj_name, "mock", f"计算机网络 · 模拟试卷（{'一二三四五'[num-1]}）", (3, 2, num, 0, fname)

    if p == "341农业综合知识三/mock-exam-01.tex":
        return "341-mix", "341 · 综合诊断卷", "mock", "341 综合诊断卷（一）", (4, 2, 1, 0, fname)

    if p.startswith("842信息化概论-单元练习/"):
        subj_id, subj_name = "842", "842 · 信息化概论（信息系统概论）"
        um = re.search(r"第(\d+)单元-([^/]+)/", p)
        unit_no = int(um.group(1)) if um else 99
        unit_name = um.group(2) if um else ""
        lm = re.match(r"练习-(\d+)-(.+)", fname)
        sub_no = int(lm.group(1)) if lm else 0
        sub_name = lm.group(2) if lm else fname
        title = f"第{unit_no:02d}单元({sub_no}) · {sub_name}"
        return subj_id, subj_name, "chapter", title, (5, 1, unit_no, sub_no, fname)

    if p.startswith("842信息化概论-模拟卷/"):
        subj_id, subj_name = "842", "842 · 信息化概论（信息系统概论）"
        num = int(re.search(r"(\d+)", fname).group(1))
        return subj_id, subj_name, "mock", f"842 信息化概论 · 整卷模拟（{'一二三四五'[num-1]}）", (5, 2, num, 0, fname)

    return "other", "其他", "other", fname, (9, 9, 0, 0, fname)


def pair_answer_path(qpath: Path) -> Path:
    b = qpath.name
    if b.startswith("mock-exam-"):
        return qpath.with_name(b.replace("mock-exam-", "answers-"))
    if b.startswith("练习-"):
        return qpath.with_name(b.replace("练习-", "答案-"))
    return qpath.with_name(b[:-4] + "-答案.tex")


def load_past_exams():
    """Load OCR/extracted past exam papers from tmp/ocr_out/_真题/."""
    base = ROOT / "tmp" / "ocr_out" / "_真题"
    if not base.exists():
        return []
    papers = []
    seen_hashes = set()
    for path in sorted(base.rglob("*.txt")):
        text = path.read_text(encoding="utf-8", errors="ignore").strip()
        if len(text) < 120:
            continue
        # Deduplicate near-identical files (e.g. 13农业知识综合三 vs 341 农业知识综合三)
        sig = re.sub(r"\s+", "", text)[:180]
        if sig in seen_hashes:
            continue
        seen_hashes.add(sig)
        rel = str(path.relative_to(base))
        ym = re.search(r"(20\d\d)", rel)
        year = ym.group(1) if ym else "历年"
        fname = path.stem
        if "842" in fname or "823" in fname or "822" in fname or "信息化" in fname or "信概" in fname:
            if "341" in fname or "农三" in fname:
                subj = "341 + 842"
            else:
                subj = "842 信息化概论"
        else:
            subj = "341 农业知识综合三"
        is_recall = "回忆" in fname or year in ("2021", "2022", "2023", "2024", "2025")
        papers.append({
            "id": f"past-{year}-{len(papers)+1}",
            "year": year,
            "subject": subj,
            "title": f"{year}年 {fname}",
            "isRecall": is_recall,
            "content": text,
        })
    papers.sort(key=lambda x: (-int(x["year"]) if x["year"].isdigit() else 0, x["subject"], x["title"]))
    return papers


def load_imported_banks():
    """Load independent xlsx banks declared in data/imported_banks.json."""
    manifest_path = OUT_DIR / "imported_banks.json"
    if not manifest_path.exists():
        print(f"[WARN] Imported bank manifest not found: {manifest_path}")
        return []
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    entries = manifest.get("banks", [])
    imported_banks = []
    for entry in entries:
        filename = entry["source"]
        candidates = [
            SOURCE_DIR / filename,
            ROOT / "tmp" / filename,
        ]
        source = next((path for path in candidates if path.exists()), None)
        if source is None:
            print(f"[WARN] Independent bank source not found: {filename}")
            continue

        bank = dict(entry["bank"])
        bank["source"] = source.name
        bank["standalone"] = True
        subject = dict(entry["subject"])
        subject["bankId"] = bank["id"]
        imported = import_objective_xlsx(
            source,
            bank=bank,
            subject=subject,
            question_prefix=entry["questionPrefix"],
            set_prefix=entry["setPrefix"],
        )
        print(
            f"[IMPORT] {source}: {len(imported['questions'])} questions "
            f"in {len(imported['sets'])} sets"
        )
        imported_banks.append(imported)
    return imported_banks


def main():
    scan_dirs = [
        ROOT / "341农业综合知识三",
        ROOT / "842信息化概论-单元练习",
        ROOT / "842信息化概论-模拟卷",
    ]
    q_files = []
    for d in scan_dirs:
        if not d.exists():
            continue
        for root_dir, _, fns in os.walk(d):
            if "/out" in root_dir or root_dir.endswith("/out"):
                continue
            for fn in sorted(fns):
                if fn.endswith(".tex") and "答案" not in fn and "answers" not in fn:
                    q_files.append(Path(root_dir) / fn)

    records = []
    for qf in q_files:
        rel = str(qf.relative_to(ROOT))
        info = classify_file(rel)
        records.append((info[4], qf, rel, info))
    records.sort(key=lambda x: x[0])

    sets_out = []
    questions_out = []
    flashcards_out = []
    knowledge_out = []

    stats = {
        "totalQuestions": 0,
        "bySubject": {},
        "byType": {},
        "missingKeys": [],
    }

    q_global_id = 0
    fc_global_id = 0

    for _, qf, rel, (subj_id, subj_name, exam_kind, set_title, _) in records:
        af = pair_answer_path(qf)
        if not af.exists():
            print(f"[WARN] Missing answer file for {rel}")
            continue

        q_tex = strip_comments(qf.read_text(encoding="utf-8"))
        a_tex = strip_comments(af.read_text(encoding="utf-8"))

        set_id = f"set-{len(sets_out)+1:02d}"

        # Extract unit/chapter scope from \unitcover or \examcover
        scope = ""
        um = re.search(r"\\unitcover\s*\{", q_tex)
        if um:
            p = um.end() - 1
            args = []
            for _ in range(5):
                arg, p = read_brace_arg(q_tex, p)
                args.append(arg or "")
            scope = html_to_plain(latex_to_html(args[4], inline=True))
        else:
            em = re.search(r"\\examcover\s*\{", q_tex)
            if em:
                p = em.end() - 1
                args = []
                for _ in range(6):
                    arg, p = read_brace_arg(q_tex, p)
                    args.append(arg or "")
                scope = html_to_plain(latex_to_html(args[2], inline=True))

        # Knowledge hub blocks
        knowmap, keyterms, contrasts = extract_knowledge_blocks(q_tex)
        if knowmap or keyterms or contrasts:
            knowledge_out.append({
                "setId": set_id,
                "subjectId": subj_id,
                "subjectName": subj_name,
                "title": set_title,
                "scope": scope,
                "knowmap": knowmap,
                "contrasts": contrasts,
                "termCount": len(keyterms),
            })
            for kt in keyterms:
                fc_global_id += 1
                flashcards_out.append({
                    "id": f"fc-{fc_global_id:04d}",
                    "setId": set_id,
                    "subjectId": subj_id,
                    "subjectName": subj_name,
                    "chapterTitle": set_title,
                    "term": kt["term"],
                    "termHtml": kt["termHtml"],
                    "defHtml": kt["defHtml"],
                    "defText": kt["defText"],
                })

        # Split questions and answers
        q_items = split_questions_with_sections(q_tex, is_answer=False)
        a_items = split_questions_with_sections(a_tex, is_answer=True)

        if rel == "341农业综合知识三/mock-exam-01.tex":
            a_items = fix_341_diagnostic_answers(a_items)

        if len(q_items) != len(a_items):
            print(f"[ERROR] Count mismatch in {rel}: {len(q_items)} Qs vs {len(a_items)} As")
            continue

        set_q_ids = []
        for local_idx, (qi, ai) in enumerate(zip(q_items, a_items), start=1):
            q_global_id += 1
            qid = f"q-{q_global_id:04d}"

            # For 341 combined diagnostic exam, re-tag subject by part
            eff_subj_id = subj_id
            eff_subj_name = subj_name
            if subj_id == "341-mix":
                if "C 语言" in qi["part"]:
                    eff_subj_id, eff_subj_name = "341-c", "341 · C语言程序设计"
                elif "计算机网络" in qi["part"]:
                    eff_subj_id, eff_subj_name = "341-net", "341 · 计算机网络"
                elif "数据库" in qi["part"]:
                    eff_subj_id, eff_subj_name = "341-db", "341 · 数据库技术"

            qtype = normalize_qtype(qi["section"])
            raw_stem = qi["raw"]

            # Clean judge trailing "（\quad）\quad 改正：\fixblank"
            if qtype == "judge":
                raw_stem = re.sub(r"\\quad\s*[（(]\s*(?:\\quad)?\s*[）)]\s*(?:\\quad\s*)?改正[：:]\s*\\fixblank", "", raw_stem)
                raw_stem = re.sub(r"[（(]\s*(?:\\quad)?\s*[）)]\s*$", "", raw_stem)

            options = None
            match_data = None
            if qtype in ("single", "multi"):
                raw_stem, options = parse_choices_macro(raw_stem)
                if not options:
                    print(f"[WARN] No options parsed for {qid} ({rel} #{local_idx})")
            elif qtype == "match":
                raw_stem, match_data = parse_matching_table(raw_stem)

            stem_html = latex_to_html(raw_stem)
            stem_plain = html_to_plain(stem_html)
            blank_count = stem_html.count('class="blank-slot"') if qtype == "fill" else 0

            ans_parsed = parse_answer_entry(ai["raw"], qtype)

            # Validate auto-gradable keys
            if qtype in ("single", "multi", "judge", "match") and ans_parsed["answerKey"] is None:
                stats["missingKeys"].append((qid, rel, local_idx, qtype, ans_parsed["answerPlain"][:60]))

            score = extract_per_q_score(qi["meta"])
            if score is None:
                sm = re.match(r"^[（(]\s*([0-9]+(?:\.[0-9]+)?)\s*分[）)]", stem_plain)
                if sm:
                    val = float(sm.group(1))
                    score = int(val) if val.is_integer() else val

            q_obj = {
                "id": qid,
                "setId": set_id,
                "setTitle": set_title,
                "examKind": exam_kind,
                "subjectId": eff_subj_id,
                "subjectName": eff_subj_name,
                "localNo": local_idx,
                "section": qi["section"],
                "type": qtype,
                "typeLabel": QTYPE_LABELS.get(qtype, "综合题"),
                "score": score,
                "stemHtml": stem_html,
                "stemText": stem_plain,
                "options": options,
                "matchData": match_data,
                "blankCount": blank_count,
                "answerKey": ans_parsed["answerKey"],
                "answerHtml": ans_parsed["answerHtml"],
                "answerPlain": ans_parsed["answerPlain"],
                "correctionHtml": ans_parsed["correctionHtml"],
                "blanks": ans_parsed["blanks"],
                "analysisHtml": ans_parsed["analysisHtml"],
                "sourceFile": rel,
            }
            questions_out.append(q_obj)
            set_q_ids.append(qid)

            stats["totalQuestions"] += 1
            stats["bySubject"][eff_subj_id] = stats["bySubject"].get(eff_subj_id, 0) + 1
            stats["byType"][qtype] = stats["byType"].get(qtype, 0) + 1

        sets_out.append({
            "id": set_id,
            "subjectId": subj_id,
            "subjectName": subj_name,
            "examKind": exam_kind,
            "title": set_title,
            "scope": scope,
            "questionCount": len(set_q_ids),
            "questionIds": set_q_ids,
            "hasKnowledge": bool(knowmap or keyterms or contrasts),
            "sourceFile": rel,
        })

    imported_banks = load_imported_banks()
    for imported_bank in imported_banks:
        sets_out.extend(imported_bank["sets"])
        questions_out.extend(imported_bank["questions"])
        for question in imported_bank["questions"]:
            stats["totalQuestions"] += 1
            stats["bySubject"][question["subjectId"]] = (
                stats["bySubject"].get(question["subjectId"], 0) + 1
            )
            stats["byType"][question["type"]] = (
                stats["byType"].get(question["type"], 0) + 1
            )

    past_exams = load_past_exams()

    subjects_meta = [
        {
            "id": "341-c",
            "course": "341 农业知识综合三",
            "name": "程序设计（C语言）",
            "shortName": "C语言",
            "color": "#3b82f6",
            "desc": "谭浩强《C程序设计》第五版 · 11章分章练习 + 2套模拟卷",
        },
        {
            "id": "341-db",
            "course": "341 农业知识综合三",
            "name": "数据库技术与应用",
            "shortName": "数据库",
            "color": "#10b981",
            "desc": "关系模型、SQL查询、范式规范化、事务并发恢复 · 5章练习 + 2套模拟卷",
        },
        {
            "id": "341-net",
            "course": "341 农业知识综合三",
            "name": "网络技术与应用",
            "shortName": "计算机网络",
            "color": "#8b5cf6",
            "desc": "谢希仁《计算机网络》第8版 · 9章分章练习 + 2套模拟卷",
        },
        {
            "id": "842",
            "course": "842 信息化概论（信息系统概论）",
            "name": "信息化概论 / 信息系统导论",
            "shortName": "信息系统概论",
            "color": "#f59e0b",
            "desc": "《信息系统导论》+ 农业信息化考纲 · 9单元21套练习 + 2套整卷模拟",
        },
    ]
    subjects_meta.extend(imported_bank["subject"] for imported_bank in imported_banks)

    # The original material is the default bank. Imported banks are kept as
    # first-class peers so their progress and generated papers remain separate.
    for subject in subjects_meta:
        subject.setdefault("bankId", "kaoyan")
    for question_set in sets_out:
        question_set.setdefault("bankId", "kaoyan")
    for question in questions_out:
        question.setdefault("bankId", "kaoyan")

    bank_meta = [
        {
            "id": "kaoyan",
            "name": "湖南农业大学考研题库",
            "shortName": "考研题库",
            "course": "341 农业知识综合三 · 842 信息化概论",
            "description": "仓库内精编分章练习、模拟卷、术语闪卡与历年真题。",
            "source": "仓库 .tex 试卷与 OCR 真题",
            "standalone": False,
        }
    ]
    bank_meta.extend(imported_bank["bank"] for imported_bank in imported_banks)
    for bank in bank_meta:
        bank["subjectIds"] = [
            subject["id"] for subject in subjects_meta if subject["bankId"] == bank["id"]
        ]
        bank["totalQuestions"] = sum(
            1 for question in questions_out if question["bankId"] == bank["id"]
        )
        bank["totalSets"] = sum(
            1 for question_set in sets_out if question_set["bankId"] == bank["id"]
        )

    by_bank = {
        bank["id"]: bank["totalQuestions"]
        for bank in bank_meta
    }
    by_type = {}
    for question in questions_out:
        by_type[question["type"]] = by_type.get(question["type"], 0) + 1

    payload = {
        "meta": {
            "title": "多题库刷题与模拟考试系统",
            "totalSets": len(sets_out),
            "totalQuestions": len(questions_out),
            "totalFlashcards": len(flashcards_out),
            "totalKnowledge": len(knowledge_out),
            "totalPastExams": len(past_exams),
            "bySubject": stats["bySubject"],
            "byType": by_type,
            "byBank": by_bank,
            "banks": bank_meta,
            "defaultBankId": "kaoyan",
            "subjects": subjects_meta,
            "typeLabels": QTYPE_LABELS,
        },
        "sets": sets_out,
        "questions": questions_out,
        "flashcards": flashcards_out,
        "knowledge": knowledge_out,
        "pastExams": past_exams,
    }

    json_path = OUT_DIR / "bank_data.json"
    js_path = OUT_DIR / "bank_data.js"

    json_str = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    js_path.write_text("window.EXAM_BANK_DATA = " + json_str + ";\n", encoding="utf-8")

    # Sanity checks: check for leaked LaTeX commands
    leaks = []
    leak_re = re.compile(r"\\(?:textbf|code|choices|choicesline|fillblank|qtypename|begin|end|anslines|fixblank|citem|quad|item|underline)\b")
    for q in questions_out:
        for field in ("stemHtml", "answerHtml", "analysisHtml"):
            val = q.get(field) or ""
            # Ignore inside <pre><code> blocks
            no_code = re.sub(r"<pre[^>]*>.*?</pre>", "", val, flags=re.S)
            no_code = re.sub(r"<code[^>]*>.*?</code>", "", no_code, flags=re.S)
            m = leak_re.search(no_code)
            if m:
                leaks.append((q["id"], field, m.group(0), q["sourceFile"]))

    print("=== BUILD SUMMARY ===")
    print(f"Sets:       {len(sets_out)}")
    print(f"Questions:  {len(questions_out)}")
    print(f"Flashcards: {len(flashcards_out)}")
    print(f"Knowledge:  {len(knowledge_out)}")
    print(f"Past Exams: {len(past_exams)}")
    print(f"By Subject: {stats['bySubject']}")
    print(f"By Type:    {by_type}")
    print(f"By Bank:    {by_bank}")
    print(f"Missing auto-grade keys: {len(stats['missingKeys'])}")
    for mk in stats["missingKeys"][:10]:
        print("  MISSING KEY:", mk)
    print(f"Leaked LaTeX cmds: {len(leaks)}")
    for lk in leaks[:15]:
        print("  LEAK:", lk)
    print(f"JS bundle size: {js_path.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
