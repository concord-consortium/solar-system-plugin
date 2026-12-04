import { useEffect, useRef } from "react";
import { GROUP_COLORS, GROUP_ORDER } from "./scene";

const MEANINGS: Record<string, string> = {
  "Planet": "The eight planets, Mercury through Neptune.",
  "Main Belt": "Asteroids that orbit between Mars and Jupiter.",
  "Near-Earth": "Asteroids whose orbits come close to Earth's orbit.",
  "Jupiter Trojan": "Asteroids that share Jupiter's orbit, traveling ahead of or behind the planet.",
  "Centaur": "Icy bodies with orbits between Jupiter and Neptune.",
  "Kuiper Belt": "Icy bodies beyond Neptune, left over from the formation of the solar system. Pluto is one of them, so the dwarf planets Pluto, Haumea and Makemake also belong to this region.",
  "Dwarf Planet": "Ceres, Pluto, Eris, Haumea and Makemake: round bodies that have not cleared their orbits of other objects.",
  "Comet": "Well-known recurring comets, icy bodies that release gas and dust near the Sun. Halley, Swift-Tuttle and Tempel-Tuttle orbit in the backward direction."
};

const A = ({ href, children }: { href: string; children: string }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

export function InfoDialog({ onClose }: { onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ok.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="info-title">
        <button ref={ok} className="close-btn" aria-label="Close" title="Close" onClick={onClose}>×</button>
        <h2 id="info-title">Solar System</h2>
        <p>
          This plugin draws the orbits of the planets, asteroids, dwarf planets and comets in 3D, to scale. It
          keeps its data in the dataset "Solar System Orbiting Objects". Use the checkboxes to show or hide a group;
          you can also use Set Aside in the case table. A dash in a checkbox means only some of the group is showing.
          Click an orbit to select it (shift-click to add or remove) and the matching case is selected in the table, and
          the other way around. Dots mark each planet's, dwarf planet's and comet's farthest point from the Sun, not its
          current position. Distances are in astronomical units (AU), the average distance from Earth to the Sun.
        </p>

        <h3>The groups</h3>
        <dl>
          {GROUP_ORDER.map(g => (
            <div key={g}>
              <dt><span className="sw" style={{ background: GROUP_COLORS[g] }} />{g}</dt>
              <dd>{MEANINGS[g]}</dd>
            </div>
          ))}
        </dl>
        <p className="small">The group names, other than Planet and Dwarf Planet, have been created for this plugin based on orbit type.</p>

        <h3>Sources</h3>
        <ul className="small">
          <li>Asteroid, dwarf-planet and comet orbits: NASA/JPL <A href="https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html">Small-Body Database</A>, retrieved December 2026 (osculating elements).</li>
          <li>Planet orbits: JPL, <A href="https://ssd.jpl.nasa.gov/planets/approx_pos.html">Keplerian elements for approximate positions of the major planets</A> (valid 1800 to 2050).</li>
          <li>Planet radii, masses, rings and magnetic fields: standard published values; compare NASA's <A href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/">Planetary Fact Sheet</A>.</li>
          <li>Moon counts: see NASA's <A href="https://science.nasa.gov/solar-system/moons/">moons</A> pages. The counts for Jupiter and Saturn keep rising as new moons are confirmed.</li>
          <li>3D drawing: <A href="https://threejs.org/">three.js</A> (MIT license).</li>
        </ul>
      </div>
    </div>
  );
}
