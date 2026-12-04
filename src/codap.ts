// All traffic with CODAP lives here. The plugin owns one dataset (DS) with two collections:
//   Groups (parent)  -> Group
//   Orbiting Objects (child) -> Name, Radius, ... MagField
import {
  addDataContextChangeListener, codapInterface, initializePlugin, sendMessage
} from "@concord-consortium/codap-plugin-api";
import { Body, BODIES } from "./data/bodies";

export const DS = "Solar System Orbiting Objects";
export const PARENT = "Groups";
export const CHILD = "Orbiting Objects";
const ctx = `dataContext[${DS}]`;
const childRes = `${ctx}.collection[${CHILD}]`;

const send = (action: string, resource: string, values?: any) =>
  sendMessage(action as any, resource, values);

// Shown by CODAP when the user hovers over an attribute name in the case table.
const DESC: Record<string, string> = {
  Group: "Kind of body: planet, main-belt or near-Earth asteroid, Jupiter trojan, centaur, Kuiper belt object, dwarf planet, or comet.",
  Name: "Name of the planet, asteroid, dwarf planet or comet.",
  Radius: "Average radius of the body, in kilometers (half the diameter for non-planets).",
  Orbit_Radius: "Semi-major axis of the orbit, the body's average distance from the Sun, in astronomical units (AU).",
  Mass: "Mass in Earth masses (1 = the mass of Earth). Blank where the mass isn't well measured.",
  Year_Length: "Orbital period: the time for one trip around the Sun, in Earth years.",
  Perihelion: "Closest distance to the Sun during an orbit, in AU.",
  Aphelion: "Farthest distance from the Sun during an orbit, in AU.",
  Inclination: "Tilt of the orbit relative to the plane of Earth's orbit, in degrees.",
  Rings: "Whether the planet has rings (yes or no). Planets only.",
  Moons: "Number of known moons. Planets only.",
  MagField: "Whether the planet has a global magnetic field (yes or no). Planets only."
};

const ATTRS = [
  { name: "Name", type: "categorical" },
  { name: "Radius", type: "numeric", unit: "km" },
  { name: "Orbit_Radius", type: "numeric", unit: "AU" },
  { name: "Mass", type: "numeric", unit: "earths" },
  { name: "Year_Length", type: "numeric", unit: "yr" },
  { name: "Perihelion", type: "numeric", unit: "AU" },
  { name: "Aphelion", type: "numeric", unit: "AU" },
  { name: "Inclination", type: "numeric", unit: "°" },
  { name: "Rings", type: "categorical" },
  { name: "Moons", type: "numeric" },
  { name: "MagField", type: "categorical" }
].map(a => ({ ...a, description: DESC[a.name] }));

/** Datasets made by an earlier version lack descriptions; add any that are missing (never overwrite). */
export async function ensureDescriptions() {
  const targets: [string, string][] = [[PARENT, "Group"], ...ATTRS.map(a => [CHILD, a.name] as [string, string])];
  for (const [coll, name] of targets) {
    const res = `${ctx}.collection[${coll}].attribute[${name}]`;
    try {
      const r = await send("get", res);
      if (r?.success && !r.values?.description) await send("update", res, { description: DESC[name] });
    } catch (e) { console.warn("description for", name, e); }
  }
}

export function itemValues(b: Body) {
  const v: Record<string, any> = {
    Group: b.group, Name: b.name, Radius: b.radius, Orbit_Radius: b.orbitRadius, Mass: b.mass,
    Year_Length: b.yearLength, Perihelion: b.perihelion, Aphelion: b.aphelion,
    Inclination: b.inclination, Rings: b.rings, Moons: b.moons, MagField: b.magField
  };
  Object.keys(v).forEach(k => { if (v[k] === null || v[k] === undefined) delete v[k]; });
  return v;
}

export const planets = () => BODIES.filter(b => b.group === "Planet");

