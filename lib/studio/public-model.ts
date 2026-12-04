import type {DigitalModel,PublicDigitalModel} from '../types';

// Allowlist prevents database additions/legacy aliases leaking through a spread or RSC payload.
const fields:Array<keyof PublicDigitalModel>=[
 'id','slug','title','subtitle','description','print_instructions','category_id','collection_id','license_id',
 'digital_categories','digital_collections','digital_licenses','digital_model_files','tags','cover_image_url','gallery_images',
 'is_free','price','is_customizable','generator_slug','dimensions_mm','estimated_weight_g','estimated_print_minutes',
 'recommended_material','nozzle_diameter_mm','layer_height_mm','supports_required','infill_percent','filament_colors',
 'featured','is_new','favorites_count','active','sort_order','created_at','updated_at','user_has_entitlement','user_is_favorite',
 'original_download_allowed','prepared_template_id','author','credits','license_text','license_url','nozzle_text','layer_height_text','supports_text',
];
export function publicModel(model:DigitalModel):PublicDigitalModel {
 return Object.fromEntries(fields.filter(key=>Object.hasOwn(model,key)).map(key=>[key,model[key as keyof DigitalModel]])) as PublicDigitalModel;
}
export function publicCatalogModels(models:DigitalModel[]):PublicDigitalModel[]{
 const rank=new Map([...models].sort((a,b)=>(Number(b.downloads_count||0)+Number(b.favorites_count||0))-(Number(a.downloads_count||0)+Number(a.favorites_count||0))).map((model,index)=>[model.id,index]));
 return models.map(model=>({...publicModel(model),popularity_order:rank.get(model.id)!}));
}
export function publicModelRelation(value:unknown):PublicDigitalModel|PublicDigitalModel[]|null{
 if(Array.isArray(value))return value.map(model=>publicModel(model as DigitalModel));
 return value&&typeof value==='object'?publicModel(value as DigitalModel):null;
}
