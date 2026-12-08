import * as vscode from 'vscode';
import type { ReaderSettings } from '../models/reader';

function numberValue(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

export function settings(): ReaderSettings {
  const config = vscode.workspace.getConfiguration('vscReader');
  const family = config.get<unknown>('fontFamily');
  return {
    fontFamily: typeof family === 'string' ? family : '',
    fontSize: numberValue(config.get('fontSize'), 0, 0, 72),
    lineHeight: numberValue(config.get('lineHeight'), 1.8, 1, 3),
    paragraphSpacing: numberValue(config.get('paragraphSpacing'), 12, 0, 60),
    maxContentWidth: numberValue(config.get('maxContentWidth'), 800, 260, 1600),
    paragraphNumbers: config.get('paragraphNumbers') !== false,
    progressBar: config.get('progressBar') !== false,
    autoScrollSpeed: numberValue(config.get('autoScrollSpeed'), 36, 5, 250),
    restorePosition: config.get('restorePosition') !== false,
    autoAdvance: config.get('autoAdvance') === true,
  };
}

export function historyLimit(): number {
  return Math.floor(numberValue(vscode.workspace.getConfiguration('vscReader').get('historyLimit'), 100, 1, 1000));
}

export async function changeFontSize(delta: number): Promise<void> {
  const size = settings().fontSize || numberValue(vscode.workspace.getConfiguration('editor').get('fontSize'), 14, 8, 72);
  await vscode.workspace.getConfiguration('vscReader').update('fontSize', numberValue(size + delta, 14, 8, 72), vscode.ConfigurationTarget.Global);
}

export async function changeSpeed(value: number): Promise<void> {
  await vscode.workspace.getConfiguration('vscReader').update('autoScrollSpeed', value, vscode.ConfigurationTarget.Global);
}
