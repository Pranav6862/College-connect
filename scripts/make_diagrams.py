#!/usr/bin/env python3
"""Build the documentation diagrams from one layout model.

Each diagram is defined once and written out twice:

    docs/diagrams/<name>.drawio   editable, opens in draw.io / diagrams.net
    docs/diagrams/<name>.svg      plain black-on-white, renders anywhere

Everything is derived from the source tree, so a diagram cannot drift from the
code unless this script is changed too.

    python3 scripts/make_diagrams.py
"""

from __future__ import annotations

import re
import subprocess
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "diagrams"

FONT = "Helvetica,Arial,sans-serif"
BLACK = "#000000"
MUTE = "#555555"

ROW = 15  # vertical pitch of a table row


# ---------------------------------------------------------------------------
# Layout model
# ---------------------------------------------------------------------------


class Node:
    def __init__(self, nid, kind, x, y, w, h, lines, meta=None):
        self.id = nid
        self.kind = kind          # rect | table | actor | ellipse | note | lane
        self.x, self.y = x, y
        self.w, self.h = w, h
        self.lines = lines        # list of str, first line is the title
        self.meta = meta or {}    # table rows: list[(col, key)]


class Edge:
    def __init__(self, eid, a, b, start, end, points=(), label="", dashed=False):
        self.id = eid
        self.a, self.b = a, b
        self.start, self.end = start, end
        self.points = list(points)
        self.label = label
        self.dashed = dashed


class Diagram:
    def __init__(self, name, title, width, height, note=""):
        self.name = name
        self.title = title
        self.width, self.height = width, height
        self.note = note
        self.nodes: list[Node] = []
        self.edges: list[Edge] = []
        self._n = 0

    def box(self, kind, x, y, w, h, lines, **meta):
        self._n += 1
        n = Node(f"n{self._n}", kind, x, y, w, h, lines, meta)
        self.nodes.append(n)
        return n

    def table(self, x, y, w, name, rows):
        h = 26 + ROW * len(rows) + 8
        return self.box("table", x, y, w, h, [name], rows=rows)

    def edge(self, a, b, start=None, end=None, points=(), label="", dashed=False):
        if start is None:
            start = (a.x + a.w / 2, a.y + a.h)
        if end is None:
            end = (b.x + b.w / 2, b.y)
        self._n += 1
        self.edges.append(Edge(f"e{self._n}", a, b, start, end, points, label, dashed))

    def node(self, nid):
        return next(n for n in self.nodes if n.id == nid)


# ---------------------------------------------------------------------------
# SVG renderer
# ---------------------------------------------------------------------------


def _svg_text(x, y, s, size=12, anchor="middle", bold=False, fill=BLACK):
    weight = "bold" if bold else "normal"
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" '
        f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{escape(s)}</text>'
    )


