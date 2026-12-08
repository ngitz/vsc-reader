import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import * as vscode from 'vscode';

export async function run(): Promise<void> {
  const extension = vscode.extensions.getExtension('vsc-reader-local.vsc-reader');
  assert.ok(extension, 'VSC Reader is discoverable');
  await extension.activate();
  const commands = await vscode.commands.getCommands(true);
  for (const { command } of extension.packageJSON.contributes.commands) {
    assert.ok(commands.includes(command), 'Missing command ' + command);
  }

  const url = process.env.VSC_READER_SMOKE_URL;
  if (url) {
    await vscode.workspace.openTextDocument({ language: 'plaintext', content: 'VSC Reader host smoke test' })
      .then(document => vscode.window.showTextDocument(document));
    await vscode.commands.executeCommand('vscReader.open', url);
    const readerTabs = () => vscode.window.tabGroups.all.flatMap(group =>
      group.tabs.filter(tab => tab.input instanceof vscode.TabInputWebview).map(tab => ({ tab, group })));
    const deadline = Date.now() + 3000;
    while (!readerTabs().some(({ tab }) => /859/.test(tab.label)) && Date.now() < deadline) {
      await setTimeout(50);
    }
    const readers = readerTabs();
    assert.equal(readers.length, 1);
    assert.equal(readers[0].group.viewColumn, vscode.ViewColumn.Two);
    assert.match(readers[0].tab.label, /859/);
    await vscode.commands.executeCommand('vscReader.toggleBookmark');
  }
  console.log('VSC Reader activated in VS Code ' + vscode.version + ' using Node ' + process.versions.node);
}
