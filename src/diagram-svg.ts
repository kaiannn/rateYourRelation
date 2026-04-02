import type { SDDiagram, SDEdge, SDNode } from "./types";

/** 轻量 SVG 因果箭图：坐标由 JSON 定义，便于扩展与手工排版 */
export function renderDiagramSvg(diagram: SDDiagram): string {
  const w = diagram.width ?? 520;
  const h = diagram.height ?? 320;
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));

  const edgePaths = diagram.edges
    .map((e, i) => edgeToPath(e, nodes, i))
    .join("");

  const nodeEls = diagram.nodes.map((n) => nodeEl(n)).join("");

  return `
<svg class="sd-diagram" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="系统动力学示意图">
  <defs>
    <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <polygon points="0 0, 8 3, 0 6" fill="currentColor" />
    </marker>
  </defs>
  <rect width="100%" height="100%" fill="transparent" />
  ${edgePaths}
  ${nodeEls}
</svg>`.trim();
}

function nodeEl(n: SDNode): string {
  const kind = n.kind ?? "variable";
  const fill =
    kind === "stock"
      ? "var(--sd-stock)"
      : kind === "flow"
        ? "var(--sd-flow)"
        : "var(--sd-var)";
  const stroke = "var(--sd-stroke)";
  const rx = 10;
  const rw = 128;
  const rh = 48;
  const x = n.x - rw / 2;
  const y = n.y - rh / 2;
  const fs = 13;
  const lines = n.label
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const startDy = lines.length <= 1 ? 4 : -(lines.length - 1) * 7;
  const tspans = lines
    .map((line, i) => {
      const dy = i === 0 ? startDy : 14;
      return `<tspan x="${n.x}" dy="${dy}">${escapeXml(line)}</tspan>`;
    })
    .join("");
  return `
  <g class="sd-node" data-id="${escapeAttr(n.id)}">
    <rect x="${x}" y="${y}" width="${rw}" height="${rh}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="1.2" />
    <text text-anchor="middle" font-size="${fs}" fill="var(--text)">${tspans}</text>
  </g>`;
}

function edgeToPath(
  e: SDEdge,
  nodes: Map<string, SDNode>,
  index: number,
): string {
  const a = nodes.get(e.from);
  const b = nodes.get(e.to);
  if (!a || !b) return "";
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const startPad = 72;
  const endPad = 72;
  const x1 = a.x + ux * startPad;
  const y1 = a.y + uy * startPad;
  const x2 = b.x - ux * endPad;
  const y2 = b.y - uy * endPad;
  const midOff = (index % 3) * 14 - 14;
  const cx = (x1 + x2) / 2 - uy * midOff;
  const cy = (y1 + y2) / 2 + ux * midOff;
  const d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
  const pol =
    e.polarity === "+" ? "+" : e.polarity === "-" ? "−" : "";
  const label = e.label ? `${pol}${e.label}` : pol ? `${pol}` : "";
  const mx = cx;
  const my = cy - 10;
  return `
  <path d="${d}" fill="none" stroke="var(--sd-edge)" stroke-width="1.6" marker-end="url(#arrowhead)" />
  ${
    label
      ? `<text x="${mx}" y="${my}" text-anchor="middle" font-size="11" fill="var(--muted)">${escapeXml(
          label,
        )}</text>`
      : ""
  }`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(s: string): string {
  return s.replace(/"/g, "&quot;");
}
