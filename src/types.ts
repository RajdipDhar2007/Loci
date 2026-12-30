import type { Maker } from './math/compile';

export type RelOp = '=' | '<' | '<=' | '>' | '>=';
export type Axis = 'x' | 'y' | 'z';
export type Plane = 'xy' | 'xz' | 'yz';

export type GraphKind =
  | 'empty' | 'error' | 'parameter'
  | 'point' | 'parametric2d' | 'parametric3d' | 'parametricSurface' | 'vectorField'
  | 'explicit2d' | 'implicit2d' | 'inequality2d'
  | 'explicit3d' | 'implicit3d' | 'inequality3d';

export interface ParsedGraph {
  kind: GraphKind;
  plane?: Plane;
  spatialVars: string[];
  freeVars: string[];
  op?: RelOp;
  explicitVar?: Axis;
  /** the isolated side of an explicit form, as a function of the other two axes */
  value?: Maker;
  /** left minus right, for implicit forms and inequalities */
  diff?: Maker;
  /** components of a tuple */
  parts?: Maker[];
  paramName?: string;
  paramValue?: number;
  error?: string;
}

export type MaterialName = 'glaze' | 'glass' | 'marble' | 'bronze' | 'chrome' | 'gold' | 'pearl' | 'height' | 'slope' | 'curvature';

export interface GraphStyle {
  color: string;
  material: MaterialName;
  opacity: number;
  /** draw the grid / contour lines on the surface */
  lines: boolean;
  /** sweep a 2D graph along its missing axis */
  extrude: boolean;
}

export interface Domain { u?: [number, number]; v?: [number, number]; t?: [number, number]; /** show only what lies inside a ball of this radius */ r?: number }

export interface ExpressionEntry {
  id: string;
  raw: string;
  visible: boolean;
  style: GraphStyle;
  domain?: Domain;
  parsed: ParsedGraph;
}

export interface VariableDef {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  animating: boolean;
  speed: number;
  direction: 1 | -1;
}
