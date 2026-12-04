import 'server-only';
import {createHash} from 'node:crypto';
export function sourceFingerprint(file:{storage_bucket:string;storage_path:string}){return createHash('sha256').update(file.storage_bucket+'\n'+file.storage_path).digest('hex');}