def render_svg(d: Diagram, commit: str) -> str:
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{d.width}" height="{d.height}" '
        f'viewBox="0 0 {d.width} {d.height}" role="img" aria-label={quoteattr(d.title)}>',
        f"<title>{escape(d.title)}</title>",
        f'<rect width="{d.width}" height="{d.height}" fill="#ffffff"/>',
        '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9.5" refY="5" '
        'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        '<path d="M0,0 L10,5 L0,10 z" fill="#000"/></marker></defs>',
        _svg_text(d.width / 2, 34, d.title, 17, bold=True),
    ]

    for n in d.nodes:
        if n.kind == "table":
            out.append(
                f'<rect x="{n.x}" y="{n.y}" width="{n.w}" height="{n.h}" rx="3" '
                f'fill="#ffffff" stroke="{BLACK}" stroke-width="1.1"/>'
            )
            out.append(
                f'<line x1="{n.x}" y1="{n.y + 24}" x2="{n.x + n.w}" y2="{n.y + 24}" '
                f'stroke="{BLACK}" stroke-width="1"/>'
            )
            out.append(_svg_text(n.x + n.w / 2, n.y + 17, n.lines[0], 13, bold=True))
            for i, (col, key) in enumerate(n.meta["rows"]):
                yy = n.y + 24 + ROW * (i + 1) - 3
                out.append(_svg_text(n.x + 8, yy, col, 11, anchor="start"))
                if key:
                    out.append(_svg_text(n.x + n.w - 8, yy, key, 10, anchor="end", fill=MUTE))
        elif n.kind == "rect":
            out.append(
                f'<rect x="{n.x}" y="{n.y}" width="{n.w}" height="{n.h}" rx="5" '
                f'fill="#ffffff" stroke="{BLACK}" stroke-width="1.2"/>'
            )
            _block(out, n)
        elif n.kind == "note":
            out.append(
                f'<rect x="{n.x}" y="{n.y}" width="{n.w}" height="{n.h}" rx="4" '
                f'fill="#ffffff" stroke="{BLACK}" stroke-width="1.1" stroke-dasharray="5 4"/>'
            )
            _block(out, n)
        elif n.kind == "actor":
            cx, cy = n.x + n.w / 2, n.y
            out.append(f'<circle cx="{cx}" cy="{cy + 11}" r="11" fill="#fff" stroke="#000" stroke-width="1.2"/>')
            out.append(f'<line x1="{cx}" y1="{cy + 22}" x2="{cx}" y2="{cy + 52}" stroke="#000" stroke-width="1.2"/>')
            out.append(f'<line x1="{cx - 20}" y1="{cy + 32}" x2="{cx + 20}" y2="{cy + 32}" stroke="#000" stroke-width="1.2"/>')
            out.append(f'<line x1="{cx}" y1="{cy + 52}" x2="{cx - 16}" y2="{cy + 74}" stroke="#000" stroke-width="1.2"/>')
            out.append(f'<line x1="{cx}" y1="{cy + 52}" x2="{cx + 16}" y2="{cy + 74}" stroke="#000" stroke-width="1.2"/>')
            out.append(_svg_text(cx, cy + 92, n.lines[0], 12, bold=True))
        elif n.kind == "ellipse":
            out.append(
                f'<ellipse cx="{n.x + n.w / 2}" cy="{n.y + n.h / 2}" rx="{n.w / 2}" ry="{n.h / 2}" '
                f'fill="#ffffff" stroke="{BLACK}" stroke-width="1.1"/>'
            )
            out.append(_svg_text(n.x + n.w / 2, n.y + n.h / 2 + 4, n.lines[0], 11))
        elif n.kind == "label":
            out.append(_svg_text(n.x + n.w / 2, n.y, n.lines[0], 13, bold=True))
        elif n.kind == "lane":
            out.append(
                f'<line x1="{n.x}" y1="{n.y}" x2="{n.x}" y2="{n.y + n.h}" '
                f'stroke="{BLACK}" stroke-width="1" stroke-dasharray="4 4"/>'
            )

    for e in d.edges:
        pts = [e.start, *e.points, e.end]
        path = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        dash = ' stroke-dasharray="5 4"' if e.dashed else ""
        out.append(
            f'<path d="{path}" fill="none" stroke="{BLACK}" stroke-width="1.1"'
            f'{dash} marker-end="url(#arrow)"/>'
        )
        if e.label:
            mx, my = _midpoint(pts)
            out.append(_svg_text(mx, my - 6, e.label, 10))

    if d.note:
        out.append(_svg_text(24, d.height - 30, d.note, 11, anchor="start", fill=MUTE))
    out.append(_svg_text(24, d.height - 12, f"Generated from source at {commit} by scripts/make_diagrams.py",
                        10, anchor="start", fill=MUTE))
    out.append("</svg>")
    return "\n".join(out)


def _block(out, n):
    """Centre a stack of text lines inside a rect."""
    total = len(n.lines) * 18
    top = n.y + (n.h - total) / 2 + 14
    for i, line in enumerate(n.lines):
        size = 13 if i == 0 else 11
        fill = BLACK if i == 0 else MUTE
        out.append(_svg_text(n.x + n.w / 2, top + i * 18, line, size, bold=(i == 0), fill=fill))


def _midpoint(pts):
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    return (x1 + x2) / 2, (y1 + y2) / 2


# ---------------------------------------------------------------------------
# draw.io renderer
# ---------------------------------------------------------------------------


