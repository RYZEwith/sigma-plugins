import { useEffect, useMemo, useRef } from "react";
import { OrgChart as D3OrgChart } from "d3-org-chart";
import { catColors } from "../palette";

/**
 * Org Chart Plugin (d3-org-chart)
 *
 * Renders an expandable org chart of person cards from a parent-child table:
 * one row per person, with their manager's id. Click a card to expand or
 * collapse its team; the clicked person's name is sent to "Selected Value".
 *
 * Required columns:
 *   - dimension1: person id (node id)
 *   - dimension2: manager id (parent id; empty for the top of the chart)
 * Optional columns:
 *   - nodeLabel:    name shown on the card
 *   - nodeSubtitle: title shown under the name
 *   - nodeGroup:    group (e.g. department), shown on the card and used for its color
 *
 * Everyone whose manager is empty, or not in the data (filtered out), hangs under
 * one virtual top node, so a filtered table still renders as a single tree.
 */

const ROOT_ID = "__org_chart_root__";

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

export default function OrgChart({ config, sigmaData, setLoading, onSelect, theme }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  const { nodes, groups } = useMemo(() => {
    const ids = sigmaData[config.dimension1];
    const parents = sigmaData[config.dimension2];
    if (!ids || !parents) return { nodes: null, groups: [] };
    const names = config.nodeLabel ? sigmaData[config.nodeLabel] : null;
    const titles = config.nodeSubtitle ? sigmaData[config.nodeSubtitle] : null;
    const groupCol = config.nodeGroup ? sigmaData[config.nodeGroup] : null;

    const seen = new Set();
    const rows = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i] == null ? null : String(ids[i]);
      if (!id || seen.has(id)) continue; // one card per person
      seen.add(id);
      rows.push({
        id,
        parent: parents[i] == null || parents[i] === "" ? null : String(parents[i]),
        name: names ? names[i] : id,
        title: titles ? titles[i] : null,
        group: groupCol ? groupCol[i] : null,
      });
    }
    const groupNames = [...new Set(rows.map((r) => r.group).filter((g) => g != null))].sort();
    const out = [{ id: ROOT_ID, parentId: null, name: config.title || "Organization", title: null, group: null, isRoot: true }];
    for (const r of rows) {
      const parentId = r.parent && seen.has(r.parent) && r.parent !== r.id ? r.parent : ROOT_ID;
      out.push({ id: r.id, parentId, name: r.name, title: r.title, group: r.group, isRoot: false });
    }
    return { nodes: out, groups: groupNames };
  }, [sigmaData, config.dimension1, config.dimension2, config.nodeLabel, config.nodeSubtitle, config.nodeGroup, config.title]);

  const colors = catColors(config);
  const colorOf = (group) => {
    const i = groups.indexOf(group);
    return i < 0 ? (theme?.accent || "#6366f1") : colors[i % colors.length];
  };

  useEffect(() => {
    if (!nodes || !containerRef.current) return;
    setLoading?.(false);
    const font = theme?.font || "'Inter Variable', system-ui, sans-serif";
    const text = theme?.text || "#111827";
    const muted = theme?.muted || "#6b7280";
    const card = theme?.panel || "#ffffff";
    const border = theme?.border || "#e5e7eb";

    if (!chartRef.current) chartRef.current = new D3OrgChart();
    chartRef.current
      .container(containerRef.current)
      .data(nodes)
      .nodeId((d) => d.id)
      .parentNodeId((d) => d.parentId)
      .nodeWidth(() => 230)
      .nodeHeight((d) => (d.data.isRoot ? 56 : 92))
      .childrenMargin(() => 48)
      .compactMarginBetween(() => 24)
      .compactMarginPair(() => 48)
      .initialExpandLevel(2)
      .onNodeClick((d) => {
        const n = d?.data ?? d;
        if (n && !n.isRoot) onSelect?.(n.name ?? n.id);
      })
      .nodeContent((d) => {
        const n = d.data;
        if (n.isRoot) {
          return `<div style="font-family:${font};width:${d.width}px;height:${d.height}px;display:flex;align-items:center;justify-content:center;border-radius:10px;border:1px dashed ${border};background:${card};color:${muted};font-size:14px;font-weight:600">${escapeHtml(n.name)}</div>`;
        }
        const stripe = colorOf(n.group);
        const reports = d.data._directSubordinates ?? 0;
        return `<div style="font-family:${font};width:${d.width}px;height:${d.height}px;box-sizing:border-box;border-radius:10px;border:1px solid ${border};border-top:5px solid ${stripe};background:${card};padding:10px 12px;overflow:hidden">
          <div style="color:${text};font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(n.name)}</div>
          <div style="color:${muted};font-size:12px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(n.title ?? "")}</div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:11px;color:${muted}">
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px">${escapeHtml(n.group ?? "")}</span>
            <span>${reports ? `${reports} direct` : ""}</span>
          </div>
        </div>`;
      })
      .render();
    // Fit the expanded levels to the frame on first render.
    try { chartRef.current.fit(); } catch (_) { /* fit needs a laid-out container */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, theme?.font, theme?.text, theme?.muted, theme?.panel, theme?.border, config.colorScheme, config.reverseColors]);

  if (!nodes) return null;
  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      {config.title ? (
        <div style={{ position: "absolute", top: 8, left: 12, zIndex: 1, fontFamily: theme?.font,
                      fontSize: theme?.titleSize, fontWeight: 600, color: theme?.text }}>
          {config.title}
        </div>
      ) : null}
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
