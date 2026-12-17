/* کمکی تست — هم‌نسخگی package.json با APP_VERSION (منبع یگانه نسخه در dataStamp) */
import { readFileSync } from 'fs';
import path from 'path';
import { APP_VERSION } from '../lib/dataStamp';

export function packageVersionMatchesApp(): boolean {
  try {
    const pkg = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
    return pkg.version === APP_VERSION;
  } catch {
    return false;
  }
}
