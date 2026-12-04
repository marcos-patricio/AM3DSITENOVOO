import type { CadPartMesh } from '../cad/types';
export type Vec3 = [number, number, number];
export interface Bounds3 { min: Vec3; max: Vec3 }
export interface ProjectPart extends CadPartMesh {
  designElementId?: string;
  id: string; sourcePath: string; objectId: string; buildIndex: number; plateId: string;
  transform: number[]; subtype: 'normal_part' | 'negative_part' | 'modifier' | 'support';
  extruder: number; bounds: Bounds3; protected?: boolean;
}
export interface PrintPlate { id: string; name: string; buildIndices: number[] }
export interface PrintProject {
  exportFormats?: Array<'stl'|'3mf'|'zip'>;
  kind: 'stl' | '3mf' | 'bambu'; sourceSha256: string; parts: ProjectPart[]; plates: PrintPlate[];
  bounds: Bounds3; warnings: string[]; entries: string[];
  printer?: { name: string; bed: Array<[number,number]>; height?: number };
  settings: { nozzleMm?: number; layerMm?: number; material?: string[]; colors?: string[]; walls?: number; infill?: string; supports?: boolean; pauses: Array<{ plate: string; z: number; command: string }> };
}
export interface EditableRegion {
  designer?: { version: 1; maxElements: number; initialScene: DesignScene };
  textOnly?: boolean; originalText?: string;
  editableTarget?: boolean; allowText?: boolean; allowSvg?: boolean;
  defaults?: Partial<Omit<ProjectEdit,'regionId'|'svgContent'|'assetId'>>;
  id: string; name: string; plateId: string; targetPartId: string; replacePartIds: string[]; protectedPartIds: string[];
  origin: Vec3; normal: Vec3; tangent: Vec3; polygon: Array<[number,number]>; marginMm: number;
  maxWidthMm: number; maxHeightMm: number; minFeatureMm: number; minReliefMm: number; maxReliefMm: number;
  minRotationDeg: number; maxRotationDeg: number; modes: Array<'raised'|'engraved'|'replace'|'color'>;
  fonts: string[]; colors: string[];
}
export interface ProjectEdit {
  design?: DesignScene;
  regionId: string; mode: 'raised'|'engraved'|'replace'|'color'; text: string; svgContent?: string; assetId?: string;
  font: string; widthMm: number; heightMm: number; offsetX: number; offsetY: number; rotationDeg: number;
  reliefMm: number; color: string; letterSpacingMm: number;
}
export type DesignShape = 'rectangle' | 'circle' | 'star' | 'heart' | 'tree' | 'smile';
export interface OriginalDesignElement { id:string; kind:'original'; label:string; partId:string; visible:boolean }
export interface VectorDesignElement {
  id:string; kind:'text'|'shape'|'svg'; label:string; visible:boolean;
  x:number; y:number; widthMm:number; heightMm:number; rotationDeg:number; color:string;
  text?:string; font?:string; shape?:DesignShape; svgContent?:string;
}
export type DesignElement = OriginalDesignElement | VectorDesignElement;
export interface DesignScene { version:1; elements:DesignElement[] }
