import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { PiController } from './controller';
import { conversationTitle, type OpenTarget } from './protocol';
import { getLang } from '../shared/i18n';

let controller: PiController | undefined;
export function activate(context: vscode.ExtensionContext) {
  controller = new PiController(context); const agent = controller;
  let editor: vscode.WebviewPanel | undefined;
  function bind(webview: vscode.Webview, surface: vscode.WebviewView | vscode.WebviewPanel) {
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')] };
    const nonce = randomBytes(18).toString('base64');
    const js = webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview.js'));
    const css = webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview.css'));
    webview.html = `<!doctype html><html lang="${getLang() === 'zh' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data:; font-src ${webview.cspSource};"><link rel="stylesheet" href="${css}"><title>Pi</title></head><body><div id="root"></div><script nonce="${nonce}" src="${js}"></script></body></html>`;
    const subscription = agent.subscribe(message => {
      if (message.type === 'snapshot') surface.title = conversationTitle(message.state);
      void webview.postMessage(message);
    });
    const listener = webview.onDidReceiveMessage(message => agent.handle(message, result => { void webview.postMessage(result); }));
    return vscode.Disposable.from(subscription, listener);
  }
  context.subscriptions.push(agent);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('pi.chat', {
    resolveWebviewView(view) { const binding = bind(view.webview, view); view.onDidDispose(() => binding.dispose()); }
  }, { webviewOptions: { retainContextWhenHidden: true } }));
  // Errors and pickers stay inside the Pi view rather than VS Code notifications and quick picks.
  const register = (command: string, run: (...args: any[]) => unknown) => context.subscriptions.push(vscode.commands.registerCommand(command, async (...args) => {
    try { return await run(...args); } catch (error) { agent.showError((error as Error).message); await vscode.commands.executeCommand('pi.chat.focus'); }
  }));
  register('pi.open', () => vscode.commands.executeCommand('pi.chat.focus'));
  register('pi.openEditor', () => {
    if (editor) { editor.reveal(); return; }
    editor = vscode.window.createWebviewPanel('pi.editor', conversationTitle(agent.snapshot()), vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true });
    editor.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'pi.svg');
    const binding = bind(editor.webview, editor); editor.onDidDispose(() => { binding.dispose(); editor = undefined; });
  });
  const show = async (target: OpenTarget) => { await vscode.commands.executeCommand('pi.chat.focus'); await agent.open(target); };
  register('pi.newSession', () => agent.newSession()); register('pi.resume', () => show('resume'));
  register('pi.history', () => show('resume')); // Keep existing command bindings working.
  register('pi.selectModel', () => show('model')); register('pi.restart', () => agent.restart());
  register('pi.settings', () => agent.handle({ type: 'settings' })); register('pi.logs', () => agent.output.show());
  register('pi.remote', async () => { await vscode.commands.executeCommand('pi.chat.focus'); await agent.handle({ type: 'remote' }); });
  register('pi.remoteStart', async () => { await vscode.commands.executeCommand('pi.chat.focus'); await agent.handle({ type: 'remote', action: 'start' }); });
  register('pi.remoteStop', () => agent.stopRemote());
  register('pi.addFile', async (uri?: vscode.Uri) => { if (!uri) return show('attach'); await vscode.commands.executeCommand('pi.open'); await agent.attach(uri); });
  register('pi.addSelection', async () => {
    const editor = vscode.window.activeTextEditor; if (!editor) return;
    await agent.attach(editor.document.uri, editor.selection); await vscode.commands.executeCommand('pi.open');
  });
  // Useful for integration tests and other extensions; no credentials are exposed.
  return {
    connect: () => agent.connect(), snapshot: () => agent.snapshot(), send: (text: string) => agent.send(text), stop: () => agent.stop(), newSession: () => agent.newSession(),
    deleteSession: (file: string, id: string) => agent.deleteSession(file, id),
    startRemote: (port?: number) => agent.startRemote(port), stopRemote: () => agent.stopRemote(), handle: (message: unknown, reply: any, remote?: boolean) => agent.handle(message as any, reply, remote), subscribe: (sink: any) => agent.subscribe(sink),
    tree: () => agent.treeRows(), fork: (itemId: string, restore?: boolean) => agent.fork({ itemId }, restore), clone: () => agent.clone(),
    navigate: (itemId: string, summarize?: boolean, restore?: boolean) => agent.navigate({ itemId }, summarize, restore), rewindCode: (itemId: string) => agent.rewindCode(itemId)
  };
}
export function deactivate() { controller?.dispose(); controller = undefined; }