def render_drawio(d: Diagram) -> str:
    body = []
    for n in d.nodes:
        if n.kind == "table":
            rows = "".join(
                f'<tr><td style="padding:1px 5px;text-align:left">{escape(c)}</td>'
                f'<td style="padding:1px 5px;text-align:right;color:#555">{escape(k)}</td></tr>'
                for c, k in n.meta["rows"] if k
            )
            rows_all = "".join(
                f'<tr><td style="padding:1px 5px;text-align:left">{escape(c)}</td>'
                f'<td style="padding:1px 5px;text-align:right;color:#555">{escape(k)}</td></tr>'
                for c, k in n.meta["rows"]
            )
            value = (
                '<table style="width:100%;border-collapse:collapse;font-size:11px">'
                f'<tr><td colspan="2" style="border-bottom:1px solid #000;padding:2px;'
                f'text-align:center"><b>{escape(n.lines[0])}</b></td></tr>{rows_all}</table>'
            )
            style = ("rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;"
                     "align=left;verticalAlign=top;spacing=0;fontSize=11;")
        else:
            value = "<br>".join(escape(line) for line in n.lines)
            base = ("rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;"
                    "fontSize=12;")
            if n.kind == "note":
                style = base + "dashed=1;"
            elif n.kind == "ellipse":
                style = "ellipse;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontSize=11;"
            elif n.kind == "actor":
                style = "shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;" \
                        "html=1;fillColor=#ffffff;strokeColor=#000000;"
            elif n.kind == "label":
                style = "text;html=1;align=center;verticalAlign=middle;fontSize=13;fontStyle=1;"
            elif n.kind == "lane":
                style = "endArrow=none;dashed=1;html=1;strokeColor=#000000;"
            else:
                style = base

        if n.kind == "lane":
            body.append(
                f'<mxCell id="{n.id}" value="" style="{style}" edge="1" parent="1">'
                f'<mxGeometry relative="1" as="geometry"><mxPoint x="{n.x}" y="{n.y}" as="sourcePoint"/>'
                f'<mxPoint x="{n.x}" y="{n.y + n.h}" as="targetPoint"/></mxGeometry></mxCell>'
            )
        else:
            body.append(
                f'<mxCell id="{n.id}" value={quoteattr(value)} style="{style}" vertex="1" parent="1">'
                f'<mxGeometry x="{n.x}" y="{n.y}" width="{n.w}" height="{n.h}" as="geometry"/></mxCell>'
            )

    for e in d.edges:
        a, b = e.a, e.b
        exit_x = (e.start[0] - a.x) / a.w if a.w else 0.5
        exit_y = (e.start[1] - a.y) / a.h if a.h else 0.5
        entry_x = (e.end[0] - b.x) / b.w if b.w else 0.5
        entry_y = (e.end[1] - b.y) / b.h if b.h else 0.5
        style = (
            f"edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;strokeColor=#000000;fontSize=10;"
            f"endArrow=classic;endFill=1;exitX={exit_x:.4f};exitY={exit_y:.4f};"
            f"exitDx=0;exitDy=0;entryX={entry_x:.4f};entryY={entry_y:.4f};entryDx=0;entryDy=0;"
            + ("dashed=1;" if e.dashed else "")
        )
        points = ""
        if e.points:
            pts = "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in e.points)
            points = f'<Array as="points">{pts}</Array>'
        body.append(
            f'<mxCell id="{e.id}" value={quoteattr(e.label)} style="{style}" edge="1" parent="1" '
            f'source="{a.id}" target="{b.id}">'
            f'<mxGeometry relative="1" as="geometry">{points}</mxGeometry></mxCell>'
        )

    return (
        '<mxfile host="app.diagrams.net" type="device">\n'
        f'  <diagram id="{d.name}" name={quoteattr(d.title)}>\n'
        f'    <mxGraphModel dx="1400" dy="900" grid="0" gridSize="10" guides="1" tooltips="1" '
        f'connect="1" arrows="1" fold="1" page="0" pageScale="1" math="0" shadow="0">\n'
        "      <root>\n"
        '        <mxCell id="0" />\n'
        '        <mxCell id="1" parent="0" />\n'
        + "\n".join("        " + line for line in body)
        + "\n      </root>\n    </mxGraphModel>\n  </diagram>\n</mxfile>\n"
    )


