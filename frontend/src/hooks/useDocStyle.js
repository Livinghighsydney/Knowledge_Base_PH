import { useState } from "react";

const KEY = "lh_doc_style";

export function useDocStyle() {
  const [style, setStyleState] = useState(
    () => localStorage.getItem(KEY) || "tiles"
  );
  const setStyle = (s) => {
    localStorage.setItem(KEY, s);
    setStyleState(s);
  };
  return [style, setStyle];
}
