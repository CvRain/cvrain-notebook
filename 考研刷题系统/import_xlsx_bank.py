#!/usr/bin/env python3
"""Import an externally supplied objective-question workbook.

The supported workbook layout is the training-question export used by the
information-system adaptation verifier source:

  A: hierarchical knowledge code (for example 1.2.3.4)
  B: hierarchy title, question type heading, question stem, or option list
  C: score on hierarchy rows

Question types are separated by 单选题 / 判断题 / 多选题 headings. Single-choice
items are stored as stem/options pairs; multiple-choice items use one pair.
Answers are embedded in the stem marker, such as ``(B)``, ``(ACD)`` or ``(√)``.
"""

from __future__ import annotations

import html
import re
from collections import OrderedDict
from pathlib import Path
from typing import Iterable
from xml.etree import ElementTree as ET
from zipfile import ZipFile


MAIN_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
TYPE_HEADINGS = {
    "单选题": "single",
    "判断题": "judge",
    "多选题": "multi",
}
TYPE_LABELS = {
    "single": "单选题",
    "judge": "判断题",
    "multi": "多选题",
}


def _cell_column(reference: str) -> str:
    return "".join(ch for ch in reference if ch.isalpha())


def _clean_cell(value: str) -> str:
    return (
        (value or "")
        .replace("_x000D_", "")
        .replace("\r\n", "\n")
        .replace("\r", "\n")
        .strip()
    )


def read_xlsx_rows(path: Path) -> list[dict[str, str]]:
    """Read the first worksheet using only Python's standard library."""
    with ZipFile(path) as workbook:
        shared_root = ET.fromstring(workbook.read("xl/sharedStrings.xml"))
        shared: list[str] = []
        for item in shared_root.findall(MAIN_NS + "si"):
            shared.append("".join(node.text or "" for node in item.iter(MAIN_NS + "t")))

        sheet = ET.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
        rows: list[dict[str, str]] = []
        for row in sheet.findall(".//" + MAIN_NS + "sheetData/" + MAIN_NS + "row"):
            values: dict[str, str] = {}
            for cell in row.findall(MAIN_NS + "c"):
                value_node = cell.find(MAIN_NS + "v")
                if value_node is None:
                    continue
                raw = value_node.text or ""
                if cell.attrib.get("t") == "s":
                    raw = shared[int(raw)]
                values[_cell_column(cell.attrib["r"])] = _clean_cell(raw)
            rows.append(values)
        return rows


def _parse_options(raw: str) -> list[dict[str, str]]:
    matches = list(re.finditer(r"(?m)^\s*[（(]([A-E])[）)]\s*", raw))
    options: list[dict[str, str]] = []
    seen: set[str] = set()
    for index, match in enumerate(matches):
        end = matches[index + 1].start() if index + 1 < len(matches) else len(raw)
        text = raw[match.end():end].strip()
        key = match.group(1)
        if not text or key in seen:
            continue
        seen.add(key)
        options.append({
            "key": key,
            "html": html.escape(text).replace("\n", "<br>"),
            "text": text,
        })
    return options


def _split_answer(stem: str, question_type: str) -> tuple[str, str | list[str] | bool]:
    if question_type == "single":
        pattern = r"[（(]([A-E])[）)]"
    elif question_type == "multi":
        pattern = r"[（(]([A-E]{2,5})[）)]"
    else:
        pattern = r"[（(]([√×])[）)]"

    matches = list(re.finditer(pattern, stem))
    if not matches:
        raise ValueError(f"Missing answer marker in stem: {stem[:100]!r}")
    match = matches[-1]
    clean_stem = f"{stem[:match.start()]}（　）{stem[match.end():]}"
    marker = match.group(1)
    if question_type == "single":
        return clean_stem, marker
    if question_type == "multi":
        return clean_stem, list(marker)
    return clean_stem, marker == "√"


def _answer_material(
    answer_key: str | list[str] | bool,
    options: list[dict[str, str]],
    question_type: str,
) -> tuple[str, str]:
    if question_type == "judge":
        plain = "正确（√）" if answer_key is True else "错误（×）"
        return plain, f"<p><strong>正确答案：</strong>{plain}</p>"

    keys = [answer_key] if isinstance(answer_key, str) else list(answer_key)
    by_key = {option["key"]: option for option in options}
    readable = "、".join(keys)
    correct_options = [
        f"{key}. {html.escape(by_key[key]['text']).replace(chr(10), '<br>')}"
        for key in keys
        if key in by_key
    ]
    answer_html = f"<p><strong>正确答案：{readable}</strong></p>"
    if correct_options:
        answer_html += "<p>" + "<br>".join(correct_options) + "</p>"
    plain = readable
    if correct_options:
        plain += "。" + "；".join(
            f"{key}. {by_key[key]['text']}" for key in keys if key in by_key
        )
    return plain, answer_html