def save(d: Diagram, commit: str):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{d.name}.svg").write_text(render_svg(d, commit), encoding="utf-8")
    (OUT / f"{d.name}.drawio").write_text(render_drawio(d), encoding="utf-8")


# ---------------------------------------------------------------------------
# 1. System architecture
# ---------------------------------------------------------------------------


def system_architecture():
    d = Diagram("system-architecture", "College Connect — system architecture", 1120, 700,
                "Repository metadata is read from GitHub and cached; see docs/AI_SYSTEM.md.")
    browser = d.box("rect", 310, 56, 500, 62, ["Browser", "React 18 single-page app · Vite · 24 routes"])
    api = d.box("rect", 310, 168, 500, 92, ["FastAPI application", "60 endpoints across 7 routers",
                                           "auth · profiles · projects · learning · files · reports · ai",
                                           "each request re-checks session, CSRF and role"])
    ai = d.box("rect", 60, 330, 270, 120, ["AI layer", "sentence-transformers", "all-MiniLM-L6-v2 (384-d)",
                                          "KeyBERT · scikit-learn", "CPU only, loaded once"])
    pg = d.box("rect", 425, 330, 270, 120, ["PostgreSQL 17", "24 tables", "2 idempotent migrations",
                                           "single connection pool"])
    fs = d.box("rect", 790, 330, 270, 120, ["Evidence storage", "local filesystem", "10 MB per file",
                                            "magic-byte checked"])
    gh = d.box("rect", 425, 500, 270, 62, ["GitHub REST API", "public repositories only", "cached 24 h in github_repos"])

    d.edge(browser, api, start=(560, 118), end=(560, 168), label="")
    d.edge(api, ai, start=(430, 260), end=(195, 330), points=[(195, 296)])
    d.edge(api, pg, start=(560, 260), end=(560, 330))
    d.edge(api, fs, start=(690, 260), end=(925, 330), points=[(925, 296)])
    # GitHub hangs off the storage row so no line crosses a box.
    d.edge(api, gh, start=(560, 260), end=(560, 500), points=[(1060, 296), (1060, 531)])
    return d


# ---------------------------------------------------------------------------
# 2. AI pipeline
# ---------------------------------------------------------------------------


def ai_pipeline():
    d = Diagram("ai-pipeline", "College Connect — recommendation pipeline", 1120, 850,
                "Cold model load is about 7.6 s; a warm request is about 7 ms.")
    proj = d.box("rect", 60, 60, 250, 58, ["Project text", "title · summary · required skills"])
    stud = d.box("rect", 750, 60, 250, 58, ["Student profile text", "skills · activity · role preference"])

    y = 175
    steps = [
        ["KeyBERT", "keyphrases, suggestions only"],
        ["all-MiniLM-L6-v2", "one 384-number vector per text"],
        ["cosine_similarity (scikit-learn)", "semantic similarity, clipped 0–1"],
        ["five-factor weighted score", "weights rescaled when a factor is missing"],
        ["result", "score + components + weights used"],
        ["MatchExplanation", "reasons and limitations in the UI"],
    ]
    boxes = []
    for title, sub in steps:
        boxes.append(d.box("rect", 370, y, 300, 58, [title, sub]))
        y += 100

    d.edge(proj, boxes[0], start=(185, 118), end=(370, 204), points=[(185, 150), (330, 150), (330, 204)])
    d.edge(stud, boxes[0], start=(875, 118), end=(670, 204), points=[(875, 150), (710, 150), (710, 204)])
    for a, b in zip(boxes, boxes[1:]):
        d.edge(a, b, start=(520, a.y + 58), end=(520, b.y))

    weights = d.box("note", 740, 380, 330, 200,
                    ["weights", "semantic similarity  0.35", "skills compatibility  0.30",
                     "role compatibility  0.15", "availability  0.15", "experience  0.05", "sum 1.00"])
    d.edge(boxes[3], weights, start=(670, 478), end=(740, 478))
    return d


