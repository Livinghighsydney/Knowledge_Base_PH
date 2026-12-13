import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  DndContext, DragOverlay, PointerSensor,
  useSensor, useSensors, closestCenter,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy } from "@dnd-kit/sortable";

const AttachDndCtx = createContext(false);
export const useAttachDndActive = () => useContext(AttachDndCtx);

const extOf = (name = "") =>
  (name.includes(".") ? name.split(".").pop() : "").toUpperCase().slice(0, 4);

function collectNodes(editor) {
  const list = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "fileAttachment") list.push({ node, pos });
  });
  return list;
}

export default function FileAttachmentDndProvider({ editor, editable, children }) {
  // liveItems = true document order, updated via transaction events
  const [liveItems,   setLiveItems]   = useState([]);
  // frozenItems = snapshot taken at drag-start; held until drag ends
  const [frozenItems, setFrozenItems] = useState(null);
  const [activeId,    setActiveId]    = useState(null);

  // Ref so the transaction handler (a closure) can read the current drag state
  // without needing to be recreated on every render.
  const draggingRef    = useRef(false);
  const activeAttrsRef = useRef(null); // cached on drag-start, cleared on end

  useEffect(() => {
    if (!editor || !editable) return;
    const sync = () => {
      // Never update items while a drag is in flight — that re-renders
      // SortableContext and causes dnd-kit to lose its drag state.
      if (draggingRef.current) return;
      const ids = collectNodes(editor).map(({ node }) => node.attrs.uid).filter(Boolean);
      setLiveItems(ids);
    };
    sync();
    editor.on("transaction", sync);
    return () => editor.off("transaction", sync);
  }, [editor, editable]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragStart = ({ active }) => {
    const id = String(active.id);
    draggingRef.current = true;

    // Cache the active card's display data immediately so DragOverlay always
    // has something to render even if later transactions fire.
    if (editor) {
      collectNodes(editor).forEach(({ node }) => {
        if (node.attrs.uid === id || node.attrs.href === id)
          activeAttrsRef.current = { ...node.attrs };
      });
    }

    // Freeze the items list for the duration of the drag so nothing else
    // causes SortableContext to re-render and disrupt ongoing motion.
    setFrozenItems([...liveItems]);
    setActiveId(id);
  };

  const handleDragEnd = ({ active, over }) => {
    // Reset drag state FIRST so that the upcoming dispatch() transaction
    // is allowed to update liveItems normally.
    draggingRef.current  = false;
    activeAttrsRef.current = null;
    setFrozenItems(null);
    setActiveId(null);

    if (!over || active.id === over.id || !editor) return;

    const nodeList  = collectNodes(editor);
    const activeIdx = nodeList.findIndex(
      ({ node }) => node.attrs.uid === String(active.id) || node.attrs.href === String(active.id)
    );
    const overIdx   = nodeList.findIndex(
      ({ node }) => node.attrs.uid === String(over.id)   || node.attrs.href === String(over.id)
    );
    if (activeIdx < 0 || overIdx < 0 || activeIdx === overIdx) return;

    // Swap attrs across stable physical positions (no position math needed —
    // setNodeMarkup doesn't shift sibling positions for atomic inline nodes).
    const reordered = arrayMove(nodeList, activeIdx, overIdx);
    const { tr } = editor.state;
    nodeList.forEach(({ pos }, i) => {
      tr.setNodeMarkup(pos, undefined, { ...reordered[i].node.attrs });
    });
    editor.view.dispatch(tr);
  };

  const handleDragCancel = () => {
    draggingRef.current    = false;
    activeAttrsRef.current = null;
    setFrozenItems(null);
    setActiveId(null);
  };

  if (!editable) return children;

  // During drag use the frozen snapshot; otherwise use the live list.
  const sortableItems = frozenItems ?? liveItems;

  return (
    <AttachDndCtx.Provider value>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <SortableContext items={sortableItems} strategy={rectSortingStrategy}>
          {children}
        </SortableContext>

        <DragOverlay zIndex={9999} dropAnimation={{ duration: 180, easing: "ease" }}>
          {activeId && activeAttrsRef.current && (
            <a className="file-attach file-attach--dnd-overlay">
              <span
                className="file-attach__icon"
                data-ext={extOf(activeAttrsRef.current.name)}
              >📄</span>
              <span className="file-attach__body">
                <span className="file-attach__name">
                  {activeAttrsRef.current.name || "File"}
                </span>
                <span className="file-attach__size">
                  {activeAttrsRef.current.size}
                </span>
              </span>
            </a>
          )}
        </DragOverlay>
      </DndContext>
    </AttachDndCtx.Provider>
  );
}
