"use client";
import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  BaseEdge,
  EdgeText,
  useNodesState,
  MarkerType,
  type NodeProps,
  type Node,
  type EdgeProps,
  type Edge,
} from "@xyflow/react";
import type {
  Character,
  Relationship,
  NodePosition,
} from "@/lib/domain/entities";
import "@xyflow/react/dist/style.css";
type CharacterNode = Node<{ name: string }, "character">;
function CharacterCard({ data }: NodeProps<CharacterNode>) {
  return (
    <div className="map-character">
      <Handle type="target" position={Position.Left} />
      <span className="map-avatar">{data.name.slice(0, 1)}</span>
      <strong>{data.name}</strong>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
function RelationEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  markerStart,
  label,
  data,
  selected,
}: EdgeProps) {
  const offset = Number(data?.offset ?? 0);
  const mx = (sourceX + targetX) / 2,
    my = (sourceY + targetY) / 2 + offset;
  const p =
    offset === 0
      ? "M " + sourceX + " " + sourceY + " L " + targetX + " " + targetY
      : "M " +
        sourceX +
        " " +
        sourceY +
        " Q " +
        mx +
        " " +
        (my + offset) +
        " " +
        targetX +
        " " +
        targetY;
  return (
    <>
      <BaseEdge
        id={id}
        path={p}
        markerEnd={markerEnd}
        markerStart={markerStart}
        style={{
          stroke: selected ? "#543572" : "#9876b4",
          strokeWidth: selected ? 2.5 : 1.5,
        }}
      />
      <EdgeText
        x={mx}
        y={my}
        label={label}
        labelStyle={{ fill: "#5e427f", fontSize: 11 }}
        labelBgStyle={{ fill: "#faf8fc" }}
        labelBgPadding={[7, 4]}
      />
    </>
  );
}
const nodeTypes = { character: CharacterCard };
const edgeTypes = { relation: RelationEdge };
export function RelationshipMap({
  readOnly = false,
  compact = false,
  characters,
  relationships,
  positions,
  onCharacter,
  onRelationship,
  onConnect,
  onPositions,
}: {
  readOnly?: boolean;
  compact?: boolean;
  characters: Character[];
  relationships: Relationship[];
  positions: NodePosition[];
  onCharacter: (id: string) => void;
  onRelationship: (id: string) => void;
  onConnect: (source: string, target: string) => void;
  onPositions: (p: NodePosition[]) => void;
}) {
  const initial = useMemo(
    () =>
      characters.map((c, i) => ({
        id: c.id,
        type: "character" as const,
        data: { name: c.name },
        position: positions.find((p) => p.characterId === c.id) ?? {
          x: compact ? 70 : 70 + (i % 3) * 240,
          y: compact ? 60 + i * 180 : 60 + Math.floor(i / 3) * 160,
        },
      })),
    [characters, positions, compact],
  );
  const [nodes, , onNodesChange] = useNodesState(initial);
  const edges: Edge[] = relationships.map((r, i) => {
    const pair = relationships.filter(
      (x) =>
        [x.sourceCharacterId, x.targetCharacterId].sort().join() ===
        [r.sourceCharacterId, r.targetCharacterId].sort().join(),
    );
    const index = pair.findIndex((x) => x.id === r.id);
    return {
      id: r.id,
      source: r.sourceCharacterId,
      target: r.targetCharacterId,
      type: "relation",
      label: r.type,
      data: {
        offset: pair.length > 1 ? (index - (pair.length - 1) / 2) * 45 : 0,
      },
      markerEnd: { type: MarkerType.ArrowClosed },
      markerStart:
        r.direction === "mutual" ? { type: MarkerType.ArrowClosed } : undefined,
      zIndex: i,
    };
  });
  if (!characters.length)
    return (
      <div className="product-empty">
        <h2>还没有可连接的角色。</h2>
        <p>先创建 Universe，再添加角色。关系图只展示当前世界的成员。</p>
      </div>
    );
  return (
    <div className="relationship-board">
      <ReactFlow
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        nodes={nodes.map((node) => ({
          ...node,
          data: {
            name:
              characters.find((character) => character.id === node.id)?.name ??
              node.data.name,
          },
        }))}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => onCharacter(node.id)}
        onEdgeClick={(_, edge) => onRelationship(edge.id)}
        onConnect={(c) => {
          if (c.source && c.target) onConnect(c.source, c.target);
        }}
        onNodeDragStop={(_, dragged) =>
          onPositions(
            nodes.map((n) => ({
              characterId: n.id,
              x: n.id === dragged.id ? dragged.position.x : n.position.x,
              y: n.id === dragged.id ? dragged.position.y : n.position.y,
            })),
          )
        }
        fitView
        minZoom={0.25}
        maxZoom={2}
        deleteKeyCode={null}
        ariaLabelConfig={{
          "controls.zoomIn.ariaLabel": "放大",
          "controls.zoomOut.ariaLabel": "缩小",
          "controls.fitView.ariaLabel": "适配画布",
        }}
      >
        <Background gap={20} color="#e1d9e7" />
        <Controls />
      </ReactFlow>
      {!relationships.length && (
        <p className="map-hint">拖动卡片调整位置，或从连接点拖出一条关系线。</p>
      )}
    </div>
  );
}
