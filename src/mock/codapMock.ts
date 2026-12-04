// Test-only stand-in for @concord-consortium/codap-plugin-api (used by `vite build --mode mock`).
let nextId = 1000;
interface C { id: number; values: any; aside: boolean }
let cases: C[] = []; let selected = new Set<number>(); let exists = false;
let listener: ((n: any) => void) | null = null;
const notify = (operation: string) => setTimeout(() => listener?.({ values: { operation } }), 5);
(window as any).__mock = { get cases() { return cases; }, get selected() { return [...selected]; } };

export const codapInterface = { updateInteractiveState: (s: any) => { localStorage.setItem("mockState", JSON.stringify(s)); } };
export const initializePlugin = async (_: any) => JSON.parse(localStorage.getItem("mockState") || "{}");
export const addDataContextChangeListener = (_n: string, cb: any) => { listener = cb; };
export const sendMessage = async (action: string, resource: string, values?: any): Promise<any> => {
  const live = () => cases.filter(c => !c.aside);
  if (resource === "dataContextList") return { success: true, values: exists ? [{ name: "Solar System Orbiting Objects" }] : [] };
  if (action === "create" && resource === "dataContext") { exists = true; return { success: true, values: {} }; }
  if (action === "create" && resource.endsWith(".item")) {
    (Array.isArray(values) ? values : [values]).forEach((v: any) => cases.push({ id: nextId++, values: v, aside: false }));
    notify("createCases"); return { success: true };
  }
  if (resource === "componentList") return { success: true, values: [] };
  if (resource === "component") return { success: true };
  if (resource.endsWith(".caseCount")) return { success: true, values: live().length };
  if (resource.endsWith(".allCases")) return { success: true, values: { cases: live().map(c => ({ case: { id: c.id, values: c.values } })) } };
  if (resource.endsWith(".selectionList")) {
    if (action === "get") return { success: true, values: [...selected].filter(i => live().some(c => c.id === i)).map(i => ({ collectionName: "Orbiting Objects", caseID: i })) };
    selected = new Set(values); notify("selectCases"); return { success: true };
  }
  if (action === "notify" && values?.request === "setAside") {
    cases.forEach(c => { if (values.caseIDs.includes(c.id)) c.aside = true; });
    notify("deleteCases"); return { success: true };
  }
  if (action === "notify" && values?.request === "restoreSetasides") {
    cases.forEach(c => { c.aside = false; }); notify("createCases"); return { success: true };
  }
  return { success: false };
};
