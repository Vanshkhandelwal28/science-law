# Diagrams

| File | What it shows |
|---|---|
| `architecture.png` | The full layered system architecture: presentation → API → domain modules → infrastructure → data at rest, plus the opt-in trust boundary. Poster-ready for the exhibition board. |
| `_generate_architecture.py` | Script that produced the PNG (Pillow). Edit the `mods` / `infra` / `stores` lists to update it. |

Regenerate after an architecture change:

```bash
python3 -m venv .venv-docs && .venv-docs/bin/pip install pillow
.venv-docs/bin/python docs/diagrams/_generate_architecture.py
```

Other diagrams in this project are **Mermaid**, so they stay editable text and render on GitHub:

- [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §4 — system context, container view, request lifecycle, upload pipeline, AI request flow, DocTrace data flow
- [`../DATA_MODEL.md`](../DATA_MODEL.md) §3 — entity relationship diagrams (identity, content, files/cyber/doctrace)
- [`../ROADMAP.md`](../ROADMAP.md) — phase timeline (as tables)

Rule: **if a diagram can be Mermaid, it is Mermaid.** Images are only for the one poster graphic, because a picture of the whole system is useful on a wall.