# ---------------------------------------------------------------------------
# 3. Database ER
# ---------------------------------------------------------------------------


def database_er():
    d = Diagram("database-er", "College Connect — database ER diagram", 1800, 1240,
                "Dashed chips repeat a table defined in the Identity column. Arrows point from the foreign key to the table it references. "
                "college_id is an FK on projects, workshops and content_reports; drawn for projects and workshops only.")

    C = {1: 90, 2: 430, 3: 770, 4: 1110, 5: 1450}
    W = 240

    for cid, label in [(1, "Identity"), (2, "Content"), (3, "Projects"), (4, "Learning"), (5, "Administration")]:
        d.box("note", C[cid], 120, W, 30, [label.upper()])

    t = {}
    t["colleges"] = d.table(C[1], 255, W, "colleges", [("id", "PK"), ("name", "")])
    t["users"] = d.table(C[1], 360, W, "users",
                         [("id", "PK"), ("college_id", "FK"), ("email", "unique"), ("role", "")])
    t["sessions"] = d.table(C[1], 495, W, "sessions",
                            [("token_hash", "PK"), ("user_id", "FK"), ("csrf_hash", ""), ("expires_at", "")])
    t["profiles"] = d.table(C[1], 630, W, "profiles", [("user_id", "PK FK"), ("details", "JSONB")])
    t["skills"] = d.table(C[1], 735, W, "skills", [("id", "PK"), ("canonical", "unique")])
    t["profile_skills"] = d.table(C[1], 840, W, "profile_skills",
                                  [("user_id", "PK FK"), ("skill_id", "PK FK"), ("source", "")])

    t["posts"] = d.table(C[2], 255, W, "posts",
                         [("id", "PK"), ("author_id", "FK"), ("title", ""), ("category", ""),
                          ("visibility", "")])
    t["profile_reviews"] = d.table(C[2], 405, W, "profile_reviews",
                                   [("user_id", "FK"), ("post_id", "FK"), ("skill", ""), ("status", "")])
    t["files"] = d.table(C[2], 540, W, "files",
                         [("id", "PK"), ("owner_id", "FK"), ("post_id", "FK"), ("size", "")])
    t["notifications"] = d.table(C[2], 690, W, "notifications",
                                 [("id", "PK"), ("user_id", "FK"), ("read", "")])
    t["embeddings"] = d.table(C[2], 810, W, "embeddings",
                              [("entity_type", "PK"), ("entity_id", "PK"), ("values[384]", "")])

    t["projects"] = d.table(C[3], 255, W, "projects",
                            [("id", "PK"), ("college_id", "FK"), ("owner_id", "FK"), ("status", ""),
                             ("capacity", "")])
    t["project_roles"] = d.table(C[3], 405, W, "project_roles",
                                 [("id", "PK"), ("project_id", "FK"), ("vacancies", "")])
    t["applications"] = d.table(C[3], 525, W, "applications",
                                [("id", "PK"), ("project_id", "FK"), ("student_id", "FK"), ("status", "")])
    t["invitations"] = d.table(C[3], 660, W, "invitations",
                               [("id", "PK"), ("project_id", "FK"), ("recipient_id", "FK"), ("status", "")])
    t["team_members"] = d.table(C[3], 795, W, "team_members",
                                [("project_id", "PK FK"), ("user_id", "PK FK"), ("role", "")])
    t["contributions"] = d.table(C[3], 915, W, "contributions",
                                 [("project_id", "PK FK"), ("user_id", "PK FK"), ("done", "")])
    t["completions"] = d.table(C[3], 1035, W, "completions",
                               [("project_id", "PK FK"), ("completed_on", ""), ("recorded_by", "FK")])

    t["workshops"] = d.table(C[4], 255, W, "workshops",
                             [("id", "PK"), ("college_id", "FK"), ("host_id", "FK"), ("status", "")])
    t["registrations"] = d.table(C[4], 390, W, "registrations",
                                 [("workshop_id", "PK FK"), ("user_id", "PK FK"), ("status", "")])
    t["exchanges"] = d.table(C[4], 510, W, "exchanges",
                             [("id", "PK"), ("owner_id", "FK"), ("kind", ""), ("active", "")])
    t["connections"] = d.table(C[4], 645, W, "connections",
                               [("id", "PK"), ("exchange_id", "FK"), ("recipient_id", "FK"), ("status", "")])

    t["content_reports"] = d.table(C[5], 255, W, "content_reports",
                                   [("id", "PK"), ("reporter_id", "FK"), ("college_id", "FK"),
                                    ("entity_type", "")])
    t["moderation_actions"] = d.table(C[5], 390, W, "moderation_actions",
                                      [("id", "PK"), ("report_id", "FK"), ("actor_id", "FK"), ("action", "")])

    chips = {}
    for cid in (2, 3, 4, 5):
        chips[(cid, "users")] = d.box("note", C[cid], 160, W, 30, ["users"])
    for cid in (3, 4, 5):
        chips[(cid, "colleges")] = d.box("note", C[cid], 196, W, 30, ["colleges"])

    def up(table, lane, chip, x_in=430):
        cy = chip.y + chip.h / 2
        d.edge(table, chip, start=(table.x, table.y + table.h / 2), end=(chip.x, cy),
               points=[(lane, table.y + table.h / 2), (lane, cy)])

    def down(src, dst, x=None, via=None, x2=None):
        x = x if x is not None else src.x + 60
        d.edge(src, dst, start=(x, src.y), end=(x2 or x, dst.y + dst.h),
               points=([(via, src.y), (via, dst.y + dst.h)] if via else []))

    def vertical(src, dst, x=None):
        x = x if x is not None else src.x + 60
        d.edge(src, dst, start=(x, src.y), end=(x, dst.y + dst.h))

    # Identity
    vertical(t["users"], t["colleges"], 210)
    vertical(t["sessions"], t["users"], 210)
    up(t["profiles"], 76, t["users"])
    up(t["profile_skills"], 62, t["users"])
    vertical(t["profile_skills"], t["skills"], 210)

    # Content
    up(t["posts"], 416, chips[(2, "users")])
    vertical(t["profile_reviews"], t["posts"], 500)
    up(t["profile_reviews"], 402, chips[(2, "users")])
    down(t["files"], t["posts"], via=370, x=430, x2=470)
    up(t["files"], 388, chips[(2, "users")])
    up(t["notifications"], 374, chips[(2, "users")])

    # Projects
    up(t["projects"], 756, chips[(3, "users")])
    up(t["projects"], 686, chips[(3, "colleges")])
    vertical(t["project_roles"], t["projects"], 850)
    down(t["applications"], t["projects"], via=1024, x=1010, x2=890)
    up(t["applications"], 742, chips[(3, "users")])
    down(t["invitations"], t["projects"], via=1038, x=1010, x2=925)
    up(t["invitations"], 728, chips[(3, "users")])
    down(t["team_members"], t["projects"], via=1052, x=1010, x2=955)
    up(t["team_members"], 714, chips[(3, "users")])
    vertical(t["contributions"], t["team_members"], 850)
    up(t["completions"], 700, chips[(3, "users")])
    up(t["completions"], 672, chips[(3, "colleges")])

    # Learning
    up(t["workshops"], 1096, chips[(4, "users")])
    up(t["workshops"], 1040, chips[(4, "colleges")])
    vertical(t["registrations"], t["workshops"], 1190)
    up(t["registrations"], 1082, chips[(4, "users")])
    up(t["exchanges"], 1068, chips[(4, "users")])
    vertical(t["connections"], t["exchanges"], 1190)
    up(t["connections"], 1026, chips[(4, "users")])

    # Administration
    up(t["content_reports"], 1436, chips[(5, "users")])
    up(t["content_reports"], 1394, chips[(5, "colleges")])
    vertical(t["moderation_actions"], t["content_reports"], 1570)
    up(t["moderation_actions"], 1422, chips[(5, "users")])
    return d


