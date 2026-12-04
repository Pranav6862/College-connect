import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
// Urgent local state keeps typing responsive; the URL restores filters on Back/reload.
export default function useQueryState(key, fallback = "") {
  const [params, setParams] = useSearchParams();
  const urlValue = params.get(key) ?? fallback;
  const [value, setLocalValue] = useState(urlValue);
  useEffect(() => {
    setLocalValue(urlValue);
  }, [urlValue]);
  function setValue(next) {
    setLocalValue(next);
    setParams(
      (previous) => {
        const updated = new URLSearchParams(previous);
        if (next === fallback || next === "") updated.delete(key);
        else updated.set(key, next);
        return updated;
      },
      { replace: true },
    );
  }
  return [value, setValue];
}