def _split_question_blocks(rows: Iterable[dict[str, str]]) -> list[dict]:
    """Turn hierarchy rows plus type headings into question-bearing blocks."""
    hierarchy: dict[int, str] = {}
    hierarchy_codes: dict[int, str] = {}
    current: dict | None = None
    blocks: list[dict] = []

    def flush() -> None:
        nonlocal current
        if current and current["rows"]:
            blocks.append(current)
        current = None

    for row in rows:
        code = row.get("A", "").strip()
        text = row.get("B", "").strip()

        # Row 1 is the workbook title; row 2 is its column header.
        if code == "试题编码":
            continue
        if code == "信息系统适配验证师_三级_理论题库" and text == "":
            continue

        if code and re.fullmatch(r"\d+(?:\.\d+)*", code):
            flush()
            depth = len(code.split("."))
            hierarchy_codes = {k: v for k, v in hierarchy_codes.items() if k < depth}
            hierarchy = {k: v for k, v in hierarchy.items() if k < depth}
            hierarchy_codes[depth] = code
            if text:
                hierarchy[depth] = text
            continue

        if text in TYPE_HEADINGS:
            flush()
            current = {
                "type": TYPE_HEADINGS[text],
                "rows": [],
                "hierarchy": dict(hierarchy),
                "codes": dict(hierarchy_codes),
            }
            continue

        if current is not None and text:
            current["rows"].append(text)

    flush()
    return blocks


def import_objective_xlsx(
    source: Path,
    *,
    bank: dict,
    subject: dict,
    question_prefix: str,
    set_prefix: str,
) -> dict:
    """Import one workbook and return bank/subject/set/question records."""
    rows = read_xlsx_rows(source)
    blocks = _split_question_blocks(rows)
    questions: list[dict] = []
    grouped_sets: "OrderedDict[str, dict]" = OrderedDict()
    source_label = str(source.name)

    for block_index, block in enumerate(blocks, start=1):
        question_type = block["type"]
        block_rows = block["rows"]
        if question_type == "judge":
            pairs = [(block_rows[0], None)]
        elif question_type == "single":
            if len(block_rows) % 2:
                raise ValueError(
                    f"Single-choice block {block_index} does not contain stem/option pairs"
                )
            pairs = [
                (block_rows[i], block_rows[i + 1])
                for i in range(0, len(block_rows), 2)
            ]
        else:
            if len(block_rows) != 2:
                raise ValueError(
                    f"Multiple-choice block {block_index} should contain one stem and one option row"
                )
            pairs = [(block_rows[0], block_rows[1])]

        codes = block["codes"]
        hierarchy = block["hierarchy"]
        set_code = codes.get(2, codes.get(1, "misc"))
        set_title = hierarchy.get(2, hierarchy.get(1, "未分组"))
        if set_code not in grouped_sets:
            grouped_sets[set_code] = {
                "id": f"{set_prefix}-{re.sub(r'[^0-9A-Za-z]+', '-', set_code).strip('-')}",
                "bankId": bank["id"],
                "subjectId": subject["id"],
                "subjectName": subject["name"],
                "examKind": "chapter",
                "title": f"[{set_code}] {set_title}",
                "scope": hierarchy.get(1, ""),
                "questionIds": [],
                "hasKnowledge": False,
                "sourceFile": source_label,
            }
        question_set = grouped_sets[set_code]

        for stem_raw, options_raw in pairs:
            stem, answer_key = _split_answer(stem_raw, question_type)
            options = _parse_options(options_raw) if options_raw else []
            if question_type in ("single", "multi") and len(options) < 2:
                raise ValueError(
                    f"Could not parse options in block {block_index}: {options_raw[:100]!r}"
                )
            if question_type == "single":
                valid_keys = {option["key"] for option in options}
                if answer_key not in valid_keys:
                    raise ValueError(
                        f"Answer {answer_key!r} is absent from options in block {block_index}"
                    )
            elif question_type == "multi":
                valid_keys = {option["key"] for option in options}
                if any(key not in valid_keys for key in answer_key):
                    raise ValueError(
                        f"Multiple-choice answer {answer_key!r} is absent from options in block {block_index}"
                    )

            answer_plain, answer_html = _answer_material(
                answer_key, options, question_type
            )
            question = {
                "id": f"{question_prefix}-q-{len(questions) + 1:04d}",
                "setId": question_set["id"],
                "setTitle": question_set["title"],
                "examKind": "chapter",
                "subjectId": subject["id"],
                "subjectName": subject["name"],
                "bankId": bank["id"],
                "localNo": len(question_set["questionIds"]) + 1,
                "section": TYPE_LABELS[question_type],
                "type": question_type,
                "typeLabel": TYPE_LABELS[question_type],
                "score": 1,
                "stemHtml": f"<p>{html.escape(stem).replace(chr(10), '<br>')}</p>",
                "stemText": stem,
                "options": options or None,
                "matchData": None,
                "blankCount": 0,
                "answerKey": answer_key,
                "answerHtml": answer_html,
                "answerPlain": answer_plain,
                "correctionHtml": "",
                "blanks": None,
                "analysisHtml": (
                    "<p>本题答案由源题库直接标注，系统按标准答案自动判分。</p>"
                ),
                "sourceFile": source_label,
                "topicCode": codes.get(4, codes.get(3, "")),
                "topicTitle": hierarchy.get(4, hierarchy.get(3, "")),
                "chapterCode": set_code,
                "chapterTitle": set_title,
            }
            questions.append(question)
            question_set["questionIds"].append(question["id"])

    set_records = list(grouped_sets.values())
    for question_set in set_records:
        question_set["questionCount"] = len(question_set["questionIds"])

    return {
        "bank": bank,
        "subject": subject,
        "sets": set_records,
        "questions": questions,
    }