export interface PluginState {
  created: string[];            // names of bodies ever added to the dataset
  view?: "tilt" | "top" | "side"; range?: number; fontSize?: number; // toolbar state
  th?: number; ph?: number;     // camera angles (radians)
}

export async function connect(): Promise<PluginState> {
  const saved = await initializePlugin({
    pluginName: "Solar System", version: "1.0.0", dimensions: { width: 640, height: 720 }
  });
  const s = (saved && typeof saved === "object") ? saved : {};
  return { ...s, created: Array.isArray(s.created) ? s.created as string[] : [] };
}

export const saveState = (s: PluginState) => codapInterface.updateInteractiveState(s);

async function datasetExists() {
  const r = await send("get", "dataContextList");
  const list: any[] = r?.values ?? [];
  return list.some(d => d.name === DS || d.title === DS);
}

/** Create the dataset with the 8 planets if it isn't there. Returns true if it was created. */
export async function ensureDataset(): Promise<boolean> {
  if (await datasetExists()) return false;
  const r = await send("create", "dataContext", {
    name: DS, title: DS,
    collections: [
      { name: PARENT, title: PARENT, attrs: [{ name: "Group", type: "categorical", description: DESC.Group }] },
      { name: CHILD, title: CHILD, parent: PARENT, attrs: ATTRS }
    ]
  });
  if (!r?.success) throw new Error("Could not create the dataset: " + JSON.stringify(r));
  await send("create", `${ctx}.item`, planets().map(itemValues));
  return true;
}

/** Make sure a case table for the dataset is on screen. */
export async function ensureCaseTable() {
  // Give CODAP time to finish sizing this plugin's frame, so the table is placed beside it, not under it.
  await new Promise(r => setTimeout(r, 800));
  const r = await send("get", "componentList");
  const comps: any[] = r?.values ?? [];
  for (const c of comps.filter(c => c.type === "caseTable")) {
    const d = await send("get", `component[${c.id}]`);
    const dc = d?.values?.dataContext;
    const name = typeof dc === "string" ? dc : dc?.name;
    if (name === DS) return;
  }
  await send("create", "component", {
    type: "caseTable", dataContext: DS, cannotClose: false
  });
}

/** One displayed (not set aside) element. */
export interface Shown { id: number; name: string }

/** Cases currently in the child collection, i.e. those the case table shows. */
export async function getShown(): Promise<Shown[]> {
  const r = await send("get", `${childRes}.caseCount`);
  if (!r?.success || r.values === 0) return [];
  const out: Shown[] = [];
  const all = await send("get", `${childRes}.allCases`);
  const list: any[] = all?.values?.cases ?? [];
  for (const entry of list) {
    const c = entry.case ?? entry;
    const name = c?.values?.Name;
    if (name !== undefined) out.push({ id: c.id, name: String(name) });
  }
  return out;
}

export async function getShownCount(): Promise<number> {
  const r = await send("get", `${childRes}.caseCount`);
  return typeof r?.values === "number" ? r.values : 0;
}

/** Selected leaf cases, as case ids. */
export async function getSelectedIds(): Promise<number[]> {
  const r = await send("get", `${ctx}.selectionList`);
  const sel: any[] = r?.values ?? [];
  return sel.filter(s => s.collectionName === CHILD).map(s => s.caseID);
}

export const selectIds = (ids: number[]) => send("create", `${ctx}.selectionList`, ids);
export const addItems = (bodies: Body[]) => send("create", `${ctx}.item`, bodies.map(itemValues));
export const setAside = (ids: number[]) =>
  ids.length ? send("notify", ctx, { request: "setAside", caseIDs: ids }) : Promise.resolve(undefined);
export const restoreAll = () => send("notify", ctx, { request: "restoreSetasides" });

/** Subscribe to any change in the dataset (selection, set aside, restore, edits). */
export const onChange = (cb: (operation: string) => void) =>
  addDataContextChangeListener(DS, (n: any) => cb(String(n?.values?.operation ?? "")));