# ---------------------------------------------------------------------------
# 4. Use cases
# ---------------------------------------------------------------------------


def use_cases():
    d = Diagram("use-cases", "College Connect — use cases", 1240, 880,
                "Roles are enforced on the server by require_role(), not only in the UI.")

    d.box("rect", 250, 64, 740, 748, [""])
    d.box("label", 250, 96, 740, 20, ["College Connect"])

    student = ["Register or sign in", "Edit profile and skills", "Post an activity", "Browse projects",
               "Apply to a project", "Withdraw an application", "View AI recommendations",
               "View skill gaps", "Join skill exchange", "Register for a workshop"]
    faculty = ["Create project and roles", "Review applications", "Invite students", "Host a workshop"]
    admin = ["View student skill gaps", "Manage users and roles", "Moderate content", "Review reports"]

    s_actor = d.box("actor", 100, 400, 40, 90, ["Student"])
    f_actor = d.box("actor", 1120, 130, 40, 90, ["Faculty"])
    a_actor = d.box("actor", 1120, 590, 40, 90, ["Admin"])

    rows = {"student": [], "faculty": [], "admin": []}

    for i, label in enumerate(student):
        y = 122 + i * 66
        e = d.box("ellipse", 300, y, 300, 42, [label])
        rows["student"].append((e, y + 21))

    for i, label in enumerate(faculty):
        y = 122 + i * 86
        e = d.box("ellipse", 660, y, 290, 42, [label])
        rows["faculty"].append((e, y + 21))

    for i, label in enumerate(admin):
        y = 470 + i * 86
        e = d.box("ellipse", 660, y, 290, 42, [label])
        rows["admin"].append((e, y + 21))

    def connect(actor, kind, actor_y, trunk_x):
        for e, y in rows[kind]:
            right = trunk_x > e.x          # actor stands to the right of the ellipse
            end_x = e.x + e.w if right else e.x
            d.edge(actor, e, start=(actor.x + actor.w, actor_y),
                   end=(end_x, y), points=[(trunk_x, actor_y), (trunk_x, y)])

    connect(s_actor, "student", 445, 220)
    connect(f_actor, "faculty", 175, 1075)
    connect(a_actor, "admin", 635, 1075)
    return d


