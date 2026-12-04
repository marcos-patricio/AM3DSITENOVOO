import type { EditableRegion, ProjectEdit } from './types';
import {validateDesignerEdit} from './design-policy';

/** Trusted version defaults are the complete contract for a text-only region. */
export function regionDefaultEdit(region: EditableRegion): ProjectEdit {
  return { regionId:region.id, mode:region.modes.includes('replace')?'replace':region.modes[0], text:'', font:region.fonts[0], widthMm:Math.min(region.maxWidthMm,24), heightMm:Math.min(region.maxHeightMm,8), offsetX:0,offsetY:0,rotationDeg:0,reliefMm:region.minReliefMm,color:region.colors[0],letterSpacingMm:0,...region.defaults,...(region.designer?{design:structuredClone(region.designer.initialScene)}:{}) };
}

export function validateEditPolicy(region: EditableRegion, edit: ProjectEdit) {
  if(region.designer){validateDesignerEdit(region,edit,regionDefaultEdit(region));return;}
  if(edit.design)throw Error('Este template não permite um design livre.');
  if (!region.textOnly) return;
  const expected=regionDefaultEdit(region);
  if(typeof edit.text!=='string'||!edit.text.trim()||edit.text.length>80)throw Error('Digite uma frase de 1 a 80 caracteres.');
  if(/[\u0000-\u001f\u007f]/.test(edit.text))throw Error('Use uma única linha de texto, sem tabulações ou caracteres de controle.');
  if(edit.svgContent||edit.assetId||Object.keys(edit).some(key=>edit[key as keyof ProjectEdit]!==undefined&&!Object.hasOwn(expected,key)))throw Error('Este modelo permite alterar somente o texto.');
  for(const key of Object.keys(expected) as Array<keyof ProjectEdit>)if(key!=='text'&&edit[key]!==expected[key])throw Error('Posição, relevo, fonte e dimensões deste modelo são protegidos.');
}
