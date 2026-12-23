import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
/** A box with softly rounded edges, sized to suit its thinnest side. */
export const block = (w, h, d) => new RoundedBoxGeometry(w, h, d, 3, Math.min(0.03, w * 0.3, h * 0.3, d * 0.3));