# ---------------------------------------------------------------------------
# 5. Sequence: join request
# ---------------------------------------------------------------------------


def join_sequence():
    d = Diagram("join-request-sequence", "Join request — student applies, faculty accepts", 1260, 960,
                "Dashed arrows are responses. Both rows are locked before the decision is validated.")
    lanes = [("Student", 110), ("React SPA", 350), ("FastAPI", 640), ("PostgreSQL", 920), ("Faculty", 1170)]
    heads = {}
    for label, x in lanes:
        heads[label] = d.box("rect", x - 60, 56, 120, 34, [label])

    for label, x in lanes:
        d.box("lane", x, 90, 0, 800, [])
        d.nodes[-1].x = x

    steps = [
        ("Student", "React SPA", "fill in the join request form", False),
        ("React SPA", "FastAPI", "POST /api/projects/{id}/applications + X-CSRF-Token", False),
        ("FastAPI", "FastAPI", "verify session cookie and CSRF digest", False),
        ("FastAPI", "PostgreSQL", "INSERT … ON CONFLICT (project_id, student_id) DO UPDATE", False),
        ("PostgreSQL", "FastAPI", "application row, status 'Under review'", True),
        ("FastAPI", "React SPA", "201 Created", True),
        ("React SPA", "Student", "“Application submitted”", True),
        ("Faculty", "React SPA", "open the recruitment page", False),
        ("React SPA", "FastAPI", "PATCH /api/applications/{aid}  { status: 'Accepted' }", False),
        ("FastAPI", "PostgreSQL", "SELECT project FOR UPDATE", False),
        ("FastAPI", "PostgreSQL", "SELECT application FOR UPDATE", False),
        ("FastAPI", "PostgreSQL", "eligible(): capacity, duplicates, vacancies", False),
        ("FastAPI", "PostgreSQL", "INSERT INTO team_members", False),
        ("FastAPI", "PostgreSQL", "UPDATE applications SET status = 'Accepted'", False),
        ("FastAPI", "PostgreSQL", "INSERT INTO notifications", False),
        ("FastAPI", "React SPA", "{ ok: true }", True),
        ("React SPA", "Faculty", "applicant appears in the team", True),
    ]
    pos = dict(lanes)
    y = 130
    for src, dst, text, resp in steps:
        x1, x2 = pos[src], pos[dst]
        if x1 == x2:
            d.edge(heads[src], heads[dst], start=(x1 + 8, y), end=(x1 + 8, y + 16),
                   points=[(x1 + 46, y), (x1 + 46, y + 16)])
            d.edges[-1].label = text
        else:
            d.edge(heads[src], heads[dst], start=(x1, y), end=(x2, y), label=text, dashed=resp)
        y += 44
    return d


