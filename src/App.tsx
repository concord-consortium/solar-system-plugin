import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BODIES } from "./data/bodies";
import { OrbitScene, GROUP_COLORS, GROUP_ORDER, ViewName } from "./scene";
import * as codap from "./codap";
import { InfoDialog } from "./InfoDialog";

const f = (x: number) => (x < 10 ? x.toFixed(2) : x.toFixed(1));
const HELP = "Drag to rotate. Hover an orbit for its name and details. Click to select; shift-click to add or remove.";

type GroupState = "all" | "some" | "none";

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OrbitScene | null>(null);

  const [shown, setShown] = useState<codap.Shown[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [view, setView] = useState<ViewName | null>("top");
  const [range, setRange] = useState(6);
  const [fontSize, setFontSize] = useState(14);
  const [info, setInfo] = useState(HELP);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showInfo, setShowInfo] = useState(false);
  const closeInfo = useCallback(() => setShowInfo(false), []);

  const shownRef = useRef<codap.Shown[]>([]);
  const selectedRef = useRef<Set<string>>(new Set());
  const created = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const viewRef = useRef<ViewName | null>("top");
  const rangeRef = useRef(6);
  const fontRef = useRef(14);
  const saveAll = useCallback(() => {
    const cam = sceneRef.current?.getCamera();
    codap.saveState({
      created: [...created.current], view: viewRef.current ?? undefined, range: rangeRef.current,
      fontSize: fontRef.current, th: cam?.th, ph: cam?.ph
    });
  }, []);

  const chooseView = (v: ViewName) => { viewRef.current = v; setView(v); sceneRef.current?.setView(v); };
  const chooseRange = (r: number) => { rangeRef.current = r; setRange(r); sceneRef.current?.setRange(r); saveAll(); };
  const chooseFont = (fn: (s: number) => number) => {
    const n = fn(fontRef.current); fontRef.current = n; setFontSize(n); saveAll();
  };

  const byName = useMemo(() => new Map(BODIES.map(b => [b.name, b])), []);

  // ---- read CODAP state ----------------------------------------------------------------------
  const refreshShown = useCallback(async () => {
    const s = await codap.getShown();
    shownRef.current = s; setShown(s);
    return s;
  }, []);

  const refreshSelection = useCallback(async () => {
    const ids = new Set(await codap.getSelectedIds());
    const names = new Set(shownRef.current.filter(s => ids.has(s.id)).map(s => s.name));
    selectedRef.current = names; setSelected(names);
  }, []);

  const refreshAll = useCallback(async () => {
    await refreshShown();
    await refreshSelection();
  }, [refreshShown, refreshSelection]);

  // ---- start up ------------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const st = await codap.connect();
        created.current = new Set(st.created);
        // A saved camera with no saved view means the user had dragged away from every View button.
        if (st.view) { viewRef.current = st.view; setView(st.view); }
        else if (st.th !== undefined) { viewRef.current = null; setView(null); }
        if (st.fontSize) { fontRef.current = st.fontSize; setFontSize(st.fontSize); }
        if (st.range) { rangeRef.current = st.range; setRange(st.range); }
        if (st.th !== undefined && st.ph !== undefined && st.range) sceneRef.current?.setCamera(st.th, st.ph, st.range);
        const madeNow = await codap.ensureDataset();
        await codap.ensureDescriptions();
        await codap.ensureCaseTable();
        let s = await refreshShown();
        if (madeNow || created.current.size === 0) {
          s.forEach(x => created.current.add(x.name));
          saveAll();
        }
        await refreshSelection();
        if (cancelled) return;
        const later = (op: string, ms: number) => {
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            (op === "selectCases" ? refreshSelection() : refreshAll()).catch(console.warn);
          }, ms);
        };
        codap.onChange(op => {
          if (busyRef.current) return;
          later(op, 60);
          // Undo and "Restore Set Aside Cases" may notify before the cases are back; look again shortly.
          if (op !== "selectCases") window.setTimeout(() => { if (!busyRef.current) refreshAll().catch(console.warn); }, 500);
        });
        // Safety net: if CODAP doesn't notify (e.g. for Undo), notice a changed case count.
        window.setInterval(async () => {
          if (busyRef.current) return;
          try {
            const n = await codap.getShownCount();
            if (n !== shownRef.current.length) await refreshAll();
          } catch { /* ignore */ }
        }, 1000);
      } catch (e: any) {
        // Outside CODAP the first request to the host times out. Fail silently, as other CODAP plugins do.
        if (/timed out|timeout|handshake/i.test(String(e?.message ?? e))) return;
        setError("Could not start: " + (e?.message ?? e));
      }
    })();
    return () => { cancelled = true; };
  }, [refreshAll, refreshSelection, refreshShown]);

  // ---- scene ---------------------------------------------------------------------------------
  const handlers = useRef({
    hover: (_n: string | null) => {}, click: (_n: string | null, _s: boolean) => {}, saved: () => {}
  });
  useEffect(() => {
    const sc = new OrbitScene(canvasRef.current!, labelsRef.current!, stageRef.current!, BODIES, {
      onHover: n => handlers.current.hover(n),
      onClick: (n, s) => handlers.current.click(n, s),
      onDrag: () => { viewRef.current = null; setView(null); },
      onViewChange: () => handlers.current.saved()
    });
    sceneRef.current = sc;
    return () => { sc.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => { sceneRef.current?.setVisible(new Set(shown.map(s => s.name))); }, [shown]);
  useEffect(() => { sceneRef.current?.setSelected(selected); }, [selected]);
  useEffect(() => { sceneRef.current?.setFontSize(fontSize); }, [fontSize]);

  handlers.current.saved = saveAll;
  handlers.current.hover = (name) => {
    if (!name) { setInfo(HELP); return; }
    const b = byName.get(name)!;
    setInfo(`${b.name} (${b.group.toLowerCase()}): closest ${f(b.perihelion)} AU, farthest ${f(b.aphelion)} AU, tilted ${b.inclination.toFixed(1)}° from the plane of the planets`);
  };

  handlers.current.click = (name, shift) => {
    if (busyRef.current) return;
    let next: Set<string>;
    if (name === null) next = shift ? new Set(selectedRef.current) : new Set();
    else if (shift) {
      next = new Set(selectedRef.current);
      next.has(name) ? next.delete(name) : next.add(name);
    } else next = new Set([name]);
    selectedRef.current = next; setSelected(next);
    const idOf = new Map(shownRef.current.map(s => [s.name, s.id]));
    const ids = [...next].map(n => idOf.get(n)).filter((x): x is number => x !== undefined);
    codap.selectIds(ids).catch(console.warn);
  };

  // ---- group checkboxes ----------------------------------------------------------------------
  const groupInfo = useMemo(() => {
    const shownNames = new Set(shown.map(s => s.name));
    return GROUP_ORDER.map(g => {
      const total = BODIES.filter(b => b.group === g).length;
      const n = BODIES.filter(b => b.group === g && shownNames.has(b.name)).length;
      const state: GroupState = n === 0 ? "none" : n === total ? "all" : "some";
      return { g, total, n, state };
    });
  }, [shown]);

  async function toggleGroup(g: string, state: GroupState) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const members = BODIES.filter(b => b.group === g);
      const memberNames = new Set(members.map(b => b.name));
      const shownNames = new Set(shownRef.current.map(s => s.name));
      if (state === "all") {
        await codap.setAside(shownRef.current.filter(s => memberNames.has(s.name)).map(s => s.id));
      } else {
        // "none" or "some": show every element of the group.
        const hidden = members.filter(b => !shownNames.has(b.name) && created.current.has(b.name));
        const fresh = members.filter(b => !created.current.has(b.name));
        let stillMissing = fresh;
        if (hidden.length) {
          // CODAP can only restore all set-aside cases at once, so re-hide the other groups' cases.
          const keepHidden = new Set([...created.current].filter(n => !shownNames.has(n) && !memberNames.has(n)));
          await codap.restoreAll();
          const now = await refreshShown();
          await codap.setAside(now.filter(s => keepHidden.has(s.name)).map(s => s.id));
          const nowNames = new Set(now.map(s => s.name));
          stillMissing = stillMissing.concat(hidden.filter(b => !nowNames.has(b.name)));
        }
        if (stillMissing.length) {
          await codap.addItems(stillMissing);
          stillMissing.forEach(b => created.current.add(b.name));
          saveAll();
        }
      }
      await refreshAll();
    } catch (e: any) {
      setError("Something went wrong: " + (e?.message ?? e));
    } finally {
      busyRef.current = false; setBusy(false);
    }
  }

  // ---- render --------------------------------------------------------------------------------
  const views: [ViewName, string][] = [["tilt", "Tilted"], ["top", "From above"], ["side", "From the side"]];
  return (
    <div className="app">
      <button className="info-btn" aria-label="About this plugin" title="About this plugin" onClick={() => setShowInfo(true)}>i</button>
      <div className="bar">
        <span className="t">View</span>
        {views.map(([v, label]) => (
          <button key={v} className={view === v ? "on" : ""} onClick={() => { chooseView(v); }}>{label}</button>
        ))}
        <span className="t" style={{ marginLeft: 6 }}>Out to</span>
        {[6, 35, 100].map(r => (
          <button key={r} className={range === r ? "on" : ""} onClick={() => chooseRange(r)}>{r} AU</button>
        ))}
        <span className="sp">
          <button aria-label="Smaller text" onClick={() => chooseFont(s => Math.max(10, s - 2))}>A−</button>
          <button aria-label="Larger text" onClick={() => chooseFont(s => Math.min(30, s + 2))}>A+</button>
        </span>
      </div>
      <div className="groups" role="group" aria-label="Groups to display">
        {groupInfo.map(({ g, total, n, state }) => (
          <label className="lg" key={g}>
            <input type="checkbox" disabled={busy}
              checked={state === "all"}
              ref={el => { if (el) el.indeterminate = state === "some"; }}
              onChange={() => toggleGroup(g, state)} />
            <span className="sw" style={{ background: GROUP_COLORS[g] }} />
            {g}
            <span className="n">{n}/{total}</span>
          </label>
        ))}
      </div>
      <div className="stage" ref={stageRef}>
        <canvas ref={canvasRef} role="img" aria-label="3D diagram of orbits" />
        <div className="labels" ref={labelsRef} />
      </div>
      <div className="info" aria-live="polite">{info}</div>
      {error && <div className="err" role="alert">{error}</div>}
      {showInfo && <InfoDialog onClose={closeInfo} />}
    </div>
  );
}
