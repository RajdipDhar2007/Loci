import type { Maker } from './math/compile';

export type RelOp = '=' | '<' | '<=' | '>' | '>=';
export type Axis = 'x' | 'y' | 'z';
export type Plane = 'xy' | 'xz' | 'yz';
export type Span = [number, number];
/** The part of space inside the box. */
export interface Win { x: Span; y: Span; z: Span }

export type GraphKind =
  | 'empty' | 'error' | 'parameter' | 'define' | 'value'
  | 'point' | 'parametric2d' | 'parametric3d' | 'parametricSurface' | 'vectorField' | 'object'
  | 'explicit2d' | 'implicit2d' | 'inequality2d'
  | 'explicit3d' | 'implicit3d' | 'inequality3d';

export interface Domain { u?: Span; v?: Span; t?: Span; /** show only what lies inside a ball of this radius */ r?: number }

export interface ParsedGraph {
  kind: GraphKind;
  plane?: Plane;
  spatialVars: string[];
  /** letters with no meaning yet: each can become a slider */
  freeVars: string[];
  op?: RelOp;
  explicitVar?: Axis;
  /** the isolated side of an explicit form, or the result of a calculation */
  value?: Maker;
  /** left minus right, for implicit forms and inequalities */
  diff?: Maker;
  /** components of a tuple */
  parts?: Maker[];
  /** corners of a segment, arrow, polygon or a list of points */
  corners?: Maker[][];
  shape?: 'points' | 'segment' | 'vector' | 'polygon';
  /** r = … (cylinder coordinates) or rho = … (ball coordinates) */
  polar?: 'cyl' | 'sph';
  /** restrictions in { }: each is positive where the graph exists */
  cuts?: Maker[];
  /** the restrictions speak about u, v or t instead of places in space */
  paramCuts?: Maker[];
  dom?: Domain;
  name?: string;
  params?: string[];
  body?: string;
  paramValue?: number;
  error?: string;
}

export type MaterialName = 'solid' | 'glass' | 'marble' | 'metal' | 'pearl' | 'height' | 'slope' | 'curvature' | 'wire';

export interface GraphStyle {
  color: string;
  material: MaterialName;
  opacity: number;
  /** draw grid and contour lines on the surface */
  lines: boolean;
  /** stretch a flat graph along its missing axis */
  extrude: boolean;
  /** thickness of curves and size of points, 1 is normal */
  size: number;
}

export interface Slider { min: number; max: number; step: number; playing: boolean; speed: number; dir: 1 | -1; loop: 'bounce' | 'repeat' }
export interface Table { rows: string[][]; join: boolean; fit: boolean }
export type EntryType = 'expr' | 'note' | 'folder' | 'table';

export interface Entry {
  id: string;
  type: EntryType;
  raw: string;
  visible: boolean;
  style: GraphStyle;
  domain?: Domain;
  slider?: Slider;
  table?: Table;
  /** a folder that is folded up */
  closed?: boolean;
  parsed: ParsedGraph;
}