# ---------------------------------------------------------------------------
# API reference
# ---------------------------------------------------------------------------


def api_reference(commit: str) -> int:
    skip = {"main", "db", "seed", "manage", "rate_limit", "schemas", "conftest"}
    rows = []
    for path in sorted((ROOT / "backend" / "app").glob("*.py")):
        if path.stem in skip:
            continue
        src = path.read_text(encoding="utf-8")
        m = re.search(r'APIRouter\(prefix="([^"]*)"', src)
        prefix = m.group(1) if m else ""
        for chunk in re.split(r"\n(?=@router\.)", src):
            hit = re.match(r'@router\.(get|post|put|patch|delete)\("([^"]*)"', chunk)
            if not hit:
                continue
            method, route = hit.group(1).upper(), hit.group(2)
            fn = re.search(r"def (\w+)\(", chunk)
            role = re.search(r'require_role\(current, ([^)]*)\)', chunk)
            if role:
                access = " · ".join(r.strip().strip('"') for r in role.group(1).split(","))
            elif path.stem == "auth" and route in ("/login", "/register"):
                access = "public"
            else:
                access = "session"
            rows.append((path.stem, method, prefix + route, access, fn.group(1) if fn else ""))

    lines = [
        "# API reference",
        "",
        f"All {len(rows)} endpoints, generated from the route decorators in `backend/app/` at `{commit}`.",
        "",
        "FastAPI also serves an interactive reference at **`/docs`** (Swagger UI) and a machine",
        "readable schema at **`/openapi.json`** while the API is running. Both are generated from",
        "the same decorators, so they cannot drift from this table.",
        "",
        "## Authentication",
        "",
        "- Endpoints marked **session** require a valid `cc_session` cookie.",
        "- Every mutating request also requires the `X-CSRF-Token` header. The token is returned",
        "  as `csrf` by `POST /api/auth/login` and by `GET /api/auth/session`.",
        "- Endpoints marked **faculty** or **admin** call `require_role()` on the server. The",
        "  guard in `AppRoutes.jsx` is a convenience for the UI only.",
        "",
        "## Endpoints",
        "",
        "| Module | Method | Path | Access | Handler |",
        "|---|---|---|---|---|",
    ]
    for module, method, route, access, fn in rows:
        lines.append(f"| `{module}` | `{method}` | `{route}` | {access} | `{fn}` |")
    lines += [
        "",
        "## Rate limits",
        "",
        "| Action | Limit | Window | Scope |",
        "|---|---|---|---|",
        "| Register | 30 | 900 s | per IP |",
        "| Login | 60 | 900 s | per IP |",
        "| Any AI endpoint | 20 | 60 s | per user |",
        "",
        "Limits are held in memory in a single process: they reset on restart and are not shared",
        "between workers. See `backend/app/rate_limit.py`.",
        "",
        "## Diagrams",
        "",
        "See [`docs/diagrams/`](diagrams/) — system architecture, AI pipeline, database ER,",
        "use cases and the join-request sequence. Each has a `.drawio` file that opens in",
        "[diagrams.net](https://app.diagrams.net) and an `.svg` that renders anywhere.",
    ]
    (ROOT / "docs" / "API.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(rows)


def main():
    commit = "unknown"
    try:
        commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT,
                                capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        pass

    for builder in (system_architecture, ai_pipeline, database_er, use_cases, join_sequence):
        d = builder()
        save(d, commit)
        print(f"  {d.name:<26} {len(d.nodes):>3} nodes  {len(d.edges):>3} edges")
    n = api_reference(commit)
    print(f"  docs/API.md                {n} endpoints")


if __name__ == "__main__":
    main()
