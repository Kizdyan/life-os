"""Read the current Fusion composition via the installed Resolve Python module.
Does not launch, select, save or edit projects. No text or source paths in output.
"""
import json
import hashlib
import math
import sys
from pathlib import Path


def snapshot(comp):
    time = comp.CurrentTime
    rows = []
    for node in comp.GetToolList(False).values():
        attrs = node.GetAttrs()
        kind = attrs.get("TOOLS_RegID")
        if kind not in ("TextPlus", "Transform", "Merge", "RectangleMask"):
            continue
        row = dict(name=attrs.get("TOOLS_Name"), kind=kind, values={}, unavailable=[])
        for port in node.GetInputList().values():
            key = port.GetAttrs().get("INPS_ID")
            if key not in {"Font", "Style", "Size", "CharacterSpacing", "Tracking",
                           "LineSpacing", "Aspect", "Width", "Height", "Center",
                           "StyledText", "LayoutType", "HorizontalJustification",
                           "VerticalJustification", "Angle", "Blend", "Kerning"}:
                continue
            try:
                value = node.GetInput(key, time)
                if key == "StyledText":
                    if not isinstance(value, str):
                        raise ValueError()
                    value = {"sha256": hashlib.sha256(value.encode("utf-8")).hexdigest(),
                             "chars": len(value)}
                elif isinstance(value, dict) and key == "Center":
                    value = [float(value[i]) for i in (1, 2)]
                elif isinstance(value, str) and key in ("Font", "Style"):
                    value = value[:120]
                elif not isinstance(value, (int, float)) or not math.isfinite(value):
                    raise ValueError()
                row["values"][key] = value
            except (TypeError, ValueError, KeyError, RuntimeError):
                row["unavailable"].append(key)
        rows.append(row)
    if not any(r["kind"] == "TextPlus" for r in rows):
        raise RuntimeError("No TextPlus in current composition. Inspect groups separately.")
    return dict(time=time, nodes=rows, approved=False, published=False)


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Supply a new JSON path for the current composition")
    import DaVinciResolveScript as sdk
    resolve = sdk.scriptapp("Resolve")
    if not resolve:
        raise SystemExit("No connection to Resolve")
    comp = resolve.Fusion().GetCurrentComp()
    if not comp:
        raise SystemExit("No current Fusion composition")
    body = json.dumps(snapshot(comp), ensure_ascii=False, indent=2, allow_nan=False)
    with Path(sys.argv[1]).open('x', encoding='utf-8') as out:
        out.write(body)


if __name__ == "__main__":
    main()
